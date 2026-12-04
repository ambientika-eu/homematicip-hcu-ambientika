'use strict';

/**
 * Ambientika units as Homematic IP plugin devices (Connect API 1.0.1).
 *
 * The Connect API has no device type for a fan and no feature for a choice of
 * several values. So everything a unit can be set to becomes a switch of its own,
 * and the switches of one unit behave like the buttons of a radio:
 *
 *   <serial>::ventilation      SWITCH          ventilation on / off
 *                                              on: the unit's last operating mode, Smart when there is none
 *                                              off: operating mode Off
 *   <serial>::mode-<mode>      SWITCH          one per operating mode (Smart, Night, Away ...)
 *                                              on: the unit runs in this mode; off: back to normal operation
 *   <serial>::fan-<step>       SWITCH          one per fan step (1, 2, 3)
 *                                              on: fixed step (manual heat recovery when the unit chose
 *                                              its step itself); off: the unit chooses its step again
 *   <serial>::climate          CLIMATE_SENSOR  temperature and humidity of the room
 *
 * Every switch takes an on time (onTime): on for that many seconds, then off again.
 *
 * A Slave runs with the Master of its zone and is set with it, so it gets the
 * climate sensor only. Temperature and humidity are the averaged values: the unit
 * reverses its airflow about every minute, so its sensor sees room air and outdoor
 * air in turn; the mean over 30 minutes is the room value. Until there is a mean,
 * the current reading is shown.
 *
 * Which mode and fan switches are offered is chosen in HCUweb (options).
 *
 * Pure functions, no I/O.
 */

const { textsFor } = require('./texts');
const { UNIT_CHOOSES_FAN } = require('../lib/account');

const KIND_VENTILATION = 'ventilation';
const KIND_CLIMATE = 'climate';
const MODE_PREFIX = 'mode-';
const FAN_PREFIX = 'fan-';
const SEPARATOR = '::';

/**
 * Operating modes with a switch: id -> name in the cloud. The ids are the ones of
 * the Home Assistant integration and the Homey app; they are part of the device ids
 * and must never change. The order is the one of HCUweb and of the discovery.
 */
const MODES = {
  smart: 'Smart',
  auto: 'Auto',
  manual_heat_recovery: 'ManualHeatRecovery',
  night: 'Night',
  away_home: 'AwayHome',
  surveillance: 'Surveillance',
  timed_expulsion: 'TimedExpulsion',
  expulsion: 'Expulsion',
  intake: 'Intake',
  master_slave_flow: 'MasterSlaveFlow',
  slave_master_flow: 'SlaveMasterFlow',
};
/** Fan steps with a switch: id -> name in the cloud. */
const FANS = { low: 'Low', medium: 'Medium', high: 'High' };

/** The switches offered when nothing else was chosen in HCUweb. */
const DEFAULT_MODES = ['smart', 'night', 'away_home', 'timed_expulsion'];
const DEFAULT_OPTIONS = { modes: DEFAULT_MODES, fan: true };

function deviceId(serial, kind) {
  return `${serial}${SEPARATOR}${kind}`;
}

/**
 * What a kind stands for, or null for a kind this plugin does not know.
 *
 * @returns {{type: 'power'}|{type: 'climate'}|{type: 'mode', id: string, mode: string}|{type: 'fan', id: string, fan: string}|null}
 */
function kindInfo(kind) {
  if (kind === KIND_VENTILATION) return { type: 'power' };
  if (kind === KIND_CLIMATE) return { type: 'climate' };
  if (typeof kind !== 'string') return null;
  if (kind.startsWith(MODE_PREFIX)) {
    const id = kind.slice(MODE_PREFIX.length);
    return Object.prototype.hasOwnProperty.call(MODES, id) ? { type: 'mode', id, mode: MODES[id] } : null;
  }
  if (kind.startsWith(FAN_PREFIX)) {
    const id = kind.slice(FAN_PREFIX.length);
    return Object.prototype.hasOwnProperty.call(FANS, id) ? { type: 'fan', id, fan: FANS[id] } : null;
  }
  return null;
}

/** [serial, kind] of a device id, or null for an id this plugin did not make. */
function parseDeviceId(id) {
  if (typeof id !== 'string') return null;
  const i = id.lastIndexOf(SEPARATOR);
  if (i <= 0) return null;
  const serial = id.slice(0, i);
  const kind = id.slice(i + SEPARATOR.length);
  if (!kindInfo(kind)) return null;
  return [serial, kind];
}

function isSlaveRole(role) {
  return typeof role === 'string' && role.toLowerCase().startsWith('slave');
}

