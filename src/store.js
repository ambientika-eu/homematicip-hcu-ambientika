'use strict';

/**
 * What the plugin keeps in /data, the folder of the container that survives
 * restarts and updates: the login (config.json) and the devices included in
 * the Homematic IP system (included.json). Written to a temporary file first,
 * then renamed, so a power cut never leaves half a file.
 */

const fs = require('fs');
const path = require('path');

/**
 * modes: ids of the operating modes with a switch (src/devices.js); null = the default choice.
 * fan: switches for the fan steps. filterMessage: note in the app when the filters need cleaning.
 */
const DEFAULT_CONFIG = { email: '', password: '', language: 'de', modes: null, fan: true, filterMessage: true, broker: '', mqttUser: '', mqttPassword: '' };

class Store {
  /**
   * @param {string} dir folder for the files
   * @param {{log?: Function}} [options]
   */
  constructor(dir, options = {}) {
    this.dir = dir;
    this.log = options.log || (() => {});
  }

  file(name) {
    return path.join(this.dir, name);
  }

  read(name, fallback) {
    try {
      const data = JSON.parse(fs.readFileSync(this.file(name), 'utf8'));
      return data;
    } catch (e) {
      if (e.code !== 'ENOENT') this.log(`${name} cannot be read (${e.message}), starting without it`);
      return fallback;
    }
  }

  write(name, data) {
    fs.mkdirSync(this.dir, { recursive: true });
    const target = this.file(name);
    const tmp = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, target);
  }

  /** @returns {{email: string, password: string, language: string}} */
  loadConfig() {
    const raw = this.read('config.json', {});
    const cfg = { ...DEFAULT_CONFIG };
    if (raw && typeof raw === 'object') {
      if (typeof raw.email === 'string') cfg.email = raw.email;
      if (typeof raw.password === 'string') cfg.password = raw.password;
      if (typeof raw.language === 'string') cfg.language = raw.language;
      // A config.json of version 1.0.0 has none of these: the defaults apply.
      if (Array.isArray(raw.modes)) cfg.modes = raw.modes.filter((x) => typeof x === 'string');
      if (typeof raw.fan === 'boolean') cfg.fan = raw.fan;
      if (typeof raw.filterMessage === 'boolean') cfg.filterMessage = raw.filterMessage;
      // Since 1.2.0: the units from an MQTT broker instead of the cloud.
      for (const key of ['broker', 'mqttUser', 'mqttPassword']) if (typeof raw[key] === 'string') cfg[key] = raw[key];
    }
    return cfg;
  }

  saveConfig(cfg) {
    this.write('config.json', {
      email: cfg.email,
      password: cfg.password,
      language: cfg.language,
      modes: cfg.modes,
      fan: cfg.fan,
      filterMessage: cfg.filterMessage,
      broker: cfg.broker || '',
      mqttUser: cfg.mqttUser || '',
      mqttPassword: cfg.mqttPassword || '',
    });
  }

  /** Serials whose "clean the filters" note was shown and that have not reported clean filters since. */
  loadFilterAsked() {
    const raw = this.read('filter.json', []);
    return new Set(Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : []);
  }

  saveFilterAsked(set) {
    this.write('filter.json', [...set].sort());
  }

  /** @returns {Set<string>} */
  loadIncluded() {
    const raw = this.read('included.json', []);
    return new Set(Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : []);
  }

  saveIncluded(set) {
    this.write('included.json', [...set].sort());
  }
}

module.exports = { Store, DEFAULT_CONFIG };
