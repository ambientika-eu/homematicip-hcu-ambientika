'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const d = require('../src/devices');
const { OPERATING_MODES, FAN_SPEEDS } = require('../lib/cloud');
const { planCommand } = require('../lib/account');

const master = { serial: 'A1', name: 'Schlafen', role: 'Master', type: 'Smart', zone: 0 };
const slave = { serial: 'A2', name: 'Kind', role: 'SlaveOppositeMaster', type: 'Smart', zone: 0 };
const view = (operatingMode, more = {}) => ({ operatingMode, fanSpeed: 'Medium', humidityLevel: 'Normal', lastOperatingMode: 'Smart', ...more });
const ALL_KINDS = ['ventilation', ...Object.keys(d.MODES).map((m) => `mode-${m}`), ...Object.keys(d.FANS).map((f) => `fan-${f}`)];

test('device ids', () => {
  assert.equal(d.deviceId('A1', 'climate'), 'A1::climate');
  assert.deepEqual(d.parseDeviceId('A1::ventilation'), ['A1', 'ventilation']);
  assert.deepEqual(d.parseDeviceId('A1::mode-night'), ['A1', 'mode-night']);
  assert.deepEqual(d.parseDeviceId('A1::mode-timed_expulsion'), ['A1', 'mode-timed_expulsion']);
  assert.deepEqual(d.parseDeviceId('A1::fan-high'), ['A1', 'fan-high']);
  assert.deepEqual(d.parseDeviceId('A::B::climate'), ['A::B', 'climate']);
  for (const bad of ['A1', 'A1::fan', 'A1::fan-turbo', 'A1::mode-', 'A1::mode-off', 'A1::mode-toString', 'A1::fan-constructor', '::climate', '', null, 7]) {
    assert.equal(d.parseDeviceId(bad), null, String(bad));
  }
});

test('every operating mode of the cloud but Off has a switch, every fan step too', () => {
  assert.deepEqual(Object.values(d.MODES).sort(), OPERATING_MODES.filter((m) => m !== 'Off').sort());
  assert.deepEqual(Object.values(d.FANS), FAN_SPEEDS);
  for (const m of d.DEFAULT_MODES) assert.ok(d.MODES[m], m);
});

test('Master: the switches chosen and a climate sensor, Slave: climate sensor only', () => {
  assert.deepEqual(d.kindsOf(master), ['ventilation', 'mode-smart', 'mode-night', 'mode-away_home', 'mode-timed_expulsion', 'fan-low', 'fan-medium', 'fan-high', 'climate']);
  assert.deepEqual(d.kindsOf(master, undefined, { modes: [], fan: false }), ['ventilation', 'climate']);
  assert.deepEqual(d.kindsOf(master, undefined, { modes: ['intake', 'nonsense', 'auto'], fan: false }), ['ventilation', 'mode-auto', 'mode-intake', 'climate']);
  assert.equal(d.kindsOf(master, undefined, { modes: Object.keys(d.MODES), fan: true }).length, 1 + 11 + 3 + 1);
  assert.deepEqual(d.kindsOf(slave), ['climate']);
  assert.deepEqual(d.kindsOf(slave, undefined, { modes: Object.keys(d.MODES), fan: true }), ['climate']);
  // the role the unit reports counts more than the list of units
  assert.deepEqual(d.kindsOf(master, 'SlaveEqualMaster'), ['climate']);
  assert.equal(d.kindsOf(slave, 'Master').length, 9);
});

test('ventilation switch follows the operating mode', () => {
  const on = d.deviceOf(master, 'ventilation', view('Night'), true, 'de');
  assert.equal(on.deviceType, 'SWITCH');
  assert.equal(on.friendlyName, 'Schlafen Lüftung');
  assert.equal(on.modelType, 'Ambientika SMART');
  assert.deepEqual(on.features, [{ type: 'switchState', on: true }, { type: 'onTime' }, { type: 'maintenance', unreach: false }]);
  const off = d.deviceOf(master, 'ventilation', view('Off'), false, 'en');
  assert.equal(off.friendlyName, 'Schlafen ventilation');
  assert.deepEqual(off.features[0], { type: 'switchState', on: false });
  assert.deepEqual(off.features[2], { type: 'maintenance', unreach: true });
  const unknown = d.deviceOf(master, 'ventilation', null, false, 'it');
  assert.equal(unknown.friendlyName, 'Schlafen ventilazione');
  assert.deepEqual(unknown.features[0], { type: 'switchState' });
});

