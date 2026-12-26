const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { test } = require('node:test');
const { expo } = require('../app.json');
const { preview } = require('../eas.json').build;
const source = fs.readFileSync(require.resolve('../components/OtaUpdateManager.tsx'), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });

test('the signed internal APK uses its own runtime and the public shop APIs', () => {
  assert.equal(expo.version, require('../package.json').version);
  assert.equal(expo.runtimeVersion.policy, 'appVersion');
  assert.equal(expo.updates.url, 'https://u.expo.dev/' + expo.extra.eas.projectId);
  assert.equal(expo.updates.enabled, true);
  assert.equal(expo.updates.checkAutomatically, 'ON_LOAD');
  assert.equal(expo.updates.fallbackToCacheTimeout, 0);
  assert.equal(preview.channel, 'preview');
  assert.equal(preview.android.buildType, 'apk');
  assert.equal(preview.env.EXPO_PUBLIC_SHOP_API_URL, 'https://cubisshop.ro/shop-api');
  assert.equal(preview.env.EXPO_PUBLIC_API_URL, 'https://cubisshop.ro/shop-api/crm/api.php');
  assert.match(fs.readFileSync(require.resolve('../app/_layout.tsx'), 'utf8'), /<OtaUpdateManager \/>/);
});

function mount({ os = 'android', dev = false, ...overrides } = {}) {
  let now = 0, onChange, cleanup;
  const calls = [];
  const updates = {
    isEnabled: true,
    checkForUpdateAsync: async () => ({ isAvailable: true }),
    fetchUpdateAsync: async () => calls.push('fetch'),
    reloadAsync: async () => calls.push('reload'),
    ...overrides,
  };
  const modules = {
    react: { useEffect(effect) { cleanup = effect(); } },
    'react-native': { Platform: { OS: os }, AppState: {
      addEventListener(event, handler) {
        assert.equal(event, 'change');
        onChange = handler;
        return { remove() { onChange = undefined; } };
      },
    } },
    'expo-updates': updates,
  };
  const exports = {};
  vm.runInNewContext(outputText, { exports, __DEV__: dev, Date: { now: () => now }, require: id => modules[id] });
  exports.default();
  return {
    calls, cleanup,
    change(minutes, state = 'active') {
      now += minutes * 60_000;
      onChange?.(state);
      return new Promise(resolve => setImmediate(resolve));
    },
  };
}

test('return from background, offline retry and no forced restart', async () => {
  let checks = 0;
  const app = mount({ async checkForUpdateAsync() {
    if (++checks === 1) throw Error('offline');
    return { isAvailable: true };
  } });
  await app.change(4);
  await app.change(1, 'background');
  assert.equal(checks, 0);
  await app.change(0);
  await app.change(1);
  assert.equal(checks, 1);
  await app.change(4);
  await app.change(10);
  assert.equal(checks, 2);
  assert.deepEqual(app.calls, ['fetch']);
});

test('no competing checks and no download after unmount', async () => {
  let checks = 0, resolve;
  const app = mount({ checkForUpdateAsync() { checks++; return new Promise(done => { resolve = done; }); } });
  await app.change(5);
  await app.change(10);
  app.cleanup();
  resolve({ isAvailable: true });
  await app.change(5);
  assert.equal(checks, 1);
  assert.deepEqual(app.calls, []);
});

test('disabled, web, development and emergency launches are skipped', async () => {
  for (const settings of [{ dev: true }, { os: 'web' }, { isEnabled: false }, { isEmergencyLaunch: true }]) {
    const app = mount(settings);
    await app.change(15);
    assert.deepEqual(app.calls, []);
    assert.equal(app.cleanup, undefined);
  }
});