function num(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Model as the Homematic IP app shows it, e.g. "Ambientika SMART". */
function modelOf(unit) {
  const type = unit && typeof unit.type === 'string' && unit.type.trim() !== '' ? unit.type.trim() : 'SMART';
  return `Ambientika ${type.toUpperCase()}`.slice(0, 64);
}

function nameOf(unit) {
  const name = unit && typeof unit.name === 'string' ? unit.name.trim() : '';
  if (name !== '') return name.slice(0, 60);
  return unit && unit.room ? String(unit.room).slice(0, 60) : `Ambientika ${unit ? unit.serial : ''}`.trim();
}

/** Options as stored, with everything unknown removed. */
function cleanOptions(options) {
  const o = options && typeof options === 'object' ? options : {};
  const modes = Array.isArray(o.modes) ? Object.keys(MODES).filter((id) => o.modes.includes(id)) : [...DEFAULT_MODES];
  return { modes, fan: o.fan === undefined ? DEFAULT_OPTIONS.fan : o.fan === true };
}

/**
 * The kinds of devices a unit has, from its current role and the switches chosen in HCUweb.
 *
 * @param {object} unit
 * @param {string} [role] the role the unit reports; else the one of the list of units
 * @param {{modes: string[], fan: boolean}} [options]
 */
function kindsOf(unit, role, options) {
  const r = role || (unit && unit.role) || '';
  if (isSlaveRole(r)) return [KIND_CLIMATE];
  const o = cleanOptions(options);
  const kinds = [KIND_VENTILATION];
  for (const id of o.modes) kinds.push(`${MODE_PREFIX}${id}`);
  if (o.fan) for (const id of Object.keys(FANS)) kinds.push(`${FAN_PREFIX}${id}`);
  kinds.push(KIND_CLIMATE);
  return kinds;
}

/**
 * The fan step the unit is fixed to, or null while it is off or chooses its step
 * itself (Smart, Auto, Night, Away, Surveillance).
 */
function fixedFan(view) {
  if (!view || typeof view.operatingMode !== 'string') return null;
  if (view.operatingMode === 'Off' || UNIT_CHOOSES_FAN.has(view.operatingMode)) return null;
  return typeof view.fanSpeed === 'string' ? view.fanSpeed : null;
}

/** Whether the switch of a kind is on; undefined while nothing was read. */
function switchOn(kind, view) {
  const info = kindInfo(kind);
  if (!info || info.type === 'climate' || !view || typeof view.operatingMode !== 'string') return undefined;
  if (info.type === 'power') return view.operatingMode !== 'Off';
  if (info.type === 'mode') return view.operatingMode === info.mode;
  return fixedFan(view) === info.fan;
}

/**
 * The features of one device from what the plugin knows of the unit.
 *
 * @param {string} kind
 * @param {object|null} view what the Account shows for the unit (null: nothing read yet)
 * @param {boolean} reachable
 */
function featuresOf(kind, view, reachable) {
  const maintenance = { type: 'maintenance', unreach: !reachable };
  if (kind !== KIND_CLIMATE) {
    const sw = { type: 'switchState' };
    const on = switchOn(kind, view);
    if (on !== undefined) sw.on = on;
    return [sw, { type: 'onTime' }, maintenance];
  }
  const temp = { type: 'actualTemperature' };
  const hum = { type: 'humidity' };
  if (view) {
    const t = num(view.temperatureAvg) !== null ? view.temperatureAvg : num(view.temperature);
    if (t !== null && t >= -50 && t <= 60) temp.actualTemperature = Math.round(t * 10) / 10;
    const h = num(view.humidityAvg) !== null ? view.humidityAvg : num(view.humidity);
    if (h !== null) hum.humidity = Math.min(100, Math.max(0, Math.round(h)));
  }
  return [temp, hum, maintenance];
}

/** The name of a device in a language, e.g. "Flur Lüftung Nacht". */
function labelOf(unit, kind, lang) {
  const t = textsFor(lang);
  const name = nameOf(unit);
  const info = kindInfo(kind);
  if (info.type === 'climate') return t.climate(name);
  if (info.type === 'mode') return `${t.ventilation(name)} ${t.modes[info.id]}`;
  if (info.type === 'fan') return `${t.ventilation(name)} ${t.fans[info.id]}`;
  return t.ventilation(name);
}

/**
 * One plugin device.
 *
 * @param {object} unit the unit as the cloud lists it
 * @param {string} kind
 * @param {object|null} view
 * @param {boolean} reachable
 * @param {string} lang language of the name
 */
function deviceOf(unit, kind, view, reachable, lang) {
  return {
    deviceId: deviceId(unit.serial, kind),
    deviceType: kind === KIND_CLIMATE ? 'CLIMATE_SENSOR' : 'SWITCH',
    friendlyName: labelOf(unit, kind, lang),
    modelType: modelOf(unit),
    features: featuresOf(kind, view, reachable),
  };
}

/**
 * The modes a unit runs in for good. The others (night, away, extraction ...) are
 * set for a while; when their switch goes off, the unit goes back to one of these.
 */
const AUTO_BASE_MODES = ['Smart', 'Auto'];
const BASE_MODES = [...AUTO_BASE_MODES, 'ManualHeatRecovery'];
const FAN_NAMES = Object.values(FANS);

/**
 * What the plugin remembers of a unit to know where "off" leads back to:
 * base = the last of Smart, Auto and manual heat recovery it ran in,
 * autoBase = the last of Smart and Auto,
 * fan = the last fan step that was fixed.
 *
 * The unit's own "mode before" is not used for this once something was seen: after
 * night -> away -> night it names "away", and switching night off would turn away on.
 *
 * The fixed step is remembered because a command to the unit always carries a fan
 * step: without it, going back to manual heat recovery after a night would fix
 * whatever step the unit chose itself meanwhile.
 *
 * @param {{base?: string, autoBase?: string, fan?: string}|undefined} memory
 * @param {object|null} view
 * @returns {{base?: string, autoBase?: string, fan?: string}}
 */
function remember(memory, view) {
  const m = { ...(memory || {}) };
  const mode = view && view.operatingMode;
  if (BASE_MODES.includes(mode)) m.base = mode;
  if (AUTO_BASE_MODES.includes(mode)) m.autoBase = mode;
  const fan = fixedFan(view);
  if (FAN_NAMES.includes(fan)) m.fan = fan;
  return m;
}

/**
 * What to send to the unit when a switch is set, as the settings of Account.command().
 * null: nothing to send, the unit is already where the switch asks it to be.
 *
 * - Ventilation: on / off.
 * - Mode switch on: that mode; for a mode with a fixed fan step, with the step fixed last.
 *   Off, while the unit runs in that mode: back to normal operation - the last of Smart,
 *   Auto and manual heat recovery (for the switch of manual heat recovery: the last of
 *   Smart and Auto); Smart when none is known. Smart and Auto themselves cannot be
 *   switched off while they are the normal operation: nothing is sent.
 *   Off for a mode the unit does not run in: nothing.
 * - Fan switch on: that step; Account.command() changes to manual heat recovery when the
 *   unit chose its step itself.
 *   Off, while that step is fixed: the unit chooses again, in the last of Smart and Auto.
 *
 * @param {string} kind
 * @param {boolean} on
 * @param {object|null} view
 * @param {{base?: string, autoBase?: string, fan?: string}} [memory] see remember()
 */
function commandFor(kind, on, view, memory = {}) {
  const info = kindInfo(kind);
  if (!info || info.type === 'climate') return null;
  if (info.type === 'power') return { power: on };
  // Until something was seen: the unit's own "mode before", when it is one to go back to.
  const before = view && typeof view.lastOperatingMode === 'string' ? view.lastOperatingMode : null;
  const autoBase = AUTO_BASE_MODES.includes(memory.autoBase) ? memory.autoBase : AUTO_BASE_MODES.includes(before) ? before : 'Smart';
  const base = BASE_MODES.includes(memory.base) ? memory.base : BASE_MODES.includes(before) ? before : autoBase;
  // A mode with a fixed step is set with the step that was fixed last.
  const set = (mode) => (!UNIT_CHOOSES_FAN.has(mode) && FAN_NAMES.includes(memory.fan) ? { operatingMode: mode, fanSpeed: memory.fan } : { operatingMode: mode });
  if (info.type === 'mode') {
    if (on) return set(info.mode);
    if (!view || view.operatingMode !== info.mode) return null;
    const back = BASE_MODES.includes(info.mode) ? autoBase : base;
    return back === info.mode ? null : set(back);
  }
  if (on) return { fanSpeed: info.fan };
  if (fixedFan(view) !== info.fan) return null;
  return { operatingMode: autoBase };
}

/** Compact key of the feature values, to send only what changed. */
function featureKey(features) {
  return JSON.stringify(features.map((f) => Object.keys(f).sort().map((k) => [k, f[k]])));
}

module.exports = {
  KIND_VENTILATION,
  KIND_CLIMATE,
  MODE_PREFIX,
  FAN_PREFIX,
  MODES,
  FANS,
  DEFAULT_MODES,
  DEFAULT_OPTIONS,
  BASE_MODES,
  AUTO_BASE_MODES,
  remember,
  deviceId,
  kindInfo,
  parseDeviceId,
  isSlaveRole,
  cleanOptions,
  kindsOf,
  fixedFan,
  switchOn,
  featuresOf,
  labelOf,
  deviceOf,
  commandFor,
  featureKey,
  modelOf,
  nameOf,
};
