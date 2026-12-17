'use strict';

/**
 * The whole chain: stand-in of the Ambientika cloud (real HTTP) <- plugin -> stand-in of
 * the HCU Connect API (real WebSocket). Every message of the plugin is checked against
 * the Connect API documentation by the HCU stand-in (test/fake-hcu.js).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { sleep, until, tmpDir, TIMING, PLUGIN_TIMING } = require('./setup');
const { startFakeCloud } = require('./fake-cloud');
const { FakeHcu } = require('./fake-hcu');
const { FakeBroker } = require('./fake-broker');
const { AmbientikaHcuPlugin, LOGIN_MESSAGE_ID, FILTER_MESSAGE_PREFIX } = require('../src/plugin');

const PLUGIN_ID = 'eu.ambientika.hcu';
const TOKEN = 'B23FB0DC7FDAA140CDF679D5F78F047C16CEF349691A3E9B425DE16E291E51DF';
const FLUR = 'A0B1C2D3E402'; // Master zone 0
const WOHN = 'A0B1C2D3E401'; // Slave zone 0
const ELTERN = 'A0B1C2D3E404'; // Master zone 1
/** Devices with the switches chosen by default: per Master ventilation, 4 modes, 3 fan steps, climate; per Slave climate. */
const PER_MASTER = 9;
const ALL = 2 * PER_MASTER + 3;
const DEFAULT_ON = ['mode-smart', 'ventilation'];

const control = (hcu, deviceId, features) => hcu.request('CONTROL_REQUEST', { deviceId, features }, 'CONTROL_RESPONSE');
const switchTo = (hcu, deviceId, on) => control(hcu, deviceId, [{ type: 'switchState', on }]);

async function harness(t, { configured = true, hcu: hcuOptions = {}, dataDir, config = {}, before } = {}) {
  const cloud = await startFakeCloud();
  const hcu = await new FakeHcu({ pluginId: PLUGIN_ID, token: TOKEN, ...hcuOptions }).start();
  const dir = dataDir || tmpDir();
  if (configured) fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ email: cloud.USER, password: cloud.PASSWORD, language: 'de', ...config }));
  if (before) await before(cloud, dir, hcu);
  const logs = [];
  const make = () => new AmbientikaHcuPlugin({ pluginId: PLUGIN_ID, url: hcu.url, token: TOKEN, dataDir: dir, ambientikaHost: cloud.url, log: (...a) => logs.push(a.join(' ')) });
  const h = { cloud, hcu, dir, logs, plugin: make(), make };
  t.after(async () => {
    h.plugin.stop();
    await hcu.stop();
    await cloud.stop();
    assert.deepEqual(hcu.violations, [], 'every message follows the Connect API documentation');
  });
  h.plugin.start();
  return h;
}

/** Started, signed in, discovered and everything included. */
async function ready(t, options) {
  const h = await harness(t, options);
  await h.hcu.waitFor((m) => m.type === 'DISCOVER_RESPONSE' && m.body.success, 6000, 'discovery');
  await h.hcu.includeAll();
  return h;
}

const changeModes = (cloud) => cloud.log.filter((e) => e.kind === 'change-mode');

test('not set up: CONFIG_REQUIRED, discovery refused, login form in three languages', async (t) => {
  const { hcu } = await harness(t, { configured: false });
  const st = await hcu.waitFor((m) => m.type === 'PLUGIN_STATE_RESPONSE');
  assert.equal(st.body.pluginReadinessStatus, 'CONFIG_REQUIRED');
  const asked = await hcu.request('PLUGIN_STATE_REQUEST', {}, 'PLUGIN_STATE_RESPONSE');
  assert.equal(asked.body.pluginReadinessStatus, 'CONFIG_REQUIRED');
  const disc = await hcu.request('DISCOVER_REQUEST', {}, 'DISCOVER_RESPONSE');
  assert.equal(disc.body.success, false);
  assert.equal(disc.body.error.code, 'CONFIG_REQUIRED');
  for (const [lang, word] of [['de', 'E-Mail-Adresse'], ['en', 'E-mail address'], ['it', 'Indirizzo e-mail'], ['fr', 'E-mail address']]) {
    const tpl = await hcu.request('CONFIG_TEMPLATE_REQUEST', { languageCode: lang }, 'CONFIG_TEMPLATE_RESPONSE');
    assert.equal(tpl.body.properties.email.friendlyName, word);
    assert.equal(tpl.body.properties.password.dataType, 'PASSWORD');
    // not marked as required: with an MQTT broker (group "without the cloud") e-mail address and password stay empty
    assert.equal(tpl.body.properties.password.required, false);
    assert.equal(tpl.body.properties.email.required, false);
    assert.equal(tpl.body.properties.broker.groupId, 'local');
    assert.equal(tpl.body.properties.mqttPassword.dataType, 'PASSWORD');
    assert.equal(tpl.body.properties.language.currentValue, 'Deutsch');
    assert.match(tpl.body.properties.status.currentValue, lang === 'de' ? /Noch nicht eingerichtet/ : lang === 'it' ? /Non ancora/ : /Not set up/);
  }
});

test('login in HCUweb: wrong password FAILED and not saved, right password APPLIED, saved, READY, devices offered', async (t) => {
  const { hcu, cloud, dir } = await harness(t, { configured: false });
  await hcu.waitFor((m) => m.type === 'PLUGIN_STATE_RESPONSE');

  const mark = hcu.mark();
  hcu.send('CONFIG_UPDATE_REQUEST', { languageCode: 'de', properties: { email: cloud.USER, password: 'falsch' } });
  await hcu.waitFor((m) => m.type === 'CONFIG_UPDATE_RESPONSE' && m.body.status === 'FAILED', 5000, 'FAILED', mark);
  const answers = hcu.since(mark, 'CONFIG_UPDATE_RESPONSE').map((m) => m.body.status);
  assert.deepEqual(answers, ['PENDING', 'FAILED']);
  assert.match(hcu.since(mark, 'CONFIG_UPDATE_RESPONSE')[1].body.message, /nicht angenommen/);
  assert.equal(fs.existsSync(path.join(dir, 'config.json')), false);

  const bad = await hcu.request('CONFIG_UPDATE_REQUEST', { languageCode: 'en', properties: { email: 'kein-at-zeichen', password: 'x' } }, 'CONFIG_UPDATE_RESPONSE');
  assert.equal(bad.body.status, 'FAILED');
  assert.match(bad.body.message, /not valid/);

  const m2 = hcu.mark();
  hcu.send('CONFIG_UPDATE_REQUEST', { languageCode: 'de', properties: { email: `  ${cloud.USER} `, password: cloud.PASSWORD, language: 'English' } });
  const applied = await hcu.waitFor((m) => m.type === 'CONFIG_UPDATE_RESPONSE' && m.body.status !== 'PENDING', 5000, 'APPLIED', m2);
  assert.equal(applied.body.status, 'APPLIED');
  assert.match(applied.body.message, /5 Ambientika-Geräte gefunden/);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'));
  assert.deepEqual(saved, { email: cloud.USER, password: cloud.PASSWORD, language: 'en', modes: null, fan: true, filterMessage: true, broker: '', mqttUser: '', mqttPassword: '' });
  assert.equal(fs.statSync(path.join(dir, 'config.json')).mode & 0o777, 0o600);

  await hcu.waitFor((m) => m.type === 'PLUGIN_STATE_RESPONSE' && m.body.pluginReadinessStatus === 'READY', 5000, 'READY', m2);
  const disc = await hcu.waitFor((m) => m.type === 'DISCOVER_RESPONSE' && m.body.success, 6000, 'discovery', m2);
  const names = disc.body.devices.map((x) => x.friendlyName).sort();
  assert.ok(names.includes('Flur ventilation') && names.includes('Flur room climate'), names.join(', '));

  // the form shows the login, never the password
  const tpl = await hcu.request('CONFIG_TEMPLATE_REQUEST', { languageCode: 'de' }, 'CONFIG_TEMPLATE_RESPONSE');
  assert.equal(tpl.body.properties.email.currentValue, cloud.USER);
  assert.equal(tpl.body.properties.password.currentValue, undefined);
  assert.equal(tpl.body.properties.password.required, false);
  assert.equal(tpl.body.properties.language.currentValue, 'English');
  assert.match(tpl.body.properties.status.currentValue, /Angemeldet, 5 Ambientika-Geräte/);

  // saved again without a password: the stored one stays
  const keep = await hcu.request('CONFIG_UPDATE_REQUEST', { properties: { email: cloud.USER, password: '', language: 'Italiano' } }, 'CONFIG_UPDATE_RESPONSE');
  assert.equal(keep.body.status, 'APPLIED');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8')).password, cloud.PASSWORD);
});

