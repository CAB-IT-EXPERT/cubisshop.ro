const { app, BrowserWindow, ipcMain } = require('electron');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

app.whenReady().then(async () => {
  ipcMain.handle('app-update:get-state', () => ({}));
  ipcMain.handle('branding:read', () => ({}));
  const win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 920,
    webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), nodeIntegration: true, contextIsolation: false, offscreen: true, backgroundThrottling: false, partition: `qa-customers-${Date.now()}` },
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
    const orders = Array.from({ length: 7 }, (_, index) => ({
      id: 'order-' + (index + 1), order_number: 'CS-2026-' + String(index + 1).padStart(4, '0'),
      created_at: '2026-10-' + String(10 - index).padStart(2, '0') + ' 12:30:00',
      status: index < 2 ? 'new' : index < 5 ? 'completed' : 'processing', total: 249 + index * 38,
    }));
    const names = ['Andrei Popescu', 'Maria Ionescu', 'Darius Stoica', 'Ioana Marinescu', 'Radu Stan', 'Elena Dumitru', 'Mihai Georgescu', 'Sofia Matei', 'Victor Enache', 'Ana Preda', 'Paul Rusu', 'Bianca Pavel'];
    const customers = names.map((full_name, index) => ({
      id: 'customer-' + (index + 1), full_name, email: index === 0 ? 'andrei.popescu@example.test' : full_name.toLocaleLowerCase('ro').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/ /g, '.') + '@example.test',
      phone: index % 3 ? '07' + String(22000111 + index) : '', is_active: index !== 3 && index !== 9,
      orders_count: index === 0 ? orders.length : index % 5, orders_total: index === 0 ? 2846 : index * 324.5,
      last_order_at: index % 4 ? '2026-10-08 14:20:00' : null, created_at: '2026-02-14 09:20:00', last_login_at: '2026-10-10 18:42:00',
    }));
    window.SHOP_API = {
      listPrivacyRequests: async () => [],
      listCustomers: async () => customers,
      getCustomer: async id => ({ ...customers.find(customer => customer.id === id), orders: id === 'customer-1' ? orders : id === 'customer-10' ? [] : orders.slice(0, 2) }),
      updateCustomerStatus: async (id, next) => { const customer = customers.find(item => item.id === id); if (customer) customer.is_active = next; return { success: true }; },
      getDashboardStats: async () => ({ revenue: 0, orders_count: 0, new_orders_count: 0, acquisitions: 0, profit: 0, products_count: 0, recent_orders: [] }),
    };
    window.AUTH = { ...(window.AUTH || {}), isAdmin: () => true, isLoggedIn: () => true, getToken: () => 'qa-local' };
    window.switchTab('shop-customers');
  })()`);
  await wait(750);

  const outputDir = process.env.CUBIS_QA_OUTPUT || path.join(__dirname, '..', '..', 'tmp', 'qa-customers');
  fs.mkdirSync(outputDir, { recursive: true });
  const desktopPath = path.join(outputDir, 'customers-desktop.png');
  fs.writeFileSync(desktopPath, (await win.webContents.capturePage()).toPNG());
  const desktop = await win.webContents.executeJavaScript(`(() => {
    const content = document.getElementById('shop-customers-content');
    const cards = [...document.querySelectorAll('.shop-customer-card')];
    return {
      metrics: document.querySelectorAll('.shop-customer-metrics > article').length,
      cards: cards.length,
      filters: document.querySelectorAll('.shop-customer-filters button').length,
      horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      contentWidth: Math.round(content.getBoundingClientRect().width),
      cardsInsideViewport: cards.every(card => card.getBoundingClientRect().right <= document.documentElement.clientWidth + 1),
    };
  })()`);

  const check = (code) => win.webContents.executeJavaScript(code);
  const click = async selector => {
    await check(`document.querySelector(${JSON.stringify(selector)}).click()`);
    await wait(230);
  };
  const count = selector => check(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
  assert.equal(await count('#shop-privacy-inbox .pr-launch'), 1);
  await click('[data-customer-status="inactive"]');
  assert.equal(await count('.shop-customer-card'), 2);
  await check(`document.getElementById('shop-customer-search').value = 'absent';
    document.getElementById('shop-customer-search').dispatchEvent(new Event('input'))`);
  await click('#client-reset');
  assert.equal(await count('.shop-customer-card'), 10);
  await click('[data-page-key="customers"][data-page="2"]');
  assert.equal(await count('.shop-customer-card'), 2);
  await check(`document.getElementById('shop-customers-page-size').value = '25';
    document.getElementById('shop-customers-page-size').dispatchEvent(new Event('change'))`);
  assert.equal(await count('.shop-customer-card'), 12);
  await click('.shop-customer-card .client-open');
  await wait(300);
  const detailPath = path.join(outputDir, 'customer-detail-desktop.png');
  fs.writeFileSync(detailPath, (await win.webContents.capturePage()).toPNG());
  const detail = await win.webContents.executeJavaScript(`(() => ({
    visible: !document.getElementById('shop-customer-modal').hidden,
    contacts: document.querySelectorAll('.shop-customer-contact-grid article').length,
    orderCards: document.querySelectorAll('.shop-customer-order').length,
    fullEmail: document.querySelector('.shop-customer-contact-grid article[data-tone="mail"] strong')?.textContent === 'andrei.popescu@example.test',
    emailFits: (() => { const node = document.querySelector('.shop-customer-contact-grid article[data-tone="mail"] strong'); return !!node && node.scrollWidth <= node.clientWidth + 1; })(),
    modalHeight: Math.round(document.querySelector('.shop-customer-modal').getBoundingClientRect().height),
    viewportHeight: innerHeight,
  }))()`);

  await click('[data-customer-orders-page="2"]');
  assert.equal(await count('.shop-customer-order'), 2);
  await click('[data-customer-orders-page="1"]');
  await click('#shop-customer-status');
  await wait(180);
  const confirmPath = path.join(outputDir, 'customer-status-confirm.png');
  fs.writeFileSync(confirmPath, (await win.webContents.capturePage()).toPNG());
  const confirmVisible = await win.webContents.executeJavaScript(`!document.getElementById('shop-customer-status-dialog').hidden`);
  await click('#shop-customer-status-cancel');
  assert.equal(await check("document.getElementById('client-access').textContent"), 'Cont activ');
  await click('#shop-customer-status');
  await click('#shop-customer-status-confirm');
  assert.equal(await check("document.getElementById('shop-customer-status').textContent.trim()"), 'Reactivează contul');
  await click('#shop-customer-status');
  assert.equal(await check("document.getElementById('shop-customer-status').textContent.trim()"), 'Dezactivează contul');
  await click('[data-commerce-close="shop-customer-modal"]');

  await win.webContents.executeJavaScript(`document.querySelector('[data-customer-open="customer-10"]').click()`);
  await wait(260);
  const emptyOrdersPath = path.join(outputDir, 'customer-empty-orders.png');
  fs.writeFileSync(emptyOrdersPath, (await win.webContents.capturePage()).toPNG());
  const emptyOrders = await win.webContents.executeJavaScript(`(() => ({
    visible: !!document.querySelector('.shop-customer-orders-empty'),
    lightText: getComputedStyle(document.querySelector('.shop-customer-orders-empty strong')).color !== 'rgb(0, 0, 0)',
    text: document.querySelector('.shop-customer-orders-empty strong')?.textContent || '',
  }))()`);
  await win.webContents.executeJavaScript(`document.querySelector('[data-commerce-close="shop-customer-modal"]').click()`);

  win.setSize(390, 844);
  await wait(350);
  const mobilePath = path.join(outputDir, 'customers-narrow.png');
  fs.writeFileSync(mobilePath, (await win.webContents.capturePage()).toPNG());
  const narrow = await win.webContents.executeJavaScript(`(() => {
    const cards = [...document.querySelectorAll('.shop-customer-card')];
    const viewportWidth = document.documentElement.clientWidth;
    return {
      horizontalOverflow: document.documentElement.scrollWidth > viewportWidth,
      metricsColumns: getComputedStyle(document.querySelector('.shop-customer-metrics')).gridTemplateColumns,
      cardsInsideViewport: cards.every(card => { const rect = card.getBoundingClientRect(); return rect.left >= -1 && rect.right <= viewportWidth + 1; }),
    };
  })()`);

  const passed = desktop.metrics === 4 && desktop.cards === 10 && desktop.filters === 3
    && !desktop.horizontalOverflow && desktop.cardsInsideViewport
    && detail.visible && detail.contacts === 4 && detail.orderCards === 5 && detail.fullEmail && detail.emailFits && detail.modalHeight <= detail.viewportHeight
    && confirmVisible && emptyOrders.visible && emptyOrders.text === 'Nicio comandă încă'
    && !narrow.horizontalOverflow && narrow.cardsInsideViewport && errors.length === 0;
  console.log(JSON.stringify({ passed, desktop, detail, confirmVisible, emptyOrders, narrow, errors, screenshots: { desktopPath, detailPath, confirmPath, emptyOrdersPath, mobilePath } }, null, 2));
  await win.destroy();
  app.exit(passed ? 0 : 1);
}).catch(error => { console.error(error); app.exit(1); });
