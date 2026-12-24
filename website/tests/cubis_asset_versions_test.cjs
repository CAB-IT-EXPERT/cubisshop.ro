const assert = require("node:assert/strict");
const { readFileSync, readdirSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");

const root = join(__dirname, "..");
const read = file => readFileSync(join(root, file), "utf8");

test("returning visitors get the same storefront module and stylesheet across pages", () => {
  // The host caches CSS and modules for a week. Updating a shared module also
  // requires refreshing the URL of each entry script that imports it.
  const pages = readdirSync(root).filter(file => file.endsWith(".html"));
  pages.push("download-app-admin-only/index.html");
  const modules = new Set();
  const styles = new Set();
  for (const page of pages) {
    const html = read(page);
    for (const [, version] of html.matchAll(/\/cubis-storefront\.css\?v=([\d-]+)/g)) styles.add(version);
    for (const [, version] of html.matchAll(/\/cubis-storefront\.mjs\?v=([\d-]+)/g)) modules.add(version);
    for (const [, file, entry] of html.matchAll(/src="\/(cubis-[\w-]+\.mjs)\?v=([\d-]+)"/g)) {
      const source = read(file);
      if (!source.includes("cubis-storefront.mjs")) continue;
      const shared = source.match(/\/cubis-storefront\.mjs\?v=([\d-]+)/)?.[1];
      assert.ok(shared, `${file} must version its storefront import`);
      modules.add(shared);
      assert.ok(entry.localeCompare(shared, "en", { numeric: true }) >= 0,
        `${page} can still load an old copy of ${file} from cache`);
    }
  }
  assert.equal(modules.size, 1, `Storefront module versions: ${[...modules]}`);
  assert.equal(styles.size, 1, `Storefront stylesheet versions: ${[...styles]}`);
});
