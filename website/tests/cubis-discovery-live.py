"""Read-only post-deployment check. Run explicitly, not during offline tests."""
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
import json
import re
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import xml.etree.ElementTree as ET

BASE = 'https://cubisshop.ro'
G = '{http://base.google.com/ns/1.0}'


def get(path, head=False):
    url = BASE + path if path.startswith('/') else path
    assert url.startswith(BASE + '/'), url
    with urlopen(Request(url, method='HEAD' if head else 'GET'), timeout=16) as response:
        assert response.status == 200 and response.url == url, (response.status, url, response.url)
        assert 'noindex' not in response.headers.get('X-Robots-Tag', '').lower()
        if head:
            assert response.headers.get_content_type().startswith('image/')
            return
        return response.read().decode('utf-8')


def sitemap(name):
    root = ET.fromstring(get(name))
    return [node.text for node in root.iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]


def main():
    robots = get('/robots.txt')
    for route in ['sitemap.xml','sitemap-produse.xml']:
        assert 'Sitemap: ' + BASE + '/' + route in robots
    catalog = json.loads(get('/shop-api/api.php?action=publicProducts'))
    print('Public API:', len(catalog))
    pages = sitemap('/sitemap.xml')
    products = sitemap('/sitemap-produse.xml')
    feed = ET.fromstring(get('/google-products.xml')).findall('channel/item')
    listed = {item.findtext('link'):item for item in feed}
    print('Sitemaps:',len(pages), 'pages,', len(products),'products. RSS:', len(feed))
    expected = {BASE + '/magazin/produs/' + p['slug'] + '/':p for p in catalog}
    assert sorted(expected) == sorted(products), set(products) ^ set(expected)
    assert sorted(products) == sorted(item.findtext('link') for item in feed), set(products) ^ set(listed)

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
        assert info['url']==url and info['@type']=='Product' and info['name'][:150]==item.findtext('title'), url
        assert customer['id']==item.findtext(G+'id'), url
        assert item.findtext(G+'price')==info['offers']['price']+' RON', url
        if not customer.get('variants'):
            assert Decimal(info['offers']['price'])==Decimal(str(customer.get('promotion_price') or customer.get('sale_price') or customer['price'])), url
            in_stock = customer.get('stock_mode') == 'unlimited' or customer.get('stock_quantity',0)>0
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
    print('PASS HTTP, canonical, public inventory, Product/Offer, feed images, prices, stock and 404')


if __name__ == '__main__':
    main()
