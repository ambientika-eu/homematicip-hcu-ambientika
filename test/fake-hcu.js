'use strict';

/**
 * Stand-in for the Connect API WebSocket of the Homematic IP Home Control Unit.
 *
 * Built after the Connect API documentation 1.0.1 (eQ-3, 2025-07-03). It plays the
 * HCU's part of the flows in chapter 3 and checks every message of the plugin
 * against chapter 6 (envelope, message bodies, device schema, device types with
 * their required and optional features, value ranges of the features, message
 * identifiers of responses). Everything that does not fit is collected in
 * `violations`; the tests expect that list to stay empty.
 */

const crypto = require('crypto');
const https = require('https');
const { WebSocketServer } = require('ws');

// ---------------------------------------------------------------- schema of the documentation

const DEVICE_TYPES = {
  BATTERY: { required: ['batteryState'], optional: ['maintenance', 'currentPower', 'energyCounter'] },
  CLIMATE_SENSOR: { required: [], optional: ['storm', 'sunshineDuration', 'humidity', 'actualTemperature', 'illumination', 'windSpeed', 'sunshine', 'maintenance', 'windDirection', 'co2', 'raining', 'rainCount'] },
  CONTACT_SENSOR: { required: ['contactSensorState'], optional: ['maintenance'] },
  ENERGY_METER: { required: ['currentPower'], optional: ['maintenance', 'energyCounter'] },
  EV_CHARGER: { required: ['currentPower'], optional: ['maintenance', 'energyCounter'] },
  GRID_CONNECTION_POINT: { required: ['currentPower'], optional: ['maintenance', 'energyCounter'] },
  HEAT_PUMP: { required: ['climateOperationMode'], optional: ['coolingTemperatureOffset', 'presenceMode', 'hotWaterBoost', 'heatingTemperatureOffset', 'maintenance', 'supplyTemperature'] },
  HVAC: { required: ['currentPower'], optional: ['maintenance', 'energyCounter'] },
  INVERTER: { required: ['currentPower'], optional: ['maintenance', 'energyCounter'] },
  LIGHT: { required: ['switchState'], optional: ['colorTemperature', 'color', 'onTime', 'dimming', 'maintenance'] },
  OCCUPANCY_SENSOR: { required: ['presenceDetected'], optional: ['maintenance'] },
  PARTICULATE_MATTER_SENSOR: { required: [], optional: ['particulateMassConcentrationOne', 'actualTemperature', 'particulateMassTwoPointFive', 'humidity', 'particulateTypicalSize', 'maintenance', 'particulateMassTen'] },
  SMOKE_ALARM: { required: ['smokeAlarm'], optional: ['maintenance'] },
  SWITCH: { required: ['switchState'], optional: ['onTime', 'maintenance'] },
  SWITCH_INPUT: { required: [], optional: ['maintenance'] },
  THERMOSTAT: { required: ['setPointTemperature'], optional: ['humidity', 'actualTemperature', 'maintenance', 'co2'] },
  VEHICLE: { required: ['batteryState'], optional: ['maintenance', 'vehicleRange'] },
  WATER_SENSOR: { required: ['waterlevelDetected'], optional: ['moistureDetected', 'maintenance'] },
  WINDOW_COVERING: { required: ['shutterLevel'], optional: ['slatsLevel', 'shutterDirection', 'maintenance'] },
};

/** Fields of the features the plugin uses, with their checks (chapter 6.7). */
const FEATURES = {
  actualTemperature: { actualTemperature: (v) => typeof v === 'number' && v >= -50 && v <= 60 },
  humidity: { humidity: (v) => Number.isInteger(v) && v >= 0 && v <= 100 },
  switchState: { on: (v) => typeof v === 'boolean' },
  onTime: { onTime: (v) => typeof v === 'number' && v >= 0 },
  maintenance: { lowBat: (v) => typeof v === 'boolean', sabotage: (v) => typeof v === 'boolean', unreach: (v) => typeof v === 'boolean' },
};

