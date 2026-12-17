'use strict';

/**
 * Ambientika plugin for the Homematic IP Home Control Unit (Connect API 1.0.1).
 *
 * Talks to the HCU over its Connect API WebSocket and to the Ambientika cloud
 * (the one the Ambientika app uses) through lib/account.js, the same code as the
 * Homey app of Südwind. What the plugin does, in the order of the Connect API
 * documentation:
 *
 *   PLUGIN_STATE_REQUEST   -> PLUGIN_STATE_RESPONSE (READY / CONFIG_REQUIRED)
 *   CONFIG_TEMPLATE_REQUEST-> login form for HCUweb (e-mail, password, language)
 *   CONFIG_UPDATE_REQUEST  -> checks the login with the cloud, PENDING then APPLIED / FAILED
 *   DISCOVER_REQUEST       -> DISCOVER_RESPONSE with the units of the account (src/devices.js)
 *   INCLUSION_EVENT        -> STATUS_RESPONSE with every included device
 *   STATUS_REQUEST         -> STATUS_RESPONSE
 *   CONTROL_REQUEST        -> sets the unit as the switch asks (on/off, operating mode, fan step),
 *                             CONTROL_RESPONSE, then the state of the switch as STATUS_EVENT
 *   EXCLUSION_EVENT        -> stops sending for those devices
 *   USER_MESSAGE_ACK_EVENT -> "filters cleaned?" answered with Yes: resets the filter counter
 *   and STATUS_EVENT whenever a value of an included device changes.
 *
 * The Connect API has no device type for a fan, so every operating mode and fan step
 * is a switch of its own (src/devices.js); which ones are offered is chosen in HCUweb.
 *
 * Messages in the Homematic IP app: a login the cloud no longer accepts, and filters
 * that need cleaning (answered in the app; Yes resets the filter counter).
 */

const crypto = require('crypto');
const WebSocket = require('ws');
const { Account } = require('../lib/account');
const { AmbientikaCloud, CloudError } = require('../lib/cloud');
const { AmbientikaMqtt, parseBroker } = require('../lib/mqtt');
const { Store } = require('./store');
const { textsFor, allLanguages, LANGUAGES } = require('./texts');
const devices = require('./devices');

const HELP_URL = 'https://github.com/ambientika-eu/homematicip-hcu-ambientika';
const LOGIN_MESSAGE_ID = 'ambientika-login';
const FILTER_MESSAGE_PREFIX = 'ambientika-filter-';
const EMAIL_PATTERN = '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$';

/** Times in seconds. An object, so that the tests can shorten them. */
const PLUGIN_TIMING = {
  /** until the WebSocket is tried again: first, and longest */
  reconnectFirstS: 2,
  reconnectMaxS: 60,
  /** a ping to the HCU that often; no pong within pongS ends the connection */
  pingS: 30,
  pongS: 15,
  /** a discovery waits that long for the list of units after a start */
  discoverWaitS: 8,
  /** time limit for the login check in HCUweb */
  loginCheckS: 15,  /** milliseconds the messages kept by an MQTT broker get to arrive after connecting */
  mqttSettleMs: 1500,
};

function messageOf(e) {
  return e instanceof Error ? e.message : String(e);
}

/** A BOOLEAN property of HCUweb: true/false, also as text; undefined for anything else. */
function asBool(v) {
  if (v === true || v === 'true') return true;
  if (v === false || v === 'false') return false;
  return undefined;
}

/** The Account of the Homey app, with the events the plugin needs. */
class PluginAccount extends Account {
  async readUnits() {
    await super.readUnits();
    this.emit('units', this.list);
  }

  async connect() {
    await super.connect();
    if (this.signedIn) {
      this.lastError = null;
      this.emit('signedIn');
    }
  }

  lost(error) {
    this.lastError = messageOf(error);
    super.lost(error);
    this.emit('lost', error);
  }
}

