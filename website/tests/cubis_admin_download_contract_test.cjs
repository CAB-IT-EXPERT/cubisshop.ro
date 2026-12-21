const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
const html = read("download-app-admin-only/index.html");
const script = read("download-app-admin-only/download-app.mjs");
const endpoint = read("download-app-admin-only/download.php");
const deny = read("download-app-admin-only/files/.htaccess");

assert.match(html, /data-admin-gate/);
assert.match(html, /data-admin-content/);
assert.match(html, /Cubis Shop Desktop/);
assert.match(html, /Cubis Shop Mobile/);
assert.match(html, /noindex, nofollow, noarchive/);
assert.match(html, /href="https:\/\/cab-it\.ro\/" target="_blank" rel="noopener noreferrer"/);
assert.match(html, /Dezvoltat și creat de/);
assert.match(html, /assets\/cab-it-original\.png/);
assert.match(script, /adminLogin/);
assert.match(script, /adminMe/);
assert.match(script, /result\?\.user\?\.role !== "admin"/);
assert.match(script, /sessionStorage/);
assert.match(endpoint, /validateAuthToken/);
assert.match(endpoint, /\['role'\].*admin|\('role'\).*admin/s);
assert.match(endpoint, /Content-Disposition: attachment/);
assert.match(endpoint, /Cache-Control: private, no-store/);
assert.match(deny, /Require all denied/);
assert.doesNotMatch(html + script + endpoint, /G-Trots|GTrots|g-trots/i);

console.log("Cubis admin download portal contract OK");