test('mode and fan switches: names and types', () => {
  const night = d.deviceOf(master, 'mode-night', view('Night'), true, 'de');
  assert.equal(night.deviceType, 'SWITCH');
  assert.equal(night.friendlyName, 'Schlafen Lüftung Nacht');
  assert.deepEqual(night.features, [{ type: 'switchState', on: true }, { type: 'onTime' }, { type: 'maintenance', unreach: false }]);
  assert.equal(d.labelOf(master, 'mode-timed_expulsion', 'de'), 'Schlafen Lüftung Abluft 20 min');
  assert.equal(d.labelOf(master, 'mode-away_home', 'en'), 'Schlafen ventilation Away');
  assert.equal(d.labelOf(master, 'fan-medium', 'de'), 'Schlafen Lüftung Stufe 2');
  assert.equal(d.labelOf(master, 'fan-high', 'it'), 'Schlafen ventilazione Velocità 3');
  assert.deepEqual(d.deviceOf(master, 'mode-night', null, false, 'de').features[0], { type: 'switchState' });
});

test('exactly one mode switch is on while the unit runs, none while it is off', () => {
  for (const mode of OPERATING_MODES) {
    const on = Object.keys(d.MODES).filter((m) => d.switchOn(`mode-${m}`, view(mode)));
    assert.deepEqual(on.map((m) => d.MODES[m]), mode === 'Off' ? [] : [mode], mode);
    assert.equal(d.switchOn('ventilation', view(mode)), mode !== 'Off');
  }
});

test('a fan switch is on only while that step is fixed', () => {
  const steps = (v) => Object.keys(d.FANS).filter((f) => d.switchOn(`fan-${f}`, v));
  for (const mode of ['Smart', 'Auto', 'Night', 'AwayHome', 'Surveillance', 'Off']) {
    for (const fan of ['Low', 'Medium', 'High', 'Night', 'Turbo']) assert.deepEqual(steps(view(mode, { fanSpeed: fan })), [], `${mode} ${fan}`);
  }
  for (const mode of ['ManualHeatRecovery', 'Expulsion', 'Intake', 'MasterSlaveFlow', 'SlaveMasterFlow', 'TimedExpulsion']) {
    assert.deepEqual(steps(view(mode, { fanSpeed: 'Low' })), ['low'], mode);
    assert.deepEqual(steps(view(mode, { fanSpeed: 'High' })), ['high'], mode);
    assert.deepEqual(steps(view(mode, { fanSpeed: 'Turbo' })), [], mode);
  }
  assert.equal(d.switchOn('fan-low', null), undefined);
  assert.equal(d.switchOn('climate', view('Smart')), undefined);
});

test('remember: the last normal operation of a unit', () => {
  let m = d.remember(undefined, view('Night'));
  assert.deepEqual(m, {});
  m = d.remember(m, view('Auto'));
  assert.deepEqual(m, { base: 'Auto', autoBase: 'Auto' });
  m = d.remember(m, view('ManualHeatRecovery', { fanSpeed: 'High' }));
  assert.deepEqual(m, { base: 'ManualHeatRecovery', autoBase: 'Auto', fan: 'High' });
  // what the unit chooses itself, or reports while it is off, is not a fixed step
  for (const mode of ['Night', 'AwayHome', 'Surveillance', 'Smart', 'Off']) m = d.remember(m, view(mode, { fanSpeed: 'Low' }));
  assert.deepEqual(m, { base: 'Smart', autoBase: 'Smart', fan: 'High' });
  m = d.remember(m, view('Expulsion', { fanSpeed: 'Turbo' }));
  assert.equal(m.fan, 'High');
  m = d.remember(m, view('Intake', { fanSpeed: 'Low' }));
  assert.deepEqual(m, { base: 'Smart', autoBase: 'Smart', fan: 'Low' });
  assert.deepEqual(d.remember(m, null), m);
});

test('commands: ventilation and switching on', () => {
  assert.deepEqual(d.commandFor('ventilation', true, null), { power: true });
  assert.deepEqual(d.commandFor('ventilation', false, view('Smart')), { power: false });
  for (const [id, mode] of Object.entries(d.MODES)) assert.deepEqual(d.commandFor(`mode-${id}`, true, view('Smart')), { operatingMode: mode });
  for (const [id, fan] of Object.entries(d.FANS)) assert.deepEqual(d.commandFor(`fan-${id}`, true, view('Off')), { fanSpeed: fan });
  assert.equal(d.commandFor('climate', true, view('Smart')), null);
  assert.equal(d.commandFor('mode-nonsense', true, view('Smart')), null);
});

