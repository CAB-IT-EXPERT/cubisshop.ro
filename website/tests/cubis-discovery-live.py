"""Read-only post-deployment check. Run explicitly, not during offline tests."""
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from collections import Counter
from html import unescape
import gzip
import json
import re
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from urllib.parse import urljoin, parse_qs, urlsplit
import xml.etree.ElementTree as ET

BASE = 'https://cubisshop.ro'
G = '{http://base.google.com/ns/1.0}'


def get(path, head=False, *, agent=None, content_type=None):
    url = BASE + path if path.startswith('/') else path
    assert url.startswith(BASE + '/'), url
    headers = {'User-Agent': agent} if agent else {}
    with urlopen(Request(url, headers=headers, method='HEAD' if head else 'GET'), timeout=16) as response:
        assert response.status == 200 and response.url == url, (response.status, url, response.url)
        assert 'noindex' not in response.headers.get('X-Robots-Tag', '').lower()
        if content_type:
            assert response.headers.get_content_type() == content_type, (url, response.headers.get_content_type())
        if head:
            assert response.headers.get_content_type().startswith('image/')
            return
        return response.read().decode('utf-8')


def sitemap(name, agent=None):
    root = ET.fromstring(get(name, agent=agent))
    locations = [node.text for node in root.iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
    text = get(name.removesuffix('.xml') + '.txt', agent=agent, content_type='text/plain')
    expected = locations
    if root.tag.endswith('}sitemapindex'):
        expected = [child.removesuffix('.xml') + '.txt' for child in locations]
    else:
        assert root.tag.endswith('}urlset'), name
    assert text.splitlines() == expected, ('sitemap text mismatch', name)
    if root.tag.endswith('}sitemapindex'):
        return [page for child in locations for page in sitemap(child, agent)]
    return locations


def product_links(html):
    return {urljoin(BASE, unescape(link)) for link in re.findall(r'<a [^>]*href="([^"]*/magazin/produs/[^"]+)"', html)}


def entities(html):
    return json.loads(re.search(r'<script type="application/ld\+json" data-cubis-entities>(.*?)</script>', html, re.S)[1])['@graph']


def check_listing(url, targets):
    links = set()
    seen = set()
    while url:
        assert url not in seen, ('pagination cycle', url)
        seen.add(url)
        html = get(url)
        assert 'name="robots" content="noindex' not in html and 'data-server-rendered' in html, url
        assert unescape(re.search(r'rel="canonical" href="(.*?)"', html)[1]) == url, url
        collection = entities(html)[0]
        assert collection['@type'] == 'CollectionPage' and collection['url'] == url, url
        rows = collection['mainEntity']['itemListElement']
        assert len(rows) == len(product_links(html)) == collection['mainEntity']['numberOfItems'], url
        assert {entry['url'] for entry in rows} == product_links(html) and 'data-gt-breadcrumb-schema' in html, url
        assert len(re.findall('<meta name="description"', html)) == 1, url
        links.update(product_links(html))
        following = re.search(r'<a href="([^"]+)">Pagina următoare</a>', html)
        url = urljoin(BASE, unescape(following[1])) if following else None
    assert links == targets, (seen, links ^ targets)


def check_categories(expected, listed):
    taxonomy = json.loads(get('/shop-api/api-v2.php?action=publicCatalogFilters'))['categories']
    cats = {c['id']:c for c in taxonomy if c['is_active']}
    roots, paths = Counter(), Counter()
    for url, product in expected.items():
        item = listed[url]
        types = item.findall(G+'product_type')
        assert len(types) <= 5 and len(types) == len(set(t.text for t in types)), url
        primary = product.get('category_id')
        if not primary and not product.get('category_ids'):
            assert not types and item.find(G+'custom_label_0') is None, url
            continue
        trail, seen = [], set()
        while primary:
            assert primary in cats and primary not in seen, (url, primary)
            seen.add(primary)
            node = cats[primary]
            trail.insert(0, ' '.join(unescape(node['name']).split()).replace('>', '›'))
            primary = node['parent_id']
        assert types and all(0 < len(t.text) <= 750 for t in types), url
        path = types[0].text.split(' > ')
        assert path[:len(trail)] == trail, (url, path, trail)
        for i in range(5):
            name = path[i] if i < len(path) else None
            label = item.findtext(G+'custom_label_'+str(i))
            if name and len(name) > 100:
                assert label and len(label)==100 and label.startswith(name[:90]), url
            else:
                assert label == name, (url, i, name, label)
        roots[path[0]] += 1
        paths[types[0].text] += 1
    print('Category paths:', len(paths), 'Roots:', dict(roots))
    inventories = {}
    for url, p in expected.items():
        for key in [p.get('category_id'), *(p.get('category_ids') or [])]:
            seen = set()
            while key in cats and key not in seen:
                seen.add(key)
                inventories.setdefault(cats[key]['slug'] or key, set()).add(url)
                key = cats[key]['parent_id']
    categories = sitemap('/sitemap-categorii.xml')
    assert len(categories) == len(set(categories)) == len(inventories)
    for url in categories:
        key = parse_qs(urlsplit(url).query)['category'][0]
        check_listing(url, inventories[key])
    print('Category sitemap and HTML inventories:',len(categories))


def check_public_exports(expected, listed):
    general = json.loads(get('/ai-catalog.json'))
    by_url = {p['url']:p for p in general['products']}
    assert len(by_url)==len(general['products']) and by_url.keys()==expected.keys()
    assert general['publisher']['name']=='Cubis Shop'
    assert BASE+'/ai-catalog.json' in get('/llms.txt')
    entries = {}
    for page in range(1, max(1, (len(by_url) + 49) // 50) + 1):
        path = '/catalog-produse' + (f'-{page}' if page > 1 else '') + '.txt'
        text = get(path, content_type='text/plain')
        for block in text.strip().split('\n\n'):
            url = block.splitlines()[-1]
            if url.startswith(BASE+'/magazin/produs/'):
                assert url not in entries, url
                entries[url] = block
    assert entries.keys() == by_url.keys(), entries.keys() ^ by_url.keys()
    for url, p in by_url.items():
        assert p['name'] in entries[url] and p['sku'] in entries[url], url
        assert f"{p['price']:.2f}".replace('.', ',')+' '+p['currency'] in entries[url], url
        assert ('În stoc' if p['availability'].endswith('InStock') else 'Stoc epuizat') in entries[url], url
        assert all(model in entries[url] for model in p['compatibility']), url
        assert p['id']==expected[url]['id'] and p['image']==listed[url].findtext(G+'image_link'),url
        assert Decimal(str(p['price']))==Decimal(listed[url].findtext(G+'price').split()[0]),url
        assert p['availability'].endswith('InStock' if listed[url].findtext(G+'availability')=='in_stock' else 'OutOfStock'),url
    status = json.loads(get('/openai-products-status.json'))
    feed = get('/openai-products.jsonl')
    with urlopen(BASE + '/openai-products.jsonl.gz',timeout=20) as response:
        assert gzip.decompress(response.read()).decode('utf-8')==feed
    records = [json.loads(line) for line in feed.splitlines()]
    assert len(records)==status['products']==len({r['item_id'] for r in records})
    for r in records:
        url = r['url'].split('?')[0]
        assert url in by_url and r['seller_name']=='Cubis Shop' and r['brand']==by_url[url]['manufacturer'] and r['brand']
        assert r['target_countries']==['RO']
        if not r.get('group_id'):
            assert r.get('sale_price',r['price'])==listed[url].findtext(G+'price')
            assert r['availability']==listed[url].findtext(G+'availability')
    assert not re.search(r'g[- ]trots', feed + json.dumps(general), re.I)
    print('Public JSON:',len(by_url),'JSONL and gzip:',len(records),'Missing brand:',status['excluded_missing_brand'])
    return by_url


def check_crawler_access(robots, sample):
    """Local HTTP diagnostics only. A matching User-Agent cannot prove actual crawler access."""
    # Short names passed even when real requests were getting a hosting-level 403.
    agents = {
        'ChatGPT-User': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
        'OAI-SearchBot': ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
                          '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36; compatible; OAI-SearchBot/1.4; +https://openai.com/searchbot'),
        'Claude-User': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +claude-user@anthropic.com)',
        'Claude-SearchBot': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-SearchBot/1.0; +claudebot@anthropic.com)',
        'Googlebot': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    }
    for label, agent in agents.items():
        robots_agent = agent.replace('1.4; +', '1.4; robots.txt; +') if label == 'OAI-SearchBot' else agent
        assert get('/robots.txt', agent=robots_agent, content_type='text/plain') == robots, label
        assert BASE+'/ai-catalog.json' in get('/agents.md', agent=agent, content_type='text/markdown'), label
        for route in ['sitemap', 'sitemap-produse', 'sitemap-categorii']:
            sitemap('/' + route + '.xml', agent)
        if sample:
            assert 'id="cubis-product-schema"' in get(sample, agent=agent, content_type='text/html'), label
        print('HTTP profile:', label, 'OK')


