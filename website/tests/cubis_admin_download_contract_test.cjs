const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
const html = read("download-app-admin-only/index.html");
const script = read("download-app-admin-only/download-app.mjs");
const css = read("download-app-admin-only/download-app.css");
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
assert.doesNotMatch(html + css, /(?:src=|href=|url\()["']?[^"')]*cubis[^"')]*\.(?:png|webp|svg|ico)/i);
assert.match(html, /data-admin-content hidden/);
assert.match(html, /data-admin-account hidden/);
assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important/);
assert.match(html, /data-password-toggle aria-label="Afișează parola"/);
assert.match(html, /autocomplete="current-password"/);
assert.match(html, /renderWhatsApp\(config\.company\)/);
for (const image of ["waves.webp", "android.webp", "windows.webp"]) {
  assert.ok((html + css).includes("./" + image));
  assert.ok(fs.existsSync(path.join(root, "download-app-admin-only", image)));
}
const forms = [...html.matchAll(/<form action="\.\/download\.php" method="post" data-download-form="(\w+)">([\s\S]*?)<\/form>/g)];
assert.deepEqual(forms.map(match => match[1]).sort(), ["desktop", "mobile"]);
for (const [, platform, body] of forms) {
  assert.ok(body.includes(`name="package" value="${platform}"`));
  assert.match(body, /name="auth_token" value=""/);
  assert.ok(body.includes(platform === "desktop" ? "Descarcă pentru Windows" : "Descarcă pentru Android"));
}
assert.doesNotMatch(html + script, /(?:href=|src=|action=)["'][^"']*\.(apk|exe)/i);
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