test('without the cloud: the units of an MQTT broker - set up in HCUweb, devices, a command, back to the cloud', async (t) => {
  const broker = new FakeBroker();
  await broker.listen();
  t.after(() => broker.close());
  const unit = (more = {}) => ({ operating_mode: 'Smart', fan_speed: 'Medium', humidity_level: 'Normal', light_sensor_level: 'Low', temperature: 21, humidity: 55,
    air_quality: 'Good', humidity_alarm: false, filters_status: 'Good', night_alarm: false, device_role: 'Master', last_operating_mode: 'Night', zone_index: 0, ...more });
  broker.publish('ambientika/bridge/availability', 'online');
  broker.publish(`homeassistant/button/${FLUR}_reset_filter/config`, { device: { identifiers: [FLUR], name: 'Flur' } });
  broker.publish(`homeassistant/button/${WOHN}_reset_filter/config`, { device: { identifiers: [WOHN], name: 'Wohnen' } });
  broker.publish(`ambientika/${FLUR}/state`, unit());
  broker.publish(`ambientika/${FLUR}/availability`, 'online');
  broker.publish(`ambientika/${WOHN}/state`, unit({ device_role: 'SlaveOppositeMaster', temperature: 19 }));
  broker.publish(`ambientika/${WOHN}/availability`, 'online');

  const { hcu, cloud, dir, logs } = await harness(t, { configured: false });
  await hcu.waitFor((m) => m.type === 'PLUGIN_STATE_RESPONSE');

  const bad = await hcu.request('CONFIG_UPDATE_REQUEST', { languageCode: 'de', properties: { broker: 'http://192.168.1.10' } }, 'CONFIG_UPDATE_RESPONSE');
  assert.equal(bad.body.status, 'FAILED');
  assert.match(bad.body.message, /Adresse des MQTT-Brokers ist nicht lesbar/);
  assert.equal(fs.existsSync(path.join(dir, 'config.json')), false);

  const mark = hcu.mark();
  hcu.send('CONFIG_UPDATE_REQUEST', { languageCode: 'de', properties: { email: '', password: '', broker: ` 127.0.0.1:${broker.port} `, language: 'English' } });
  const applied = await hcu.waitFor((m) => m.type === 'CONFIG_UPDATE_RESPONSE' && m.body.status !== 'PENDING', 5000, 'APPLIED', mark);
  assert.equal(applied.body.status, 'APPLIED');
  assert.match(applied.body.message, /Mit dem MQTT-Broker verbunden\. 2 Ambientika-Geräte gefunden/);
  assert.match(hcu.since(mark, 'CONFIG_UPDATE_RESPONSE')[0].body.message, /Verbindung zum MQTT-Broker wird geprüft/);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'));
  assert.deepEqual({ email: saved.email, broker: saved.broker, mqttUser: saved.mqttUser }, { email: '', broker: `127.0.0.1:${broker.port}`, mqttUser: '' });

  await hcu.waitFor((m) => m.type === 'PLUGIN_STATE_RESPONSE' && m.body.pluginReadinessStatus === 'READY', 5000, 'READY', mark);
  const disc = await hcu.waitFor((m) => m.type === 'DISCOVER_RESPONSE' && m.body.success, 6000, 'discovery', mark);
  const names = disc.body.devices.map((x) => x.friendlyName).sort();
  assert.ok(names.includes('Flur ventilation') && names.includes('Flur room climate') && names.includes('Wohnen room climate'), names.join(', '));
  assert.equal(disc.body.devices.length, PER_MASTER + 1);
  const tpl = await hcu.request('CONFIG_TEMPLATE_REQUEST', { languageCode: 'de' }, 'CONFIG_TEMPLATE_RESPONSE');
  assert.match(tpl.body.properties.status.currentValue, /Mit dem MQTT-Broker verbunden \(ohne Ambientika-Cloud\), 2 Ambientika-Geräte/);
  assert.equal(tpl.body.properties.broker.currentValue, `127.0.0.1:${broker.port}`);

  await hcu.includeAll();
  const res = await switchTo(hcu, `${FLUR}::mode-night`, true);
  assert.equal(res.body.success, true, JSON.stringify(res.body));
  await until(() => broker.received.some((m) => m.topic === `ambientika/${FLUR}/set/operating_mode` && m.payload === 'Night'), 3000, 'the command on the broker');
  broker.publish(`ambientika/${FLUR}/state`, unit({ operating_mode: 'Night' }));
  await hcu.waitFor((m) => m.type === 'STATUS_EVENT' && m.body.deviceId === `${FLUR}::mode-night` && m.body.features.some((f) => f.type === 'switchState' && f.on === true), 5000, 'Night shown');
  // nothing went to the cloud
  assert.deepEqual(cloud.log, []);
  assert.ok(logs.some((l) => /Connected to the MQTT broker, 2 units/.test(l)), logs.join('\n'));

  // back to the cloud: broker emptied, login of the app entered
  const m2 = hcu.mark();
  hcu.send('CONFIG_UPDATE_REQUEST', { languageCode: 'de', properties: { email: cloud.USER, password: cloud.PASSWORD, broker: '' } });
  const back = await hcu.waitFor((m) => m.type === 'CONFIG_UPDATE_RESPONSE' && m.body.status !== 'PENDING', 5000, 'APPLIED', m2);
  assert.match(back.body.message, /Angemeldet\. 5 Ambientika-Geräte gefunden/);
  assert.ok(cloud.log.length > 0);
});