class AmbientikaHcuPlugin {
  /**
   * @param {object} options
   * @param {string} options.pluginId
   * @param {string} options.url        wss://host.containers.internal:9001 on the HCU
   * @param {string} options.token      authorization token (/TOKEN)
   * @param {string} options.dataDir    folder that survives restarts (/data)
   * @param {string} [options.ambientikaHost] another cloud address (tests)
   * @param {Function} [options.log]
   */
  constructor(options) {
    this.pluginId = options.pluginId;
    this.url = options.url;
    this.token = options.token;
    this.ambientikaHost = options.ambientikaHost;
    this.log = options.log || ((...a) => console.log(new Date().toISOString(), ...a));
    this.store = new Store(options.dataDir, { log: this.log });
    this.config = this.store.loadConfig();
    this.included = this.store.loadIncluded();
    this.ws = null;
    this.stopped = false;
    this.reconnectS = PLUGIN_TIMING.reconnectFirstS;
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.pongTimer = null;
    this.account = null;
    /** serial -> unit as the cloud lists it; kept when a unit leaves the account, for its last device */
    this.units = new Map();
    /** serial -> what the Account shows */
    this.views = new Map();
    /** serial -> reachable */
    this.reachable = new Map();
    /** serials no longer in the account */
    this.removed = new Set();
    /** deviceId -> key of the features last sent */
    this.sent = new Map();
    /** deviceId -> timer that switches off after onTime */
    this.offTimers = new Map();
    /** serial -> the modes "off" leads back to (devices.remember) */
    this.memory = new Map();
    /** serials whose "clean the filters" note was shown; cleared when the unit reports clean filters */
    this.filterAsked = this.store.loadFilterAsked();
    this.loginMessageShown = false;
    this.lastState = null;
    this.knownSerials = null;
  }

  // ---------------------------------------------------------------- lifecycle

  start() {
    this.log(`Ambientika plugin ${this.pluginId} starting, ${this.included.size} device(s) included`);
    this.startAccount();
    this.connect();
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
    this.stopPing();
    for (const t of this.offTimers.values()) clearTimeout(t);
    this.offTimers.clear();
    if (this.account) this.account.stop();
    this.account = null;
    if (this.ws) {
      try {
        this.ws.close();
      } catch (e) {
        /* closing anyway */
      }
    }
  }

  get configured() {
    return this.viaMqtt || (this.config.email.trim() !== '' && this.config.password !== '');
  }

  /** The units come from an MQTT broker (Ambientika Local App or MQTT Bridge), not from the cloud. */
  get viaMqtt() {
    return typeof this.config.broker === 'string' && this.config.broker.trim() !== '';
  }

  /** The broker as lib/mqtt.js takes it; null while the cloud is used. */
  mqttOptions(config = this.config) {
    if (typeof config.broker !== 'string' || config.broker.trim() === '') return null;
    return { broker: config.broker.trim(), username: config.mqttUser || '', password: config.mqttPassword || '', settleMs: PLUGIN_TIMING.mqttSettleMs };
  }

  /** The switches offered at a discovery, as chosen in HCUweb. */
  options() {
    return devices.cleanOptions({ modes: this.config.modes === null ? undefined : this.config.modes, fan: this.config.fan });
  }

  startAccount() {
    if (this.account) this.account.stop();
    this.account = null;
    this.views.clear();
    this.reachable.clear();
    this.removed.clear();
    this.knownSerials = null;
    if (!this.configured) {
      this.log('No Ambientika login yet - please set it up in HCUweb (Plugins > Ambientika)');
      return;
    }
    const account = new PluginAccount({
      username: this.config.email.trim(),
      password: this.config.password,
      host: this.ambientikaHost,
      mqtt: this.mqttOptions(),
      log: (...a) => this.log(...a),
      error: (...a) => this.log(...a.map((x) => (x instanceof Error ? x.message : x))),
    });
    account.on('units', (list) => this.onUnits(account, list));
    account.on('signedIn', () => this.onSignedIn(account));
    account.on('rejected', () => this.onRejected(account));
    account.on('lost', () => this.sendPluginState());
    this.account = account;
    account.start();
  }

  // ---------------------------------------------------------------- Ambientika side

  onUnits(account, list) {
    if (account !== this.account) return;
    const serials = new Set();
    for (const unit of list) {
      serials.add(unit.serial);
      this.removed.delete(unit.serial);
      const before = this.units.get(unit.serial);
      this.units.set(unit.serial, unit);
      if (!account.listeners.has(unit.serial)) account.register(unit.serial, this.listenerFor(account, unit.serial));
      else if (before && (before.role !== unit.role || before.name !== unit.name)) this.push(unit.serial);
    }
    // New units after the start: the HCU is asked to discover again.
    if (this.knownSerials && [...serials].some((s) => !this.knownSerials.has(s))) {
      this.log('New Ambientika unit(s) in the account - offering them to the Homematic IP system');
      this.sendPluginState(true);
    }
    this.knownSerials = serials;
  }

  listenerFor(account, serial) {
    const mine = () => account === this.account;
    return {
      onStatus: (view) => {
        if (!mine()) return;
        this.views.set(serial, view);
        this.memory.set(serial, devices.remember(this.memory.get(serial), view));
        this.push(serial);
        this.checkFilter(serial, view);
      },
      onReachable: (reachable) => {
        if (!mine()) return;
        this.reachable.set(serial, reachable);
        this.push(serial);
      },
      onUnit: (unit) => {
        if (mine()) this.units.set(serial, unit);
      },
      onRemoved: () => {
        if (!mine()) return;
        this.removed.add(serial);
        this.reachable.set(serial, false);
        this.push(serial);
        this.endFilterNote(serial);
      },
    };
  }

