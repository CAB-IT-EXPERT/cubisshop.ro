const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
  ipcMain.handle('app-update:get-state', () => ({}));
  ipcMain.handle('branding:read', () => ({}));
  const win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 900,
    webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), nodeIntegration: true, contextIsolation: false, offscreen: true, backgroundThrottling: false, partition: `qa-newsletter-${Date.now()}` },
  });
  const errors = [];
  win.webContents.session.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (_, done) => done({ cancel: true }));
  win.webContents.on('console-message', ({ level, message }) => {
    if (level === 'error' || (level === 'warning' && !message.includes('Security Warning'))) errors.push(message);
  });

  await win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  await win.webContents.executeJavaScript(`(() => {
    document.getElementById('startup-loader').style.display = 'none';
    document.getElementById('auth-overlay').style.display = 'none';
    const subscribers = [
      { id:'n1', full_name:'Andrei Popescu', email:'andrei@example.ro', phone:'0762 000 111', status:'subscribed', consent_source:'checkout', consent_at:'2026-09-12 10:30:00', last_notified_at:'2026-09-13 09:10:00', last_error:null, created_at:'2026-09-12 10:30:00' },
      { id:'n2', full_name:'Maria Ionescu', email:'maria@example.ro', phone:'0722 000 222', status:'unsubscribed', consent_source:'checkout_historical', consent_at:'2026-09-01 12:00:00', unsubscribed_at:'2026-09-13 11:45:00', last_notified_at:null, last_error:null, created_at:'2026-09-01 12:00:00' },
      { id:'n3', full_name:'Client Test', email:'test@example.ro', phone:'', status:'subscribed', consent_source:'checkout', consent_at:'2026-09-13 12:00:00', last_notified_at:null, last_error:'Destinatar indisponibil <test>', created_at:'2026-09-13 12:00:00' }
    ];
    for (let index = 4; index <= 13; index += 1) subscribers.push({
      id: 'n' + index,
      full_name: 'Abonat Test ' + index,
      email: 'abonat' + index + '@example.ro',
      phone: '0722 100 ' + String(index).padStart(3, '0'),
      status: index % 4 === 0 ? 'unsubscribed' : 'subscribed',
      consent_source: 'checkout',
      consent_at: '2026-09-14 12:00:00',
      last_notified_at: index % 3 === 0 ? '2026-09-15 10:00:00' : null,
      last_error: null,
      created_at: '2026-09-14 12:00:00'
    });
    window.SHOP_API = {
      getDashboardStats: async () => ({ recent_orders: [] }),
      listNewsletterSubscribers: async () => subscribers,
      listCategories: async () => [], listBrands: async () => [], listManufacturers: async () => [],
      listProductSources: async () => [{ id:'source-1', name:'Cubis Shop', domain:'cubisshop.ro', is_active:true, is_default:true }],
      checkProductSlug: async slug => ({ slug, available: true }),
      getSmartBillSettings: async () => ({ enabled: false }),
      createProduct: async payload => { await new Promise(resolve => setTimeout(resolve, 1900)); return { id:'product-1', ...payload, stripe_sync_status:'synced', seo_page:{ success:true }, newsletter_notification:{ sent:2, failed:0 } }; },
      loadProductManager: async () => ({ products:[], total:0, page:1, categories:[], brands:[], manufacturers:[], sources:[{ id:'source-1', name:'Cubis Shop', domain:'cubisshop.ro', is_active:true, is_default:true }] })
    };
    window.AUTH = { ...window.AUTH, isAdmin: () => true, isLoggedIn: () => true, getToken: () => 'qa-local' };
    window.switchTab('shop-newsletter');
  })()`);
  await wait(700);

  const outputDir = process.env.CUBIS_QA_OUTPUT || path.join(__dirname, '..', '..', 'tmp', 'qa-newsletter');
  fs.mkdirSync(outputDir, { recursive: true });
  const newsletterPath = path.join(outputDir, 'newsletter-desktop.png');
  fs.writeFileSync(newsletterPath, (await win.webContents.capturePage()).toPNG());
  const newsletterLayout = await win.webContents.executeJavaScript(`(() => {
    const metrics = document.querySelector('#shop-newsletter-content .records-metrics');
    const cards = [...document.querySelectorAll('#shop-newsletter-content .records-metrics article')];
    const list = document.querySelector('#shop-newsletter-results');
    return metrics ? {
      viewport: innerWidth,
      hasHorizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      columns: getComputedStyle(metrics).gridTemplateColumns,
      width: metrics.getBoundingClientRect().width,
      cardWidths: cards.map(card => card.getBoundingClientRect().width),
      subscriberCards: list ? list.querySelectorAll('[data-subscriber-id]').length : 0
    } : { viewport: innerWidth, missing: true };
  })()`);

  const newsletterSingleResult = await win.webContents.executeJavaScript(`(() => {
    const input = document.getElementById('shop-newsletter-search');
    input.value = 'Andrei Popescu';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const card = document.querySelector('[data-subscriber-id]');
    return {
      cards: document.querySelectorAll('[data-subscriber-id]').length,
      hasPagination: Boolean(document.querySelector('#shop-newsletter-results .catalog-pager')),
      activePage: document.querySelector('#shop-newsletter-results [aria-current="page"]')?.textContent.trim() || '',
      previousDisabled: Boolean(document.querySelector('#shop-newsletter-results [aria-label="Pagina anterioară"]')?.disabled),
      nextDisabled: Boolean(document.querySelector('#shop-newsletter-results [aria-label="Pagina următoare"]')?.disabled),
      personWidth: card ? Math.round(card.querySelector('.subscriber-person').getBoundingClientRect().width) : 0,
      cardWidth: card ? Math.round(card.getBoundingClientRect().width) : 0
    };
  })()`);
  await win.webContents.executeJavaScript(`document.getElementById('shop-newsletter-search-clear').click()`);
  await wait(120);

  const newsletterDialog = await win.webContents.executeJavaScript(`(() => {
    document.querySelector('[data-newsletter-status="error"]').click();
    const rows = document.querySelectorAll('[data-subscriber-id]');
    rows[0].querySelector('.subscriber-open').click();
    const dialog = document.querySelector('.subscriber-dialog[open]');
    const error = dialog.querySelector('aside p').textContent;
    dialog.querySelector('button').click();
    return { onlyErrors: rows.length === 1, error, closed: !dialog.open };
  })()`);
  await win.webContents.executeJavaScript(`document.querySelector('[data-newsletter-status="all"]').click()`);
  win.setSize(390, 844);
  await wait(350);
  await win.webContents.executeJavaScript(`document.querySelector('[data-newsletter-status="all"]').click()`);
  await wait(180);
  const newsletterMobilePath = path.join(outputDir, 'newsletter-mobile.png');
  fs.writeFileSync(newsletterMobilePath, (await win.webContents.capturePage()).toPNG());
  const newsletterMobileLayout = await win.webContents.executeJavaScript(`(() => {
    const metrics = document.querySelector('#shop-newsletter-content .records-metrics');
    const toolbar = document.querySelector('#shop-newsletter-content .records-tools');
    const cards = [...document.querySelectorAll('[data-subscriber-id]')];
    const viewportWidth = document.documentElement.clientWidth;
    return {
      viewport: innerWidth,
      hasHorizontalOverflow: document.documentElement.scrollWidth > viewportWidth,
      metricsColumns: metrics ? getComputedStyle(metrics).gridTemplateColumns : '',
      toolbarWidth: toolbar ? Math.round(toolbar.getBoundingClientRect().width) : 0,
      cardWidths: cards.map(card => Math.round(card.getBoundingClientRect().width)),
      cardsInsideViewport: cards.every(card => {
        const rect = card.getBoundingClientRect();
        return rect.left >= -1 && rect.right <= viewportWidth + 1;
      }),
      pageCopy: document.querySelector('#shop-newsletter-results .catalog-range')?.textContent.trim() || '',
      activePage: document.querySelector('#shop-newsletter-results [aria-current="page"]')?.textContent.trim() || ''
    };
  })()`);
  await win.webContents.executeJavaScript(`document.querySelector('#shop-newsletter-results .catalog-pager').scrollIntoView({ block: 'end' })`);
  await wait(180);
  const newsletterMobilePaginationPath = path.join(outputDir, 'newsletter-mobile-pagination.png');
  fs.writeFileSync(newsletterMobilePaginationPath, (await win.webContents.capturePage()).toPNG());
  await win.webContents.executeJavaScript(`document.querySelector('#shop-newsletter-results [aria-label="Pagina următoare"]').click()`);
  await wait(180);
  const newsletterMobilePageTwo = await win.webContents.executeJavaScript(`(() => ({
    activePage: document.querySelector('#shop-newsletter-results [aria-current="page"]')?.textContent.trim() || '',
    cards: document.querySelectorAll('[data-subscriber-id]').length,
    pageCopy: document.querySelector('#shop-newsletter-results .catalog-range')?.textContent.trim() || ''
  }))()`);

  win.setSize(650, 900);
  await wait(250);
  const newsletterMobileWidePath = path.join(outputDir, 'newsletter-mobile-wide.png');
  fs.writeFileSync(newsletterMobileWidePath, (await win.webContents.capturePage()).toPNG());
  const newsletterMobileWideLayout = await win.webContents.executeJavaScript(`(() => ({
    hasHorizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    cards: document.querySelectorAll('[data-subscriber-id]').length,
    metricColumns: getComputedStyle(document.querySelector('#shop-newsletter-content .records-metrics')).gridTemplateColumns
  }))()`);

  win.setSize(1440, 900);
  await win.webContents.executeJavaScript(`window.switchTab('shop-products')`);
  await wait(250);

  await win.webContents.executeJavaScript(`document.querySelector('[data-commerce-add="shop-products-content"]').click()`);
  await wait(350);
  await win.webContents.executeJavaScript(`(() => {
    document.getElementById('shop-product-name').value = 'Produs demonstrativ newsletter';
    document.getElementById('shop-product-slug').value = 'produs-demonstrativ-newsletter';
    document.getElementById('shop-product-price').value = '129';
    document.getElementById('shop-product-short').value = 'Descriere scurtă pentru verificarea salvării.';
    document.getElementById('shop-product-form').requestSubmit();
  })()`);
  await wait(520);
  const progressPath = path.join(outputDir, 'product-save-progress-desktop.png');
  fs.writeFileSync(progressPath, (await win.webContents.capturePage()).toPNG());
  const during = await win.webContents.executeJavaScript(`(() => ({
    visible: !document.getElementById('shop-product-save-progress').hidden,
    title: document.getElementById('shop-product-save-title').textContent,
    percent: document.getElementById('shop-product-save-percent').textContent,
    stage: document.getElementById('shop-product-save-stage').textContent,
    steps: document.querySelectorAll('#shop-product-save-steps span').length,
    stepLabels: document.querySelectorAll('#shop-product-save-steps span small').length,
    palette: (() => {
      const card = getComputedStyle(document.querySelector('.shop-product-save-card'));
      const title = getComputedStyle(document.getElementById('shop-product-save-title'));
      const track = getComputedStyle(document.querySelector('.shop-product-save-track'));
      return { cardColor: card.color, titleColor: title.color, trackBackground: track.backgroundColor };
    })()
  }))()`);
  await wait(2200);
  const after = await win.webContents.executeJavaScript(`({ hidden: document.getElementById('shop-product-save-progress').hidden })`);
  const passed = during.visible
    && during.steps === 5
    && during.stepLabels === 5
    && during.palette.cardColor === 'rgb(23, 43, 64)'
    && during.palette.titleColor === 'rgb(23, 43, 64)'
    && during.palette.trackBackground !== 'rgb(12, 11, 11)'
    && after.hidden
    && newsletterLayout.subscriberCards === 10
    && !newsletterLayout.hasHorizontalOverflow
    && newsletterDialog.onlyErrors && newsletterDialog.closed
    && newsletterDialog.error === 'Destinatar indisponibil <test>'
    && newsletterSingleResult.cards === 1
    && newsletterSingleResult.hasPagination
    && newsletterSingleResult.activePage === '1'
    && newsletterSingleResult.previousDisabled
    && newsletterSingleResult.nextDisabled
    && newsletterSingleResult.personWidth > 250
    && newsletterMobileLayout.cardWidths.length === 10
    && newsletterMobileLayout.cardsInsideViewport
    && !newsletterMobileLayout.hasHorizontalOverflow
    && newsletterMobileLayout.activePage === '1'
    && newsletterMobilePageTwo.activePage === '2'
    && newsletterMobilePageTwo.cards === 3
    && newsletterMobileWideLayout.cards === 3
    && !newsletterMobileWideLayout.hasHorizontalOverflow
    && errors.length === 0;
  console.log(JSON.stringify({
    passed,
    newsletterLayout,
    newsletterSingleResult,
    newsletterDialog,
    newsletterMobileLayout,
    newsletterMobilePageTwo,
    newsletterMobileWideLayout,
    during,
    after,
    errors,
    screenshots: { newsletterPath, newsletterMobilePath, newsletterMobilePaginationPath, newsletterMobileWidePath, progressPath }
  }, null, 2));
  await win.destroy();
  app.exit(passed ? 0 : 1);
}).catch(error => { console.error(error); app.exit(1); });