test('discovery: switches and a climate sensor per Master, climate sensor per Slave, with values', async (t) => {
  const { hcu } = await harness(t);
  const disc = await hcu.waitFor((m) => m.type === 'DISCOVER_RESPONSE' && m.body.success, 6000, 'discovery');
  const devs = disc.body.devices;
  assert.equal(devs.length, ALL);
  assert.deepEqual(devs.filter((x) => x.deviceId.startsWith(FLUR)).map((x) => x.deviceId.split('::')[1]), ['ventilation', 'mode-smart', 'mode-night', 'mode-away_home', 'mode-timed_expulsion', 'fan-low', 'fan-medium', 'fan-high', 'climate']);
  assert.deepEqual(devs.filter((x) => x.deviceId.startsWith(WOHN)).map((x) => x.deviceId.split('::')[1]), ['climate']);
  assert.equal(devs.find((x) => x.deviceId === `${FLUR}::mode-night`).friendlyName, 'Flur Lüftung Nacht');
  assert.deepEqual(devs.find((x) => x.deviceId === `${FLUR}::mode-smart`).features[0], { type: 'switchState', on: true });
  assert.deepEqual(devs.find((x) => x.deviceId === `${FLUR}::fan-medium`).features[0], { type: 'switchState', on: false });
  const ids = devs.map((x) => x.deviceId).sort();
  assert.ok(ids.includes(`${FLUR}::ventilation`) && ids.includes(`${ELTERN}::ventilation`));
  assert.ok(!ids.includes(`${WOHN}::ventilation`) && ids.includes(`${WOHN}::climate`));
  const sw = devs.find((x) => x.deviceId === `${FLUR}::ventilation`);
  assert.equal(sw.deviceType, 'SWITCH');
  assert.equal(sw.friendlyName, 'Flur Lüftung');
  assert.deepEqual(sw.features[0], { type: 'switchState', on: true });
  const cl = devs.find((x) => x.deviceId === `${WOHN}::climate`);
  assert.equal(cl.deviceType, 'CLIMATE_SENSOR');
  assert.deepEqual(cl.features, [{ type: 'actualTemperature', actualTemperature: 21 }, { type: 'humidity', humidity: 55 }, { type: 'maintenance', unreach: false }]);
});

test('inclusion: status of every included device, kept in /data', async (t) => {
  const { hcu, dir } = await ready(t);
  assert.equal(hcu.included.size, ALL);
  assert.deepEqual(hcu.switchesOn(FLUR), DEFAULT_ON);
  assert.equal(hcu.value(`${FLUR}::ventilation`, 'switchState', 'on'), true);
  assert.equal(hcu.value(`${ELTERN}::climate`, 'humidity', 'humidity'), 55);
  const stored = JSON.parse(fs.readFileSync(path.join(dir, 'included.json'), 'utf8'));
  assert.equal(stored.length, ALL);
  const asked = await hcu.request('STATUS_REQUEST', { deviceIds: [`${FLUR}::climate`] }, 'STATUS_RESPONSE');
  assert.deepEqual(asked.body.devices.map((x) => x.deviceId), [`${FLUR}::climate`]);
  const all = await hcu.request('STATUS_REQUEST', {}, 'STATUS_RESPONSE');
  assert.equal(all.body.devices.length, ALL);
});

test('switching in the Homematic IP app: off sends Off, on brings back the last mode', async (t) => {
  const { hcu, cloud, plugin } = await ready(t);
  cloud.set(FLUR, { operatingMode: 'Night', lastOperatingMode: 'Smart' });
  await until(() => plugin.views.get(FLUR) && plugin.views.get(FLUR).operatingMode === 'Night', 3000, 'Night read');
  assert.equal(hcu.value(`${FLUR}::ventilation`, 'switchState', 'on'), true);
  cloud.clear();

  const off = await hcu.request('CONTROL_REQUEST', { deviceId: `${FLUR}::ventilation`, features: [{ type: 'switchState', on: false }] }, 'CONTROL_RESPONSE');
  assert.deepEqual(off.body, { deviceId: `${FLUR}::ventilation`, success: true });
  assert.equal(changeModes(cloud).length, 1);
  assert.equal(changeModes(cloud)[0].body.operatingMode, '11'); // Off
  assert.equal(cloud.unit(FLUR).status.operatingMode, 'Off');
  await until(() => hcu.value(`${FLUR}::ventilation`, 'switchState', 'on') === false, 3000, 'switch shown off');
  // other units untouched
  assert.equal(cloud.unit(ELTERN).status.operatingMode, 'Smart');

  const on = await hcu.request('CONTROL_REQUEST', { deviceId: `${FLUR}::ventilation`, features: [{ type: 'switchState', on: true }] }, 'CONTROL_RESPONSE');
  assert.equal(on.body.success, true);
  assert.equal(cloud.unit(FLUR).status.operatingMode, 'Night', 'the mode before switching off');
  await until(() => hcu.value(`${FLUR}::ventilation`, 'switchState', 'on') === true, 3000, 'switch shown on');
});

test('switching on with onTime: off again after that time; a new command cancels it', async (t) => {
  const { hcu, cloud } = await ready(t);
  await hcu.request('CONTROL_REQUEST', { deviceId: `${ELTERN}::ventilation`, features: [{ type: 'switchState', on: false }] }, 'CONTROL_RESPONSE');
  const r = await hcu.request('CONTROL_REQUEST', { deviceId: `${ELTERN}::ventilation`, features: [{ type: 'switchState', on: true }, { type: 'onTime', onTime: 0.6 }] }, 'CONTROL_RESPONSE');
  assert.equal(r.body.success, true);
  assert.equal(cloud.unit(ELTERN).status.operatingMode, 'Smart');
  await until(() => cloud.unit(ELTERN).status.operatingMode === 'Off', 3000, 'off after onTime');
  await until(() => hcu.value(`${ELTERN}::ventilation`, 'switchState', 'on') === false, 3000);

  await hcu.request('CONTROL_REQUEST', { deviceId: `${ELTERN}::ventilation`, features: [{ type: 'onTime', onTime: 0.6 }] }, 'CONTROL_RESPONSE');
  assert.equal(cloud.unit(ELTERN).status.operatingMode, 'Smart', 'onTime alone switches on');
  await hcu.request('CONTROL_REQUEST', { deviceId: `${ELTERN}::ventilation`, features: [{ type: 'switchState', on: true }] }, 'CONTROL_RESPONSE');
  await sleep(1000);
  assert.equal(cloud.unit(ELTERN).status.operatingMode, 'Smart', 'switched on again without time: stays on');
});

