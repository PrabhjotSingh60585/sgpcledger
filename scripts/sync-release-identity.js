#!/usr/bin/env node
/**
 * Single Version Authority Synchronizer
 * Reads config/release-identity.json and synchronizes package.json,
 * version.json, public/version.json, and src/lib/desktop-release-manifest.ts.
 */
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const identityPath = path.join(rootDir, 'config', 'release-identity.json');
const identity = JSON.parse(fs.readFileSync(identityPath, 'utf8'));

// 1. Sync package.json
const pkgPath = path.join(rootDir, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
if (pkg.version !== identity.version) {
  pkg.version = identity.version;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
}

// 2. Sync version.json and public/version.json
for (const rel of ['version.json', path.join('public', 'version.json')]) {
  const full = path.join(rootDir, rel);
  if (!fs.existsSync(full)) continue;
  const data = JSON.parse(fs.readFileSync(full, 'utf8'));
  data.version = identity.version;
  data.buildNumber = identity.buildNumber;
  data.upgradeCode = identity.upgradeCode;
  data.minimumSupportedVersion = identity.minimumSupportedVersion;
  fs.writeFileSync(full, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

// 3. Sync src/lib/desktop-release-manifest.ts
const manifestTsPath = path.join(rootDir, 'src', 'lib', 'desktop-release-manifest.ts');
if (fs.existsSync(manifestTsPath)) {
  let ts = fs.readFileSync(manifestTsPath, 'utf8');
  ts = ts.replace(
    /export const CURRENT_APP_VERSION = '[^']+';/,
    `export const CURRENT_APP_VERSION = '${identity.version}';`
  );
  ts = ts.replace(
    /export const CURRENT_BUILD_NUMBER = '[^']+';/,
    `export const CURRENT_BUILD_NUMBER = '${identity.buildNumber}';`
  );
  if (identity.edition) {
    ts = ts.replace(
      /export const PRODUCT_EDITION = '[^']+';/,
      `export const PRODUCT_EDITION = '${identity.edition}';`
    );
  }
  fs.writeFileSync(manifestTsPath, ts, 'utf8');
}

// 4. Sync main.js
const mainJsPath = path.join(rootDir, 'main.js');
if (fs.existsSync(mainJsPath)) {
  let mainJs = fs.readFileSync(mainJsPath, 'utf8');
  mainJs = mainJs.replace(
    /const CURRENT_BUILD_NUMBER = '[^']+';/,
    `const CURRENT_BUILD_NUMBER = '${identity.buildNumber}';`
  );
  fs.writeFileSync(mainJsPath, mainJs, 'utf8');
}

console.log(`[ReleaseIdentity] Synchronized v${identity.version} (${identity.buildNumber})`);
