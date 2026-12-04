'use strict';

/**
 * Smoke test of the files inside the built image, run as a separate process the way
 * the HCU starts it (index.js, token from a file, data in its own folder), against
 * the stand-ins of the HCU and the Ambientika cloud.
 *
 *   node test/smoke-image.js <folder with the /app of the image>
 */

const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startFakeCloud } = require('./fake-cloud');
const { FakeHcu } = require('./fake-hcu');

const APP = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const TOKEN = 'A1B2C3D4E5F60718293A4B5C6D7E8F90A1B2C3D4E5F60718293A4B5C6D7E8F90';
const until = async (fn, ms, what) => {
  const end = Date.now() + ms;
  while (!(await fn())) {
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await new Promise((r) => setTimeout(r, 50));
  }
};

(async () => {
  const meta = JSON.parse(fs.readFileSync(path.join(APP, 'metadata.json'), 'utf8'));
  const cloud = await startFakeCloud();
  const hcu = await new FakeHcu({ pluginId: meta.pluginId, token: TOKEN }).start();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hcu-smoke-'));
  fs.writeFileSync(path.join(dir, 'TOKEN'), `${TOKEN}\n`);
  fs.mkdirSync(path.join(dir, 'data'));
  const out = [];
  const child = spawn(process.execPath, ['index.js'], {
    cwd: APP,
    env: { PATH: process.env.PATH, HCU_URL: hcu.url, HCU_TOKEN_FILE: path.join(dir, 'TOKEN'), DATA_DIR: path.join(dir, 'data'), AMBIENTIKA_HOST: cloud.url },
  });
  child.stdout.on('data', (d) => out.push(String(d)));
  child.stderr.on('data', (d) => out.push(String(d)));
  const steps = [];
  const step = (s) => {
    steps.push(s);
    console.log(`ok   ${s}`);
  };
  try {
    await hcu.waitFor((m) => m.type === 'PLUGIN_STATE_RESPONSE' && m.body.pluginReadinessStatus === 'CONFIG_REQUIRED', 8000, 'CONFIG_REQUIRED');
    step('starts as installed plugin, token from file, asks for configuration');
    const m = hcu.mark();
    hcu.send('CONFIG_UPDATE_REQUEST', { languageCode: 'de', properties: { email: cloud.USER, password: cloud.PASSWORD } });
    await hcu.waitFor((x) => x.type === 'CONFIG_UPDATE_RESPONSE' && x.body.status === 'APPLIED', 15000, 'APPLIED', m);
    step('login accepted in HCUweb');
    const disc = await hcu.waitFor((x) => x.type === 'DISCOVER_RESPONSE' && x.body.success, 15000, 'discovery', m);
    assert.equal(disc.body.devices.length, 21);
    step(`discovery offers ${disc.body.devices.length} devices`);
    await hcu.includeAll();
    const r = await hcu.request('CONTROL_REQUEST', { deviceId: 'A0B1C2D3E402::ventilation', features: [{ type: 'switchState', on: false }] }, 'CONTROL_RESPONSE', 15000);
    assert.equal(r.body.success, true);
    assert.equal(cloud.unit('A0B1C2D3E402').status.operatingMode, 'Off');
    step('switching off in the Homematic IP app reaches the unit');
    await until(() => hcu.value('A0B1C2D3E402::ventilation', 'switchState', 'on') === false, 15000, 'status event');
    step('switch state comes back as STATUS_EVENT');
    const night = await hcu.request('CONTROL_REQUEST', { deviceId: 'A0B1C2D3E404::mode-night', features: [{ type: 'switchState', on: true }] }, 'CONTROL_RESPONSE', 15000);
    assert.equal(night.body.success, true);
    assert.equal(cloud.unit('A0B1C2D3E404').status.operatingMode, 'Night');
    await until(() => hcu.switchesOn('A0B1C2D3E404').join() === 'mode-night,ventilation', 15000, 'night switch on, smart switch off');
    step('mode switch sets the operating mode, the other mode switch goes off');
    await hcu.request('CONTROL_REQUEST', { deviceId: 'A0B1C2D3E404::fan-high', features: [{ type: 'switchState', on: true }] }, 'CONTROL_RESPONSE', 15000);
    assert.equal(cloud.unit('A0B1C2D3E404').status.operatingMode, 'ManualHeatRecovery');
    assert.equal(cloud.unit('A0B1C2D3E404').status.fanSpeed, 'High');
    await until(() => hcu.switchesOn('A0B1C2D3E404').join() === 'fan-high,ventilation', 15000, 'fan switch on');
    step('fan switch fixes the fan speed');
    cloud.set('A0B1C2D3E404', { filtersStatus: 'Bad' });
    await until(() => hcu.userMessages.has('ambientika-filter-A0B1C2D3E404'), 60000, 'filter note');
    hcu.ack('ambientika-filter-A0B1C2D3E404', 'YES');
    await until(() => cloud.unit('A0B1C2D3E404').status.filtersStatus === 'Good' && !hcu.userMessages.has('ambientika-filter-A0B1C2D3E404'), 15000, 'filter reset');
    step('filter note in the app, Yes resets the filter counter');
    assert.equal(fs.statSync(path.join(dir, 'data', 'config.json')).mode & 0o777, 0o600);
    step('login stored in the data folder, readable by the plugin only');
    child.kill('SIGTERM');
    const code = await new Promise((res) => child.on('exit', (c) => res(c)));
    assert.equal(code, 0);
    step('stops cleanly on SIGTERM');
    assert.deepEqual(hcu.violations, []);
    step('no message off the Connect API documentation');
    console.log(`\n${steps.length} of ${steps.length} checks passed`);
  } catch (e) {
    console.error(`FAIL ${e.message}\n--- plugin output ---\n${out.join('')}\n--- violations ---\n${hcu.violations.join('\n')}`);
    process.exitCode = 1;
    child.kill('SIGKILL');
  } finally {
    await hcu.stop();
    await cloud.stop();
  }
})();