test('requests that cannot be carried out are answered with an error', async (t) => {
  const { hcu, cloud } = await ready(t);
  cloud.clear();
  const slave = await hcu.request('CONTROL_REQUEST', { deviceId: `${WOHN}::ventilation`, features: [{ type: 'switchState', on: false }] }, 'CONTROL_RESPONSE');
  assert.equal(slave.body.success, false);
  assert.equal(slave.body.error.code, 'SLAVE');
  const sensor = await hcu.request('CONTROL_REQUEST', { deviceId: `${FLUR}::climate`, features: [{ type: 'switchState', on: false }] }, 'CONTROL_RESPONSE');
  assert.equal(sensor.body.error.code, 'NOT_SUPPORTED');
  const foreign = await hcu.request('CONTROL_REQUEST', { deviceId: 'something-else', features: [] }, 'CONTROL_RESPONSE');
  assert.equal(foreign.body.error.code, 'NOT_SUPPORTED');
  const empty = await hcu.request('CONTROL_REQUEST', { deviceId: `${FLUR}::ventilation`, features: [] }, 'CONTROL_RESPONSE');
  assert.equal(empty.body.error.code, 'INVALID_REQUEST');
  const unknown = await hcu.request('CONTROL_REQUEST', { deviceId: 'FFFFFFFFFFFF::ventilation', features: [{ type: 'switchState', on: true }] }, 'CONTROL_RESPONSE');
  assert.equal(unknown.body.error.code, 'UNKNOWN_DEVICE');
  assert.equal(changeModes(cloud).length, 0, 'nothing sent to the cloud');

  // the cloud refuses the command
  cloud.outage('500');
  const failed = await hcu.request('CONTROL_REQUEST', { deviceId: `${FLUR}::ventilation`, features: [{ type: 'switchState', on: false }] }, 'CONTROL_RESPONSE', 8000);
  assert.equal(failed.body.success, false);
  cloud.outage('ok');

  // garbage from the HCU does not stop the plugin
  hcu.sendRaw('Hello');
  hcu.sendRaw('{"type":"CONTROL_REQUEST"}');
  hcu.send('SOMETHING_NEW', { x: 1 });
  const st = await hcu.request('PLUGIN_STATE_REQUEST', {}, 'PLUGIN_STATE_RESPONSE');
  assert.equal(st.body.pluginReadinessStatus, 'READY');
});

test('changed values arrive as STATUS_EVENT, unchanged values are not sent again', async (t) => {
  const { hcu, cloud } = await ready(t);
  const mark = hcu.mark();
  cloud.set(WOHN, { temperature: 23.4, humidity: 61 });
  await until(() => hcu.value(`${WOHN}::climate`, 'actualTemperature', 'actualTemperature') === 23.4, 3000, 'temperature');
  assert.equal(hcu.value(`${WOHN}::climate`, 'humidity', 'humidity'), 61);
  await sleep(1200); // several readings
  const events = hcu.since(mark, 'STATUS_EVENT').filter((m) => m.body.deviceId === `${WOHN}::climate`);
  assert.equal(events.length, 1, 'one event for one change');
  const flur = hcu.since(mark, 'STATUS_EVENT').filter((m) => m.body.deviceId === `${FLUR}::climate`);
  assert.equal(flur.length, 0, 'nothing for a unit that did not change');
});

test('cloud outage: devices unreachable, back again afterwards', async (t) => {
  const { hcu, cloud } = await ready(t);
  cloud.outage('500');
  await until(() => hcu.value(`${FLUR}::climate`, 'maintenance', 'unreach') === true, 6000, 'unreach');
  assert.equal(hcu.value(`${FLUR}::ventilation`, 'maintenance', 'unreach'), true);
  cloud.outage('ok');
  await until(() => hcu.value(`${FLUR}::climate`, 'maintenance', 'unreach') === false, 6000, 'reachable again');
  // a single unit that does not answer
  cloud.fault(ELTERN, '500');
  await until(() => hcu.value(`${ELTERN}::climate`, 'maintenance', 'unreach') === true, 6000, 'one unit unreach');
  assert.equal(hcu.value(`${FLUR}::climate`, 'maintenance', 'unreach'), false);
  cloud.fault(ELTERN, null);
  await until(() => hcu.value(`${ELTERN}::climate`, 'maintenance', 'unreach') === false, 6000);
});

test('password changed in the app: message in the Homematic IP app, new login in HCUweb clears it', async (t) => {
  const { hcu, cloud } = await ready(t);
  cloud.outage('refuse-auth');
  cloud.expire();
  await until(() => hcu.userMessages.has(LOGIN_MESSAGE_ID), 6000, 'user message');
  const msg = hcu.userMessages.get(LOGIN_MESSAGE_ID);
  assert.equal(msg.behaviorType, 'NOT_DISMISSIBLE');
  assert.match(msg.message.de, /HCUweb/);
  await hcu.waitFor((m) => m.type === 'PLUGIN_STATE_RESPONSE' && m.body.pluginReadinessStatus === 'CONFIG_REQUIRED', 6000, 'CONFIG_REQUIRED');
  await until(() => hcu.value(`${FLUR}::climate`, 'maintenance', 'unreach') === true, 6000, 'unreach');
  const creates = hcu.received.filter((m) => m.type === 'CREATE_USER_MESSAGE_REQUEST').length;
  await sleep(1200);
  assert.equal(hcu.received.filter((m) => m.type === 'CREATE_USER_MESSAGE_REQUEST').length, creates, 'the message is not repeated at every try');

  cloud.outage('ok');
  const mark = hcu.mark();
  hcu.send('CONFIG_UPDATE_REQUEST', { properties: { email: cloud.USER, password: cloud.PASSWORD } });
  await hcu.waitFor((m) => m.type === 'CONFIG_UPDATE_RESPONSE' && m.body.status === 'APPLIED', 5000, 'APPLIED', mark);
  await until(() => !hcu.userMessages.has(LOGIN_MESSAGE_ID), 5000, 'message deleted');
  await hcu.waitFor((m) => m.type === 'PLUGIN_STATE_RESPONSE' && m.body.pluginReadinessStatus === 'READY', 5000, 'READY', mark);
  await until(() => hcu.value(`${FLUR}::climate`, 'maintenance', 'unreach') === false, 6000, 'reachable');
});

test('the cloud accepts the password again by itself (it was a hiccup): message removed', async (t) => {
  const { hcu, cloud } = await ready(t);
  cloud.outage('refuse-auth');
  cloud.expire();
  await until(() => hcu.userMessages.has(LOGIN_MESSAGE_ID), 6000, 'user message');
  cloud.outage('ok');
  await until(() => !hcu.userMessages.has(LOGIN_MESSAGE_ID), 6000, 'message deleted');
  await until(() => hcu.value(`${FLUR}::climate`, 'maintenance', 'unreach') === false, 6000, 'reachable');
});

test('excluded devices get no more events', async (t) => {
  const { hcu, cloud, dir } = await ready(t);
  hcu.exclude([`${WOHN}::climate`, `${FLUR}::ventilation`]);
  await until(() => JSON.parse(fs.readFileSync(path.join(dir, 'included.json'), 'utf8')).length === ALL - 2, 3000, 'saved');
  const mark = hcu.mark();
  cloud.set(WOHN, { temperature: 25 });
  cloud.set(FLUR, { operatingMode: 'Off' });
  cloud.set(ELTERN, { humidity: 70 });
  await until(() => hcu.value(`${ELTERN}::climate`, 'humidity', 'humidity') === 70, 3000);
  await sleep(600);
  const ids = hcu.since(mark, 'STATUS_EVENT').map((m) => m.body.deviceId);
  assert.ok(!ids.includes(`${WOHN}::climate`) && !ids.includes(`${FLUR}::ventilation`), ids.join(', '));
});