  onSignedIn(account) {
    if (account !== this.account) return;
    if (this.loginMessageShown) {
      this.send('DELETE_USER_MESSAGE_REQUEST', { userMessageId: LOGIN_MESSAGE_ID });
      this.loginMessageShown = false;
    }
    this.sendPluginState();
  }

  onRejected(account) {
    if (account !== this.account) return;
    // The message is about the password of the Ambientika app; a broker that refuses its login shows in the status.
    if (!this.viaMqtt && !this.loginMessageShown && this.isOpen()) {
      this.send('CREATE_USER_MESSAGE_REQUEST', {
        userMessageId: LOGIN_MESSAGE_ID,
        title: allLanguages('loginTitle'),
        message: allLanguages('loginMessage'),
        messageCategory: 'ERROR',
        behaviorType: 'NOT_DISMISSIBLE',
        timestamp: Date.now(),
      });
      this.loginMessageShown = true;
    }
    this.sendPluginState();
  }

  // ---------------------------------------------------------------- filters

  /**
   * One note in the Homematic IP app per unit and filter period: shown when a Master
   * reports its filters as Bad, taken back when it reports Good again. A Slave is left
   * out: its filter counter cannot be cleared remotely (lib/account.js).
   */
  checkFilter(serial, view) {
    if (view.filtersStatus === 'Good') {
      this.endFilterNote(serial);
      return;
    }
    if (view.filtersStatus !== 'Bad' || !this.config.filterMessage || view.slave || this.filterAsked.has(serial)) return;
    const unit = this.units.get(serial) || { serial };
    const sent = this.send('CREATE_USER_MESSAGE_REQUEST', {
      userMessageId: `${FILTER_MESSAGE_PREFIX}${serial}`,
      title: allLanguages('filterTitle', devices.nameOf(unit)),
      message: allLanguages('filterMessage'),
      messageCategory: 'INFO',
      behaviorType: 'ACKNOWLEDGEABLE_BY_YES_NO',
      timestamp: Date.now(),
    });
    if (!sent) return; // not connected to the HCU: at the next reading
    this.filterAsked.add(serial);
    this.store.saveFilterAsked(this.filterAsked);
    this.log(`${serial}: filters reported as Bad - note shown in the Homematic IP app`);
  }

  /** Takes the note of a unit back and allows a new one for the next filter period. */
  endFilterNote(serial) {
    if (!this.filterAsked.delete(serial)) return;
    this.store.saveFilterAsked(this.filterAsked);
    this.send('DELETE_USER_MESSAGE_REQUEST', { userMessageId: `${FILTER_MESSAGE_PREFIX}${serial}` });
  }

  /** The answer to a note in the Homematic IP app. */
  async onUserMessageAck(body) {
    const id = typeof body.userMessageId === 'string' ? body.userMessageId : '';
    if (!id.startsWith(FILTER_MESSAGE_PREFIX)) return;
    const serial = id.slice(FILTER_MESSAGE_PREFIX.length);
    // A message answered with Yes or No stays in the app until the plugin deletes it.
    this.send('DELETE_USER_MESSAGE_REQUEST', { userMessageId: id });
    if (body.ackType !== 'YES') {
      this.log(`${serial}: "filters cleaned?" answered with ${body.ackType} - nothing reset`);
      return;
    }
    const again = (why) => {
      // Not reset: the note may come again at the next reading.
      this.log(`${serial}: filter reset not possible (${why})`);
      if (this.filterAsked.delete(serial)) this.store.saveFilterAsked(this.filterAsked);
    };
    if (!this.account || !this.account.signedIn) return again('the Ambientika cloud is not available');
    if (!this.units.has(serial) || this.removed.has(serial)) return again('the unit is not in the Ambientika account');
    try {
      await this.account.resetFilter(serial);
      this.log(`${serial}: "filters cleaned?" answered with YES - filter reset sent`);
    } catch (e) {
      again(messageOf(e));
    }
  }

  /** The status text of HCUweb. */
  statusText(t) {
    if (!this.configured) return t.stateNoConfig;
    const a = this.account;
    if (this.viaMqtt) {
      if (!a) return t.stateConnectingMqtt;
      if (a.signedIn) return t.stateSignedInMqtt(a.list.length);
      if (a.rejected) return t.stateRejectedMqtt;
      if (a.lastError) return t.stateOfflineMqtt;
      return t.stateConnectingMqtt;
    }
    if (!a) return t.stateConnecting;
    if (a.signedIn) return t.stateSignedIn(a.list.length);
    if (a.rejected) return t.stateRejected;
    if (a.lastError) return t.stateOffline;
    return t.stateConnecting;
  }