const PROPERTY_TYPES = ['BOOLEAN', 'ENUM', 'INTEGER', 'NUMBER', 'PASSWORD', 'QRCODE', 'READONLY', 'STRING', 'TYPEAHEAD', 'WEBLINK'];
const FROM_PLUGIN = [
  'CONFIG_TEMPLATE_RESPONSE', 'CONFIG_UPDATE_RESPONSE', 'CONTROL_RESPONSE', 'CREATE_USER_MESSAGE_REQUEST',
  'DELETE_USER_MESSAGE_REQUEST', 'DISCOVER_RESPONSE', 'HMIP_SYSTEM_REQUEST', 'LIST_USER_MESSAGES_REQUEST',
  'PLUGIN_STATE_RESPONSE', 'STATUS_EVENT', 'STATUS_RESPONSE', 'SYSTEM_INFO_REQUEST',
];
/** Response type -> request type whose message identifier it must carry; null: may also be sent unsolicited. */
const RESPONSE_OF = {
  CONFIG_TEMPLATE_RESPONSE: 'CONFIG_TEMPLATE_REQUEST',
  CONFIG_UPDATE_RESPONSE: 'CONFIG_UPDATE_REQUEST',
  CONTROL_RESPONSE: 'CONTROL_REQUEST',
  DISCOVER_RESPONSE: 'DISCOVER_REQUEST',
};

const isStr = (v) => typeof v === 'string' && v !== '';
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isLangMap = (v) => isObj(v) && Object.entries(v).every(([k, s]) => /^[a-z]{2}$/.test(k) && typeof s === 'string');

class FakeHcu {
  /**
   * @param {{pluginId: string, token: string, autoDiscover?: boolean, autoPong?: boolean, tls?: {key: string, cert: string}}} options
   *   tls: wss with this (self-signed) certificate, like the HCU
   */
  constructor(options) {
    this.tls = options.tls || null;
    this.pluginId = options.pluginId;
    this.token = options.token;
    this.autoDiscover = options.autoDiscover !== false;
    this.autoPong = options.autoPong !== false;
    this.violations = [];
    /** every message of the plugin, in order */
    this.received = [];
    /** id -> type of the requests sent to the plugin */
    this.requests = new Map();
    this.waiters = [];
    this.socket = null;
    this.connections = 0;
    this.refused = 0;
    /** deviceId -> device as last discovered */
    this.inbox = new Map();
    /** deviceIds included in the system */
    this.included = new Set();
    /** deviceId -> { featureType -> feature } as the HCU holds it */
    this.states = new Map();
    this.userMessages = new Map();
    /** every DELETE_USER_MESSAGE_REQUEST, and whether the message existed */
    this.deletes = [];
  }

  async start() {
    if (this.tls) {
      this.https = https.createServer({ key: this.tls.key, cert: this.tls.cert });
      await new Promise((r) => this.https.listen(0, '127.0.0.1', r));
      this.server = new WebSocketServer({ server: this.https, autoPong: this.autoPong });
    } else {
      this.server = new WebSocketServer({ port: 0, host: '127.0.0.1', autoPong: this.autoPong });
    }
    this.server.on('connection', (socket, req) => {
      if (req.headers.authtoken !== this.token || req.headers['plugin-id'] !== this.pluginId) {
        this.refused++;
        socket.close(4001, 'unauthorized');
        return;
      }
      this.connections++;
      if (this.socket) this.socket.terminate();
      this.socket = socket;
      socket.on('message', (data) => this.onMessage(data));
      socket.on('close', () => {
        if (this.socket === socket) this.socket = null;
      });
    });
    if (this.tls) {
      this.url = `wss://127.0.0.1:${this.https.address().port}`;
    } else {
      await new Promise((r) => this.server.once('listening', r));
      this.url = `ws://127.0.0.1:${this.server.address().port}`;
    }
    return this;
  }

  async stop() {
    for (const c of this.server.clients) c.terminate();
    await new Promise((r) => this.server.close(r));
    if (this.https) await new Promise((r) => this.https.close(r));
  }

  /** Ends the connection like an HCU restart. */
  drop() {
    if (this.socket) this.socket.terminate();
    this.socket = null;
  }

  violate(text, message) {
    this.violations.push(`${text} :: ${JSON.stringify(message).slice(0, 400)}`);
  }

  // ---------------------------------------------------------------- sending

  send(type, body = {}, id = crypto.randomUUID()) {
    if (!this.socket) throw new Error('plugin not connected');
    this.requests.set(id, type);
    this.socket.send(JSON.stringify({ id, pluginId: this.pluginId, type, body }));
    return id;
  }

  sendRaw(text) {
    this.socket.send(text);
  }

  /** Sends a request and waits for the plugin's message(s) with the same id. */
  async request(type, body = {}, responseType = null, ms = 5000) {
    const id = this.send(type, body);
    return this.waitFor((m) => m.id === id && (!responseType || m.type === responseType), ms, `${responseType || 'answer'} to ${type}`);
  }