test('connection to the HCU lost: reconnects, reports its state and the current values', async (t) => {
  const { hcu, cloud } = await ready(t);
  const connections = hcu.connections;
  hcu.drop();
  cloud.set(FLUR, { humidity: 66 });
  await until(() => hcu.connections > connections, 4000, 'reconnect');
  const mark = 0;
  await hcu.waitFor((m) => m.type === 'STATUS_RESPONSE' && m.body.devices.length === ALL && !hcu.requests.has(m.id), 4000, 'unsolicited status', mark);
  await until(() => hcu.value(`${FLUR}::climate`, 'humidity', 'humidity') === 66, 4000, 'value after reconnect');
  assert.equal(hcu.refused, 0);
});

test('an HCU that no longer answers pings is left and connected again', async (t) => {
  const { hcu } = await harness(t, { hcu: { autoPong: false } });
  await hcu.waitFor((m) => m.type === 'PLUGIN_STATE_RESPONSE');
  await until(() => hcu.connections >= 2, 4000, 'second connection after missing pong');
});

test('wrong token: the HCU refuses, the plugin keeps trying', async (t) => {
  const cloud = await startFakeCloud();
  const hcu = await new FakeHcu({ pluginId: PLUGIN_ID, token: TOKEN }).start();
  const plugin = new AmbientikaHcuPlugin({ pluginId: PLUGIN_ID, url: hcu.url, token: 'wrong', dataDir: tmpDir(), ambientikaHost: cloud.url, log: () => {} });
  t.after(async () => {
    plugin.stop();
    await hcu.stop();
    await cloud.stop();
  });
  plugin.start();
  await until(() => hcu.refused >= 3, 4000, 'several tries');
  assert.equal(hcu.connections, 0);
});

test('restart: login and included devices come from /data, values flow at once', async (t) => {
  const h = await ready(t);
  h.plugin.stop();
  h.cloud.set(ELTERN, { temperature: 19.5 });
  const mark = h.hcu.mark();
  h.plugin = h.make();
  h.plugin.start();
  await h.hcu.waitFor((m) => m.type === 'PLUGIN_STATE_RESPONSE' && m.body.pluginReadinessStatus === 'READY', 5000, 'READY', mark);
  await until(() => h.hcu.value(`${ELTERN}::climate`, 'actualTemperature', 'actualTemperature') === 19.5, 5000, 'value after restart');
});

test('a new unit in the account is offered to the HCU, a removed one shown unreachable', async (t) => {
  const saved = TIMING.unitsIntervalS;
  TIMING.unitsIntervalS = 0.5;
  t.after(() => {
    TIMING.unitsIntervalS = saved;
  });
  const { hcu, cloud } = await ready(t);
  const mark = hcu.mark();
  cloud.addUnit('A0B1C2D3E499', 'Büro', 'Master', 2);
  const disc = await hcu.waitFor((m) => m.type === 'DISCOVER_RESPONSE' && m.body.devices && m.body.devices.some((d) => d.deviceId === 'A0B1C2D3E499::ventilation'), 6000, 'new unit discovered', mark);
  assert.equal(disc.body.devices.find((d) => d.deviceId === 'A0B1C2D3E499::ventilation').friendlyName, 'Büro Lüftung');

  cloud.removeUnit(ELTERN);
  await until(() => hcu.value(`${ELTERN}::climate`, 'maintenance', 'unreach') === true, 6000, 'removed unit unreachable');
  const r = await hcu.request('CONTROL_REQUEST', { deviceId: `${ELTERN}::ventilation`, features: [{ type: 'switchState', on: true }] }, 'CONTROL_RESPONSE');
  assert.equal(r.body.error.code, 'UNKNOWN_DEVICE');
});

test('a Slave that becomes a Master gets a switch at the next discovery', async (t) => {
  const { hcu, cloud } = await ready(t);
  cloud.set(WOHN, { deviceRole: 'Master' });
  await sleep(800);
  const disc = await hcu.request('DISCOVER_REQUEST', {}, 'DISCOVER_RESPONSE', 6000);
  assert.ok(disc.body.devices.some((d) => d.deviceId === `${WOHN}::ventilation`));
});

test('cloud not reachable at the start: discovery says so, devices come later', async (t) => {
  const cloud = await startFakeCloud();
  cloud.outage('500');
  const hcu = await new FakeHcu({ pluginId: PLUGIN_ID, token: TOKEN }).start();
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ email: cloud.USER, password: cloud.PASSWORD }));
  const plugin = new AmbientikaHcuPlugin({ pluginId: PLUGIN_ID, url: hcu.url, token: TOKEN, dataDir: dir, ambientikaHost: cloud.url, log: () => {} });
  t.after(async () => {
    plugin.stop();
    await hcu.stop();
    await cloud.stop();
    assert.deepEqual(hcu.violations, []);
  });
  plugin.start();
  const first = await hcu.waitFor((m) => m.type === 'DISCOVER_RESPONSE', 8000, 'discovery');
  assert.equal(first.body.success, false);
  assert.equal(first.body.error.code, 'CLOUD_UNAVAILABLE');
  const tpl = await hcu.request('CONFIG_TEMPLATE_REQUEST', { languageCode: 'de' }, 'CONFIG_TEMPLATE_RESPONSE');
  assert.match(tpl.body.properties.status.currentValue, /nicht erreichbar/);
  cloud.outage('ok');
  await until(async () => {
    const d = await hcu.request('DISCOVER_REQUEST', {}, 'DISCOVER_RESPONSE', 6000);
    return d.body.success && d.body.devices.length === ALL;
  }, 10000, 'devices later');
});

test('a broken config.json does not stop the plugin', async (t) => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'config.json'), '{"email": "kunde@exa');
  fs.writeFileSync(path.join(dir, 'included.json'), 'null');
  const { hcu } = await harness(t, { configured: false, dataDir: dir });
  const st = await hcu.waitFor((m) => m.type === 'PLUGIN_STATE_RESPONSE');
  assert.equal(st.body.pluginReadinessStatus, 'CONFIG_REQUIRED');
});

test('PLUGIN_TIMING is shortened for the tests only', () => {
  assert.ok(PLUGIN_TIMING.pingS < 1);
});

/** A self-signed certificate like the one of the HCU, made for this run; null without openssl. */
function selfSigned() {
  const dir = tmpDir();
  const made = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(dir, 'key.pem'), '-out', path.join(dir, 'cert.pem'), '-days', '2', '-subj', '/CN=hcu1-1234.local'], { stdio: 'ignore' });
  if (made.status !== 0) return null;
  return { key: fs.readFileSync(path.join(dir, 'key.pem'), 'utf8'), cert: fs.readFileSync(path.join(dir, 'cert.pem'), 'utf8') };
}

test('self-signed certificate of the HCU (wss): connects like on the real HCU', async (t) => {
  const tls = selfSigned();
  if (!tls) {
    t.skip('openssl is not installed');
    return;
  }
  const { hcu } = await harness(t, { hcu: { tls } });
  assert.match(hcu.url, /^wss:/);
  const disc = await hcu.waitFor((m) => m.type === 'DISCOVER_RESPONSE' && m.body.success, 6000, 'discovery over wss');
  assert.equal(disc.body.devices.length, ALL);
});

// ---------------------------------------------------------------- operating modes and fan steps as switches