  readiness() {
    if (!this.configured) return 'CONFIG_REQUIRED';
    if (this.account && this.account.rejected) return 'CONFIG_REQUIRED';
    return 'READY';
  }

  // ---------------------------------------------------------------- devices

  /** The device for an id, from what is known; null for an id this plugin did not make. */
  deviceFor(id) {
    const p = devices.parseDeviceId(id);
    if (!p) return null;
    const [serial, kind] = p;
    const unit = this.units.get(serial) || { serial, name: '', role: '', type: '' };
    const view = this.views.get(serial) || null;
    const reachable = !this.removed.has(serial) && this.reachable.get(serial) !== false && view !== null;
    return devices.deviceOf(unit, kind, view, reachable, this.config.language);
  }

  /** Sends what changed of the included devices of one unit. */
  push(serial) {
    for (const id of this.included) {
      const p = devices.parseDeviceId(id);
      if (!p || p[0] !== serial) continue;
      const dev = this.deviceFor(id);
      const key = devices.featureKey(dev.features);
      if (this.sent.get(id) === key) continue;
      if (this.send('STATUS_EVENT', { deviceId: id, features: dev.features })) this.sent.set(id, key);
    }
  }

  statusOf(ids) {
    const list = [];
    for (const id of ids) {
      const dev = this.deviceFor(id);
      if (!dev) continue;
      list.push(dev);
    }
    return list;
  }

  sendStatusResponse(id, ids) {
    const list = this.statusOf(ids);
    if (this.send('STATUS_RESPONSE', { success: true, devices: list }, id)) {
      for (const dev of list) this.sent.set(dev.deviceId, devices.featureKey(dev.features));
    }
  }

  // ---------------------------------------------------------------- HCU side

  isOpen() {
    return !!this.ws && this.ws.readyState === WebSocket.OPEN;
  }

  /** Sends one message; returns false when the HCU is not connected. */
  send(type, body, id = crypto.randomUUID()) {
    if (!this.isOpen()) return false;
    const message = { id, pluginId: this.pluginId, type, body };
    try {
      this.ws.send(JSON.stringify(message));
    } catch (e) {
      this.log(`Sending ${type} failed: ${messageOf(e)}`);
      return false;
    }
    return true;
  }

  sendPluginState(force = false, id) {
    const state = this.readiness();
    if (!force && id === undefined && state === this.lastState) return;
    if (this.send('PLUGIN_STATE_RESPONSE', { pluginReadinessStatus: state, friendlyName: { de: 'Ambientika', en: 'Ambientika', it: 'Ambientika' } }, id)) {
      if (state !== this.lastState) this.log(`Plugin state: ${state}`);
      this.lastState = state;
    }
  }

  connect() {
    if (this.stopped) return;
    this.log(`Connecting to the Home Control Unit (${this.url})`);
    let ws;
    try {
      ws = new WebSocket(this.url, {
        rejectUnauthorized: false, // the HCU uses a self-signed certificate
        headers: { authtoken: this.token, 'plugin-id': this.pluginId },
        handshakeTimeout: 15000,
      });
    } catch (e) {
      this.log(`WebSocket cannot be opened: ${messageOf(e)}`);
      this.reconnect();
      return;
    }
    this.ws = ws;
    ws.on('open', () => {
      if (ws !== this.ws) return;
      this.log('Connected to the Home Control Unit');
      this.reconnectS = PLUGIN_TIMING.reconnectFirstS;
      this.lastState = null;
      this.sent.clear();
      this.startPing(ws);
      this.sendPluginState(true);
      // Values may have changed while the connection was down.
      if (this.included.size > 0) this.sendStatusResponse(crypto.randomUUID(), [...this.included]);
      if (this.account && this.account.rejected && !this.loginMessageShown) this.onRejected(this.account);
    });
    ws.on('message', (data) => {
      if (ws !== this.ws) return;
      let message;
      try {
        message = JSON.parse(data.toString('utf8'));
      } catch (e) {
        this.log(`Unreadable message from the HCU: ${messageOf(e)}`);
        return;
      }
      Promise.resolve()
        .then(() => this.handle(message))
        .catch((e) => this.log(`Handling ${message && message.type} failed: ${messageOf(e)}`));
    });
    ws.on('pong', () => clearTimeout(this.pongTimer));
    ws.on('error', (e) => this.log(`WebSocket: ${e.code || ''} ${messageOf(e)}`.trim()));
    ws.on('close', (code) => {
      if (ws !== this.ws) return;
      this.stopPing();
      this.ws = null;
      if (this.stopped) return;
      this.log(`Connection to the Home Control Unit closed (${code})`);
      this.reconnect();
    });
  }

