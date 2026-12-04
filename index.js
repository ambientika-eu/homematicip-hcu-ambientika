'use strict';

/**
 * Entry point.
 *
 * Installed on the HCU (container) nothing needs to be set: the plugin connects to
 * wss://host.containers.internal:9001 with the token in /TOKEN and keeps its data in /data.
 *
 * Run remotely during development (HCU in developer mode, WebSocket exposed):
 *   HCU_URL=wss://hcu1-XXXX.local:9001 HCU_TOKEN=<token> DATA_DIR=./data node index.js
 */

const fs = require('fs');
const { AmbientikaHcuPlugin } = require('./src/plugin');
const metadata = require('./metadata.json');

const env = process.env;
const pluginId = env.PLUGIN_ID || metadata.pluginId;
const url = env.HCU_URL || 'wss://host.containers.internal:9001';
const tokenFile = env.HCU_TOKEN_FILE || '/TOKEN';
let token = env.HCU_TOKEN || '';
if (!token) {
  try {
    token = fs.readFileSync(tokenFile, 'utf8').trim();
  } catch (e) {
    console.error(`No token: ${tokenFile} cannot be read (${e.message}). Set HCU_TOKEN or HCU_TOKEN_FILE when running outside the HCU.`);
    process.exit(1);
  }
}

const plugin = new AmbientikaHcuPlugin({
  pluginId,
  url,
  token,
  dataDir: env.DATA_DIR || '/data',
  ambientikaHost: env.AMBIENTIKA_HOST || undefined,
});
console.log(`${new Date().toISOString()} Ambientika for Homematic IP ${metadata.version}`);
plugin.start();

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    plugin.stop();
    setTimeout(() => process.exit(0), 200);
  });
}
process.on('unhandledRejection', (e) => console.error(new Date().toISOString(), 'Unhandled:', e));