test('mode switches: on sets the mode, the switches of a unit follow like radio buttons, off leads back to Smart', async (t) => {
  const { hcu, cloud } = await ready(t);
  assert.deepEqual(hcu.switchesOn(FLUR), DEFAULT_ON);
  cloud.clear();

  const night = await switchTo(hcu, `${FLUR}::mode-night`, true);
  assert.deepEqual(night.body, { deviceId: `${FLUR}::mode-night`, success: true });
  assert.equal(cloud.unit(FLUR).status.operatingMode, 'Night');
  assert.equal(changeModes(cloud).length, 1);
  await until(() => hcu.switchesOn(FLUR).join() === 'mode-night,ventilation', 3000, 'night on, smart off');
  assert.deepEqual(hcu.switchesOn(ELTERN), DEFAULT_ON, 'the other Master is untouched');

  await switchTo(hcu, `${FLUR}::mode-away_home`, true);
  assert.equal(cloud.unit(FLUR).status.operatingMode, 'AwayHome');
  await until(() => hcu.switchesOn(FLUR).join() === 'mode-away_home,ventilation', 3000, 'away on, night off');

  // The unit names Night as its mode before; off must not turn Night on again.
  assert.equal(cloud.unit(FLUR).status.lastOperatingMode, 'Night');
  await switchTo(hcu, `${FLUR}::mode-away_home`, false);
  assert.equal(cloud.unit(FLUR).status.operatingMode, 'Smart');
  await until(() => hcu.switchesOn(FLUR).join() === 'mode-smart,ventilation', 3000, 'back to smart');
});

test('mode switches: off for a mode the unit does not run in sends nothing; Smart cannot be switched off and is reported on again', async (t) => {
  const { hcu, cloud } = await ready(t);
  cloud.clear();
  const r = await switchTo(hcu, `${FLUR}::mode-night`, false);
  assert.equal(r.body.success, true);
  const mark = hcu.mark();
  const smart = await switchTo(hcu, `${FLUR}::mode-smart`, false);
  assert.equal(smart.body.success, true);
  assert.equal(changeModes(cloud).length, 0, 'nothing sent to the cloud');
  const again = await hcu.waitFor((m) => m.type === 'STATUS_EVENT' && m.body.deviceId === `${FLUR}::mode-smart`, 2000, 'state of the switch after the request', mark);
  assert.deepEqual(again.body.features[0], { type: 'switchState', on: true });
  const order = hcu.since(mark).filter((m) => m.type === 'CONTROL_RESPONSE' || (m.type === 'STATUS_EVENT' && m.body.deviceId === `${FLUR}::mode-smart`)).map((m) => m.type);
  assert.deepEqual(order.slice(-2), ['CONTROL_RESPONSE', 'STATUS_EVENT'], 'the state follows the answer');
});

test('normal operation is remembered: with Auto as normal mode, Night off leads back to Auto', async (t) => {
  const { hcu, cloud, plugin } = await ready(t);
  cloud.set(ELTERN, { operatingMode: 'Auto', lastOperatingMode: 'Smart' });
  await until(() => plugin.memory.get(ELTERN) && plugin.memory.get(ELTERN).base === 'Auto', 3000, 'Auto seen');
  await switchTo(hcu, `${ELTERN}::mode-night`, true);
  await switchTo(hcu, `${ELTERN}::mode-timed_expulsion`, true);
  assert.equal(cloud.unit(ELTERN).status.operatingMode, 'TimedExpulsion');
  await switchTo(hcu, `${ELTERN}::mode-timed_expulsion`, false);
  assert.equal(cloud.unit(ELTERN).status.operatingMode, 'Auto');
});

test('fan switches: a step fixes the speed in manual heat recovery, off lets the unit choose again', async (t) => {
  const { hcu, cloud, plugin } = await ready(t);
  cloud.clear();
  await switchTo(hcu, `${FLUR}::fan-high`, true);
  assert.equal(cloud.unit(FLUR).status.operatingMode, 'ManualHeatRecovery');
  assert.equal(cloud.unit(FLUR).status.fanSpeed, 'High');
  assert.equal(changeModes(cloud).length, 1, 'mode and step in one command');
  await until(() => hcu.switchesOn(FLUR).join() === 'fan-high,ventilation', 3000, 'step 3 on, smart off');

  await switchTo(hcu, `${FLUR}::fan-low`, true);
  assert.equal(cloud.unit(FLUR).status.operatingMode, 'ManualHeatRecovery');
  assert.equal(cloud.unit(FLUR).status.fanSpeed, 'Low');
  await until(() => hcu.switchesOn(FLUR).join() === 'fan-low,ventilation', 3000, 'step 1 on, step 3 off');

  // a night in between leads back to the fixed step - also when the commands follow each other
  // at once, and although the unit reports another step while it chooses itself
  await switchTo(hcu, `${FLUR}::mode-night`, true);
  await until(() => hcu.switchesOn(FLUR).join() === 'mode-night,ventilation', 3000, 'night');
  cloud.set(FLUR, { fanSpeed: 'High' });
  await until(() => plugin.views.get(FLUR).fanSpeed === 'High', 3000, 'the step the unit chose');
  await switchTo(hcu, `${FLUR}::mode-night`, false);
  assert.equal(cloud.unit(FLUR).status.operatingMode, 'ManualHeatRecovery');
  assert.equal(cloud.unit(FLUR).status.fanSpeed, 'Low');
  await until(() => hcu.switchesOn(FLUR).join() === 'fan-low,ventilation', 3000, 'step 1 again');
  await switchTo(hcu, `${FLUR}::mode-night`, true);
  await switchTo(hcu, `${FLUR}::mode-night`, false);
  assert.equal(cloud.unit(FLUR).status.fanSpeed, 'Low', 'at once');

  const before = changeModes(cloud).length;
  await switchTo(hcu, `${FLUR}::fan-high`, false);
  assert.equal(changeModes(cloud).length, before, 'off for a step that is not fixed sends nothing');
  await switchTo(hcu, `${FLUR}::fan-low`, false);
  assert.equal(cloud.unit(FLUR).status.operatingMode, 'Smart');
  await until(() => hcu.switchesOn(FLUR).join() === 'mode-smart,ventilation', 3000, 'smart again');
});

test('ventilation off: every switch of the unit goes off; a fan step switches the unit on again', async (t) => {
  const { hcu, cloud } = await ready(t);
  await switchTo(hcu, `${FLUR}::ventilation`, false);
  await until(() => hcu.switchesOn(FLUR).length === 0, 3000, 'all off');
  await switchTo(hcu, `${FLUR}::fan-medium`, true);
  assert.equal(cloud.unit(FLUR).status.operatingMode, 'ManualHeatRecovery');
  await until(() => hcu.switchesOn(FLUR).join() === 'fan-medium,ventilation', 3000, 'on with step 2');
  await switchTo(hcu, `${FLUR}::ventilation`, false);
  await switchTo(hcu, `${FLUR}::mode-night`, true);
  assert.equal(cloud.unit(FLUR).status.operatingMode, 'Night');
  await until(() => hcu.switchesOn(FLUR).join() === 'mode-night,ventilation', 3000, 'on in night mode');
});

