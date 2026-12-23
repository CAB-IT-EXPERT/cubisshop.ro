// Run before packaging. The OS launcher and native splash are embedded resources.
const fs = require('node:fs/promises');
const path = require('node:path');
const service = 'https://cubisshop.ro/shop-api/';
const request = async url => {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: 'error' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res;
};

async function prepare(platform) {
  if (!['expo', 'electron'].includes(platform)) throw new Error('Use expo or electron.');
  const desktop = platform === 'electron';
  const directory = path.join(__dirname, desktop ? 'electron-app' : '', '.build-branding');
  const defaults = path.join(__dirname, desktop ? 'electron-app/assets' : 'assets/images');
  const slots = desktop ? ['icon'] : ['icon', 'logo'];
  let brand = {};
  try {
    brand = await (await request(service + 'branding-api.php')).json();
  } catch (error) {
    console.warn('Using bundled artwork for offline build.', error.message);
  }
  await fs.mkdir(directory, { recursive: true });
  for (const key of slots) {
    const target = path.join(directory, key + '.png');
    const url = brand?.[key];
    if (!url) {
      await fs.copyFile(path.join(defaults, 'cubis-shop-' + key + '.png'), target);
      continue;
    }
    const prefix = service + 'uploads/branding/' + key + '-';
    if (!url.startsWith(prefix) || !/^[a-f0-9]{32}\.png$/.test(url.slice(prefix.length))) throw new Error('Unexpected artwork URL');
    const data = Buffer.from(await (await request(url)).arrayBuffer());
    if (data.length < 24 || data.length > 5 * 1024 * 1024 ||
        data.toString('hex', 0, 8) !== '89504e470d0a1a0a') {
      throw new Error('Invalid PNG for ' + key);
    }
    const width = data.readUInt32BE(16);
    const height = data.readUInt32BE(20);
    const horizontal = width >= 200 && width <= 2400 && width >= 4 * height && width <= 5 * height;
    const valid = key === 'icon' ? width === 1024 && height === 1024 : horizontal || (width === 1200 && height === 800);
    if (!valid) throw new Error('Invalid PNG dimensions for ' + key);
    await fs.writeFile(target, data);
  }
}

if (require.main === module) prepare(process.argv[2]).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
module.exports = prepare;