  /** Waits for a message of the plugin that matches; also one that came already (from `since`). */
  waitFor(match, ms = 5000, what = 'message', since = 0) {
    const old = this.received.slice(since).find(match);
    if (old) return Promise.resolve(old);
    return new Promise((resolve, reject) => {
      const w = { match, resolve };
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((x) => x !== w);
        reject(new Error(`timed out waiting for ${what}`));
      }, ms);
      w.resolve = (m) => {
        clearTimeout(timer);
        resolve(m);
      };
      this.waiters.push(w);
    });
  }

  mark() {
    return this.received.length;
  }

  since(mark, type) {
    return this.received.slice(mark).filter((m) => !type || m.type === type);
  }

  includeAll() {
    for (const id of this.inbox.keys()) this.included.add(id);
    return this.request('INCLUSION_EVENT', { deviceIds: [...this.included] }, 'STATUS_RESPONSE');
  }

  exclude(ids) {
    for (const id of ids) {
      this.included.delete(id);
      this.states.delete(id);
    }
    this.send('EXCLUSION_EVENT', { deviceIds: ids });
  }

  /** The user answers a message in the Homematic IP app (chapter 3.5). */
  ack(userMessageId, ackType) {
    const message = this.userMessages.get(userMessageId);
    if (!message) throw new Error(`no user message ${userMessageId}`);
    const allowed = { ACKNOWLEDGEABLE_BY_OK: ['OK'], ACKNOWLEDGEABLE_BY_YES_NO: ['YES', 'NO'] }[message.behaviorType] || [];
    if (!allowed.includes(ackType)) throw new Error(`${message.behaviorType} cannot be answered with ${ackType}`);
    // Answered with OK the app dismisses the message itself; after Yes / No the plugin has to delete it.
    if (ackType === 'OK') this.userMessages.delete(userMessageId);
    this.send('USER_MESSAGE_ACK_EVENT', { ackType, userMessageId });
  }

  /** The switches of one unit that are on, as the HCU holds them: kind -> true. */
  switchesOn(serial) {
    const out = [];
    for (const [id, st] of this.states) {
      if (id.startsWith(`${serial}::`) && st.switchState && st.switchState.on === true) out.push(id.slice(serial.length + 2));
    }
    return out.sort();
  }

  /** The value of one feature field as the HCU holds it. */
  value(deviceId, featureType, field) {
    const st = this.states.get(deviceId);
    return st && st[featureType] ? st[featureType][field] : undefined;
  }

  // ---------------------------------------------------------------- receiving and checking

  onMessage(data) {
    let m;
    try {
      m = JSON.parse(data.toString('utf8'));
    } catch (e) {
      this.violate('not JSON', String(data));
      return;
    }
    this.received.push(m);
    this.check(m);
    this.play(m);
    for (const w of [...this.waiters]) {
      if (w.match(m)) {
        this.waiters = this.waiters.filter((x) => x !== w);
        w.resolve(m);
      }
    }
  }

  check(m) {
    if (!isObj(m)) return this.violate('message is not an object', m);
    for (const k of Object.keys(m)) if (!['id', 'pluginId', 'type', 'body'].includes(k)) this.violate(`unknown envelope field ${k}`, m);
    if (!isStr(m.id)) this.violate('id missing', m);
    if (m.pluginId !== this.pluginId) this.violate('wrong pluginId', m);
    if (!FROM_PLUGIN.includes(m.type)) this.violate('type not allowed from a plugin', m);
    if (!isObj(m.body)) return this.violate('body is not an object', m);
    const want = RESPONSE_OF[m.type];
    if (want && this.requests.get(m.id) !== want) this.violate(`${m.type} without the id of a ${want}`, m);
    const b = m.body;
    switch (m.type) {
      case 'PLUGIN_STATE_RESPONSE':
        if (!['READY', 'CONFIG_REQUIRED', 'ERROR'].includes(b.pluginReadinessStatus)) this.violate('bad pluginReadinessStatus', m);
        if (b.friendlyName !== undefined && !(isLangMap(b.friendlyName) && isStr(b.friendlyName.de))) this.violate('friendlyName needs de', m);
        if (this.requests.has(m.id) && this.requests.get(m.id) !== 'PLUGIN_STATE_REQUEST') this.violate('PLUGIN_STATE_RESPONSE with the id of another request', m);
        break;
      case 'CONFIG_TEMPLATE_RESPONSE':
        this.checkTemplate(m);
        break;
      case 'CONFIG_UPDATE_RESPONSE':
        if (!['APPLIED', 'FAILED', 'PENDING'].includes(b.status)) this.violate('bad status', m);
        if (b.message !== undefined && typeof b.message !== 'string') this.violate('message must be a string', m);
        break;
      case 'CONTROL_RESPONSE':
        if (!isStr(b.deviceId) || typeof b.success !== 'boolean') this.violate('deviceId/success missing', m);
        if (b.error !== undefined && !(isObj(b.error) && isStr(b.error.code))) this.violate('error needs code', m);
        break;
      case 'DISCOVER_RESPONSE':
      case 'STATUS_RESPONSE':
        if (typeof b.success !== 'boolean') this.violate('success missing', m);
        if (b.error !== undefined && !(isObj(b.error) && isStr(b.error.code))) this.violate('error needs code', m);
        if (m.type === 'STATUS_RESPONSE' && !Array.isArray(b.devices)) this.violate('devices required', m);
        if (b.devices !== undefined) {
          if (!Array.isArray(b.devices)) this.violate('devices must be a list', m);
          else {
            const ids = new Set();
            for (const d of b.devices) {
              this.checkDevice(d, m);
              if (ids.has(d.deviceId)) this.violate('deviceId twice', m);
              ids.add(d.deviceId);
            }
          }
        }
        break;
      case 'STATUS_EVENT': {
        if (!isStr(b.deviceId) || !Array.isArray(b.features)) return this.violate('deviceId/features missing', m);
        if (!this.included.has(b.deviceId)) this.violate('STATUS_EVENT for a device that is not included', m);
        const known = this.inbox.get(b.deviceId);
        this.checkFeatures(b.features, known ? known.deviceType : null, m, false);
        break;
      }
      case 'CREATE_USER_MESSAGE_REQUEST':
        if (!['ACKNOWLEDGEABLE_BY_OK', 'ACKNOWLEDGEABLE_BY_YES_NO', 'DISMISSIBLE', 'NOT_DISMISSIBLE'].includes(b.behaviorType)) this.violate('bad behaviorType', m);
        if (!['ERROR', 'INFO', 'WARN'].includes(b.messageCategory)) this.violate('bad messageCategory', m);
        if (!isLangMap(b.title) || !isLangMap(b.message) || !b.title.de || !b.message.de) this.violate('title/message must be language maps', m);
        if (typeof b.timestamp !== 'number' || !isStr(b.userMessageId)) this.violate('timestamp/userMessageId missing', m);
        break;
      case 'DELETE_USER_MESSAGE_REQUEST':
        if (!isStr(b.userMessageId)) this.violate('userMessageId missing', m);
        break;
      default:
        break;
    }
  }

  checkTemplate(m) {
    const b = m.body;
    if (!isObj(b.properties)) return this.violate('properties missing', m);
    const groups = isObj(b.groups) ? b.groups : {};
    for (const [gid, g] of Object.entries(groups)) if (!isStr(g.friendlyName)) this.violate(`group ${gid} without friendlyName`, m);
    for (const [pid, p] of Object.entries(b.properties)) {
      if (!PROPERTY_TYPES.includes(p.dataType)) this.violate(`property ${pid}: bad dataType`, m);
      if (!isStr(p.friendlyName)) this.violate(`property ${pid}: friendlyName missing`, m);
      if (p.groupId !== undefined && !groups[p.groupId]) this.violate(`property ${pid}: unknown group`, m);
      if (p.required !== undefined && typeof p.required !== 'boolean') this.violate(`property ${pid}: required must be boolean`, m);
      for (const k of ['currentValue', 'defaultValue', 'description', 'pattern']) {
        if (p[k] !== undefined && typeof p[k] !== 'string') this.violate(`property ${pid}: ${k} must be a string`, m);
      }
      for (const k of ['maximum', 'minimum', 'maximumLength', 'minimumLength', 'order']) {
        if (p[k] !== undefined && !Number.isInteger(p[k])) this.violate(`property ${pid}: ${k} must be an integer`, m);
      }
      if (p.dataType === 'BOOLEAN' && [p.currentValue, p.defaultValue].some((v) => v !== undefined && v !== 'true' && v !== 'false')) this.violate(`property ${pid}: BOOLEAN values are the texts true / false`, m);
      if (p.dataType === 'ENUM' && (!Array.isArray(p.values) || (p.currentValue !== undefined && !p.values.includes(p.currentValue)))) this.violate(`property ${pid}: ENUM values`, m);
      if (p.dataType === 'PASSWORD' && p.currentValue) this.violate(`property ${pid}: a password must not be sent back`, m);
      if (p.pattern !== undefined) {
        try {
          new RegExp(p.pattern); // eslint-disable-line no-new
        } catch (e) {
          this.violate(`property ${pid}: pattern is no ECMAScript regex`, m);
        }
      }
    }
  }

  checkDevice(d, m) {
    if (!isObj(d)) return this.violate('device is not an object', m);
    for (const k of Object.keys(d)) if (!['deviceId', 'deviceType', 'features', 'firmwareVersion', 'friendlyName', 'modelType'].includes(k)) this.violate(`device: unknown field ${k}`, m);
    if (!isStr(d.deviceId)) this.violate('device: deviceId missing', m);
    if (!DEVICE_TYPES[d.deviceType]) return this.violate('device: unknown deviceType', m);
    for (const k of ['firmwareVersion', 'friendlyName', 'modelType']) if (d[k] !== undefined && typeof d[k] !== 'string') this.violate(`device: ${k} must be a string`, m);
    if (d.features !== undefined) this.checkFeatures(d.features, d.deviceType, m, true);
  }

  checkFeatures(features, deviceType, m, full) {
    if (!Array.isArray(features)) return this.violate('features must be a list', m);
    const types = new Set();
    for (const f of features) {
      if (!isObj(f) || !isStr(f.type)) {
        this.violate('feature without type', m);
        continue;
      }
      if (types.has(f.type)) this.violate(`feature ${f.type} twice`, m);
      types.add(f.type);
      const spec = FEATURES[f.type];
      if (!spec) {
        this.violate(`feature ${f.type} not checked by this stand-in`, m);
        continue;
      }
      for (const [k, v] of Object.entries(f)) {
        if (k === 'type') continue;
        if (!spec[k]) this.violate(`feature ${f.type}: unknown field ${k}`, m);
        else if (!spec[k](v)) this.violate(`feature ${f.type}: bad value ${k}=${JSON.stringify(v)}`, m);
      }
      if (deviceType) {
        const dt = DEVICE_TYPES[deviceType];
        if (!dt.required.includes(f.type) && !dt.optional.includes(f.type)) this.violate(`feature ${f.type} not allowed for ${deviceType}`, m);
      }
    }
    if (full && deviceType) for (const r of DEVICE_TYPES[deviceType].required) if (!types.has(r)) this.violate(`${deviceType} without required feature ${r}`, m);
  }

  // ---------------------------------------------------------------- the HCU's part of the flows

  applyFeatures(deviceId, features) {
    if (!this.included.has(deviceId)) return;
    const st = this.states.get(deviceId) || {};
    for (const f of features || []) if (isObj(f) && f.type) st[f.type] = { ...(st[f.type] || {}), ...f };
    this.states.set(deviceId, st);
  }

  play(m) {
    const b = isObj(m.body) ? m.body : {};
    switch (m.type) {
      case 'PLUGIN_STATE_RESPONSE':
        // Chapter 3.2: a plugin that reports READY is asked for its devices.
        if (b.pluginReadinessStatus === 'READY' && this.autoDiscover && !this.requests.has(m.id)) {
          setImmediate(() => {
            if (this.socket) this.send('DISCOVER_REQUEST', {});
          });
        }
        break;
      case 'DISCOVER_RESPONSE':
        if (b.success && Array.isArray(b.devices)) for (const d of b.devices) this.inbox.set(d.deviceId, d);
        break;
      case 'STATUS_RESPONSE':
        if (Array.isArray(b.devices)) for (const d of b.devices) this.applyFeatures(d.deviceId, d.features);
        break;
      case 'STATUS_EVENT':
        this.applyFeatures(b.deviceId, b.features);
        break;
      case 'CREATE_USER_MESSAGE_REQUEST':
        this.userMessages.set(b.userMessageId, b);
        this.send('CREATE_USER_MESSAGE_RESPONSE', { success: true, userMessageId: b.userMessageId }, m.id);
        break;
      case 'DELETE_USER_MESSAGE_REQUEST': {
        const existed = this.userMessages.delete(b.userMessageId);
        this.deletes.push({ userMessageId: b.userMessageId, existed });
        this.send('DELETE_USER_MESSAGE_RESPONSE', { success: true, userMessageId: b.userMessageId }, m.id);
        break;
      }
      default:
        break;
    }
  }
}

module.exports = { FakeHcu, DEVICE_TYPES, FEATURES };