def main():
    robots = get('/robots.txt', content_type='text/plain')
    guides = [get('/llms.txt'), get('/agents.md')]
    assert all(BASE + '/catalog-produse.txt' in doc for doc in [robots, *guides])
    for route in ['sitemap.xml','sitemap-produse.xml','sitemap-categorii.xml']:
        assert 'Sitemap: ' + BASE + '/' + route in robots
        plain_url = BASE + '/' + route.removesuffix('.xml') + '.txt'
        assert 'Sitemap: ' + plain_url in robots and all(plain_url in doc for doc in guides), plain_url
    for bot in ['*', 'OAI-SearchBot', 'ChatGPT-User', 'Googlebot', 'Claude-User', 'Claude-SearchBot']:
        assert 'User-agent: ' + bot + '\n' in robots.replace('\r\n','\n')
    assert 'Allow: /magazin/produs/' in robots and 'Allow: /imagini-produse/' in robots
    catalog = json.loads(get('/shop-api/api.php?action=publicProducts'))
    print('Public API:', len(catalog))
    pages = sitemap('/sitemap.xml')
    products = sitemap('/sitemap-produse.xml')
    check_crawler_access(robots, products[0] if products else None)
    feed = ET.fromstring(get('/google-products.xml')).findall('channel/item')
    listed = {item.findtext('link'):item for item in feed}
    print('Sitemaps:',len(pages), 'pages,', len(products),'products. RSS:', len(feed))
    expected = {BASE + '/magazin/produs/' + p['slug'] + '/':p for p in catalog}
    assert sorted(expected) == sorted(products), set(products) ^ set(expected)
    assert sorted(products) == sorted(item.findtext('link') for item in feed), set(products) ^ set(listed)
    home = get('/')
    store, site = entities(home)
    assert store['@type'] == 'OnlineStore' and site['publisher']['@id'] == store['@id']
    assert site['@type'] == 'WebSite' and site['url'] == BASE+'/'
    assert store['logo'] == (json.loads(get('/shop-api/branding-api.php'))['logo'] or BASE+'/assets/cubis-shop-logo.png')
    get(store['logo'], True)
    homepage = product_links(home)
    assert homepage and homepage.issubset(set(products)), homepage - set(products)
    check_listing(BASE+'/magazin', set(products))
    print('Direct HTML links: home',len(homepage),'catalog',len(products))
    check_categories(expected, listed)
    public = check_public_exports(expected, listed)

    def verify(url):
        html = get(url)
        assert 'name="robots" content="noindex' not in html, url
        assert 'rel="canonical" href="' + url + '"' in html, (url,re.findall('rel="canonical" href="(.*?)"', html))
        if url not in expected:
            return
        customer, item = expected[url],listed[url]
        matches = re.findall(r'<script id="cubis-product-schema" type="application/ld\+json">(.*?)</script>',html,re.S)
        assert len(matches)==1, url
        info = json.loads(matches[0])
        assert info['offers']['seller']['@id'] == store['@id'], url
        assert public[url]['text_url'] == url+'fisa.txt' and 'href="'+url+'fisa.txt"' in html, url
        with urlopen(public[url]['text_url'], timeout=16) as response:
            assert response.headers.get_content_type() == 'text/plain' and response.status == 200
            assert '<'+url+'>; rel="canonical"' in response.headers['Link'], url
            plain = response.read().decode('utf-8')
        summary = unescape(re.search(r'<meta name="description" content="(.*?)"', html)[1])
        assert info['name'] in plain and url in plain, url
        assert all(m in plain for m in public[url]['compatibility']), url
        models = [v['value'] for v in info.get('additionalProperty', []) if v['name'] == 'Compatibilitate']
        assert models == public[url]['compatibility'] and len(models) == len(set(v.casefold() for v in models)), url
        assert info['offers'].get('inventoryLevel', {}).get('value') == (public[url]['stock_quantity'] or None), url
        assert f'property="product:price:amount" content="{info["offers"]["price"]}"' in html, url
        assert f'property="og:url" content="{url}"' in html, url
        assert 'data-product-detail>' in html and 'data-server-rendered' in html and html.count('<h1') == 1, url
        assert unescape(re.search(r'<h1 data-product-title>(.*?)</h1>',html,re.S)[1]) == info['name'], url
        if info.get('sku'):
            assert 'SKU: ' + info['sku'] in unescape(html), url
            assert info['sku'].casefold() in summary.casefold() and info['sku'] in plain, url
        crumbs = json.loads(re.search(r'<script [^>]*data-gt-breadcrumb-schema>(.*?)</script>',html,re.S)[1])
        assert crumbs['@type']=='BreadcrumbList' and len(crumbs['itemListElement']) >= 2, url
        price = f"{Decimal(info['offers']['price']):,.2f}".translate(str.maketrans(',.', '.,'))
        assert price + ' lei' in summary and info['offers']['price'].replace('.', ',')+' RON' in plain, url
        stock = 'În stoc' if info['offers']['availability'].endswith('InStock') else 'Stoc epuizat'
        assert stock in plain and stock in summary, url
        if public[url]['stock_quantity']:
            assert f"({public[url]['stock_quantity']} buc.)" in plain, url
        assert 'data-product-price><strong>' + price + ' RON</strong>' in html, url
        assert 'data-product-stock><strong>' + ('În stoc' if item.findtext(G+'availability')=='in_stock' else 'Stoc epuizat') in html, url
        assert unescape(re.search(r'data-product-image src="([^"]+)"',html)[1]) == info['image'][0], url
        assert 'data-server-details' in html, url
        assert info['url']==url and info['@type']=='Product' and info['name'][:150]==item.findtext('title'), url
        assert customer['id']==item.findtext(G+'id'), url
        assert item.findtext(G+'price')==info['offers']['price']+' RON', url
        if not customer.get('variants'):
            assert Decimal(info['offers']['price'])==Decimal(str(customer.get('promotion_price') or customer.get('sale_price') or customer['price'])), url
            in_stock = customer.get('stock_mode') == 'unlimited' or customer.get('stock_quantity',0)>0
            if in_stock and customer.get('stock_mode') == 'tracked':
                assert '<small>' + str(customer['stock_quantity']) + ' buc' in html, url
            assert item.findtext(G+'availability')==('in_stock' if in_stock else 'out_of_stock'), url
        assert info['offers']['availability'].endswith('InStock' if item.findtext(G+'availability')=='in_stock' else 'OutOfStock'), url
        assert info['image'][0]==item.findtext(G+'image_link'),url
        get(info['image'][0],True)

    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = {url:pool.submit(verify,url) for url in pages+products}
        errors = [(url,str(f.exception())) for url,f in futures.items() if f.exception()]
        print('Checks passed:',len(futures)-len(errors),'/',len(futures),'Errors:',errors[:3])
        assert not errors
    try:
        get('/magazin/produs/cubis-qa-inexistent-711a98d7/')
        raise AssertionError('Soft 404')
    except HTTPError as err:
        assert err.code==404
    print('PASS HTTP, canonical, OnlineStore, CollectionPage, Product/Offer, feed images, prices, stock, plain product sheets and 404')


if __name__ == '__main__':
    main()