test('on time for a mode switch: back to normal operation afterwards; another command for the unit ends the on time', async (t) => {
  const { hcu, cloud, plugin } = await ready(t);
  await control(hcu, `${FLUR}::mode-away_home`, [{ type: 'switchState', on: true }, { type: 'onTime', onTime: 0.6 }]);
  assert.equal(cloud.unit(FLUR).status.operatingMode, 'AwayHome');
  await until(() => cloud.unit(FLUR).status.operatingMode === 'Smart', 3000, 'back after the on time');
  await until(() => hcu.switchesOn(FLUR).join() === 'mode-smart,ventilation', 3000);

  await control(hcu, `${FLUR}::fan-high`, [{ type: 'switchState', on: true }, { type: 'onTime', onTime: 0.6 }]);
  await until(() => cloud.unit(FLUR).status.operatingMode === 'Smart', 3000, 'step off after the on time');

  // ventilation on for a time, then night: the night stays
  cloud.clear();
  await control(hcu, `${FLUR}::ventilation`, [{ type: 'switchState', on: true }, { type: 'onTime', onTime: 0.6 }]);
  await switchTo(hcu, `${FLUR}::mode-night`, true);
  await sleep(1200);
  assert.equal(cloud.unit(FLUR).status.operatingMode, 'Night', 'the last command counts');
  // the on time of a mode the unit left meanwhile (set in the Ambientika app) does nothing
  await control(hcu, `${ELTERN}::mode-night`, [{ type: 'onTime', onTime: 1.6 }]);
  await until(() => plugin.account.stateOf(ELTERN).expected === null, 1200, 'night reported by the unit');
  cloud.set(ELTERN, { operatingMode: 'Intake', lastOperatingMode: 'Night' });
  await until(() => plugin.views.get(ELTERN).operatingMode === 'Intake', 1200, 'intake read');
  await sleep(1800);
  assert.equal(cloud.unit(ELTERN).status.operatingMode, 'Intake');
});

test('switches of a unit that is a Slave now, or has not answered yet, are refused', async (t) => {
  const included = [`${FLUR}::mode-night`, `${FLUR}::ventilation`, `${ELTERN}::mode-night`];
  // included before this start, as after a restart of the HCU; one unit does not answer
  const { hcu, cloud } = await harness(t, {
    before: (c, dir, h) => {
      c.fault(ELTERN, '500');
      fs.writeFileSync(path.join(dir, 'included.json'), JSON.stringify(included));
      for (const id of included) h.included.add(id);
    },
  });
  await hcu.waitFor((m) => m.type === 'DISCOVER_RESPONSE' && m.body.success, 8000, 'discovery');
  cloud.clear();
  const never = await switchTo(hcu, `${ELTERN}::mode-night`, false);
  assert.equal(never.body.error.code, 'UNREACHABLE');
  cloud.set(FLUR, { deviceRole: 'SlaveEqualMaster' });
  await sleep(800);
  for (const kind of ['mode-night', 'fan-low', 'ventilation']) {
    const r = await switchTo(hcu, `${FLUR}::${kind}`, true);
    assert.equal(r.body.error.code, 'SLAVE', kind);
  }
  assert.equal(changeModes(cloud).length, 0);
});

test('HCUweb: the switches are chosen there; newly chosen ones are offered, others no longer, included ones keep working', async (t) => {
  const { hcu, cloud, dir } = await ready(t);
  const tpl = await hcu.request('CONFIG_TEMPLATE_REQUEST', { languageCode: 'de' }, 'CONFIG_TEMPLATE_RESPONSE');
  const props = tpl.body.properties;
  assert.equal(tpl.body.groups.switches.friendlyName, 'Schalter in der Homematic IP App');
  assert.equal(props.mode_night.friendlyName, 'Schalter „Nacht“');
  assert.equal(props.mode_night.dataType, 'BOOLEAN');
  assert.equal(props.mode_night.currentValue, 'true');
  assert.equal(props.mode_intake.currentValue, 'false');
  assert.equal(props.mode_timed_expulsion.description, 'Betriebsart „Zeitgesteuerte Abluft“ der Ambientika App');
  assert.equal(props.fan.currentValue, 'true');
  assert.equal(props.filterMessage.currentValue, 'true');
  assert.equal(Object.keys(props).filter((k) => k.startsWith('mode_')).length, 11);

  const mark = hcu.mark();
  const upd = await hcu.request('CONFIG_UPDATE_REQUEST', { languageCode: 'de', properties: { email: cloud.USER, password: '', mode_intake: true, mode_expulsion: 'true', mode_night: false, fan: false } }, 'CONFIG_UPDATE_RESPONSE');
  assert.equal(upd.body.status, 'APPLIED');
  const disc = await hcu.waitFor((m) => m.type === 'DISCOVER_RESPONSE' && m.body.success, 5000, 'offered again', mark);
  const kinds = disc.body.devices.filter((x) => x.deviceId.startsWith(FLUR)).map((x) => x.deviceId.split('::')[1]);
  assert.deepEqual(kinds, ['ventilation', 'mode-smart', 'mode-away_home', 'mode-timed_expulsion', 'mode-expulsion', 'mode-intake', 'climate']);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'));
  assert.deepEqual(saved.modes, ['smart', 'away_home', 'timed_expulsion', 'expulsion', 'intake']);
  assert.equal(saved.fan, false);
  assert.equal(saved.password, cloud.PASSWORD);

  // the night switch is no longer offered, but it is included and keeps working
  await switchTo(hcu, `${FLUR}::mode-night`, true);
  assert.equal(cloud.unit(FLUR).status.operatingMode, 'Night');
  await until(() => hcu.value(`${FLUR}::mode-night`, 'switchState', 'on') === true, 3000);

  // saved unchanged: no new discovery
  const m2 = hcu.mark();
  await hcu.request('CONFIG_UPDATE_REQUEST', { properties: { email: cloud.USER, mode_intake: true } }, 'CONFIG_UPDATE_RESPONSE');
  await sleep(400);
  assert.equal(hcu.since(m2, 'DISCOVER_RESPONSE').length, 0);
  const tpl2 = await hcu.request('CONFIG_TEMPLATE_REQUEST', { languageCode: 'en' }, 'CONFIG_TEMPLATE_RESPONSE');
  assert.equal(tpl2.body.properties.mode_intake.currentValue, 'true');
  assert.equal(tpl2.body.properties.mode_night.currentValue, 'false');
  assert.equal(tpl2.body.properties.fan.currentValue, 'false');
});

test('a configuration of version 1.0.0 gets the default switches', async (t) => {
  const { hcu, plugin } = await harness(t); // config.json with e-mail, password and language only
  const disc = await hcu.waitFor((m) => m.type === 'DISCOVER_RESPONSE' && m.body.success, 6000, 'discovery');
  assert.equal(disc.body.devices.length, ALL);
  assert.deepEqual(plugin.options(), { modes: ['smart', 'night', 'away_home', 'timed_expulsion'], fan: true });
});