test('commands: a mode switch off leads back to normal operation, not to the mode before', () => {
  const mem = { base: 'Auto', autoBase: 'Auto' };
  // night -> away -> night: the unit names "away" as the mode before; off must not turn away on
  assert.deepEqual(d.commandFor('mode-night', false, view('Night', { lastOperatingMode: 'AwayHome' }), mem), { operatingMode: 'Auto' });
  assert.deepEqual(d.commandFor('mode-night', false, view('Night', { lastOperatingMode: 'AwayHome' }), {}), { operatingMode: 'Smart' });
  // nothing remembered yet (after a restart): the unit's mode before, when it is a normal one
  assert.deepEqual(d.commandFor('mode-night', false, view('Night', { lastOperatingMode: 'Auto' }), {}), { operatingMode: 'Auto' });
  assert.deepEqual(d.commandFor('mode-expulsion', false, view('Expulsion', { lastOperatingMode: 'ManualHeatRecovery' }), {}), { operatingMode: 'ManualHeatRecovery' });
  assert.deepEqual(d.commandFor('mode-night', false, view('Night', { lastOperatingMode: 'TimedExpulsion' }), {}), { operatingMode: 'Smart' });
  assert.deepEqual(d.commandFor('mode-night', false, view('Night', { lastOperatingMode: 'Off' }), undefined), { operatingMode: 'Smart' });
  // back to a fixed step when that was the normal operation
  assert.deepEqual(d.commandFor('mode-away_home', false, view('AwayHome'), { base: 'ManualHeatRecovery', autoBase: 'Smart' }), { operatingMode: 'ManualHeatRecovery' });
  // a mode the unit does not run in: nothing to send
  assert.equal(d.commandFor('mode-night', false, view('Smart'), mem), null);
  assert.equal(d.commandFor('mode-night', false, view('Off'), mem), null);
  assert.equal(d.commandFor('mode-night', false, null, mem), null);
});

test('commands: a mode with a fixed step is set with the step fixed last', () => {
  const mem = { base: 'ManualHeatRecovery', autoBase: 'Auto', fan: 'Low' };
  // after a night the unit reports the step it chose itself; back to manual with the step fixed before
  assert.deepEqual(d.commandFor('mode-night', false, view('Night', { fanSpeed: 'Medium' }), mem), { operatingMode: 'ManualHeatRecovery', fanSpeed: 'Low' });
  assert.deepEqual(d.commandFor('mode-expulsion', true, view('Smart'), mem), { operatingMode: 'Expulsion', fanSpeed: 'Low' });
  assert.deepEqual(d.commandFor('mode-manual_heat_recovery', true, view('Smart'), mem), { operatingMode: 'ManualHeatRecovery', fanSpeed: 'Low' });
  // modes in which the unit chooses its step carry none
  assert.deepEqual(d.commandFor('mode-night', true, view('ManualHeatRecovery'), mem), { operatingMode: 'Night' });
  assert.deepEqual(d.commandFor('mode-expulsion', false, view('Expulsion'), { base: 'Auto', autoBase: 'Auto', fan: 'Low' }), { operatingMode: 'Auto' });
  assert.deepEqual(d.commandFor('mode-expulsion', true, view('Smart'), { fan: 'Turbo' }), { operatingMode: 'Expulsion' });
});

test('commands: Smart and Auto cannot be switched off while they are the normal operation, Manual leads to them', () => {
  assert.equal(d.commandFor('mode-smart', false, view('Smart'), { base: 'Smart', autoBase: 'Smart' }), null);
  assert.equal(d.commandFor('mode-auto', false, view('Auto'), { base: 'Auto', autoBase: 'Auto' }), null);
  assert.equal(d.commandFor('mode-smart', false, view('Smart', { lastOperatingMode: 'Night' }), {}), null);
  // nothing remembered, the unit ran in Auto before: Smart off leads there
  assert.deepEqual(d.commandFor('mode-smart', false, view('Smart', { lastOperatingMode: 'Auto' }), {}), { operatingMode: 'Auto' });
  assert.deepEqual(d.commandFor('mode-manual_heat_recovery', false, view('ManualHeatRecovery'), { base: 'ManualHeatRecovery', autoBase: 'Auto' }), { operatingMode: 'Auto' });
  assert.deepEqual(d.commandFor('mode-manual_heat_recovery', false, view('ManualHeatRecovery', { lastOperatingMode: 'Night' }), {}), { operatingMode: 'Smart' });
});

