'use strict';

/** Shortened times for the Account and the plugin, and helpers for the tests. */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { TIMING } = require('../lib/account');
const { PLUGIN_TIMING } = require('../src/plugin');

Object.assign(TIMING, {
  pollS: 0.3,
  unitsIntervalS: 600,
  retryFirstS: 0.2,
  retryMaxS: 0.8,
  retryRejectedFirstS: 0.3,
  retryRejectedMaxS: 0.6,
  afterCommandS: 0.25,
  confirmS: 1.5,
  confirmEveryS: 0.3,
  resetVerifyS: 0.3,
  requestS: 0.8,
});
Object.assign(PLUGIN_TIMING, {
  reconnectFirstS: 0.1,
  reconnectMaxS: 0.4,
  pingS: 0.3,
  pongS: 0.3,
  discoverWaitS: 3,
  loginCheckS: 1,
  mqttSettleMs: 120,
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Waits until fn() is true; fails after the time limit. */
async function until(fn, ms = 4000, what = 'condition') {
  const end = Date.now() + ms;
  for (;;) {
    if (await fn()) return;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(20);
  }
}

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'hcu-ambientika-'));
}

module.exports = { TIMING, PLUGIN_TIMING, sleep, until, tmpDir };
