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
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
assert.match(packageJson.version, /^\d+\.\d+\.\d+$/);
assert.equal(lock.version, packageJson.version);
assert.equal(lock.packages[''].version, packageJson.version);
const state = { updateState: { status: 'idle' }, updateCheckInFlight: false, updateDownloadInFlight: false };
const busy = require('node:vm').runInNewContext(
  main.slice(main.indexOf('function updateInProgress('), main.indexOf('function runAutomaticUpdateCheck(')) + '\nupdateInProgress',
  state
);
for (const status of ['available', 'downloading', 'downloaded', 'installing']) {
  state.updateState.status = status;
  assert.equal(busy(), true, 'Preserve the active update during ' + status);
}
state.updateState.status = 'error';
assert.equal(busy(), false, 'Allow retry after an error');
state.updateCheckInFlight = true;
assert.equal(busy(), true);
assert.match(main, /if \(updateInProgress\(\)\) return \{ \.\.\.updateState \};/);
assert.match(main, /autoUpdater\.autoDownload = true;/);
assert.match(main, /autoUpdater\.disableDifferentialDownload = false;/);
assert.match(main, /autoUpdater\.autoInstallOnAppQuit = true;/);
assert.match(main, /autoUpdater\.autoRunAppAfterInstall = false;/);
assert.match(main, /autoUpdater\.quitAndInstall\(true, true\)/);
assert.match(main, /powerMonitor\.on\('resume'/);
assert.match(main, /app\.on\('browser-window-focus'/);
assert.match(main, /setupAutoUpdater\(\);\s*\n\s*createWindow\(\);/);
assert.match(main, /\[4000, 25000, 90000\]/);
assert.match(main, /2 \* 60 \* 1000/);
let now = 100000;
let checks = 0;
const context = {
  app: { isPackaged: true },
  autoUpdater: { checkForUpdates: async () => { checks += 1; } },
  Date: { now: () => now },
  updateState: { status: 'idle' },
  lastUpdateCheckAt: 0,
  updateDownloadInFlight: false,
  updateCheckInFlight: false,
};
const check = require('node:vm').runInNewContext(
  main.slice(main.indexOf('function updateInProgress('), main.indexOf("ipcMain.handle('app-update:get-state'")) + '\nrunAutomaticUpdateCheck',
  context
);
check('focus');
check('startup-1');
assert.equal(checks, 1, 'No overlapping checks');
context.updateCheckInFlight = false;
now += 5000;
check('resume');
assert.equal(checks, 1, 'Throttle focus and resume');
check('startup-2');
assert.equal(checks, 2, 'Quick startup retry bypasses focus throttle');
context.updateCheckInFlight = false;
now += 60000;
context.updateState.status = 'downloaded';
check('focus');
assert.equal(checks, 2, 'Preserve the pending installer');
context.updateState.status = 'current';
check('resume');
assert.equal(checks, 3, 'Check on resume when due');
assert.doesNotMatch(main, /DESKTOP_UPDATES_ENABLED|Actualizările sunt dezactivate/);
assert.match(workflow, /push:\s*\n\s*tags:\s*\n\s*- ["']v\*["']/);
assert.match(workflow, /gh release create/);

console.log('updater_config_test: OK');
