"""Build the Cubis public storefront ZIP for extraction in the domain's document root."""
from hashlib import sha256
from pathlib import Path
import re
import time
import zipfile


def build():
    repo = Path(__file__).resolve().parents[1]
    source = repo / 'website'
    public = {'.html', '.css', '.js', '.mjs'}
    assets = {'.jpg', '.png', '.svg', '.webp', '.woff2', '.pdf', '.txt', '.avif'}
    files = [source / name for name in ('cubis-render.php', 'cubis-feeds.php', 'cubis-discovery.php', 'sitemap.xml', 'robots.txt', 'llms.txt', 'agents.md')]
    files += sorted(f for f in source.glob('*') if f.is_file() and f.suffix in public)
    files += sorted(f for f in (source / 'assets').rglob('*') if f.is_file() and f.suffix in assets)
    files.append(source / '.htaccess')  # Activate public routes last.
    release = {}
    fingerprint = sha256()
    for f in files:
        if f.is_symlink() or not f.resolve().is_relative_to(source):
            raise ValueError(f'Unexpected path {f}')
        key = f.relative_to(source).as_posix()
        release[key] = f.read_bytes()
        fingerprint.update(key.encode())
        fingerprint.update(release[key])
    version = fingerprint.hexdigest()[:12]
    # One version for every entry point, module and CSS import in the production graph.
    ref = re.compile(rb"""((?:\./|/)?cubis-[\w-]+\.(?:mjs|js|css))(?:\?v=[\w.-]+)?(?=["' )\x60])""")
    for key, data in list(release.items()):
        if Path(key).suffix in public:
            release[key] = ref.sub(rb'\g<1>?v=' + version.encode(), data)
        if key.endswith('.html') and key not in ('index.html', '404.html'):
            release[key[:-5] + '/index.html'] = release[key]
    folder = repo / '.codex-tmp'
    folder.mkdir(exist_ok=True)
    target = folder / f'cubis-site-{version}.zip'
    with zipfile.ZipFile(target, 'w', compression=zipfile.ZIP_DEFLATED) as out:
        for key in sorted(release, key=lambda k: 3 if k == '.htaccess' else 2 if k.endswith('.html') else 1):
            info = zipfile.ZipInfo(key, time.localtime()[:6])
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            out.writestr(info, release[key], compress_type=zipfile.ZIP_DEFLATED)
    with zipfile.ZipFile(target) as check:
        assert check.testzip() is None
        assert 'cubis-analytics.mjs?v=' in check.read('cubis-storefront.mjs').decode()
        assert 'shop-api/' not in ''.join(check.namelist())
    print(target, len(release), 'files,', target.stat().st_size, 'bytes')


if __name__ == '__main__':
    build()