  reconnect() {
    if (this.stopped) return;
    const wait = this.reconnectS;
    this.reconnectS = Math.min(PLUGIN_TIMING.reconnectMaxS, this.reconnectS * 2);
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => this.connect(), wait * 1000);
  }

  startPing(ws) {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      if (ws.readyState !== WebSocket.OPEN) return;
      clearTimeout(this.pongTimer);
      this.pongTimer = setTimeout(() => {
        this.log('No answer from the Home Control Unit - reconnecting');
        ws.terminate();
      }, PLUGIN_TIMING.pongS * 1000);
      try {
        ws.ping();
      } catch (e) {
        /* the close event follows */
      }
    }, PLUGIN_TIMING.pingS * 1000);
  }

  stopPing() {
    clearInterval(this.pingTimer);
    clearTimeout(this.pongTimer);
    this.pingTimer = null;
    this.pongTimer = null;
  }

  async handle(message) {
    if (!message || typeof message !== 'object') return;
    const { id, type } = message;
    if (typeof id !== 'string' || id === '') {
      // An answer would have to carry the request's id; without one there is nothing to answer.
      this.log(`Message without id from the HCU ignored: ${JSON.stringify(message).slice(0, 200)}`);
      return;
    }
    const body = message.body && typeof message.body === 'object' ? message.body : {};
    switch (type) {
      case 'PLUGIN_STATE_REQUEST':
        this.sendPluginState(true, id);
        return;
      case 'CONFIG_TEMPLATE_REQUEST':
        this.send('CONFIG_TEMPLATE_RESPONSE', this.configTemplate(body.languageCode), id);
        return;
      case 'CONFIG_UPDATE_REQUEST':
        await this.configUpdate(id, body);
        return;
      case 'DISCOVER_REQUEST':
        await this.discover(id);
        return;
      case 'INCLUSION_EVENT':
        this.include(id, body.deviceIds);
        return;
      case 'EXCLUSION_EVENT':
        this.exclude(body.deviceIds);
        return;
      case 'STATUS_REQUEST': {
        const ids = Array.isArray(body.deviceIds) && body.deviceIds.length > 0 ? body.deviceIds : [...this.included];
        this.sendStatusResponse(id, ids);
        return;
      }
      case 'CONTROL_REQUEST':
        await this.control(id, body);
        return;
      case 'USER_MESSAGE_ACK_EVENT':
        await this.onUserMessageAck(body);
        return;
      case 'ERROR_RESPONSE':
        this.log(`The HCU reports an error: ${JSON.stringify(body.error || body).slice(0, 300)}`);
        return;
      case 'CREATE_USER_MESSAGE_RESPONSE':
      case 'DELETE_USER_MESSAGE_RESPONSE':
        if (body.success === false) this.log(`${type}: ${JSON.stringify(body.error || {}).slice(0, 200)}`);
        return;
      default:
        // HMIP_SYSTEM_EVENT, SYSTEM_INFO_RESPONSE and the like: not used
        return;
    }
  }

  // ---------------------------------------------------------------- configuration

  configTemplate(languageCode) {
    const t = textsFor(languageCode);
    const options = this.options();
    const bool = (friendlyName, description, value, standard, order, groupId) => {
      const p = { dataType: 'BOOLEAN', friendlyName, description, currentValue: String(value), defaultValue: String(standard), order };
      if (groupId) p.groupId = groupId;
      return p;
    };
    const switches = {};
    let order = 10;
    for (const id of Object.keys(devices.MODES)) {
      switches[`mode_${id}`] = bool(t.modeSwitch(t.modes[id]), t.modeSwitchInfo(t.appModes[id]), options.modes.includes(id), devices.DEFAULT_MODES.includes(id), order++, 'switches');
    }
    switches.fan = bool(t.fanSwitch, t.fanSwitchInfo, options.fan, true, order++, 'switches');
    return {
      groups: {
        account: { friendlyName: t.groupAccount, description: t.groupAccountInfo, order: 1 },
        switches: { friendlyName: t.groupSwitches, description: t.groupSwitchesInfo, order: 2 },
        local: { friendlyName: t.groupLocal, description: t.groupLocalInfo, order: 3 },
      },
      properties: {
        email: {
          dataType: 'STRING',
          friendlyName: t.email,
          description: t.emailInfo,
          currentValue: this.config.email,
          // not required and without a pattern: with an MQTT broker (below) the field stays empty; checked on saving
          required: false,
          maximumLength: 254,
          groupId: 'account',
          order: 1,
        },
        password: {
          dataType: 'PASSWORD',
          friendlyName: t.password,
          description: t.passwordInfo,
          required: false,
          maximumLength: 128,
          groupId: 'account',
          order: 2,
        },
        language: {
          dataType: 'ENUM',
          friendlyName: t.language,
          description: t.languageInfo,
          values: Object.values(LANGUAGES),
          currentValue: LANGUAGES[this.config.language] || LANGUAGES.de,
          defaultValue: LANGUAGES.de,
          groupId: 'account',
          order: 3,
        },
        status: {
          dataType: 'READONLY',
          friendlyName: t.status,
          currentValue: this.statusText(t),
          groupId: 'account',
          order: 4,
        },
        ...switches,
        filterMessage: bool(t.filterOption, t.filterOptionInfo, this.config.filterMessage, true, 40),
        broker: {
          dataType: 'STRING',
          friendlyName: t.broker,
          description: t.brokerInfo,
          currentValue: this.config.broker || '',
          required: false,
          maximumLength: 254,
          groupId: 'local',
          order: 60,
        },
        mqttUser: {
          dataType: 'STRING',
          friendlyName: t.mqttUser,
          description: t.mqttUserInfo,
          currentValue: this.config.mqttUser || '',
          required: false,
          maximumLength: 128,
          groupId: 'local',
          order: 61,
        },
        mqttPassword: {
          dataType: 'PASSWORD',
          friendlyName: t.mqttPassword,
          description: t.passwordInfo,
          required: false,
          maximumLength: 128,
          groupId: 'local',
          order: 62,
        },
        help: {
          dataType: 'WEBLINK',
          friendlyName: t.help,
          currentValue: HELP_URL,
          defaultValue: t.helpInfo,
          order: 50,
        },
      },
    };
  }

  /** After the choices of HCUweb changed: new switches are offered, notes that were switched off are taken back. */
  optionsChanged(before, rediscover) {
    if (!this.config.filterMessage) for (const serial of [...this.filterAsked]) this.endFilterNote(serial);
    if (rediscover && JSON.stringify(before) !== JSON.stringify(this.options())) {
      this.log('Choice of switches changed - offering the devices to the Homematic IP system again');
      this.sendPluginState(true);
    }
  }

  async configUpdate(id, body) {
    const t = textsFor(body.languageCode);
    const props = body.properties && typeof body.properties === 'object' ? body.properties : {};
    const next = { ...this.config };
    if (typeof props.email === 'string') next.email = props.email.trim();
    if (typeof props.password === 'string' && props.password !== '') next.password = props.password;
    if (typeof props.broker === 'string') next.broker = props.broker.trim();
    if (typeof props.mqttUser === 'string') next.mqttUser = props.mqttUser.trim();
    if (typeof props.mqttPassword === 'string' && props.mqttPassword !== '') next.mqttPassword = props.mqttPassword;
    if (next.mqttUser === '') next.mqttPassword = '';
    if (typeof props.language === 'string') {
      const code = Object.keys(LANGUAGES).find((k) => LANGUAGES[k] === props.language || k === props.language);
      if (code) next.language = code;
    }
    const before = this.options();
    const modes = new Set(before.modes);
    let modesGiven = false;
    for (const mode of Object.keys(devices.MODES)) {
      const chosen = asBool(props[`mode_${mode}`]);
      if (chosen === undefined) continue;
      modesGiven = true;
      if (chosen) modes.add(mode);
      else modes.delete(mode);
    }
    if (modesGiven) next.modes = Object.keys(devices.MODES).filter((mode) => modes.has(mode));
    if (asBool(props.fan) !== undefined) next.fan = asBool(props.fan);
    if (asBool(props.filterMessage) !== undefined) next.filterMessage = asBool(props.filterMessage);
    const reply = (status, message) => this.send('CONFIG_UPDATE_RESPONSE', message ? { status, message } : { status }, id);

    const mqtt = this.mqttOptions(next);
    if (mqtt) {
      if (!parseBroker(mqtt.broker)) return reply('FAILED', t.badBroker);
    } else {
      if (next.email === '' || next.password === '') return reply('FAILED', t.missing);
      if (!new RegExp(EMAIL_PATTERN).test(next.email)) return reply('FAILED', t.badEmail);
    }

    const loginChanged = mqtt
      ? next.broker !== this.config.broker || next.mqttUser !== this.config.mqttUser || next.mqttPassword !== this.config.mqttPassword
      : next.email !== this.config.email || next.password !== this.config.password || this.viaMqtt;
    if (!loginChanged && this.account && this.account.signedIn) {
      // The login is the same: only the choices changed, or the form was saved unchanged.
      this.config = next;
      this.store.saveConfig(next);
      reply('APPLIED', (mqtt ? t.appliedMqtt : t.applied)(this.account.list.length));
      this.optionsChanged(before, true);
      return;
    }

    reply('PENDING', mqtt ? t.checkingMqtt : t.checking);
    const cloud = mqtt
      ? new AmbientikaMqtt({ ...mqtt, timeoutS: PLUGIN_TIMING.loginCheckS })
      : new AmbientikaCloud({ username: next.email, password: next.password, host: this.ambientikaHost, timeoutS: PLUGIN_TIMING.loginCheckS });
    const who = mqtt ? `the MQTT broker ${cloud.host}` : next.email;
    let count = null;
    let offline = false;
    try {
      await cloud.signIn();
      count = (await cloud.units()).length;
    } catch (e) {
      if (e instanceof CloudError && e.kind === 'auth') {
        this.log(mqtt ? `${who} did not accept user name and password - not saved` : `Login for ${next.email} refused by the Ambientika cloud - not saved`);
        return reply('FAILED', mqtt ? t.stateRejectedMqtt : t.rejected);
      }
      offline = true;
      this.log(`Login for ${who} could not be checked (${messageOf(e)}) - saved, the plugin keeps trying`);
    } finally {
      cloud.close();
    }
    this.config = next;
    this.store.saveConfig(next);
    this.log(mqtt ? `Saved: the units are read from ${who}, without the Ambientika cloud login` : `Ambientika login saved for ${next.email}`);
    if (mqtt) reply('APPLIED', offline ? t.appliedOfflineMqtt : t.appliedMqtt(count));
    else reply('APPLIED', offline ? t.appliedOffline : t.applied(count));
    if (this.loginMessageShown) {
      this.send('DELETE_USER_MESSAGE_REQUEST', { userMessageId: LOGIN_MESSAGE_ID });
      this.loginMessageShown = false;
    }
    this.optionsChanged(before, false);
    this.startAccount();
    this.sendPluginState(true);
  }

  // ---------------------------------------------------------------- discovery and inclusion

  async waitForUnits() {
    const end = Date.now() + PLUGIN_TIMING.discoverWaitS * 1000;
    while (Date.now() < end && this.account && !this.account.signedIn && !this.account.rejected) {
      await new Promise((r) => setTimeout(r, 100));
    }
    // The first reading of the units, so that the devices come with their values.
    while (Date.now() < end && this.account && this.account.signedIn && this.account.list.some((u) => !this.views.has(u.serial) && this.reachable.get(u.serial) !== false)) {
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  async discover(id) {
    if (!this.configured) {
      this.send('DISCOVER_RESPONSE', { success: false, error: { code: 'CONFIG_REQUIRED', message: textsFor('en').stateNoConfig } }, id);
      return;
    }
    await this.waitForUnits();
    const a = this.account;
    if (!a || !a.signedIn) {
      const rejected = a && a.rejected;
      this.send('DISCOVER_RESPONSE', {
        success: false,
        error: { code: rejected ? 'LOGIN_REFUSED' : 'CLOUD_UNAVAILABLE', message: textsFor('en')[`${rejected ? 'stateRejected' : 'stateOffline'}${this.viaMqtt ? 'Mqtt' : ''}`] },
      }, id);
      return;
    }
    const list = [];
    for (const unit of a.list) {
      const view = this.views.get(unit.serial) || null;
      const role = view && view.role ? view.role : unit.role;
      for (const kind of devices.kindsOf(unit, role, this.options())) list.push(this.deviceFor(devices.deviceId(unit.serial, kind)));
    }
    this.log(`Discovery: ${list.length} device(s) from ${a.list.length} unit(s)`);
    this.send('DISCOVER_RESPONSE', { success: true, devices: list }, id);
  }

  include(id, deviceIds) {
    const ids = Array.isArray(deviceIds) ? deviceIds.filter((d) => devices.parseDeviceId(d)) : [];
    this.included = new Set(ids);
    this.store.saveIncluded(this.included);
    this.log(`Included in the Homematic IP system: ${ids.length} device(s)`);
    this.sendStatusResponse(id, [...this.included]);
  }

  exclude(deviceIds) {
    if (!Array.isArray(deviceIds)) return;
    for (const d of deviceIds) {
      this.included.delete(d);
      this.sent.delete(d);
      clearTimeout(this.offTimers.get(d));
      this.offTimers.delete(d);
    }
    this.store.saveIncluded(this.included);
    this.log(`Excluded from the Homematic IP system: ${deviceIds.length} device(s), ${this.included.size} left`);
  }

  // ---------------------------------------------------------------- control

  /** Ends the on times that run for the devices of one unit: the last command counts. */
  cancelTimersOf(serial) {
    for (const [id, timer] of this.offTimers) {
      const p = devices.parseDeviceId(id);
      if (!p || p[0] !== serial) continue;
      clearTimeout(timer);
      this.offTimers.delete(id);
    }
  }

  /**
   * The state of one device once more, whatever was sent before. After a control
   * request the HCU gets what the unit really does - also when nothing had to be
   * sent to the unit, or when a switch cannot be off (the last mode there is).
   */
  resend(deviceId) {
    const p = devices.parseDeviceId(deviceId);
    if (!p) return;
    this.sent.delete(deviceId);
    this.push(p[0]);
  }

  async control(id, body) {
    const deviceId = typeof body.deviceId === 'string' ? body.deviceId : '';
    const fail = (code, message) => this.send('CONTROL_RESPONSE', { deviceId, success: false, error: { code, message } }, id);
    const p = devices.parseDeviceId(deviceId);
    if (!p || p[1] === devices.KIND_CLIMATE) return fail('NOT_SUPPORTED', 'This device cannot be switched');
    const [serial, kind] = p;
    const features = Array.isArray(body.features) ? body.features : [];
    const sw = features.find((f) => f && f.type === 'switchState');
    const ot = features.find((f) => f && f.type === 'onTime');
    let on;
    if (sw && typeof sw.on === 'boolean') on = sw.on;
    else if (sw && (sw.on === 'true' || sw.on === 'false')) on = sw.on === 'true';
    else if (ot) on = true;
    if (on === undefined) return fail('INVALID_REQUEST', 'No switch state in the request');
    const onTime = ot && typeof ot.onTime === 'number' && Number.isFinite(ot.onTime) && ot.onTime > 0 ? ot.onTime : null;

    const a = this.account;
    if (!a || !a.signedIn) return fail(a && a.rejected ? 'LOGIN_REFUSED' : 'CLOUD_UNAVAILABLE', this.viaMqtt ? 'The MQTT broker is not available' : 'The Ambientika cloud is not available');
    if (this.removed.has(serial) || !this.units.has(serial)) return fail('UNKNOWN_DEVICE', 'The unit is not in the Ambientika account');
    const view = this.views.get(serial) || null;
    const role = (view && view.role) || this.units.get(serial).role;
    if (devices.isSlaveRole(role)) return fail('SLAVE', 'This unit runs with the Master of its zone; please switch the Master');
    // Switching a mode or a fan step off depends on what the unit does now.
    if (!on && !view && kind !== devices.KIND_VENTILATION) return fail('UNREACHABLE', 'The unit has not answered yet');

    this.cancelTimersOf(serial);
    const what = `${serial} ${kind} ${on ? 'on' : 'off'}`;
    const wanted = devices.commandFor(kind, on, view, this.memory.get(serial));
    if (wanted) {
      try {
        await a.command(serial, wanted);
      } catch (e) {
        const cause = e instanceof CloudError ? e.kind : 'error';
        this.log(`${what} failed: ${messageOf(e)}`);
        return fail(cause === 'auth' ? 'LOGIN_REFUSED' : cause === 'timeout' || cause === 'network' ? 'CLOUD_UNAVAILABLE' : 'COMMAND_FAILED', messageOf(e));
      }
    }
    this.log(`${what} from the Homematic IP system${onTime ? ` for ${onTime} s` : ''}${wanted ? '' : ' - nothing to send, the unit is there already'}`);
    this.send('CONTROL_RESPONSE', { deviceId, success: true }, id);
    this.resend(deviceId);
    if (on && onTime) {
      const timer = setTimeout(() => {
        if (this.offTimers.get(deviceId) !== timer) return;
        this.offTimers.delete(deviceId);
        this.timedOff(deviceId, onTime);
      }, onTime * 1000);
      this.offTimers.set(deviceId, timer);
    }
  }

  /** The end of an on time: the switch goes off, unless the unit was set otherwise meanwhile. */
  timedOff(deviceId, onTime) {
    const p = devices.parseDeviceId(deviceId);
    if (!p || !this.account || !this.account.signedIn) return;
    const [serial, kind] = p;
    const wanted = devices.commandFor(kind, false, this.views.get(serial) || null, this.memory.get(serial));
    if (!wanted) return;
    this.account
      .command(serial, wanted)
      .then(() => this.log(`${serial} ${kind} off after ${onTime} s`))
      .catch((e) => this.log(`${serial} ${kind} off after ${onTime} s failed: ${messageOf(e)}`));
  }
}

module.exports = { AmbientikaHcuPlugin, PLUGIN_TIMING, HELP_URL, LOGIN_MESSAGE_ID, FILTER_MESSAGE_PREFIX };
