'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const repositoryRoot = path.join(root, '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const workflow = fs.readFileSync(path.join(repositoryRoot, '.github', 'workflows', 'electron-release.yml'), 'utf8');

assert.deepEqual(packageJson.build.publish, [{
  provider: 'github',
  owner: 'CAB-IT-EXPERT',
  repo: 'cubisshop.ro',
  releaseType: 'release',
}]);
assert.equal(packageJson.version, '1.2.71');
assert.match(main, /autoUpdater\.autoDownload = true;/);
assert.match(main, /setupAutoUpdater\(\);\s*\n\s*createWindow\(\);/);
assert.match(main, /\[4000, 25000, 90000\]/);
assert.match(main, /5 \* 60 \* 1000/);
assert.doesNotMatch(main, /DESKTOP_UPDATES_ENABLED|Actualizările sunt dezactivate/);
assert.match(workflow, /push:\s*\n\s*tags:\s*\n\s*- ["']v\*["']/);
assert.match(workflow, /gh release create/);

console.log('updater_config_test: OK');