test('all switches chosen: 16 devices per Master', async (t) => {
  const modes = ['smart', 'auto', 'manual_heat_recovery', 'night', 'away_home', 'surveillance', 'timed_expulsion', 'expulsion', 'intake', 'master_slave_flow', 'slave_master_flow'];
  const { hcu, cloud } = await ready(t, { config: { modes, fan: true } });
  assert.equal(hcu.included.size, 2 * 16 + 3);
  for (const [kind, mode] of [['mode-surveillance', 'Surveillance'], ['mode-master_slave_flow', 'MasterSlaveFlow'], ['mode-auto', 'Auto'], ['mode-intake', 'Intake']]) {
    await switchTo(hcu, `${ELTERN}::${kind}`, true);
    assert.equal(cloud.unit(ELTERN).status.operatingMode, mode);
    await until(() => hcu.switchesOn(ELTERN).includes(kind) && hcu.switchesOn(ELTERN).filter((k) => k.startsWith('mode-')).length === 1, 3000, kind);
  }
  // intake runs with a fixed step: its fan switch is on as well
  assert.deepEqual(hcu.switchesOn(ELTERN), ['fan-medium', 'mode-intake', 'ventilation']);
  await switchTo(hcu, `${ELTERN}::mode-intake`, false);
  assert.equal(cloud.unit(ELTERN).status.operatingMode, 'Auto', 'back to the normal operation seen last');
});

// ---------------------------------------------------------------- filters

const filterNote = (serial) => `${FILTER_MESSAGE_PREFIX}${serial}`;
const resets = (cloud) => cloud.log.filter((e) => e.kind === 'reset-filter');

test('filters: a Master reporting Bad shows one note; Yes resets the filter counter and takes the note back', async (t) => {
  const { hcu, cloud, dir } = await ready(t);
  cloud.set(FLUR, { filtersStatus: 'Medium' });
  await sleep(700);
  assert.equal(hcu.userMessages.size, 0, 'Medium is no reason for a note');
  cloud.set(FLUR, { filtersStatus: 'Bad' });
  await until(() => hcu.userMessages.has(filterNote(FLUR)), 3000, 'note');
  const note = hcu.userMessages.get(filterNote(FLUR));
  assert.equal(note.behaviorType, 'ACKNOWLEDGEABLE_BY_YES_NO');
  assert.equal(note.messageCategory, 'INFO');
  assert.equal(note.title.de, 'Flur: Filter reinigen');
  assert.match(note.message.de, /„Ja“ setzt die Filteranzeige/);
  assert.match(note.message.en, /"Yes" resets/);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'filter.json'), 'utf8')), [FLUR]);
  await sleep(900);
  assert.equal(hcu.received.filter((m) => m.type === 'CREATE_USER_MESSAGE_REQUEST').length, 1, 'one note, not one per reading');

  cloud.clear();
  hcu.ack(filterNote(FLUR), 'YES');
  await until(() => resets(cloud).some((e) => e.serial === FLUR), 3000, 'reset sent');
  await until(() => !hcu.userMessages.has(filterNote(FLUR)), 3000, 'note deleted');
  assert.equal(cloud.unit(FLUR).status.filtersStatus, 'Good');
  await until(() => JSON.parse(fs.readFileSync(path.join(dir, 'filter.json'), 'utf8')).length === 0, 3000, 'ready for the next period');

  // the next filter period: a new note
  cloud.set(FLUR, { filtersStatus: 'Bad' });
  await until(() => hcu.userMessages.has(filterNote(FLUR)), 3000, 'note of the next period');
});

test('filters: No resets nothing and the note does not come again, not even after a restart', async (t) => {
  const h = await ready(t);
  const { hcu, cloud } = h;
  cloud.set(ELTERN, { filtersStatus: 'Bad' });
  await until(() => hcu.userMessages.has(filterNote(ELTERN)), 3000, 'note');
  cloud.clear();
  hcu.ack(filterNote(ELTERN), 'NO');
  await until(() => !hcu.userMessages.has(filterNote(ELTERN)), 3000, 'note deleted');
  await sleep(900);
  assert.equal(resets(cloud).length, 0);
  assert.equal(hcu.userMessages.size, 0);
  h.plugin.stop();
  h.plugin = h.make();
  h.plugin.start();
  await until(() => h.plugin.views.has(ELTERN), 5000, 'read again after the restart');
  await sleep(900);
  assert.equal(hcu.userMessages.size, 0);
  // cleaned and reset at the unit itself: the next period gets its note again
  cloud.set(ELTERN, { filtersStatus: 'Good' });
  await until(() => !h.plugin.filterAsked.has(ELTERN), 3000, 'period over');
  cloud.set(ELTERN, { filtersStatus: 'Bad' });
  await until(() => hcu.userMessages.has(filterNote(ELTERN)), 3000, 'new note');
});

test('filters: no note for a Slave, none with the option off; switching the option off takes notes back', async (t) => {
  const { hcu, cloud } = await ready(t);
  cloud.set(WOHN, { filtersStatus: 'Bad' });
  await sleep(900);
  assert.equal(hcu.userMessages.size, 0, 'the counter of a Slave cannot be cleared remotely');
  cloud.set(FLUR, { filtersStatus: 'Bad' });
  await until(() => hcu.userMessages.has(filterNote(FLUR)), 3000, 'note');
  const upd = await hcu.request('CONFIG_UPDATE_REQUEST', { properties: { email: cloud.USER, filterMessage: false } }, 'CONFIG_UPDATE_RESPONSE');
  assert.equal(upd.body.status, 'APPLIED');
  await until(() => hcu.userMessages.size === 0, 3000, 'note taken back');
  cloud.set(ELTERN, { filtersStatus: 'Bad' });
  await sleep(900);
  assert.equal(hcu.userMessages.size, 0);
  await hcu.request('CONFIG_UPDATE_REQUEST', { properties: { email: cloud.USER, filterMessage: true } }, 'CONFIG_UPDATE_RESPONSE');
  await until(() => hcu.userMessages.has(filterNote(FLUR)) && hcu.userMessages.has(filterNote(ELTERN)), 3000, 'notes with the option on again');
});

test('filters: Yes while the cloud does not answer resets nothing; the note comes again', async (t) => {
  const { hcu, cloud } = await ready(t);
  cloud.set(FLUR, { filtersStatus: 'Bad' });
  await until(() => hcu.userMessages.has(filterNote(FLUR)), 3000, 'note');
  cloud.outage('500');
  hcu.ack(filterNote(FLUR), 'YES');
  await until(() => !hcu.userMessages.has(filterNote(FLUR)), 3000, 'note deleted');
  await sleep(600);
  assert.equal(cloud.unit(FLUR).status.filtersStatus, 'Bad');
  cloud.outage('ok');
  await until(() => hcu.userMessages.has(filterNote(FLUR)), 8000, 'note again');
  // an answer to a message that is not a filter note is ignored
  hcu.send('USER_MESSAGE_ACK_EVENT', { ackType: 'OK', userMessageId: 'something-else' });
  hcu.send('USER_MESSAGE_ACK_EVENT', { ackType: 'YES', userMessageId: `${FILTER_MESSAGE_PREFIX}FFFFFFFFFFFF` });
  const st = await hcu.request('PLUGIN_STATE_REQUEST', {}, 'PLUGIN_STATE_RESPONSE');
  assert.equal(st.body.pluginReadinessStatus, 'READY');
});