test('commands: a fan switch off lets the unit choose again', () => {
  const manual = view('ManualHeatRecovery', { fanSpeed: 'High', lastOperatingMode: 'Night' });
  assert.deepEqual(d.commandFor('fan-high', false, manual, { base: 'ManualHeatRecovery', autoBase: 'Auto' }), { operatingMode: 'Auto' });
  assert.deepEqual(d.commandFor('fan-high', false, manual, {}), { operatingMode: 'Smart' });
  assert.deepEqual(d.commandFor('fan-high', false, view('Expulsion', { fanSpeed: 'High', lastOperatingMode: 'Auto' }), {}), { operatingMode: 'Auto' });
  // another step is fixed, or the unit chooses itself: nothing to send
  assert.equal(d.commandFor('fan-low', false, manual, {}), null);
  assert.equal(d.commandFor('fan-high', false, view('Smart', { fanSpeed: 'High' }), {}), null);
  assert.equal(d.commandFor('fan-high', false, null, {}), null);
});

test('every command of a switch can be sent: the Account makes complete settings of it', () => {
  const bases = [];
  for (const mode of OPERATING_MODES) for (const fan of ['Low', 'Medium', 'High', 'Night', 'Turbo']) bases.push(view(mode, { fanSpeed: fan, lastOperatingMode: 'Smart', lightSensorLevel: 'Low' }));
  let count = 0;
  for (const base of bases) {
    for (const kind of ALL_KINDS) {
      for (const on of [true, false]) {
        const wanted = d.commandFor(kind, on, base, d.remember({}, base));
        if (!wanted) continue;
        const sent = planCommand(base, wanted, {});
        assert.ok(OPERATING_MODES.includes(sent.operatingMode) && FAN_SPEEDS.includes(sent.fanSpeed), `${kind} ${on} from ${base.operatingMode}/${base.fanSpeed}`);
        // after the command the switch is where it was asked to be
        const after = { ...base, ...sent };
        if (kind !== 'ventilation' || on === false) assert.equal(d.switchOn(kind, after), on, `${kind} ${on} from ${base.operatingMode}/${base.fanSpeed} -> ${sent.operatingMode}/${sent.fanSpeed}`);
        count++;
      }
    }
  }
  assert.ok(count > 900, String(count));
});

test('climate: averaged values first, current reading until there is a mean', () => {
  const c1 = d.featuresOf('climate', { temperature: 20.04, humidity: 55.4, temperatureAvg: null, humidityAvg: null }, true);
  assert.deepEqual(c1, [{ type: 'actualTemperature', actualTemperature: 20 }, { type: 'humidity', humidity: 55 }, { type: 'maintenance', unreach: false }]);
  const c2 = d.featuresOf('climate', { temperature: 12, humidity: 80, temperatureAvg: 21.26, humidityAvg: 48.6 }, true);
  assert.equal(c2[0].actualTemperature, 21.3);
  assert.equal(c2[1].humidity, 49);
});

test('climate: values outside the ranges of the Connect API are not sent', () => {
  const c = d.featuresOf('climate', { temperature: 75, humidity: 130 }, true);
  assert.deepEqual(c[0], { type: 'actualTemperature' });
  assert.deepEqual(c[1], { type: 'humidity', humidity: 100 });
  const n = d.featuresOf('climate', { temperature: null, humidity: NaN }, true);
  assert.deepEqual(n.slice(0, 2), [{ type: 'actualTemperature' }, { type: 'humidity' }]);
  const neg = d.featuresOf('climate', { temperature: -51, humidity: -3 }, true);
  assert.deepEqual(neg.slice(0, 2), [{ type: 'actualTemperature' }, { type: 'humidity', humidity: 0 }]);
});

test('names and models', () => {
  assert.equal(d.nameOf({ serial: 'X', name: '  ', room: 'Bad' }), 'Bad');
  assert.equal(d.nameOf({ serial: 'X', name: '' }), 'Ambientika X');
  assert.equal(d.modelOf({ type: 'Office' }), 'Ambientika OFFICE');
  assert.equal(d.modelOf({}), 'Ambientika SMART');
  assert.equal(d.deviceOf(slave, 'climate', null, true, 'de').friendlyName, 'Kind Raumklima');
});

test('options from the stored configuration', () => {
  assert.deepEqual(d.cleanOptions(undefined), { modes: d.DEFAULT_MODES, fan: true });
  assert.deepEqual(d.cleanOptions({ modes: [], fan: false }), { modes: [], fan: false });
  assert.deepEqual(d.cleanOptions({ modes: ['night', 'x', 'smart'], fan: 'yes' }), { modes: ['smart', 'night'], fan: false });
});

test('feature key changes only with the values', () => {
  const a = d.featureKey([{ type: 'humidity', humidity: 50 }]);
  assert.equal(a, d.featureKey([{ humidity: 50, type: 'humidity' }]));
  assert.notEqual(a, d.featureKey([{ type: 'humidity', humidity: 51 }]));
});
