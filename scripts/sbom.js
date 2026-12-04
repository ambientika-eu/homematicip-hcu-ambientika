'use strict';

/**
 * Writes the list of software in the plugin image as plain text (SBOM.txt), as eQ-3
 * asks for when a plugin is handed in for certification.
 *
 *   node scripts/sbom.js <out file> [base image digest] [Node.js version of the base image]
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'metadata.json'), 'utf8'));
const dockerfile = fs.readFileSync(path.join(ROOT, 'Dockerfile'), 'utf8');
const base = (dockerfile.match(/^FROM\s+(?:--platform=\S+\s+)?(\S+)/m) || [])[1] || 'unknown';
const [out, digest, node] = process.argv.slice(2);

const lines = [
  `SBOM - ${meta.friendlyName.en} for Homematic IP (${meta.pluginId})`,
  `Version: ${pkg.version}`,
  `Supplier: ${meta.issuer}, ${pkg.homepage}`,
  `Created: ${new Date().toISOString().slice(0, 10)}`,
  '',
  'Plugin',
  `  ${pkg.name} ${pkg.version}, license ${pkg.license}, source ${pkg.repository.url}`,
  '',
  'Base image',
  `  ${base}${digest ? ` (${digest})` : ''}`,
  `  Node.js ${node || 'as shipped in the base image'}, Alpine Linux as shipped in the base image`,
  '',
  'npm packages in the image (production dependencies, from package-lock.json)',
];
const packages = Object.entries(lock.packages || {})
  .filter(([name, p]) => name.startsWith('node_modules/') && !p.dev)
  .map(([name, p]) => `  ${name.replace(/^.*node_modules\//, '')} ${p.version}, license ${p.license || 'see package'}, ${p.resolved || ''}${p.integrity ? `, ${p.integrity}` : ''}`);
lines.push(...(packages.length ? packages.sort() : ['  none']));
lines.push('', 'Network connections of the plugin', '  Connect API of the Home Control Unit (wss://host.containers.internal:9001)', '  Ambientika cloud (https://app.ambientika.eu:4521), with the login of the Ambientika app', '');
const text = lines.join('\n');
if (out) fs.writeFileSync(out, text);
else process.stdout.write(text);
