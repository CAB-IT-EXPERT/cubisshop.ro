(function () {
  const { shell, clipboard } = require('electron');
  const DASHBOARD_PREFERENCES_STORAGE_KEY = 'cubisshop.shopDashboardPreferences.v1';
  const SECOND_HAND_CATEGORY_SYSTEM_KEY = 'second_hand_scooters';
  const SMARTBILL_INVENTORY_AUTHORITY = true;
  const DASHBOARD_PERIOD_VALUES = new Set(['24h', '7d', '28d', '3m', '6m', '12m', '16m', 'all', 'custom']);
  const DASHBOARD_GRANULARITY_VALUES = new Set(['hour', 'day', 'week', 'month']);
  const dashboardPreferences = readDashboardPreferences();
  const state = {
    productFilters: {}, productSort: 'default', productFilterGroups: null, productFiltersOpen: false,
    products: [], orders: [], invoices: [], inventory: [], inventoryMovements: [], sources: [], suppliers: [], categories: [], brands: [], manufacturers: [], shipping: [], customers: [], newsletterSubscribers: [], promotions: [], companies: [], nirs: [], nirPermissions: [], nirWarehouses: [], smartBillSettings: null, smartBillDraft: null, smartBillBusy: '', smartBillSkuLookup: null, smartBillSkuTimer: null, smartBillSkuRequestId: 0, invoiceThemeSettings: null, invoiceAutomationSettings: null, invoiceAutomationSaving: false, selectedInvoiceTheme: 'cubis', invoiceSettingsDraft: { invoice_series: '', default_warehouse_id: '', default_warehouse_name: '', due_days: 7, default_notes: '' }, invoiceThemeSaving: false, invoiceQuery: '', invoiceStatusFilter: 'all', invoiceBusy: '',
    editingProduct: null, editingOrder: null, orderItemDrafts: [], orderProductPickerTimer: null, orderReplacementTransportConfirmed: false, orderReplacementShippingCost: 0, orderReplacementReturnPayer: '', orderReplacementReturnCost: 0, invoiceIssueOrder: null, invoiceDetail: null, editingStock: null, editingSource: null, editingSupplier: null, editingShipping: null, editingPromotion: null, editingCompany: null, customerDetail: null, companyStampBase64: null, companyStampRemove: false,
    productImages: [], productSpecifications: [], productQuestions: [], productDetail: null, productTotal: 0, productSearchTimer: null, productLoadRequestId: 0, slugTouched: false, metaTitleTouched: false, metaDescriptionTouched: false, slugAvailability: { status: 'idle', slug: '', message: 'Adresa se verifică automat.' }, slugCheckTimer: null, slugCheckRequestId: 0, productQuery: '', orderQuery: '', orderSearchTimer: null, orderStatusFilter: 'all', orderPaymentMethodFilter: 'all', orderPaymentStatusFilter: 'all', richRange: null, richImage: null, richDragging: null, richResize: null,
    promotionQuery: '', promotionFilter: 'all',
    customerQuery: '', customerStatus: 'all', newsletterQuery: '', newsletterStatus: 'all', productSaveProgressTimer: null, inventoryQuery: '', inventoryMovementsLoading: false, supplierProductsBySupplier: {}, supplierProductPages: {}, nirEditor: null, nirCorrectionOriginal: null, nirStornoDocument: null, nirSupplierReturnContext: null, nirSearch: '', nirStatus: '', nirSupplierQuery: '', nirProductQuery: '', nirProductLineIndex: -1, nirSavePromise: null, nirEditRevision: 0, nirRegistryRequestId: 0, nirBootstrapped: false, nirCreateInFlight: false, nirResolveTimers: new Map(), nirResolveRequestIds: new Map(), nirPendingFiles: [], nirStornoPendingFiles: [], nirRateLoading: '', nirReversing: false, nirBundleDownloading: '', nirRegistryDownloadPeriod: 'current_month', nirRegistryDownloadContent: 'complete', nirRegistryDownloading: false, nirExportProgressTimer: null,
    pages: { products: 1, orders: 1, invoices: 1, inventory: 1, stockFlow: 1, stockMovements: 1, productSales: 1, productReviews: 1, productPurchases: 1, customers: 1, newsletter: 1, discounts: 1, customerOrders: 1, nirs: 1 },
    pageSizes: { products: 10, orders: 10, invoices: 10, inventory: 10, stockFlow: 5, stockMovements: 5, productSales: 5, productReviews: 5, productPurchases: 5, customers: 10, newsletter: 10, discounts: 10, customerOrders: 5, nirs: 15 },
    dashboardPeriod: dashboardPreferences.period, dashboardStartDate: dashboardPreferences.startDate, dashboardEndDate: dashboardPreferences.endDate, dashboardGranularity: dashboardPreferences.granularity, dashboardRequestId: 0, dashboardSeries: new Set(['revenue', 'returns', 'pending', 'orders']),
  };
  const PAGE_SIZE_OPTIONS = [10, 25, 50];
  const PRODUCT_SALES_PAGE_SIZE_OPTIONS = [5, 10, 15, 20, 25, 50, 75, 100];
  let invoiceAutomationSaveQueue = Promise.resolve();
  let invoiceAutomationSaveRevision = 0;
  let dashboardGranularityPickerCleanup = null;
  let dashboardWarmupScheduled = false;
  let smartBillAutoSyncTimer = null;
  let smartBillAutoSyncInFlight = null;
  let shopViewLoadGeneration = 0;
  let shopViewAuthToken = window.AUTH?.getToken?.() || '';
  let cancelShopViewIdleRefresh = null;
  const SHOP_VIEW_REVISIT_TTL_MS = 30000;
  const shopViewFreshAt = new Map();
  const shopViewLoads = new Map();
  const quietShopContent = new Map();
  const SHOP_VIEW_CONTENT_IDS = {
    'shop-products': 'shop-products-content',
    'shop-orders': 'shop-orders-content',
    'shop-invoices': 'shop-invoices-content',
    'shop-inventory': 'shop-inventory-content',
    'shop-sources': 'shop-sources-content',
    'shop-suppliers': 'shop-suppliers-content',
    'shop-nirs': 'shop-nirs-content',
    'shop-payments': 'shop-payments-content',
    'shop-automations': 'shop-automations-content',
    'shop-shipping': 'shop-shipping-content',
    'shop-customers': 'shop-customers-content',
    'shop-newsletter': 'shop-newsletter-content',
    'shop-discounts': 'shop-discounts-content',
    'shop-company': 'shop-company-content',
    'shop-invoice-configurator': 'shop-invoice-configurator-content',
  };
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
  const supplierDisplayName = (source, fallback = 'Furnizor') => {
    for (const value of [source?.supplier_alias, source?.alias, source?.supplier_display_name, source?.display_name, source?.supplier_name, source?.name]) {
      const label = String(value ?? '').trim();
      if (label) return label;
    }
    return fallback;
  };
  const money = value => `${new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value || 0))} lei`;
  const compactMoney = value => `${new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 }).format(Number(value || 0))} lei`;
  const quantity = value => new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 0, maximumFractionDigits: 4 }).format(Number(value || 0));
  const secondHandCategoryFirst = categories => categories
    .map((category, index) => ({ category, index }))
    .sort((left, right) => {
      const leftPriority = left.category?.system_key === SECOND_HAND_CATEGORY_SYSTEM_KEY ? 0 : 1;
      const rightPriority = right.category?.system_key === SECOND_HAND_CATEGORY_SYSTEM_KEY ? 0 : 1;
      return leftPriority - rightPriority || left.index - right.index;
    })
    .map(({ category }) => category);
  function isDashboardDate(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && !Number.isNaN(new Date(`${value}T12:00:00`).getTime());
  }
  function readDashboardPreferences() {
    const fallback = { period: '7d', startDate: '', endDate: '', granularity: 'day' };
    try {
      const saved = JSON.parse(localStorage.getItem(DASHBOARD_PREFERENCES_STORAGE_KEY) || 'null');
      if (!saved || !DASHBOARD_PERIOD_VALUES.has(saved.period)) return fallback;
      const startDate = isDashboardDate(saved.startDate) ? saved.startDate : '';
      const endDate = isDashboardDate(saved.endDate) ? saved.endDate : '';
      if (saved.period === 'custom' && (!startDate || !endDate || startDate > endDate)) return fallback;
      return {
        period: saved.period,
        startDate: saved.period === 'custom' ? startDate : '',
        endDate: saved.period === 'custom' ? endDate : '',
        granularity: DASHBOARD_GRANULARITY_VALUES.has(saved.granularity) ? saved.granularity : 'day',
      };
    } catch {
      return fallback;
    }
  }
  function saveDashboardPreferences() {
    try {
      localStorage.setItem(DASHBOARD_PREFERENCES_STORAGE_KEY, JSON.stringify({
        period: state.dashboardPeriod,
        startDate: state.dashboardPeriod === 'custom' ? state.dashboardStartDate : '',
        endDate: state.dashboardPeriod === 'custom' ? state.dashboardEndDate : '',
        granularity: state.dashboardGranularity,
      }));
    } catch {}
  }
  const slugify = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 200);
  const normalizeSemanticSearch = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
  const toast = (message, type = 'success') => window.BUSINESS_UI?.showToast?.(message, type);
  const statusLabels = { new: 'În procesare (Nouă)', confirmed: 'Confirmată', processing: 'În pregătire', shipped: 'Predată curierului', completed: 'Livrată', return_requested: 'Retur solicitat', return_refused: 'Retur refuzat', return_confirmed: 'Retur confirmat', refunded: 'Rambursată', cancelled: 'Comandă anulată' };
  const statusShortLabels = { new: 'Nouă', confirmed: 'Confirmată', processing: 'În pregătire', shipped: 'Predată curierului', completed: 'Livrată', return_requested: 'Retur solicitat', return_refused: 'Retur refuzat', return_confirmed: 'Retur confirmat', refunded: 'Rambursată', cancelled: 'Anulată' };
  const statusColors = { new: '#38bdf8', confirmed: '#34d399', processing: '#fb923c', shipped: '#a78bfa', completed: '#22c55e', return_requested: '#f472b6', return_refused: '#fb7185', return_confirmed: '#2dd4bf', refunded: '#f59e0b', cancelled: '#fb7185' };
  const statusDefinitions = [
    { value: 'new', description: 'Comanda a fost primită și a intrat în procesare.' },
    { value: 'confirmed', description: 'Comanda și plata au fost confirmate.' },
    { value: 'processing', description: 'Produsele sunt pregătite pentru expediere.' },
    { value: 'shipped', description: 'Pachetul a fost predat curierului.' },
    { value: 'completed', description: 'Comanda a ajuns la destinație.' },
    { value: 'return_requested', description: 'Cererea de retur a fost înregistrată intern și așteaptă verificarea.' },
    { value: 'return_refused', description: 'Solicitarea a fost verificată și refuzată. Acest pas poate fi sărit.' },
    { value: 'return_confirmed', description: 'Returul a fost aprobat intern și poate continua către rambursare.' },
    { value: 'refunded', description: 'Comanda a fost returnată și rambursată.' },
    { value: 'cancelled', description: 'Comanda nu mai este procesată.' },
  ];
  const mainStatusFlow = ['new', 'confirmed', 'processing', 'shipped', 'completed', 'return_requested', 'return_refused', 'return_confirmed'];
  const terminalStatuses = ['refunded', 'cancelled'];
  const canChangeOrderStatus = (currentStatus, targetStatus) => {
    if (currentStatus === targetStatus) return true;
    if (terminalStatuses.includes(currentStatus)) return false;
    if (targetStatus === 'cancelled') return true;
    const flow = [...mainStatusFlow, 'refunded'];
    const currentIndex = flow.indexOf(currentStatus);
    const targetIndex = flow.indexOf(targetStatus);
    if (currentIndex < 0 || targetIndex < 0) return false;
    if (targetIndex > currentIndex) return true;
    const editableReturnStatuses = ['return_requested', 'return_refused'];
    return editableReturnStatuses.includes(currentStatus) && editableReturnStatuses.includes(targetStatus);
  };
  const statusIcon = status => ({
    new: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v5l3 2"/></svg>',
    confirmed: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="m8.5 12 2.2 2.2 4.8-5"/></svg>',
    processing: '<svg viewBox="0 0 24 24"><path d="m4 8 8-4 8 4-8 4Z"/><path d="M4 8v8l8 4 8-4V8M12 12v8"/></svg>',
    shipped: '<svg viewBox="0 0 24 24"><path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
    completed: '<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/><circle cx="12" cy="12" r="10"/></svg>',
    return_requested: '<svg viewBox="0 0 24 24"><path d="M4 7v5h5"/><path d="M5.6 16a8 8 0 1 0 .2-8.2L4 12"/></svg>',
    return_refused: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/></svg>',
    return_confirmed: '<svg viewBox="0 0 24 24"><path d="M4 7v5h5"/><path d="M5.6 16a8 8 0 1 0 .2-8.2L4 12"/><path d="m9 12 2 2 4-4"/></svg>',
    refunded: '<svg viewBox="0 0 24 24"><path d="M4 7v5h5"/><path d="M5.6 16a8 8 0 1 0 .2-8.2L4 12"/></svg>',
    cancelled: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/></svg>',
  }[status] || '');

  function mount() {
    $('tab-shop-products').innerHTML = commercePage('Produse', 'Catalog, prețuri, descrieri, imagini și SEO.', 'shop-products-content', true);
    $('tab-shop-orders').innerHTML = commercePage('Comenzi', 'Urmărește, filtrează și gestionează rapid comenzile magazinului online.', 'shop-orders-content');
    $('tab-shop-inventory').innerHTML = commercePage('Stocuri', 'Cantitati, alerte si istoricul miscarilor.', 'shop-inventory-content');
    $('tab-shop-invoices').innerHTML = recordsWorkspace('invoices');

    const anchor = $('tab-shop-invoices');
    anchor.insertAdjacentHTML('afterend', `
      <div class="tab-panel shop-tab-panel" id="tab-shop-sources">${commercePage('Surse de aprovizionare', 'Gestionează proveniența produselor și sursa implicită.', 'shop-sources-content', true)}</div>
      <div class="tab-panel shop-tab-panel" id="tab-shop-suppliers">${commercePage('Furnizori', 'Firme partenere, persoane de contact si date comerciale pentru achizitii.', 'shop-suppliers-content', true)}</div>
      <div class="tab-panel shop-tab-panel" id="tab-shop-nirs">${commercePage('NIR-uri', 'Arhivă istorică în regim doar citire. Gestiunea curentă este exclusiv în SmartBill.', 'shop-nirs-content', false)}</div>
      <div class="tab-panel shop-tab-panel" id="tab-shop-payments">${recordsWorkspace('payments')}</div>
      <div class="tab-panel shop-tab-panel" id="tab-shop-automations">${recordsWorkspace('automations')}</div>
      <div class="tab-panel shop-tab-panel" id="tab-shop-shipping">${commercePage('Livrări', 'Configurează costurile, pragurile gratuite și termenele de livrare.', 'shop-shipping-content', true)}</div>
      <div class="tab-panel shop-tab-panel" id="tab-shop-customers">${recordsWorkspace('customers')}</div>
      <div class="tab-panel shop-tab-panel" id="tab-shop-newsletter">${recordsWorkspace('newsletter')}</div>
      <div class="tab-panel shop-tab-panel" id="tab-shop-discounts">${recordsWorkspace('discounts')}</div>
      <div class="tab-panel shop-tab-panel" id="tab-shop-company">${recordsWorkspace('company')}</div>
    `);
    document.querySelector('#tab-shop-dashboard .shop-area-grid')?.insertAdjacentHTML('beforeend', `
      ${dashboardCard('shop-payments', 'purple', 'CHECKOUT', 'Metode de plata', 'Card online si ramburs la curier.')}
      ${dashboardCard('shop-shipping', 'green', 'LOGISTICA', 'Livrari', 'Costuri si praguri de gratuitate.')}
      ${dashboardCard('shop-customers', 'blue', 'RELATII CLIENTI', 'Clienti', 'Conturi, comenzi si acces la magazin.')}
      ${dashboardCard('shop-newsletter', 'green', 'COMUNICARE', 'Abonați newsletter', 'Consimțăminte active, dezabonări și notificări trimise.')}
      ${dashboardCard('shop-discounts', 'amber', 'PROMOTII', 'Reduceri', 'Campanii, cupoane si anunturi pe site.')}
      ${dashboardCard('shop-company', 'purple', 'IDENTITATE', 'Datele firmei', 'Societati, conturi bancare si stampila.')}
      ${dashboardCard('shop-invoice-configurator', 'amber', 'DOCUMENTE', 'Facturare SmartBill', 'Serii, reguli fiscale și sincronizare automată.')}
      ${dashboardCard('shop-automations', 'amber', 'FLUXURI', 'Automatizări', 'Emitere și trimitere automată a facturilor.')}
    `);
    document.body.insertAdjacentHTML('beforeend', productModal() + productDetailModal() + productSaveProgressOverlay() + orderModal() + invoiceIssueModal() + invoiceDetailModal() + stockModal() + sourceModal() + supplierModal() + nirModal() + nirRegistryDownloadModal() + shippingModal() + customerModal() + promotionModal() + promotionStatsModal() + companyModal());
    wire();
    startSmartBillAutoSync();
    if ($('tab-shop-dashboard')?.classList.contains('active')) void loadShopView('shop-dashboard', { force: true });
  }

  function recordsWorkspace(key) {
    const { title, hint, refresh, icon } = {
      invoices: {
        title: 'Facturi emise', icon: 'receipt', refresh: 'Actualizează facturile',
        hint: 'Verifică încasările, descarcă facturile sau trimite-le prin e-mail.',
      },
      customers: {
        title: 'Clienți', icon: 'people', refresh: 'Actualizează clienții',
        hint: 'Gestionează conturile, accesul și istoricul comenzilor.',
      },
      company: {
        title: 'Datele firmei', icon: 'building', refresh: 'Actualizează datele firmei',
        hint: 'Gestionează datele folosite în magazin și pe documente.',
      },
      automations: {
        title: 'Automatizări', icon: 'bolt', refresh: 'Actualizează automatizările',
        hint: 'Alege când se emite factura și dacă o trimiți automat clientului.',
      },
      payments: {
        title: 'Metode de plată', icon: 'card', refresh: 'Actualizează metodele de plată',
        hint: 'Alege cum pot plăti clienții la finalizarea comenzii.',
      },
      discounts: {
        title: 'Reduceri', icon: 'tag', refresh: 'Actualizează reducerile',
        hint: 'Configurează ofertele magazinului și urmărește comenzile în care au fost folosite.',
      },
      newsletter: {
        title: 'Abonați newsletter', icon: 'mail', refresh: 'Actualizează lista abonaților',
        hint: 'Vezi sursa fiecărei abonări și când a fost trimisă ultima notificare.',
      },
    }[key];
    return `<div class="shop-commerce-page">
      <header class="records-heading">
        <button type="button" class="records-nav" data-shop-open="shop-dashboard" aria-label="Înapoi la Panoul SHOP" title="Panou SHOP">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
        </button>
        <span class="records-emblem" aria-hidden="true">${editorIcon(icon)}</span>
        <div class="records-heading-copy"><h1>${title}</h1><p>${hint}</p></div>
        ${key === 'customers' ? '<div id="shop-privacy-inbox"></div>' : ''}
        ${key === 'discounts' ? `<button type="button" class="campaign-add" data-commerce-add="shop-discounts-content" aria-label="Adaugă reducere">${editorIcon('plus')}<span>Adaugă reducere</span></button>` : ''}
        <button type="button" class="records-nav" data-commerce-refresh="shop-${key}-content" aria-label="${refresh}" title="${refresh}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 5v5h-5 M4 19v-5h5 M4 10a8 8 0 0 1 15-2l1 2 M20 14a8 8 0 0 1-15 2l-1-2"/></svg>
        </button>
      </header>
      <main id="shop-${key}-content" class="shop-commerce-content"><div class="shop-commerce-loading">Se încarcă…</div></main>
    </div>`;
  }

  function commercePage(title, description, contentId, hasAdd = false) {
    const kind = contentId.replace('shop-', '').replace('-content', '');
    const productIcon = '<svg viewBox="0 0 24 24"><path d="m12 3 8 4.5-8 4.5-8-4.5L12 3Z"/><path d="m4 7.5 8 4.5 8-4.5M4 12l8 4.5 8-4.5M4 16.5l8 4.5 8-4.5"/></svg>';
    const shippingIcon = '<svg viewBox="0 0 24 24"><path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/><path d="M5 10h5M5 13h3"/></svg>';
    const orderIcon = '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/><path d="m14.5 15.5 1.3 1.3 2.7-3"/></svg>';
    const symbols = { products: productIcon, orders: orderIcon, invoices: '<svg viewBox="0 0 24 24"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2V2Z"/><path d="M9 7h6M9 11h6M9 15h4"/></svg>', inventory: '▦', sources: '◎', suppliers: '⌁', nirs: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v5h5M9 12h7m-7 4h7"/><path d="m9 8 1.2 1.2L12.7 7"/></svg>', shipping: shippingIcon, newsletter: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m5 8 7 5 7-5"/><path d="m16 17 2 2 4-4"/></svg>', company: '<svg viewBox="0 0 24 24"><path d="M5 21V5.8c0-.7.4-1.3 1.1-1.6l8-3.1A1.4 1.4 0 0 1 16 2.4V21M3 21h18M9 8h3m-3 4h3m-3 4h3m4-8h2v3h-2m0 3h2v3h-2"/></svg>' };
    const titleIcon = ['products', 'orders', 'newsletter', 'shipping'].includes(kind) ? `<i class="shop-commerce-title-icon" aria-hidden="true">${symbols[kind]}</i>` : '';
    const addLabel = contentId === 'shop-products-content'
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>Adaugă produs</span>'
      : contentId === 'shop-shipping-content' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>Adaugă livrare</span>'
      : contentId === 'shop-nirs-content' ? '<span class="shop-nir-add-icon">+</span> NIR nou' : '+ Adaugă';
    return `<div class="shop-commerce-page"><button type="button" class="shop-back-btn" data-shop-open="shop-dashboard" aria-label="Înapoi la Panoul SHOP" title="Panou SHOP"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button><header class="shop-commerce-head shop-commerce-hero" data-commerce-kind="${kind}"><span class="shop-commerce-hero-glow"></span><div class="shop-commerce-title">${titleIcon}<span>CUBIS SHOP CRM</span><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="shop-commerce-hero-symbol" aria-hidden="true">${symbols[kind] || '◇'}</div><div class="shop-commerce-head-actions">${kind === 'products' ? '<button type="button" class="shop-commerce-refresh" data-compliance-global data-admin-only="true" aria-label="Conformitate generală produse" title="Conformitate generală produse">' + editorIcon('shield') + '</button>' : ''}<button type="button" class="shop-commerce-refresh" data-commerce-refresh="${contentId}" title="Reîncarcă" aria-label="Reîncarcă datele"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0 2 5"/><path d="M20 4v7h-7"/></svg></button>${hasAdd ? `<button type="button" class="shop-commerce-add" data-commerce-add="${contentId}" ${contentId === 'shop-company-content' ? 'hidden' : ''}>${addLabel}</button>` : ''}</div></header><main id="${contentId}" class="shop-commerce-content"><div class="shop-commerce-loading">Se încarcă...</div></main></div>`;
  }
  function dashboardCard(target, tone, kicker, title, description) {
    return `<button type="button" class="shop-area-card ${tone}" data-shop-open="${target}"><span class="shop-area-icon">${target === 'shop-sources' ? '◎' : target === 'shop-suppliers' ? '⌁' : target === 'shop-payments' ? '▣' : '⇢'}</span><span class="shop-area-copy"><small>${kicker}</small><strong>${title}</strong><em>${description}</em></span><span class="shop-area-arrow">&rarr;</span></button>`;
  }

  const productSteps = [
    ['Produs', 'M4 7l8-4 8 4v10l-8 4-8-4z M4 7l8 4 8-4M12 11v10M8 5l8 4'],
    ['Preț și stoc', 'M3 4h9l9 9-8 8-10-10z M8 8h.1'],
    ['Imagini și opțiuni', 'M4 3h16q1 0 1 1v16q0 1-1 1H4q-1 0-1-1V4q0-1 1-1zM3 17l5-5 4 4 4-5 5 5M8 8h.1'],
    ['Descriere', 'M5 3h10l4 4v14H5z M14 3v5h5M9 12h6M9 16h4'],
    ['Publicare', 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18'],
  ];

  function showProductStep(index) {
    const form = $('shop-product-form');
    if (!productSteps[index]) return;
    if (index === 3) loadAttributeNames();
    form.dataset.step = index;
    form.querySelectorAll('[data-product-panel]').forEach((panel, i) => { panel.hidden = i !== index; });
    form.querySelectorAll('[data-product-step]').forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === index));
      if (i === index) button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    form.querySelector('.shop-commerce-modal-scroll').scrollTop = 0;
    $('shop-step-count').textContent = `Pasul ${index + 1} din ${productSteps.length}`;
    $('shop-step-back').disabled = index === 0;
    $('shop-step-next').hidden = index === productSteps.length - 1;
    $('shop-step-label').textContent = productSteps[index + 1]?.[0] || '';
  }

  function bindProductSteps() {
    const form = $('shop-product-form');
    form.querySelectorAll('[data-product-step]').forEach(button => {
      button.addEventListener('click', () => showProductStep(Number(button.dataset.productStep)));
    });
    const preview = form.querySelector('.pe-result');
    const choices = preview.querySelectorAll('[data-layout-choice]');
    choices.forEach(button => button.addEventListener('click', () => {
      preview.dataset.layout = button.dataset.layoutChoice;
      choices.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    }));
    $('shop-step-back').addEventListener('click', () => showProductStep(Number(form.dataset.step) - 1));
    $('shop-step-next').addEventListener('click', () => showProductStep(Number(form.dataset.step) + 1));
    // Validate one section at a time so Chromium never focuses a hidden control.
    form.noValidate = true;
  }

  const editorSymbols = {
    sortList: 'M7 4v16m-4-4 4 4 4-4M13 5h8m-8 5h6m-6 5h3',
    clear: 'm6 6 12 12M18 6 6 18',
    building: 'M3 21h18M5 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17m0-14h3a1 1 0 0 1 1 1v13M9 7h3m-3 4h3m-3 4h3m-2 6v-2',
    pin: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    bank: 'm2 8 10-5 10 5H2Zm3 3v6m5-6v6m4-6v6m5-6v6M2 21h20',
    stamp: 'M4 21h16M3 17v-2a2 2 0 0 1 2-2h4c1-3-1-4-1-7a4 4 0 1 1 8 0c0 3-2 4-1 7h4a2 2 0 0 1 2 2v2Z',
    bolt: 'M13 2 3 14h8l-1 8 11-13h-9Z',
    card: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM2 10h20M6 15h4',
    sync: 'M20 5v5h-5 M4 19v-5h5 M4 10a8 8 0 0 1 15-2l1 2 M20 14a8 8 0 0 1-15 2l-1-2',
    calendar: 'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18',
    check: 'm5 12 4 4L19 6',
    chart: 'M4 20V10m8 10V4m8 16v-7',
    box: productSteps[0][1], tag: productSteps[1][1], photo: productSteps[2][1],
    file: productSteps[3][1], globe: productSteps[4][1],
    text: 'M4 7V4h16v3M12 4v16m-4 0h8',
    link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L12 5M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19',
    hash: 'M5 8h16M3 16h16M10 3 6 21M18 3l-4 18',
    barcode: 'M3 5v14M7 5v14M10 5v14M15 5v14M18 5v14M21 5v14',
    truck: 'M3 17V5h12v12H9m6-9h3l3 5v4h-1M9 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0m11 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
    warehouse: 'M3 21V8l9-5 9 5v13H3Zm4 0V11h10v10M7 14h10M7 17h10',
    money: 'M2 5h20v14H2zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0M5 12h.2M19 12h.2',
    percent: 'M5 19 19 5M10 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0m10 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    ruler: 'm3 15 12-12 6 6-12 12zM6 12l2 2m1-5 2 2m1-5 2 2',
    bell: 'M6 9a6 6 0 0 1 12 0c0 5 3 8 3 8H3s3-3 3-8M10 20q2 2 4 0',
    shield: 'M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8.5 11.5l2.5 2.6L16 9',
    layers: 'm3 7 9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5',
    lines: 'M4 5h16M4 10h11M4 15h16M4 20h8',
    list: 'M4 6h.1M4 12h.1M4 18h.1M9 6h11M9 12h11M9 18h11',
    ordered: 'M3 4h1v5M3 15q3-3 3 0l-3 4h3M10 7h11M10 17h11',
    reply: 'M4 4h16v13H9l-5 4zM8 9h8M8 13h5',
    factory: 'M3 21V4h4l1 9 6-5v5l7-5v13zM7 17h1m3 0h1m3 0h1',
    search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0M16 16l5 5',
    desktop: 'M3 4h18v13H3zM12 17v4M8 21h8',
    phone: 'M8 2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2V4q0-2 2-2M11 18h2',
    mailOff: 'M13 19H3V5h18v7M3 6l9 7 9-7M16 15l6 6M22 15l-6 6',
    alert: 'M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3zM12 9v5M12 17h.1',
    call: 'M7 3H4a2 2 0 0 0-2 2c1 9 8 16 17 17a2 2 0 0 0 2-2v-3l-5-2-2 2a16 16 0 0 1-7-7l2-2z',
    receipt: 'M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21zM9 7h6M9 11h6M9 15h3',
    pending: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
    refund: 'M3 4v6h6M3 10a9 9 0 1 1 1 7M8 13h8',
    mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
    sent: 'M21 11V5H3v14h9M3 6l9 7 9-7M15 18l2 2 5-6',
    people: 'M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M2.5 20v-1a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v1m.5-15a3.5 3.5 0 0 1 0 6.5m2 3a5 5 0 0 1 3.5 5.5',
    bag: 'M5 7h14l1 13H4L5 7ZM9 9V6a3 3 0 0 1 6 0v3',
    wallet: 'M5 5h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M7 15h3',
    edit: 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z',
    trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 10v6M14 10v6',
    left: 'm15 6-6 6 6 6', right: 'm9 6 6 6-6 6',
    bold: 'M6 4h7a4 4 0 0 1 0 8H6zM6 12h8a4 4 0 0 1 0 8H6z',
    italic: 'M10 4h10M4 20h10M15 4 9 20',
    underline: 'M6 3v8a6 6 0 0 0 12 0V3M4 21h16',
    info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5M12 8h.1',
    down: 'm6 9 6 6 6-6', plus: 'M5 12h14M12 5v14', close: 'M6 6l12 12M18 6 6 18',
    upArrow: 'M12 20V4m-7 7 7-7 7 7', downArrow: 'M12 4v16m-7-7 7 7 7-7',
    star: 'm12 3 3 6 6 1-4.5 4.5 1 6.5-5.5-3-5.5 3 1-6.5L3 10l6-1z',
    eye: 'M2 12q10-16 20 0-10 16-20 0M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  };
  function editorIcon(name) {
    return `<svg class="pe-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${editorSymbols[name]}"/></svg>`;
  }
  function editorHeading(icon, title, hint) {
    return `<div class="shop-editor-section"><i>${editorIcon(icon)}</i><div><strong>${title}</strong><small>${hint}</small></div></div>`;
  }
  function editorLabel(icon, text, required = false) {
    return `<span class="pe-label">${editorIcon(icon)}${text}${required ? '<em aria-hidden="true">*</em>' : ''}</span>`;
  }

  function searchPreview() {
    return `<section class="pe-result" data-layout="desktop" aria-label="Previzualizarea rezultatului din Google">
      <header><strong>${editorIcon('search')}Previzualizare Google</strong>
        <div role="group" aria-label="Dispozitiv">
          <button type="button" data-layout-choice="desktop" aria-pressed="true">${editorIcon('desktop')}Desktop</button>
          <button type="button" data-layout-choice="phone" aria-pressed="false">${editorIcon('phone')}Telefon</button>
        </div>
      </header>
      <div class="pe-result-page">
        <div class="pe-result-site">
          <img data-cubis-brand="icon" alt="">
          <div><span>Cubis Shop</span><small id="shop-google-url"></small></div>
          <svg aria-hidden="true" viewBox="0 0 20 20"><circle cx="10" cy="5" r="1.5"/><circle cx="10" cy="10" r="1.5"/><circle cx="10" cy="15" r="1.5"/></svg>
        </div>
        <div class="pe-result-body">
          <div><strong id="shop-google-title"></strong><p id="shop-google-description"></p></div>
          <span id="shop-google-image" role="img" aria-label="Fotografia principală" hidden></span>
        </div>
      </div>
    </section>`;
  }

  function descriptionToolbar() {
    const command = (name, symbol, label, title = label) =>
      `<button type="button" data-rich-command="${name}" title="${title}" aria-label="${label}" aria-pressed="false">${editorIcon(symbol)}</button>`;
    return `<div class="shop-rich-toolbar" role="group" aria-label="Formatare descriere">
      <div class="pe-tools">
        <div class="pe-tool-set" role="group" aria-label="Stil text">
          ${command('bold', 'bold', 'Aldin', 'Aldin (Ctrl+B)')}
          ${command('italic', 'italic', 'Cursiv', 'Cursiv (Ctrl+I)')}
          ${command('underline', 'underline', 'Subliniat', 'Subliniat (Ctrl+U)')}
        </div>
        <div class="pe-font">
          ${editorIcon('text')}
          <select id="shop-rich-font-size" aria-label="Mărime text" title="Selectează textul și alege mărimea">
            <option value="">Mărime</option>
            ${[12, 14, 16, 18, 20, 24, 28, 32, 36].map(size => `<option value="${size}">${size} px</option>`).join('')}
          </select>
        </div>
        <div class="pe-tool-set" role="group" aria-label="Liste">
          ${command('insertUnorderedList', 'list', 'Listă cu marcatori')}
          ${command('insertOrderedList', 'ordered', 'Listă numerotată')}
        </div>
        <button type="button" class="shop-rich-image-add" id="shop-rich-image-add" title="Inserează imagini în descriere">${editorIcon('photo')}Adaugă imagine</button>
        <div id="pe-image-tools" role="group" aria-label="Imagine selectată" hidden>
          <div class="pe-tool-set">
            <button type="button" data-rich-image-action="move-up" title="Mută imaginea mai sus" aria-label="Mută imaginea mai sus">${editorIcon('upArrow')}</button>
            <button type="button" data-rich-image-action="move-down" title="Mută imaginea mai jos" aria-label="Mută imaginea mai jos">${editorIcon('downArrow')}</button>
          </div>
          <label class="shop-rich-width">Lățime <input type="number" id="shop-rich-width" min="24" max="100" step="1" title="Lățimea imaginii în descriere, între 24 și 100%">%</label>
        </div>
      </div>
      <div class="pe-paste-style">
        <label for="shop-rich-paste">La lipire</label>
        <select id="shop-rich-paste" aria-label="Stil la lipire">
          <option value="cubis">Stil Cubis</option><option value="source">Păstrează formatarea</option>
        </select>
        <button type="button" id="shop-rich-uniform" title="Aplică fontul și spațierea magazinului întregii descrieri. Păstrează listele, evidențierile și imaginile.">${editorIcon('text')} Aplică stilul Cubis</button>
        <button type="button" id="shop-rich-undo" title="Anulează ultima modificare (Ctrl+Z)">Anulează</button>
      </div>
      <div class="pe-tip">${editorIcon('info')}<span class="shop-rich-hint" id="shop-rich-hint" role="status"></span></div>
    </div>`;
  }

  function productModal() {
    return `<div class="shop-commerce-overlay" id="shop-product-modal" hidden><form class="shop-commerce-modal product-editor" id="shop-product-form" role="dialog" aria-modal="true" aria-labelledby="shop-product-modal-title"><header class="shop-product-editor-header"><span class="shop-product-editor-header-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m12 3 8 4.5-8 4.5-8-4.5L12 3Z"/><path d="m4 7.5 8 4.5 8-4.5M4 12l8 4.5 8-4.5M4 16.5l8 4.5 8-4.5"/></svg></span><div><small>CATALOG / PRODUSE</small><h2 id="shop-product-modal-title">Produs nou</h2></div><button type="button" data-commerce-close="shop-product-modal" aria-label="Închide editorul de produs"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>
    <nav class="product-step-nav" aria-label="Secțiunile produsului">
      ${productSteps.map(([label, path], i) => `<button type="button" data-product-step="${i}" aria-controls="shop-editor-panel-${i}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${label}</button>`).join('')}
    </nav>
    <div class="shop-commerce-modal-scroll">
    <div id="shop-editor-panel-0" data-product-panel="0" hidden>
      <div id="shop-product-ai"></div>
      ${editorHeading('box', 'Datele produsului', 'Scrie numele din magazin. Poți ajusta adresa generată automat.')}
      <div class="shop-commerce-columns"><label>${editorLabel('text', 'Numele produsului', true)}<input id="shop-product-name" maxlength="180" placeholder="Ex. Încărcător dublu Insta360 X5" required /><small id="shop-product-name-error" class="shop-field-error" hidden>Acest nume de produs există deja.</small></label><label><span class="pe-address">${editorLabel('link', 'Adresa paginii', true)}<span class="shop-input-prefix">cubisshop.ro/magazin/produs/</span></span><input id="shop-product-slug" placeholder="Se generează din nume" maxlength="200" required autocomplete="off" /><small id="shop-product-slug-feedback" class="shop-sku-feedback idle" role="status" aria-live="polite"><span class="shop-sku-feedback-icon" aria-hidden="true"><svg data-sku-icon="info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/></svg><svg data-sku-icon="success" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8 12 2.6 2.6L16.5 9"/></svg><svg data-sku-icon="error" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/></svg><svg data-sku-icon="pending" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span><span id="shop-product-slug-feedback-text">Adresa se verifică automat.</span></small></label></div>
      <div class="shop-commerce-columns"><label>${editorLabel('globe', 'Sursa produsului')}<select id="shop-product-source"></select></label><label>${editorLabel('hash', 'SKU principal')}<input id="shop-product-sku" maxlength="80" placeholder="Codul exact din SmartBill" autocomplete="off" /><small id="shop-product-sku-feedback" class="shop-sku-feedback idle" role="status" aria-live="polite"><span class="shop-sku-feedback-icon" aria-hidden="true"><svg data-sku-icon="info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/></svg><svg data-sku-icon="success" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8 12 2.6 2.6L16.5 9"/></svg><svg data-sku-icon="error" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/></svg><svg data-sku-icon="pending" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span><span id="shop-product-sku-feedback-text">Introdu un SKU pentru verificare în SmartBill.</span></small></label></div>
      <section class="shop-smartbill-product-link"><header><div><strong><img src="assets/smartbill-logo.png" alt="">Stoc SmartBill</strong></div><b id="shop-smartbill-product-status" class="idle">În așteptare</b></header><div id="shop-smartbill-product-match" class="shop-smartbill-product-match">Introdu un SKU pentru verificare.</div><div class="shop-smartbill-warehouse-field">${editorLabel('warehouse', 'Gestiune SmartBill')}<div class="shop-smartbill-warehouse-picker"><input id="shop-smartbill-product-warehouse" type="hidden" /><button type="button" id="shop-smartbill-product-warehouse-toggle" aria-haspopup="listbox" aria-expanded="false"><span id="shop-smartbill-product-warehouse-summary">Alege gestiunea SmartBill</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></button><div id="shop-smartbill-product-warehouse-options" role="listbox" hidden></div></div></div><p id="shop-smartbill-product-stock"></p></section>
      <div class="shop-commerce-columns"><label>${editorLabel('truck', 'Cod furnizor')}<input id="shop-product-supplier-code" maxlength="120" placeholder="Opțional" /></label><label>${editorLabel('barcode', 'Cod de bare (EAN)')}<input id="shop-product-ean" maxlength="120" placeholder="Opțional" /></label></div>
    </div>
    <div id="shop-editor-panel-1" data-product-panel="1" hidden>
      ${editorHeading('tag', 'Preț și reducere', 'Introdu prețul de bază. Pentru preț întreg, lasă reducerea goală.')}
      <div class="shop-supplier-pricing" id="shop-product-boomag-pricing" hidden><div class="shop-supplier-pricing-head"><span><small>SINCRONIZARE BOOMAG</small><strong>Prețul public se păstrează automat</strong></span><em><i></i>FEED ACTIV</em></div><div class="shop-commerce-columns"><label>${editorLabel('truck', 'Preț furnizor')}<input id="shop-product-supplier-base-price" type="number" step="0.01" disabled placeholder="Nesincronizat" /><small>Se actualizează din Boomag.</small></label><label>${editorLabel('money', 'Diferență comercială')}<input id="shop-product-price-difference" type="number" step="0.01" disabled placeholder="Nedisponibila" /><small>Se calculează față de prețul de vânzare.</small></label></div></div>
      <div class="shop-commerce-columns three"><label>${editorLabel('money', 'Preț de vânzare (lei)', true)}<input id="shop-product-price" placeholder="0,00" type="number" min="0" step="0.01" required /><small id="shop-product-price-hint" hidden>Diferența se recalculează automat.</small></label><label>${editorLabel('percent', 'Tipul reducerii')}<select id="shop-product-discount-type"><option value="percent">Procent (%)</option><option value="fixed">Sumă fixă (lei)</option></select></label><label><span class="pe-label">${editorIcon('tag')}<span id="shop-product-discount-label">Reducere (%)</span></span><input id="shop-product-discount-value" placeholder="0" type="number" min="0" step="0.01" /></label></div>
      <div class="shop-commerce-columns three pe-unit-row">
        <div class="pe-unit-field">
          ${editorLabel('tag', 'Mod de vânzare')}
          <div class="pe-unit-options" role="group" aria-label="Mod de vânzare">
            <button type="button" data-product-unit="buc">${editorIcon('box')}Bucată</button>
            <button type="button" data-product-unit="SET">${editorIcon('layers')}Set</button>
          </div>
        </div>
        <label>${editorLabel('ruler', 'Unitate de măsură (UM)')}
          <input id="shop-product-unit" type="text" maxlength="20" value="buc" placeholder="buc" aria-describedby="pe-unit-info" />
        </label>
        <div class="pe-unit-field">
          ${editorLabel('eye', 'Preț pe site')}
          <div class="shop-price-preview"><strong id="shop-product-final-price">0,00 lei</strong><span id="pe-price-unit">/ buc</span></div>
        </div>
      </div>
      <aside class="pe-unit-info" id="pe-unit-info">
        <div class="pe-unit-guide">
          <i>${editorIcon('layers')}</i>
          <div><strong id="pe-unit-tip">Alege SET dacă vinzi un pachet</strong>
            <p>De exemplu, un încărcător cu doi acumulatori formează 1 SET.</p>
          </div>
        </div>
        <div class="pe-unit-guide">
          <img src="assets/smartbill-logo.png" alt="">
          <div><strong>Unitatea de pe factură</strong>
            <p>SmartBill folosește unitatea SKU-ului comandat.</p>
          </div>
        </div>
        <div id="pe-unit-difference" hidden><span role="status"></span><button type="button" id="pe-unit-use-smartbill">Preia UM din SmartBill</button></div>
      </aside>
      ${editorHeading('warehouse', 'Stoc online', 'Alege cum urmărești cantitatea disponibilă pentru comenzi.')}
      <div class="shop-commerce-columns three"><label>${editorLabel('layers', 'Tipul stocului')}<select id="shop-product-stock-mode"><option value="tracked">Stoc limitat</option><option value="unlimited">Stoc nelimitat</option></select><small id="shop-product-boomag-stock-hint" hidden></small></label><label>${editorLabel('box', 'Cantitate')}<input id="shop-product-stock" type="number" min="0" step="1" /></label><label>${editorLabel('bell', 'Alertă de stoc sub')}<input id="shop-product-low-stock" type="number" min="0" step="1" value="3" /></label></div>
      ${editorHeading('shield', 'Garanție', 'Completează doar perioadele aplicabile, în luni.')}
      <div class="shop-commerce-columns"><label>${editorLabel('shield', 'Garanție legală (luni)')}<input id="shop-product-legal-warranty" type="number" min="0" max="240" placeholder="Nesetat" /></label><label>${editorLabel('shield', 'Garanție comercială (luni)')}<input id="shop-product-commercial-warranty" type="number" min="0" max="240" placeholder="Nesetat" /></label></div>
      <div class="cp-product-settings">
        <label class="cp-notice-row">
          ${editorIcon('shield')}<span><b>Afișează garanția legală</b><small id="cp-switch-info">Afișul UE pe pagina produsului</small></span>
          <input type="checkbox" role="switch" id="cp-legal" aria-label="Afișează garanția legală" checked />
        </label>
        <button type="button" data-compliance-product>${editorIcon('list')}<span><b>Conformitate produs</b><small id="cp-summary">Date generale și detalii proprii</small></span><i aria-hidden="true">›</i></button>
      </div>
      <div hidden><textarea id="shop-product-manufacturer-address"></textarea><input id="shop-product-manufacturer-email" /><input id="shop-product-eu-name" /><textarea id="shop-product-eu-address"></textarea><input id="shop-product-eu-email" /><select id="shop-product-ce"><option value=""></option><option value="yes"></option><option value="no"></option></select><input id="shop-product-model" /><input id="shop-product-identifier" /><textarea id="shop-product-safety-warnings"></textarea><textarea id="shop-product-safety-documents"></textarea><textarea id="shop-product-compliance-documents"></textarea><input id="shop-product-software-updates" /><textarea id="shop-product-repairability"></textarea><textarea id="shop-product-spare-parts"></textarea></div>
    </div>
    <div id="shop-editor-panel-2" data-product-panel="2" hidden>
      ${editorHeading('photo', 'Galerie foto', 'Trage fotografiile pentru a le ordona. Steaua marchează imaginea principală.')}
      <div class="shop-product-gallery" id="shop-product-gallery"></div><input id="shop-product-images-input" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden />
      <section id="shop-variants"></section>
    </div>
    <div id="shop-editor-panel-3" data-product-panel="3" hidden>
      ${editorHeading('file', 'Descrierea produsului', 'Rezumatul apare lângă preț. Adaugă detaliile și imaginile în descrierea completă.')}
      <label>${editorLabel('lines', 'Descriere scurtă')}<textarea id="shop-product-short" rows="3" placeholder="Pe scurt, ce include produsul și pentru ce este util?" maxlength="2000"></textarea></label>
      <label>${editorLabel('text', 'Titlul descrierii')}<input id="shop-product-description-title" maxlength="220" placeholder="Ex. Energie pentru o zi întreagă de filmare" /></label>
      <div class="shop-rich-field">${editorLabel('file', 'Descriere completă')}${descriptionToolbar()}<input id="shop-rich-image-input" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden><div id="shop-product-description" class="shop-rich-editor" role="textbox" aria-multiline="true" aria-label="Descriere completă" contenteditable="true" spellcheck="true"></div><div id="shop-rich-image-menu" class="shop-rich-image-menu" role="menu" aria-label="Opțiuni imagine" hidden><button type="button" data-rich-context-action="copy" role="menuitem"><span class="shop-rich-menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="8" y="8" width="11" height="11" rx="2"></rect><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"></path></svg></span><span><b>Copiază imaginea</b><small>O pune în clipboard</small></span></button><button type="button" class="danger" data-rich-context-action="delete" role="menuitem"><span class="shop-rich-menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 7h16"></path><path d="M9 7V4h6v3"></path><path d="M7 7l1 13h8l1-13"></path><path d="M10 11v5M14 11v5"></path></svg></span><span><b>Șterge imaginea</b><small>O elimină din descriere</small></span></button></div></div>
      <div class="shop-subeditor-head"><strong>${editorIcon('list')}Specificații</strong><button type="button" id="shop-product-add-specification">${editorIcon('plus')}Adaugă specificație</button></div>
      <div class="shop-attribute-tools"><span>Folosește aceeași denumire la produse similare. Filtrele dinamice preiau valorile din aceste câmpuri.</span>
        <select id="shop-attribute-names" aria-label="Adaugă un atribut existent" hidden></select>
      </div>
      <div id="shop-product-specifications" class="shop-product-subeditor"></div>
      <div class="shop-subeditor-head"><strong>${editorIcon('reply')}Întrebări și răspunsuri</strong><button type="button" id="shop-product-add-question">${editorIcon('plus')}Adaugă întrebare</button></div><div id="shop-product-questions" class="shop-product-subeditor"></div>
    </div>
    <div id="shop-editor-panel-4" data-product-panel="4" hidden>
      ${editorHeading('globe', 'În magazin', 'Alege unde apare produsul și cu ce modele este compatibil.')}
      <div class="shop-commerce-columns"><div class="shop-field-group">${editorLabel('layers', 'Categorii și subcategorii')}<div class="shop-multi-select" id="shop-product-category-select"><button type="button" id="shop-product-categories-toggle" aria-expanded="false"><span id="shop-product-categories-summary">Alege categoriile</span><b>${editorIcon('down')}</b></button><div class="shop-brand-options shop-tree-options" id="shop-product-categories" hidden></div></div></div><div class="shop-field-group">${editorLabel('factory', 'Producător')}<div class="shop-multi-select" id="shop-product-manufacturer-select"><button type="button" id="shop-product-manufacturer-toggle" aria-expanded="false"><span id="shop-product-manufacturer-summary">Alege producătorul</span><b>${editorIcon('down')}</b></button><div class="shop-brand-options" id="shop-product-manufacturers" hidden></div></div></div></div><div class="shop-field-group">${editorLabel('link', 'Compatibilități')}<div class="shop-multi-select" id="shop-product-brand-select"><button type="button" id="shop-product-brands-toggle" aria-expanded="false"><span id="shop-product-brands-summary">Alege modelele compatibile</span><b>${editorIcon('down')}</b></button><div class="shop-brand-options" id="shop-product-brands" hidden></div></div></div>
      <div class="shop-editor-toggles"><label><span><b>${editorIcon('eye')}Produs activ</b><small>Este vizibil și poate fi comandat.</small></span><input id="shop-product-active" type="checkbox" checked /></label><label><span><b>${editorIcon('star')}Produs recomandat</b><small>Apare prioritar în magazin.</small></span><input id="shop-product-featured" type="checkbox" /></label></div>
      ${editorHeading('search', 'Afișare în Google', 'Poți edita textele generate automat. Google poate afișa un rezultat diferit.')}
      <div class="shop-commerce-columns"><label>${editorLabel('text', 'Titlu în Google')}<input id="shop-product-meta-title" maxlength="180" /></label><label>${editorLabel('lines', 'Descriere în Google')}<textarea id="shop-product-meta-description" rows="3" maxlength="320"></textarea></label></div>
      ${searchPreview()}
    </div>
    </div><footer class="shop-product-editor-footer">
      <div class="product-step-actions">
        <button type="button" id="shop-step-back" aria-label="Pasul anterior"><svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></svg></button>
        <span id="shop-step-count" aria-live="polite"></span>
        <button type="button" id="shop-step-next"><span id="shop-step-label"></span><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></button>
      </div>
      <div><button type="button" class="btn-ghost" data-commerce-close="shop-product-modal">${editorIcon('close')}Renunță</button><button type="submit" class="btn-primary" id="shop-product-save"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h11l3 3v13H5V4Z"/><path d="M8 4v6h8V4M8 20v-6h8v6"/></svg><span>Salvează produsul</span></button></div></footer></form></div>`;
  }

  function productSaveProgressOverlay() {
    return `<div class="shop-product-save-overlay" id="shop-product-save-progress" hidden role="dialog" aria-modal="true" aria-labelledby="shop-product-save-title">
      <section class="shop-product-save-card" aria-live="polite">
        <span class="shop-product-save-glow glow-a" aria-hidden="true"></span><span class="shop-product-save-glow glow-b" aria-hidden="true"></span>
        <div class="shop-product-save-visual" aria-hidden="true"><span class="shop-product-save-orbit"><i></i></span><span class="shop-product-save-core"><svg viewBox="0 0 24 24"><path d="M5 3h12l2 2v16H5V3Z"/><path d="M8 3v6h8V3M8 21v-8h8v8"/></svg></span></div>
        <div class="shop-product-save-eyebrow"><small id="shop-product-save-kicker">Produs nou</small><span id="shop-product-save-status"><i></i>Se salvează</span></div>
        <h2 id="shop-product-save-title">Îl pregătim pentru magazin.</h2>
        <p id="shop-product-save-stage">Validăm datele și imaginile</p>
        <div class="shop-product-save-progress-label"><span>Progres</span><strong id="shop-product-save-percent">5%</strong></div>
        <div class="shop-product-save-track" id="shop-product-save-track" role="progressbar" aria-label="Progres salvare produs" aria-valuemin="0" aria-valuemax="100" aria-valuenow="5"><span id="shop-product-save-fill"><i></i></span></div>
        <div class="shop-product-save-meta"><span id="shop-product-save-eta">aprox. 24 sec.</span></div>
        <div class="shop-product-save-steps" id="shop-product-save-steps" aria-label="Etapele salvării"></div>
        <em><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V8a5 5 0 0 1 10 0v2"/><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M12 14v3"/></svg><span>Poți continua fără griji. Fereastra se închide automat după salvare.</span></em>
      </section>
    </div>`;
  }

  function productDetailModal() {
    return `<div class="shop-commerce-overlay" id="shop-product-detail-modal" hidden>
      <div class="shop-commerce-modal product-detail-modal" role="dialog" aria-modal="true" aria-labelledby="shop-product-detail-title">
        <header class="sheet-heading">
          <i>${editorIcon('box')}</i>
          <div><small>Fișa produsului</small><h2 id="shop-product-detail-title">Produs</h2>
            <span class="sheet-code">Cod produs <b id="shop-product-detail-code">—</b></span>
          </div>
          <button type="button" class="sheet-edit" id="shop-product-detail-edit">${editorIcon('edit')}Editează produsul</button>
          <button type="button" data-commerce-close="shop-product-detail-modal" aria-label="Închide fișa produsului">${editorIcon('close')}</button>
        </header>
        <div class="shop-commerce-modal-scroll" id="shop-product-detail-content"></div>
      </div>
    </div>`;
  }

  function orderModal() {
    return `<div class="shop-commerce-overlay" id="shop-order-modal" hidden><form class="shop-commerce-modal compact" id="shop-order-form" role="dialog" aria-modal="true" aria-labelledby="shop-order-title"><header class="shop-order-modal-header"><span class="shop-order-modal-header-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg></span><div><small>Fișa comenzii</small><h2 id="shop-order-title">Comandă</h2></div><time id="order-date"></time><button type="button" data-commerce-close="shop-order-modal" aria-label="Închide fișa comenzii"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header><div class="shop-commerce-modal-scroll" id="shop-order-details"></div><footer class="shop-order-modal-footer"><span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>Modificările se aplică după salvare.</span><button type="button" class="btn-ghost" data-commerce-close="shop-order-modal">Închide</button><button type="submit" class="btn-primary" id="shop-order-save"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>Salvează comanda</button></footer></form></div>`;
  }
  function invoiceIssueModal() {
    return `<div class="shop-commerce-overlay shop-invoice-issue-overlay" id="shop-invoice-issue-modal" hidden>
      <form class="shop-commerce-modal compact shop-invoice-issue-modal" id="shop-invoice-issue-form">
        <span class="shop-invoice-issue-glow" aria-hidden="true"></span>
        <header><div><small>DOCUMENT FISCAL · SMARTBILL</small><h2>Emite factura</h2></div><button type="button" data-commerce-close="shop-invoice-issue-modal" aria-label="Închide emiterea facturii">×</button></header>
        <div class="shop-invoice-issue-body">
          <div class="shop-invoice-issue-lead"><span><svg viewBox="0 0 24 24"><path d="M6 2h9l4 4v16l-3-2-3 2-3-2-4 2V2Z"/><path d="M14 2v5h5M9 11h6m-6 4h4"/></svg></span><div><small>EMITERE DIN COMANDĂ</small><strong id="shop-invoice-issue-order">—</strong><p>SmartBill verifică SKU-ul și stocul, alocă numărul real și descarcă fiecare poziție din gestiunea asociată.</p></div></div>
          <div class="shop-invoice-issue-summary"><span><small>CLIENT</small><strong id="shop-invoice-issue-client">—</strong></span><span><small>TOTAL FACTURĂ</small><strong id="shop-invoice-issue-total">—</strong></span></div>
          <div class="shop-invoice-email-options">
            <label class="shop-invoice-email-switch"><span class="shop-invoice-email-icon"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m5 8 7 5 7-5"/></svg></span><span><strong id="shop-invoice-issue-email-title">Trimite și pe e-mail</strong><small id="shop-invoice-issue-email">—</small></span><input id="shop-invoice-issue-send-email" type="checkbox"><i><b></b></i></label>
            <label class="shop-invoice-email-switch return" id="shop-invoice-return-email-option" hidden><span class="shop-invoice-email-icon"><svg viewBox="0 0 24 24"><path d="M4 7v5h5"/><path d="M5.6 16a8 8 0 1 0 .2-8.2L4 12"/><path d="m9 12 2 2 4-4"/></svg></span><span><strong>Trimite factura de retur</strong><small id="shop-invoice-issue-return-email">PDF separat la adresa clientului</small></span><input id="shop-invoice-issue-send-return-email" type="checkbox"><i><b></b></i></label>
          </div>
          <div class="shop-invoice-issue-note"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/></svg><span>Numărul este atribuit exclusiv de SmartBill. Factura emisă nu este regenerată local.</span></div>
        </div>
        <footer><button type="button" class="btn-ghost" data-commerce-close="shop-invoice-issue-modal">Renunță</button><button type="submit" class="btn-primary shop-invoice-issue-confirm" id="shop-invoice-issue-confirm"><svg viewBox="0 0 24 24"><path d="M6 2h9l4 4v16l-3-2-3 2-3-2-4 2V2Z"/><path d="M14 2v5h5M9 11h6m-6 4h4"/></svg><span>Emite factura</span></button></footer>
      </form>
    </div>`;
  }
  function invoiceDetailModal() {
    return `<div class="shop-commerce-overlay shop-invoice-detail-overlay" id="shop-invoice-detail-modal" hidden><section class="shop-commerce-modal shop-invoice-detail-modal" role="dialog" aria-modal="true" aria-labelledby="shop-invoice-detail-title"><header>
          <span class="invoice-mark">${editorIcon('receipt')}</span>
          <div><small>Fișă factură</small><h2 id="shop-invoice-detail-title">Factură</h2></div>
          <button type="button" data-commerce-close="shop-invoice-detail-modal" aria-label="Închide fișa facturii">${editorIcon('close')}</button>
        </header><div class="shop-commerce-modal-scroll" id="shop-invoice-detail-content"><div class="shop-commerce-loading">Se pregătește factura...</div></div><footer><span class="shop-invoice-detail-footer-note"></span><div class="shop-invoice-detail-footer-actions"><button type="button" class="shop-invoice-detail-action link" id="shop-invoice-detail-link"><svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2"/></svg><span>Obține link</span></button><button type="button" class="shop-invoice-detail-action email" id="shop-invoice-detail-email"><svg viewBox="0 0 24 24"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg><span>Trimite e-mail</span></button><button type="button" class="shop-invoice-detail-action pdf" id="shop-invoice-detail-pdf"><svg viewBox="0 0 24 24"><path d="M12 3v12m0 0 5-5m-5 5-5-5M5 21h14"/></svg><span>Descarcă PDF</span></button><button type="button" class="shop-invoice-detail-action delete" id="shop-invoice-detail-delete" hidden><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg><span>Șterge</span></button></div></footer></section></div>`;
  }
  function stockModal() {
    return `<div class="shop-commerce-overlay shop-stock-sheet-overlay" id="shop-stock-modal" hidden><form class="shop-commerce-modal shop-stock-sheet-modal" id="shop-stock-form"><header><div><small>STOCURI / FISA PRODUSULUI</small><h2 id="shop-stock-title">Produs</h2></div><span class="shop-stock-sheet-live"><i></i>ISTORIC ACTUALIZAT</span><button type="button" data-commerce-close="shop-stock-modal">×</button></header><div class="shop-commerce-modal-scroll" id="shop-stock-details"><div class="shop-commerce-loading">Se pregateste fisa de stoc...</div></div><footer><button type="button" class="btn-ghost" data-commerce-close="shop-stock-modal">Inchide</button><button type="submit" class="btn-primary" id="shop-stock-save">Salveaza ajustarea</button></footer></form></div>`;
  }
  function sourceModal() {
    return `<div class="shop-commerce-overlay" id="shop-source-modal" hidden><form class="shop-commerce-modal mini" id="shop-source-form"><header><div><small>SURSA PRODUS</small><h2 id="shop-source-title">Sursa noua</h2></div><button type="button" data-commerce-close="shop-source-modal">×</button></header><div class="shop-commerce-modal-scroll"><label>Nume *<input id="shop-source-name" required maxlength="120" /></label><label>Domeniu *<input id="shop-source-domain" required maxlength="120" placeholder="exemplu.ro" /></label><label>Adresa de baza<input id="shop-source-url" type="url" maxlength="500" placeholder="https://exemplu.ro" /></label><div class="shop-editor-toggles"><label><span><b>Vizibila pe website</b><small>Afiseaza toate produsele acestei surse.</small></span><input id="shop-source-active" type="checkbox" checked /></label><label><span><b>Sursa implicita</b><small>Este aleasa automat la produs nou.</small></span><input id="shop-source-default" type="checkbox" /></label></div></div><footer><button type="button" class="btn-ghost" data-commerce-close="shop-source-modal">Renunta</button><button type="submit" class="btn-primary" id="shop-source-save">Salveaza sursa</button></footer></form></div>`;
  }
  function supplierModal() {
    return `<div class="shop-commerce-overlay" id="shop-supplier-modal" hidden><form class="shop-commerce-modal shop-supplier-modal" id="shop-supplier-form"><header><div><small>ACHIZITII / FURNIZORI</small><h2 id="shop-supplier-title">Furnizor nou</h2></div><button type="button" data-commerce-close="shop-supplier-modal">×</button></header><div class="shop-commerce-modal-scroll">
      ${section('01', 'Identitate', 'Datele firmei care livreaza produsele sau serviciile.')}
      <div class="shop-commerce-columns"><label>Alias afisat *<input id="shop-supplier-alias" required maxlength="180" placeholder="Ex: Distribuitorul meu" /></label><label>Denumire juridica *<input id="shop-supplier-name" required maxlength="180" placeholder="Ex: Distribuitor piese SRL" /></label></div><div class="shop-commerce-columns"><label>CUI / CIF<input id="shop-supplier-cui" maxlength="60" placeholder="RO12345678" /></label><label>Registrul comertului (J)<input id="shop-supplier-registration" maxlength="80" placeholder="J40/1234/2026" /></label></div>
      ${section('02', 'Persoana de contact', 'Datele folosite pentru comenzi si comunicare directa.')}
      <label>Persoana de contact<input id="shop-supplier-contact" maxlength="180" placeholder="Nume si prenume" /></label><div class="shop-commerce-columns"><label>Telefon<input id="shop-supplier-phone" maxlength="50" placeholder="07..." /></label><label>E-mail<input id="shop-supplier-email" type="email" maxlength="180" placeholder="contact@firma.ro" /></label></div>
      <div class="shop-commerce-columns"><label>Website<input id="shop-supplier-website" maxlength="255" placeholder="https://firma.ro" /></label><label>Adresa<input id="shop-supplier-address" maxlength="255" placeholder="Strada, numar, localitate" /></label></div>
      ${section('03', 'Observatii', 'Conditii comerciale, program, termene sau alte informatii utile.')}
      <label>Notite<textarea id="shop-supplier-notes" rows="4" placeholder="Discount negociat, persoana alternativa, program livrari..."></textarea></label>
      <div class="shop-editor-toggles"><label><span><b>Furnizor activ</b><small>Poate fi folosit pentru achizitii noi.</small></span><input id="shop-supplier-active" type="checkbox" checked /></label></div>
    </div><footer><button type="button" class="btn-ghost" data-commerce-close="shop-supplier-modal">Renunta</button><button type="submit" class="btn-primary" id="shop-supplier-save">Salveaza furnizorul</button></footer></form></div>`;
  }
  function nirModal() {
    return `<div class="shop-commerce-overlay shop-nir-overlay" id="shop-nir-modal" hidden><section class="shop-commerce-modal shop-nir-modal"><header><div><small>ACHIZITII / NOTA DE INTRARE RECEPTIE</small><h2 id="shop-nir-title">NIR nou</h2></div><span id="shop-nir-status" class="shop-nir-status draft">CIORNA</span><button type="button" data-commerce-close="shop-nir-modal">×</button></header><div class="shop-commerce-modal-scroll" id="shop-nir-editor"><div class="shop-commerce-loading">Se pregateste editorul...</div></div><footer id="shop-nir-footer"><button type="button" class="shop-nir-delete-trigger" id="shop-nir-delete" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg><span>Șterge NIR-ul</span></button><button type="button" class="btn-ghost shop-nir-reverse-trigger" id="shop-nir-reverse-trigger" hidden>${nirUiIcon('reverse')} <span>Stornare factură</span></button><button type="button" class="btn-ghost shop-nir-correct" id="shop-nir-correct" hidden>${nirUiIcon('edit')} <span>Editeaza NIR</span></button><button type="button" class="btn-ghost" id="shop-nir-export-pdf" hidden>Export PDF</button><button type="button" class="btn-ghost" id="shop-nir-export-xlsx" hidden>${productExportIcon()}Export Excel</button><button type="button" class="btn-ghost" id="shop-nir-save">Salveaza ciorna</button><button type="button" class="btn-primary" id="shop-nir-confirm">Verifica si confirma</button></footer></section><input type="file" id="shop-nir-files" accept="application/pdf,image/jpeg,image/png,image/webp,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/xml,text/xml" multiple hidden /></div>
    <div class="shop-commerce-overlay shop-nir-delete-overlay" id="shop-nir-delete-dialog" hidden><section class="shop-nir-delete-dialog" role="dialog" aria-modal="true" aria-labelledby="shop-nir-delete-title" aria-describedby="shop-nir-delete-message"><div class="shop-nir-delete-orb" aria-hidden="true"><i></i><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg></div><small>ȘTERGERE DEFINITIVĂ</small><h2 id="shop-nir-delete-title">Ștergi această notă de intrare-recepție?</h2><p id="shop-nir-delete-message">Ești sigur că vrei să ștergi această notă de intrare-recepție marfă?</p><div class="shop-nir-delete-document"><span><small>DOCUMENT</small><strong id="shop-nir-delete-number">NIR</strong></span><span><small>FURNIZOR</small><strong id="shop-nir-delete-supplier">Necompletat</strong></span></div><aside><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.7 20h18.6L12 3Zm0 6v5m0 3h.01"/></svg><span><b>Acțiunea nu poate fi anulată.</b>Pozițiile, documentele atașate și toate datele acestei ciorne vor fi eliminate definitiv.</span></aside><footer><button type="button" class="shop-nir-delete-cancel" id="shop-nir-delete-cancel">Nu, păstrează NIR-ul</button><button type="button" class="shop-nir-delete-confirm" id="shop-nir-delete-confirm"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg><span>Da, șterge definitiv</span></button></footer></section></div>
    <div class="shop-commerce-overlay shop-nir-delete-overlay shop-nir-reverse-overlay" id="shop-nir-reverse-dialog" hidden><section class="shop-nir-delete-dialog shop-nir-reverse-dialog" role="dialog" aria-modal="true" aria-labelledby="shop-nir-reverse-title" aria-describedby="shop-nir-reverse-message"><div class="shop-nir-delete-orb shop-nir-reverse-orb" aria-hidden="true"><i></i>${nirUiIcon('reverse')}</div><small>STORNARE CONTABILĂ</small><h2 id="shop-nir-reverse-title">Ce poziții stornezi din această factură?</h2><p id="shop-nir-reverse-message">Alege produsele și completează separat cantitatea stornată pentru fiecare poziție.</p><div class="shop-nir-delete-document"><span><small>DOCUMENT</small><strong id="shop-nir-reverse-number">NIR</strong></span><span><small>FURNIZOR</small><strong id="shop-nir-reverse-supplier">Necompletat</strong></span></div><section class="shop-nir-storno-selection" aria-labelledby="shop-nir-storno-selection-title"><header><span><small>POZIȚII DIN NIR</small><strong id="shop-nir-storno-selection-title">Alege produsele stornate</strong></span><button type="button" id="shop-nir-storno-all">Deselectează toate</button></header><div id="shop-nir-storno-lines"></div><small id="shop-nir-storno-selection-error" hidden>Alege cel puțin un produs și introdu o cantitate validă.</small></section><label class="shop-nir-reverse-reason"><span>Motivul stornării *</span><textarea id="shop-nir-reverse-reason" rows="3" maxlength="500" placeholder="Ex: factură corectată de furnizor sau recepție anulată"></textarea><small id="shop-nir-reverse-error" hidden>Scrie motivul stornării.</small></label><aside><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.7 20h18.6L12 3Zm0 6v5m0 3h.01"/></svg><span><b>Stocul selectat trebuie să fie încă disponibil.</b>Dacă marfa a fost deja consumată într-un document de ieșire, stornarea poziției este blocată pentru protejarea stocului contabil.</span></aside><footer><button type="button" class="shop-nir-delete-cancel" id="shop-nir-reverse-cancel">Renunță</button><button type="button" class="shop-nir-delete-confirm shop-nir-reverse-confirm" id="shop-nir-reverse-confirm">${nirUiIcon('reverse')}<span>Stornare factură</span></button></footer></section><input type="file" id="shop-nir-storno-files" accept="application/pdf,image/jpeg,image/png,image/webp,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/xml,text/xml" multiple hidden /></div>
    <div class="shop-commerce-overlay shop-nir-picker-overlay" id="shop-nir-product-picker" hidden><section class="shop-commerce-modal mini"><header><div><small>ASOCIERE FURNIZOR–PRODUS</small><h2>Selecteaza produsul intern</h2></div><button type="button" data-commerce-close="shop-nir-product-picker">×</button></header><div class="shop-commerce-modal-scroll"><label class="shop-nir-picker-search">Cauta dupa denumire, SKU sau cod<input id="shop-nir-product-search" type="search" autocomplete="off" placeholder="Scrie cel putin 2 caractere" /></label><div id="shop-nir-product-results" class="shop-nir-product-results"><p>Scrie pentru a cauta in catalog.</p></div></div></section></div>`;
  }
  function nirRegistryDownloadModal() {
    const periodIcons = {
      all: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6zM15 3v5h5M9 12h7m-7 4h7"/></svg>',
      year: '<svg viewBox="0 0 24 24"><path d="M5 4h14v16H5zM8 2v4m8-4v4M5 9h14"/><path d="m9 14 2 2 4-4"/></svg>',
      six_months: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></svg>',
      three_months: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2-5.3M4 4v6h6"/><path d="M12 8v4l3 2"/></svg>',
      last_month: '<svg viewBox="0 0 24 24"><path d="M5 5h14v15H5zM8 3v4m8-4v4M5 9h14"/><path d="m11 13-3 2 3 2"/></svg>',
      current_month: '<svg viewBox="0 0 24 24"><path d="M5 5h14v15H5zM8 3v4m8-4v4M5 9h14"/><circle cx="12" cy="15" r="2"/></svg>',
      custom: '<svg viewBox="0 0 24 24"><path d="M4 7h10m4 0h2M4 12h3m4 0h9M4 17h8m4 0h4"/><circle cx="16" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="14" cy="17" r="2"/></svg>',
    };
    const periods = [
      ['all', 'Toată perioada', 'Întregul registru NIR'],
      ['year', 'Tot anul', 'De la 1 ianuarie până astăzi'],
      ['six_months', '6 luni', 'Ultimele șase luni'],
      ['three_months', '3 luni', 'Ultimele trei luni'],
      ['last_month', 'Luna trecută', 'Luna calendaristică anterioară'],
      ['current_month', 'Luna curentă', 'De la începutul lunii până astăzi'],
      ['custom', 'Custom', 'Alegi exact datele'],
    ].map(([value, label, hint]) => `<button type="button" data-nir-registry-period="${value}" class="${value === 'current_month' ? 'active' : ''}"><span class="shop-nir-period-icon">${periodIcons[value]}</span><strong>${label}</strong><small>${hint}</small><i></i></button>`).join('');
    return `<div class="shop-commerce-overlay shop-nir-registry-download-overlay" id="shop-nir-registry-download-dialog" hidden><section class="shop-nir-registry-download-dialog" role="dialog" aria-modal="true" aria-labelledby="shop-nir-registry-download-title"><header><span class="shop-nir-registry-download-orb"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l4 4v14H7zM14 3v5h5M12 10v7m0 0 3-3m-3 3-3-3"/></svg></span><div><small>EXPORT CONTABIL</small><h2 id="shop-nir-registry-download-title">Descarcă registrul NIR</h2><p>Alege perioada și conținutul arhivei. Fișierele sunt generate acum și nu ocupă spațiul hostingului.</p></div><button type="button" data-commerce-close="shop-nir-registry-download-dialog" aria-label="Închide">×</button></header><div class="shop-nir-registry-download-body"><section><div class="shop-nir-registry-section-title"><span>01</span><div><strong>Ce vrei să descarci?</strong><small>Registrul este un Excel detaliat, pregătit pentru verificare.</small></div></div><div class="shop-nir-registry-content-options"><button type="button" data-nir-registry-content="registry">${productExportIcon()}<span><strong>Doar registrul</strong><small>Un singur fișier XLSX detaliat</small></span><i></i></button><button type="button" data-nir-registry-content="complete" class="active"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h7l2 2h9v11H3zM8 3h8v4H8z"/></svg><span><strong>Registru + toate NIR-urile</strong><small>ZIP cu registru și câte un folder pentru fiecare NIR</small></span><i></i></button></div></section><section><div class="shop-nir-registry-section-title"><span>02</span><div><strong>Pentru ce perioadă?</strong><small>Poți folosi o perioadă rapidă sau un interval ales de tine.</small></div></div><div class="shop-nir-registry-periods">${periods}</div><div class="shop-nir-registry-custom" id="shop-nir-registry-custom" hidden><label>De la<input type="date" id="shop-nir-registry-from" /></label><span>—</span><label>Până la<input type="date" id="shop-nir-registry-to" /></label></div></section><aside class="shop-nir-registry-download-summary"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg></span><div><small>SE VA GENERA</small><strong id="shop-nir-registry-download-summary">Arhivă completă pentru luna curentă</strong><p id="shop-nir-registry-download-range">Perioada este calculată automat.</p></div></aside></div><footer><button type="button" class="btn-ghost" data-commerce-close="shop-nir-registry-download-dialog">Renunță</button><button type="button" class="shop-nir-registry-download-confirm" id="shop-nir-registry-download-confirm"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11m0 0 4-4m-4 4-4-4M5 17v3h14v-3"/></svg><span>Descarcă acum</span></button></footer></section></div>
    <div class="shop-commerce-overlay shop-nir-export-progress-overlay" id="shop-nir-export-progress-dialog" hidden><section class="shop-nir-export-progress" role="dialog" aria-modal="true" aria-labelledby="shop-nir-export-progress-title"><div class="shop-nir-export-progress-orb"><img data-cubis-brand="icon" alt=""><i></i></div><small>EXPORT ÎN CURS</small><h2 id="shop-nir-export-progress-title">Pregătim exportul</h2><p id="shop-nir-export-progress-detail">Calculăm volumul de date…</p><div class="shop-nir-export-progress-stats"><span><b id="shop-nir-export-progress-docs">—</b><small>NIR-URI</small></span><span><b id="shop-nir-export-progress-lines">—</b><small>POZIȚII</small></span><span><b id="shop-nir-export-progress-files">—</b><small>FIȘIERE</small></span></div><div class="shop-nir-export-progress-meta"><strong id="shop-nir-export-progress-percent">2%</strong><span id="shop-nir-export-progress-eta">Calculăm timpul rămas…</span></div><div class="shop-nir-export-progress-track"><i id="shop-nir-export-progress-fill"></i></div><footer>Poți lăsa această fereastră deschisă. Descărcarea pornește automat când arhiva este gata.</footer></section></div>`;
  }
  function shippingModal() {
    const truck = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/><path d="M5 10h5M5 13h3"/></svg>';
    const moneyIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h3"/></svg>';
    const clockIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
    const bannerIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v10H7l-3 3V5Z"/><path d="M8 9h8M8 12h5"/></svg>';
    const activeIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4.5 6v5.5c0 4.7 3.1 8 7.5 9.5 4.4-1.5 7.5-4.8 7.5-9.5V6L12 3Z"/><path d="m9 12 2 2 4-4"/></svg>';
    return `<div class="shop-commerce-overlay shop-shipping-overlay" id="shop-shipping-modal" hidden><form class="shop-commerce-modal shop-shipping-modal" id="shop-shipping-form" role="dialog" aria-modal="true" aria-labelledby="shop-shipping-title"><header class="shop-shipping-modal-head"><span class="shop-shipping-modal-icon">${truck}</span><div><small>LIVRARE / CONFIGURARE</small><h2 id="shop-shipping-title">Livrare nouă</h2><p>Stabilește costurile, timpul estimat și vizibilitatea metodei.</p></div><button type="button" data-commerce-close="shop-shipping-modal" aria-label="Închide editorul"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header><div class="shop-commerce-modal-scroll shop-shipping-editor">
      <section class="shop-shipping-editor-section"><header><span>01</span><div><strong>Identitatea livrării</strong><small>Numele, iconița și descrierea apar la finalizarea comenzii.</small></div></header>
        <button type="button" class="ship-icon-picker" id="shop-shipping-icon" aria-haspopup="dialog">
          <span id="shop-shipping-symbol">${truck}</span>
          <span><strong>Iconița metodei</strong><small id="shop-shipping-symbol-name"></small></span>
          <b>Alege iconița</b>
        </button>
        <input type="file" id="shop-shipping-file" accept="image/png,image/webp" hidden>
        <div class="ship-icon-background" role="group" aria-label="Fundalul iconiței">
          <span>Fundalul iconiței</span>
          <button type="button" data-ship-bg="transparent"><i></i>Fără fundal</button>
          <button type="button" data-ship-bg="white"><i></i>Alb</button>
        </div>
        <label><span class="shop-shipping-field-label">Nume metodă <i>Obligatoriu</i></span><input id="shop-shipping-name" required maxlength="120" placeholder="Ex: Curier rapid național" /></label><label><span class="shop-shipping-field-label">Descriere <i>Opțional</i></span><textarea id="shop-shipping-description" rows="3" maxlength="500" placeholder="Ex. Livrare prin curier la adresa indicată"></textarea></label></section>
      <section class="shop-shipping-editor-section"><header><span>02</span><div><strong>Costuri și prag gratuit</strong><small>Valorile sunt afișate în lei și pot fi modificate oricând.</small></div></header><div class="shop-shipping-pricing-grid"><label><span class="shop-shipping-field-label">Cost livrare <i>Obligatoriu</i></span><div class="shop-shipping-input-with-unit">${moneyIcon}<input id="shop-shipping-cost" type="number" min="0" step="0.01" required /><b>lei</b></div><small>Taxa achitată de client.</small></label><label><span class="shop-shipping-field-label">Cost retur curier <i>Obligatoriu</i></span><div class="shop-shipping-input-with-unit return">${moneyIcon}<input id="shop-shipping-return-cost" type="number" min="0" step="0.01" required /><b>lei</b></div><small>Costul implicit pentru retur.</small></label><label><span class="shop-shipping-field-label">Livrare gratuită de la <i>Opțional</i></span><div class="shop-shipping-input-with-unit free">${moneyIcon}<input id="shop-shipping-free" type="number" min="0" step="0.01" placeholder="Fără prag" /><b>lei</b></div><small>Se aplică și la suma exactă. Lasă liber dacă nu oferi gratuitate.</small></label></div><label class="shop-shipping-eta-field"><span class="shop-shipping-field-label">Termen estimat <i>Opțional</i></span><div class="shop-shipping-input-with-unit eta">${clockIcon}<input id="shop-shipping-eta" maxlength="120" placeholder="Ex: 1–2 zile lucrătoare" /></div><small>Apare lângă metoda de livrare în magazin.</small></label></section>
      <section class="shop-shipping-editor-section shop-shipping-availability"><header><span>03</span><div><strong>Vizibilitate și promovare</strong><small>Alege cum este prezentată metoda în magazin.</small></div></header><div class="shop-shipping-switches"><label class="shop-shipping-switch-card"><span class="shop-shipping-switch-icon banner">${bannerIcon}</span><span><b>Bară de livrare gratuită</b><small>Apare animată deasupra meniului când pragul este setat.</small></span><input id="shop-shipping-free-banner" type="checkbox" /></label><label class="shop-shipping-switch-card active"><span class="shop-shipping-switch-icon">${activeIcon}</span><span><b>Livrare activă</b><small>Metoda este disponibilă și poate fi selectată pe site.</small></span><input id="shop-shipping-active" type="checkbox" checked /></label></div></section>
      <section class="shop-shipping-editor-section"><header><span>04</span><div><strong>Metode de plată</strong><small>Alege ce poate folosi clientul doar pentru această livrare, în ce ordine și ce metodă apare selectată.</small></div></header>
        <div id="shop-shipping-payments"></div>
      </section>
    </div><footer class="shop-shipping-modal-footer"><span><small>CONFIGURARE LIVRARE</small><b>Modificările se aplică imediat în magazin.</b></span><div><button type="button" class="btn-ghost" data-commerce-close="shop-shipping-modal">Renunță</button><button type="submit" class="btn-primary" id="shop-shipping-save">Salvează livrarea</button></div></footer></form></div>`;
  }
  function customerModal() {
    const shieldIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4.5 6v5.5c0 4.7 3.1 8 7.5 9.5 4.4-1.5 7.5-4.8 7.5-9.5V6L12 3Z"/><path d="m9 12 2 2 4-4"/></svg>';
    const blockIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/></svg>';
    return `<div class="shop-commerce-overlay shop-customer-overlay" id="shop-customer-modal" hidden>
      <section class="shop-commerce-modal shop-customer-modal" role="dialog" aria-modal="true" aria-labelledby="shop-customer-title">
        <header class="client-head">
          <span id="client-initials" class="client-avatar" aria-hidden="true"></span>
          <div><small>Fișă client</small><h2 id="shop-customer-title">Client</h2></div>
          <span id="client-access" class="client-status" hidden></span>
          <button type="button" class="client-open" data-commerce-close="shop-customer-modal" aria-label="Închide fișa">${editorIcon('close')}</button>
        </header>
        <div class="shop-commerce-modal-scroll" id="shop-customer-details"></div>
        <footer>
          <button type="button" class="btn-ghost" data-commerce-close="shop-customer-modal">Închide</button>
          <button type="button" class="shop-customer-status-action" id="shop-customer-status" disabled>${blockIcon}${shieldIcon}<span>Dezactivează contul</span></button>
        </footer>
      </section>
    </div>
    <div class="shop-commerce-overlay shop-customer-confirm-overlay" id="shop-customer-status-dialog" hidden><section class="shop-customer-confirm" role="alertdialog" aria-modal="true" aria-labelledby="shop-customer-confirm-title" aria-describedby="shop-customer-confirm-message"><span class="shop-customer-confirm-icon">${blockIcon}</span><small>CONTROL ACCES</small><h2 id="shop-customer-confirm-title">Dezactivezi contul?</h2><p id="shop-customer-confirm-message">Clientul va fi deconectat imediat, însă istoricul comenzilor rămâne păstrat.</p><aside>${shieldIcon}<span><b>Acțiune reversibilă</b>Poți reactiva contul oricând din aceeași fișă.</span></aside><footer><button type="button" class="btn-ghost" id="shop-customer-status-cancel">Păstrează activ</button><button type="button" class="shop-customer-confirm-button" id="shop-customer-status-confirm">${blockIcon}<span>Dezactivează</span></button></footer></section></div>`;
  }
  function promotionModal() {
    const field = (icon, label, input) => `<label><span>${editorIcon(icon)}${label}</span>${input}</label>`;
    const picker = (key, title, placeholder) => `<div class="campaign-picker" id="shop-promotion-${key}-wrap" hidden>
      <header><strong>${title} <small id="shop-promotion-${key}-count"></small></strong>
        <button type="button" id="shop-promotion-${key}-all"></button>
        <button type="button" id="shop-promotion-${key}-results-all" hidden>Selectează rezultatele</button>
      </header>
      <div id="shop-promotion-${key}-selected" class="campaign-selected"></div>
      <label class="campaign-find">${editorIcon('search')}<input id="shop-promotion-${key}-search" aria-label="${placeholder}" type="search" placeholder="${placeholder}" autocomplete="off"></label>
      <div id="shop-promotion-${key}-results" class="campaign-options"></div>
    </div>`;
    const toggle = (id, icon, title, hint) => `<label class="campaign-switch">${editorIcon(icon)}
      <span><b>${title}</b><small>${hint}</small></span><input id="shop-promotion-${id}" type="checkbox" role="switch">
    </label>`;
    return `<dialog class="campaign-dialog" id="shop-promotion-modal" aria-labelledby="shop-promotion-title">
    <form id="shop-promotion-form" novalidate>
      <header><span>${editorIcon('tag')}</span><h2 id="shop-promotion-title">Reducere nouă</h2>
        <button type="button" data-promo-close aria-label="Închide editorul">${editorIcon('close')}</button>
      </header>
      <nav aria-label="Secțiunile reducerii">
        ${[['tag','Oferta'],['people','Eligibilitate'],['calendar','Publicare']].map(([icon,label],i) =>
          `<button type="button" data-campaign-step="${i}">${editorIcon(icon)}${label}</button>`).join('')}
      </nav>
      <div class="campaign-body">
        <section data-campaign-panel="0">
          <div class="campaign-grid identity">
            ${field('text','Titlul campaniei *','<input id="shop-promotion-name" maxlength="180" placeholder="Reducere de bun venit" required>')}
            ${field('hash','Cod reducere *','<input id="shop-promotion-code" maxlength="80" placeholder="BUNVENIT10" spellcheck="false" required>')}
          </div>
          <div class="campaign-grid amounts">
            ${field('tag','Tip reducere','<select id="shop-promotion-type"><option value="percent">Procent (%)</option><option value="fixed">Sumă fixă (lei)</option></select>')}
            ${field('percent','Valoare *','<input id="shop-promotion-value" type="number" min="0.01" step="0.01" required>')}
            ${field('bag','Comandă minimă (lei)','<input id="shop-promotion-minimum" type="number" min="0" step="0.01" placeholder="Fără prag">')}
          </div>
          ${field('lines','Descriere','<textarea id="shop-promotion-description" rows="2" maxlength="500" placeholder="În ce condiții se aplică oferta?"></textarea>')}
          <div class="campaign-preview" aria-live="polite">${editorIcon('tag')}<div><small>Rezumatul ofertei</small><strong id="campaign-summary"></strong></div></div>
        </section>
        <section data-campaign-panel="1" hidden>
          ${field('people','Cine beneficiază','<select id="shop-promotion-audience"><option value="all">Toți clienții</option><option value="registered">Clienți cu cont</option><option value="selected">Clienți selectați</option></select>')}
          ${picker('customer','Clienți eligibili','Caută după nume, e-mail sau telefon')}
          ${field('box','Unde se aplică','<select id="shop-promotion-scope"><option value="global">Toată comanda</option><option value="product">Produse selectate</option></select>')}
          ${picker('product','Produse incluse','Caută după nume sau cod produs')}
          ${field('shield','Limita de utilizare','<select id="shop-promotion-usage"><option value="unlimited">Fără limită</option><option value="once_per_customer">O dată per client</option><option value="once_per_device">O dată per dispozitiv</option></select>')}
        </section>
        <section data-campaign-panel="2" hidden>
          <div class="campaign-grid">
            ${field('calendar','Începe la','<input id="shop-promotion-from" type="datetime-local">')}
            ${field('calendar','Se termină la','<input id="shop-promotion-until" type="datetime-local">')}
          </div>
          <small class="campaign-help">Ora României. Lasă datele libere pentru o ofertă fără limită de timp.</small>
          <div class="campaign-settings">
            ${toggle('active','tag','Reducere activă','Disponibilă în perioada aleasă.')}
            ${toggle('auto','bag','Aplicare automată','Clientul primește reducerea fără să scrie codul.')}
            ${toggle('show-banner','globe','Afișează în bara site-ului','Anunțul apare deasupra meniului magazinului.')}
          </div>
          ${field('text','Textul anunțului','<input id="shop-promotion-banner" maxlength="260" placeholder="Dacă lași liber, se folosește titlul campaniei">')}
        </section>
      </div>
      <p class="campaign-error" id="campaign-error" role="alert" hidden></p>
      <footer>
        <button type="button" id="campaign-back">${editorIcon('left')}Înapoi</button>
        <button type="button" id="campaign-next">Înainte${editorIcon('right')}</button>
        <button type="submit" class="primary" id="shop-promotion-save">${editorIcon('check')}Salvează</button>
      </footer>
    </form></dialog>`;
  }

  function promotionStatsModal() {
    return `<dialog class="campaign-dialog" id="shop-promotion-stats-modal" aria-labelledby="shop-promotion-stats-title">
      <header><span>${editorIcon('chart')}</span><div><small>Rezultatele campaniei</small><h2 id="shop-promotion-stats-title" tabindex="-1" autofocus></h2></div>
        <button type="button" data-promo-close aria-label="Închide rezultatele">${editorIcon('close')}</button>
      </header>
      <div class="campaign-body" id="shop-promotion-stats-content"></div>
      <footer><button type="button" data-promo-close>Închide</button>
        <button class="primary" type="button" id="shop-promotion-stats-edit">${editorIcon('edit')}Editează reducerea</button>
      </footer>
    </dialog>
    <dialog class="campaign-dialog" id="campaign-delete" aria-labelledby="campaign-delete-title">
      <header><span>${editorIcon('trash')}</span><h2 id="campaign-delete-title">Ștergi reducerea?</h2>
        <button type="button" data-promo-close aria-label="Închide">${editorIcon('close')}</button>
      </header>
      <div class="campaign-body"><strong id="campaign-delete-name"></strong>
        <p>Clienții nu vor mai putea folosi oferta. Dacă vrei să o oprești temporar, dezactiveaz-o din „Publicare”.</p>
        <p class="campaign-error" role="alert" hidden></p>
      </div>
      <footer><button type="button" data-promo-close>Renunță</button>
        <button type="button" class="danger" id="campaign-delete-confirm">${editorIcon('trash')}Șterge</button></footer>
    </dialog>`;
  }
  function companyModal() {
    const field = (id, label, attrs = '', full = false) => `<label class="firm-field${full ? ' full' : ''}">${label}<input id="shop-company-${id}" ${attrs} /></label>`;
    const toggle = (id, label, hint) => `<div class="firm-toggle"><div><strong>${label}</strong><small>${hint}</small></div>
      <label class="settings-toggle"><input id="shop-company-${id}" type="checkbox" role="switch" aria-label="${label}"/><span></span></label></div>`;
    const tab = (key, icon, title) => `<button type="button" data-firm-tab="${key}" aria-controls="firm-${key}">${editorIcon(icon)}${title}</button>`;
    return `<dialog class="firm-dialog" id="shop-company-modal" aria-labelledby="shop-company-title">
      <form id="shop-company-form">
        <header><span class="firm-emblem">${editorIcon('building')}</span><h2 id="shop-company-title">Configurează firma</h2>
          <button type="button" class="firm-icon" data-firm-close aria-label="Închide">${editorIcon('close')}</button></header>
        <div class="firm-tabs" role="group" aria-label="Secțiunile formularului">
          ${tab('identity', 'building', 'Firmă')}${tab('contact', 'call', 'Contact')}${tab('documents', 'receipt', 'Documente')}
        </div>
        <div class="firm-scroll">
          <section id="firm-identity" data-firm-panel="identity">
            <div class="firm-fields">
              ${field('legal-name', 'Denumire legală *', 'required maxlength="180" placeholder="Denumirea din certificatul de înregistrare"')}
              ${field('trade-name', 'Nume comercial', 'maxlength="180" placeholder="Cubis Shop"')}
              ${field('cui', 'CUI / CIF', 'maxlength="60"')}${field('registration', 'Registrul comerțului', 'maxlength="80"')}
            </div>
            ${toggle('default', 'Firmă implicită', 'Folosită automat pentru comenzi și documente.')}
            <h3>${editorIcon('pin')}Sediu social</h3>
            <div class="firm-fields">
              ${field('address', 'Adresa sediului social', 'maxlength="255"', true)}
              ${field('city', 'Localitate', 'maxlength="120"')}${field('county', 'Județ', 'maxlength="120"')}
              ${field('postal', 'Cod poștal', 'maxlength="30"')}${field('country', 'Țară', 'maxlength="80"')}
            </div>
          </section>
          <section id="firm-contact" data-firm-panel="contact" hidden>
            <div class="firm-fields">
              ${field('phone', 'Telefon', 'type="tel" maxlength="50" placeholder="+40 7xx xxx xxx"')}
              ${field('email', 'E-mail', 'type="email" maxlength="180" placeholder="contact@exemplu.ro"')}
            </div>
            <div class="company-wa" id="company-wa-row">
              <svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="${window.cubisWhatsApp.logoPath}"/></svg>
              <div><strong>Buton de WhatsApp</strong><small id="company-wa-info"></small></div>
              <button type="button" id="company-wa-switch" role="switch" aria-label="Buton de WhatsApp" aria-checked="false" disabled></button>
              <span role="tooltip" id="company-wa-tip">Completează câmpul Telefon în Detaliile firmei înainte de activare.</span>
            </div>
            ${field('website', 'Website', 'type="url" maxlength="180" placeholder="https://cubisshop.ro"')}
            <h3>${editorIcon('pin')}Adresă publică</h3>
            ${field('physical-address', 'Adresă fizică sau zonă deservită', 'maxlength="255" placeholder="București–Ilfov"')}
            <p>Dacă nu ai un punct fix, poți completa doar zona deservită.</p>
          </section>
          <section id="firm-documents" data-firm-panel="documents" hidden>
            ${toggle('vat', 'Plătitoare de TVA', 'Activează dacă firma este înregistrată în scopuri de TVA.')}
            <div id="shop-company-vat-rate-wrap" hidden>
              ${field('vat-rate', 'Cotă TVA (%)', 'type="number" required step="0.01" min="0" max="100"')}
              <p>TVA este inclusă în prețul final și apare separat în comandă.</p>
            </div>
            <h3>${editorIcon('bank')}Date bancare</h3>
            <div class="firm-fields">
              ${field('bank', 'Bancă', 'maxlength="180"')}${field('capital', 'Capital social', 'maxlength="80" placeholder="200 lei"')}
              ${field('iban', 'IBAN', 'maxlength="80" spellcheck="false"', true)}
            </div>
            <h3>${editorIcon('stamp')}Ștampila firmei</h3>
            <div class="firm-stamp">
              <div id="shop-company-stamp-preview"></div>
              <div><input id="shop-company-stamp-input" type="file" accept="image/png,image/jpeg,image/webp" hidden />
                <div class="firm-actions"><button type="button" id="shop-company-stamp-pick" class="firm-button">${editorIcon('upArrow')}<span>Alege ștampila</span></button>
                  <button type="button" class="firm-icon danger" id="shop-company-stamp-remove" title="Elimină ștampila" aria-label="Elimină ștampila">${editorIcon('trash')}</button></div>
                <small>JPG, PNG sau WebP · maximum 6 MB</small>
              </div>
            </div>
          </section>
        </div>
        <div class="firm-error" id="shop-company-error" role="alert" hidden></div>
        <footer><button type="button" class="firm-button" data-firm-close>Renunță</button>
          <button type="submit" class="firm-button primary" id="shop-company-save">${editorIcon('check')}<span>Salvează firma</span></button></footer>
      </form>
    </dialog>
    <dialog class="firm-dialog" id="shop-company-confirm" aria-labelledby="firm-delete-title">
      <header><span class="firm-emblem danger">${editorIcon('trash')}</span><h2 id="firm-delete-title">Ștergi firma?</h2></header>
      <p>Datele și ștampila firmei <strong id="firm-delete-name"></strong> vor fi șterse definitiv.</p>
      <div class="firm-error" role="alert" hidden></div>
      <footer><button type="button" class="firm-button" data-firm-close autofocus>Renunță</button>
      <button type="button" class="firm-button destructive" id="firm-delete-confirm">${editorIcon('trash')}Șterge firma</button></footer>
    </dialog>`;
  }
  function section(number, title, text) { return `<div class="shop-editor-section"><b>${number}</b><span><strong>${title}</strong><small>${text}</small></span></div>`; }

  function mountNirStornoInvoiceFields() {
    const documentCard = document.querySelector('#shop-nir-reverse-dialog .shop-nir-delete-document');
    if (!documentCard || $('shop-nir-storno-original-invoice')) return;
    documentCard.insertAdjacentHTML('afterend', `<section class="shop-nir-storno-original" aria-label="Factura originală"><small>FACTURĂ ORIGINALĂ</small><strong id="shop-nir-storno-original-invoice">—</strong><span><b id="shop-nir-storno-original-date">Data —</b><b id="shop-nir-storno-original-value">Valoare —</b></span></section><section class="shop-nir-storno-invoice" aria-labelledby="shop-nir-storno-invoice-title"><header><span><small>FACTURĂ NOUĂ DE STORNO</small><strong id="shop-nir-storno-invoice-title">Completează documentul primit de la furnizor</strong></span><em>DATE OBLIGATORII</em></header><div><label><span id="shop-nir-storno-invoice-series-label">Serie factură storno</span><input id="shop-nir-storno-invoice-series" maxlength="80" autocomplete="off" placeholder="Ex: FT" /></label><label><span>Număr factură storno *</span><input id="shop-nir-storno-invoice-number" maxlength="120" autocomplete="off" placeholder="Ex: 191" /></label><label><span>Data facturii storno *</span><input id="shop-nir-storno-invoice-date" type="date" /></label></div><small id="shop-nir-storno-invoice-error" hidden>Completează datele obligatorii ale facturii de storno.</small></section><section class="shop-nir-storno-documents"><header><span><small>DOCUMENTELE FACTURII</small><strong>Atașează factura de storno și fișierele primite</strong></span><button type="button" id="shop-nir-storno-files-pick">Alege documente</button></header><div id="shop-nir-storno-file-list" class="shop-nir-storno-file-list"><p>PDF · JPG · PNG · WEBP · XLSX · XML</p></div></section>`);
  }

  function shopViewLoader(tabId, options = {}) {
    const loaders = {
      'shop-dashboard': () => loadDashboard({ quiet: options.quiet || Boolean(document.querySelector('#tab-shop-dashboard .shop-dashboard-header')) }),
      'shop-products': () => loadProducts({ quiet: options.quiet, refreshMetadata: !options.quiet }),
      'shop-orders': loadOrders,
      'shop-invoices': loadInvoices,
      'shop-inventory': loadInventory,
      'shop-sources': loadSourcesPage,
      'shop-suppliers': loadSuppliers,
      'shop-nirs': () => loadNirs(undefined, { quiet: options.quiet }),
      'shop-payments': loadPayments,
      'shop-automations': loadInvoiceAutomations,
      'shop-shipping': loadShippingPage,
      'shop-customers': loadCustomers,
      'shop-newsletter': loadNewsletterSubscribers,
      'shop-discounts': loadPromotions,
      'shop-company': loadCompanies,
      'shop-invoice-configurator': () => loadInvoiceConfigurator({ quiet: options.quiet }),
    };
    return loaders[tabId] || null;
  }

  function setShopContentQuiet(contentId, quiet) {
    if (!contentId) return;
    const count = quietShopContent.get(contentId) || 0;
    if (quiet) quietShopContent.set(contentId, count + 1);
    else if (count > 1) quietShopContent.set(contentId, count - 1);
    else quietShopContent.delete(contentId);
  }

  function cancelScheduledShopViewRefresh() {
    cancelShopViewIdleRefresh?.();
    cancelShopViewIdleRefresh = null;
  }

  function isShopViewActive(tabId) {
    return document.getElementById(`tab-${tabId}`)?.classList.contains('active');
  }

  function loadShopView(tabId, options = {}) {
    const loader = shopViewLoader(tabId, options);
    if (!loader) return Promise.resolve();
    const existing = shopViewLoads.get(tabId);
    if (existing) return existing;
    const freshAt = shopViewFreshAt.get(tabId) || 0;
    if (!options.force && freshAt && Date.now() - freshAt < SHOP_VIEW_REVISIT_TTL_MS) return Promise.resolve();

    const generation = shopViewLoadGeneration;
    const contentId = SHOP_VIEW_CONTENT_IDS[tabId];
    if (options.quiet) setShopContentQuiet(contentId, true);
    const pending = Promise.resolve()
      .then(loader)
      .then(() => {
        if (generation === shopViewLoadGeneration) shopViewFreshAt.set(tabId, Date.now());
      })
      .finally(() => {
        if (options.quiet) setShopContentQuiet(contentId, false);
        if (shopViewLoads.get(tabId) === pending) shopViewLoads.delete(tabId);
      });
    shopViewLoads.set(tabId, pending);
    return pending;
  }

  function scheduleShopViewRefresh(tabId) {
    cancelScheduledShopViewRefresh();
    const freshAt = shopViewFreshAt.get(tabId) || 0;
    if (Date.now() - freshAt < SHOP_VIEW_REVISIT_TTL_MS) return;
    const refresh = () => {
      cancelShopViewIdleRefresh = null;
      if (!isShopViewActive(tabId)) return;
      void loadShopView(tabId, { force: true, quiet: true });
    };
    if ('requestIdleCallback' in window) {
      const handle = window.requestIdleCallback(refresh, { timeout: 900 });
      cancelShopViewIdleRefresh = () => window.cancelIdleCallback?.(handle);
    } else {
      const handle = window.setTimeout(refresh, 140);
      cancelShopViewIdleRefresh = () => window.clearTimeout(handle);
    }
  }

  function refreshSmartBillAutomatically() {
    if (!window.AUTH?.isLoggedIn?.() || !window.SHOP_API || smartBillAutoSyncInFlight) return smartBillAutoSyncInFlight;
    smartBillAutoSyncInFlight = window.SHOP_API.getSmartBillSettings()
      .then(settings => {
        if (isShopViewActive('shop-invoice-configurator') && (smartBillSettingsDirty() || state.smartBillBusy)) return settings;
        state.smartBillSettings = settings;
        const warehouseSelect = $('shop-smartbill-product-warehouse');
        if (warehouseSelect) {
          const selectedWarehouseId = warehouseSelect.value || state.editingProduct?.smartbill_warehouse_id || '';
          renderSmartBillWarehousePicker(settings.warehouses || [], selectedWarehouseId);
        }
        if (isShopViewActive('shop-invoice-configurator') && state.smartBillDraft) {
          state.smartBillDraft = {
            invoice_series: settings.invoice_series || '',
            default_warehouse_id: '',
            default_warehouse_name: '',
            due_days: Number(settings.due_days ?? 7),
            default_notes: settings.default_notes || '',
            archive_pdf_enabled: settings.archive_pdf_enabled !== false,
            issuing_enabled: Boolean(settings.issuing_enabled),
          };
          renderSmartBillConfigurator();
        }
        return settings;
      })
      .catch(() => null)
      .finally(() => { smartBillAutoSyncInFlight = null; });
    return smartBillAutoSyncInFlight;
  }

  function startSmartBillAutoSync() {
    if (smartBillAutoSyncTimer) clearInterval(smartBillAutoSyncTimer);
    smartBillAutoSyncTimer = null;
    if (!window.AUTH?.isLoggedIn?.()) return;
    void refreshSmartBillAutomatically();
    smartBillAutoSyncTimer = setInterval(() => void refreshSmartBillAutomatically(), 5 * 60 * 1000);
  }

  function wire() {
    mountNirStornoInvoiceFields();
    const loaders = { 'shop-dashboard': () => loadDashboard({ quiet: Boolean(document.querySelector('#tab-shop-dashboard .shop-dashboard-header')) }), 'shop-products': loadProducts, 'shop-orders': loadOrders, 'shop-invoices': loadInvoices, 'shop-inventory': loadInventory, 'shop-sources': loadSourcesPage, 'shop-suppliers': loadSuppliers, 'shop-nirs': loadNirs, 'shop-payments': loadPayments, 'shop-automations': loadInvoiceAutomations, 'shop-shipping': loadShippingPage, 'shop-customers': loadCustomers, 'shop-newsletter': loadNewsletterSubscribers, 'shop-discounts': loadPromotions, 'shop-company': loadCompanies, 'shop-invoice-configurator': loadInvoiceConfigurator };
    window.addEventListener('tab-change', event => {
      cancelScheduledShopViewRefresh();
      const tabId = event.detail;
      if (!loaders[tabId]) return;
      if (tabId === 'shop-company' || !shopViewFreshAt.has(tabId)) void loadShopView(tabId, { force: true });
      else scheduleShopViewRefresh(tabId);
    });
    window.addEventListener('auth-change', event => {
      const nextToken = String(event.detail?.token || '');
      if (nextToken !== shopViewAuthToken) {
        shopViewAuthToken = nextToken;
        clearTimeout(state.productSearchTimer);
        state.productLoadRequestId++;
        state.productFilters = {};
        state.productSort = 'default';
        state.productFilterGroups = null;
        state.productFiltersOpen = false;
        state.productQuery = '';
        state.pages.products = 1;
        $('shop-products-content')?.replaceChildren();
        shopViewLoadGeneration += 1;
        shopViewFreshAt.clear();
        shopViewLoads.clear();
        state.smartBillDraft = null;
        const billingSave = $('shop-smartbill-save');
        if (billingSave) billingSave.disabled = true;
        cancelScheduledShopViewRefresh();
      }
      startSmartBillAutoSync();
      if (!nextToken) return;
      const activePanel = document.querySelector('.shop-tab-panel.active');
      const activeTab = activePanel?.id?.replace(/^tab-/, '');
      if (activeTab && loaders[activeTab]) void loadShopView(activeTab, { force: true });
      if (!dashboardWarmupScheduled && activeTab !== 'shop-dashboard') {
        dashboardWarmupScheduled = true;
        const warmDashboard = () => {
          dashboardWarmupScheduled = false;
          if (!document.querySelector('#tab-shop-dashboard .shop-dashboard-header')) {
            void loadShopView('shop-dashboard', { force: true, quiet: true });
          }
        };
        if ('requestIdleCallback' in window) window.requestIdleCallback(warmDashboard, { timeout: 1200 });
        else window.setTimeout(warmDashboard, 250);
      }
    });
    window.addEventListener('focus', () => void refreshSmartBillAutomatically());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void refreshSmartBillAutomatically(); });
    window.addEventListener('shop-open-entity', event => {
      const id = String(event.detail?.id || '');
      if (!id) return;
      if (event.detail?.type === 'invoice') void openInvoiceDetail(id);
      else void openOrder(id);
    });
    document.querySelectorAll('[data-commerce-close]').forEach(button => button.addEventListener('click', () => closeModal(button.dataset.commerceClose)));
    document.querySelectorAll('.shop-commerce-overlay').forEach(overlay => overlay.addEventListener('mousedown', event => { if (event.target === overlay) closeModal(overlay.id); }));
    document.querySelectorAll('[data-commerce-refresh]').forEach(button => button.addEventListener('click', () => {
      const tabId = Object.keys(SHOP_VIEW_CONTENT_IDS).find(key => SHOP_VIEW_CONTENT_IDS[key] === button.dataset.commerceRefresh);
      if (tabId && loaders[tabId]) void loadShopView(tabId, { force: true });
    }));
    document.querySelectorAll('[data-commerce-add]').forEach(button => button.addEventListener('click', () => ({ 'shop-products-content': openProduct, 'shop-sources-content': openSource, 'shop-suppliers-content': openSupplier, 'shop-nirs-content': createNir, 'shop-shipping-content': openShipping, 'shop-discounts-content': openPromotion })[button.dataset.commerceAdd]?.()));
    $('shop-nir-registry-download-confirm')?.addEventListener('click', () => void downloadNirRegistry());
    document.querySelectorAll('[data-nir-registry-content]').forEach(button => button.addEventListener('click', () => {
      state.nirRegistryDownloadContent = button.dataset.nirRegistryContent || 'complete';
      updateNirRegistryDownloadDialog();
    }));
    document.querySelectorAll('[data-nir-registry-period]').forEach(button => button.addEventListener('click', () => {
      state.nirRegistryDownloadPeriod = button.dataset.nirRegistryPeriod || 'current_month';
      updateNirRegistryDownloadDialog();
    }));
    ['shop-nir-registry-from', 'shop-nir-registry-to'].forEach(id => $(id)?.addEventListener('change', updateNirRegistryDownloadDialog));
    document.addEventListener('click', event => {
      if (!$('shop-smartbill-product-warehouse-options')?.hidden && !event.target.closest('.shop-smartbill-warehouse-picker')) closeSmartBillWarehousePicker();
    });
    window.addEventListener('shop-order-filter-change', event => {
      state.orderStatusFilter = event.detail || 'all';
      state.pages.orders = 1;
      // A recently visited orders view is served from the short-lived cache.
      // Re-render it immediately so navigation filters never expose stale UI.
      if (shopViewFreshAt.has('shop-orders')) renderOrders();
    });
    bindProductSteps();
    $('shop-product-form').addEventListener('submit', saveProduct);
    $('shop-product-sku')?.addEventListener('input', scheduleSmartBillProductLookup);
    $('shop-product-unit').addEventListener('input', renderProductUnit);
    document.querySelectorAll('[data-product-unit]').forEach(button => {
      button.addEventListener('click', () => selectProductUnit(button.dataset.productUnit));
    });
    $('pe-unit-use-smartbill').addEventListener('click', () => selectProductUnit(verifiedProductUnit()));
    $('shop-smartbill-product-warehouse-toggle')?.addEventListener('click', toggleSmartBillWarehousePicker);
    $('shop-order-form').addEventListener('submit', saveOrder);
    $('shop-invoice-issue-form').addEventListener('submit', submitInvoiceIssue);
    $('shop-invoice-issue-send-email').addEventListener('change', syncInvoiceIssuePanel);
    $('shop-invoice-issue-send-return-email').addEventListener('change', syncInvoiceIssuePanel);
    $('shop-invoice-detail-link').addEventListener('click', () => void copyInvoicePublicLink(state.invoiceDetail?.id));
    $('shop-invoice-detail-email').addEventListener('click', () => void emailIssuedInvoice(state.invoiceDetail?.id));
    $('shop-invoice-detail-pdf').addEventListener('click', () => void downloadIssuedInvoice(state.invoiceDetail?.id, 'pdf'));
    // XLSX/XML/SPV controls are intentionally absent from the Cubis UI. The
    // preserved fiscal backend remains available for controlled migration only.
    $('shop-invoice-detail-delete').addEventListener('click', () => void deleteIssuedInvoice(state.invoiceDetail?.id));
    $('shop-stock-form').addEventListener('submit', saveStock);
    $('shop-source-form').addEventListener('submit', saveSource);
    $('shop-supplier-form').addEventListener('submit', saveSupplier);
    $('shop-nir-save').addEventListener('click', () => void saveNir());
    $('shop-nir-confirm').addEventListener('click', () => void confirmNir());
    $('shop-nir-correct').addEventListener('click', () => void handleNirCorrectionAction());
    $('shop-nir-delete').addEventListener('click', openNirDeleteDialog);
    $('shop-nir-delete-cancel').addEventListener('click', closeNirDeleteDialog);
    $('shop-nir-delete-confirm').addEventListener('click', () => void deleteNir());
    $('shop-nir-reverse-trigger').addEventListener('click', () => openNirReverseDialog());
    $('shop-nir-reverse-cancel').addEventListener('click', () => closeModal('shop-nir-reverse-dialog'));
    $('shop-nir-reverse-confirm').addEventListener('click', () => void reverseNir());
    $('shop-nir-storno-all').addEventListener('click', toggleAllNirStornoLines);
    $('shop-nir-storno-files-pick').addEventListener('click', () => $('shop-nir-storno-files').click());
    $('shop-nir-storno-files').addEventListener('change', importNirStornoFiles);
    const stornoDropzone = $('shop-nir-storno-file-list');
    stornoDropzone.addEventListener('click', event => { if (!event.target.closest('button')) $('shop-nir-storno-files').click(); });
    stornoDropzone.addEventListener('dragover', event => { event.preventDefault(); stornoDropzone.classList.add('dragging'); });
    stornoDropzone.addEventListener('dragleave', event => { if (!stornoDropzone.contains(event.relatedTarget)) stornoDropzone.classList.remove('dragging'); });
    stornoDropzone.addEventListener('drop', event => { event.preventDefault(); stornoDropzone.classList.remove('dragging'); importNirStornoFiles({ target: { files: event.dataTransfer?.files || [], value: '' } }); });
    $('shop-nir-reverse-reason').addEventListener('input', () => {
      $('shop-nir-reverse-reason').classList.remove('invalid');
      $('shop-nir-reverse-error').hidden = true;
    });
    ['shop-nir-storno-invoice-series', 'shop-nir-storno-invoice-number', 'shop-nir-storno-invoice-date'].forEach(id => {
      const field = $(id);
      const clearError = () => {
        field.classList.remove('invalid');
        $('shop-nir-storno-invoice-error').hidden = true;
      };
      field.addEventListener('input', clearError);
      field.addEventListener('change', clearError);
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      if (!$('shop-nir-registry-download-dialog')?.hidden) { event.preventDefault(); closeModal('shop-nir-registry-download-dialog'); return; }
      if (!$('shop-nir-delete-dialog')?.hidden) { event.preventDefault(); closeNirDeleteDialog(); return; }
      if (!$('shop-nir-reverse-dialog')?.hidden) { event.preventDefault(); closeModal('shop-nir-reverse-dialog'); }
    });
    $('shop-nir-export-pdf').addEventListener('click', () => void exportNir('pdf'));
    $('shop-nir-export-xlsx').addEventListener('click', () => void exportNir('xlsx'));
    $('shop-nir-files').addEventListener('change', importNirFiles);
    $('shop-nir-product-search').addEventListener('input', event => {
      clearTimeout(state.nirProductSearchTimer);
      state.nirProductSearchTimer = setTimeout(() => void searchNirProducts(event.target.value), 180);
    });
    $('shop-shipping-form').addEventListener('submit', saveShipping);
    $('shop-promotion-form').addEventListener('submit', savePromotion);
    $('shop-company-phone').addEventListener('input', () => syncCompanyWhatsApp());
    $('company-wa-switch').addEventListener('click', () => syncCompanyWhatsApp(!companyWhatsAppChecked()));
    $('wa-configure')?.addEventListener('click', configureCompanyPhone);
    $('phone-configure')?.addEventListener('click', configureCompanyPhone);
    bindCompanyDialogs();
    $('shop-company-form').addEventListener('submit', saveCompany);
    $('shop-company-stamp-pick').addEventListener('click', () => $('shop-company-stamp-input').click());
    $('shop-company-stamp-input').addEventListener('change', readCompanyStamp);
    $('shop-company-stamp-remove').addEventListener('click', removeCompanyStamp);
    $('shop-company-vat').addEventListener('change', updateCompanyVatVisibility);
    bindCampaignEditor();
    $('shop-customer-status').addEventListener('click', requestCustomerStatusChange);
    $('shop-customer-status-cancel').addEventListener('click', () => closeModal('shop-customer-status-dialog'));
    $('shop-customer-status-confirm').addEventListener('click', () => void toggleCustomerStatus());
    $('shop-product-images-input').addEventListener('change', addProductImages);
    $('shop-product-add-specification').addEventListener('click', () => addProductSpecification(''));
    $('shop-attribute-names').addEventListener('change', event => {
      if (event.target.value) addProductSpecification(event.target.value);
      event.target.value = '';
    });
    $('shop-product-add-question').addEventListener('click', () => { state.productQuestions.push({ question: '', answer: '' }); renderProductQuestions(); });
    $('shop-product-detail-edit').addEventListener('click', () => { const product = state.productDetail?.product; if (!product) return; closeModal('shop-product-detail-modal'); setTimeout(() => openProduct(product.id), 190); });
    $('shop-product-name').addEventListener('input', () => {
      const name = $('shop-product-name').value;
      if (!state.slugTouched) $('shop-product-slug').value = slugify(name);
      if (!state.metaTitleTouched) $('shop-product-meta-title').value = generatedProductMetaTitle(name);
      if (!state.metaDescriptionTouched) $('shop-product-meta-description').value = generatedProductMetaDescription(name, $('shop-product-short').value);
      validateProductName(); scheduleProductSlugCheck(); updateProductPreview();
    });
    $('shop-product-slug').addEventListener('input', () => { state.slugTouched = true; $('shop-product-slug').value = slugify($('shop-product-slug').value); scheduleProductSlugCheck(); updateProductPreview(); });
    $('shop-product-brands-toggle').addEventListener('click', () => { const options = $('shop-product-brands'); const opening = options.hidden; options.hidden = !opening; $('shop-product-brands-toggle').setAttribute('aria-expanded', opening ? 'true' : 'false'); });
    $('shop-product-categories-toggle').addEventListener('click', () => toggleProductDropdown('categories'));
    $('shop-product-manufacturer-toggle').addEventListener('click', () => toggleProductDropdown('manufacturers'));
    document.addEventListener('click', event => {
      [['shop-product-brand-select','shop-product-brands','shop-product-brands-toggle'],['shop-product-category-select','shop-product-categories','shop-product-categories-toggle'],['shop-product-manufacturer-select','shop-product-manufacturers','shop-product-manufacturer-toggle']].forEach(([wrap, options, toggle]) => { if (!event.target.closest(`#${wrap}`)) { $(options).hidden = true; $(toggle).setAttribute('aria-expanded', 'false'); } });
    });
    ['shop-product-price', 'shop-product-discount-value'].forEach(id => $(id).addEventListener('input', updateProductPreview));
    $('shop-product-short').addEventListener('input', () => { if (!state.metaDescriptionTouched) $('shop-product-meta-description').value = generatedProductMetaDescription($('shop-product-name').value, $('shop-product-short').value); updateProductPreview(); });
    $('shop-product-meta-title').addEventListener('input', () => { state.metaTitleTouched = true; updateProductPreview(); });
    $('shop-product-meta-description').addEventListener('input', () => { state.metaDescriptionTouched = true; updateProductPreview(); });
    $('shop-product-discount-type').addEventListener('change', updateProductPreview);
    $('shop-product-stock-mode').addEventListener('change', updateStockInputs);
    $('shop-product-source').addEventListener('change', () => { updateStockInputs(); updateProductPreview(); });
    wireRichDescriptionEditor();
  }

  function toggleProductDropdown(kind) {
    const options = $(`shop-product-${kind}`);
    const toggle = options.closest('.shop-multi-select').querySelector('button');
    const opening = options.hidden;
    options.hidden = !opening;
    toggle.setAttribute('aria-expanded', opening ? 'true' : 'false');
    if (opening) options.querySelector('input[type="search"]')?.focus();
  }

  function wireRichDescriptionEditor() {
    const editor = $('shop-product-description');
    const field = editor.closest('.shop-rich-field');
    function clearOutside(event) {
      if (field.contains(event.target) || event.target.closest?.('#shop-rich-image-menu')) return;
      clearRichSelection();
    }
    document.addEventListener('pointerdown', clearOutside, true);
    document.addEventListener('focusin', clearOutside, true);
    editor.addEventListener('keydown', event => {
      if (event.key === 'Escape') clearRichSelection();
    });
    document.addEventListener('selectionchange', saveRichSelection);
    const fontSize = $('shop-rich-font-size');
    fontSize.addEventListener('pointerdown', saveRichSelection);
    fontSize.addEventListener('change', () => {
      if (fontSize.value) applyRichTextSize(Number(fontSize.value));
      fontSize.value = '';
    });
    const width = $('shop-rich-width');
    width.addEventListener('change', () => {
      const figure = richWidthTarget();
      if (!figure || !width.value) return syncRichWidth();
      const value = width.valueAsNumber;
      selectRichImage(figure);
      setRichImageWidth(figure, value);
      markRichDescriptionChanged();
    });
    width.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); width.blur(); }
    });
    editor.addEventListener('dblclick', event => { if (event.target.closest('figure')) event.preventDefault(); });
    editor.addEventListener('click', event => selectRichImage(event.target.closest?.('figure[data-rich-image]') || null));
    editor.addEventListener('contextmenu', event => {
      const figure = event.target.closest?.('figure[data-rich-image]');
      if (!figure) return closeRichImageMenu();
      event.preventDefault(); event.stopPropagation();
      selectRichImage(figure); openRichImageMenu(event.clientX, event.clientY);
    });
    editor.addEventListener('pointerdown', startRichImageResize);
    editor.addEventListener('dragstart', startRichImageDrag);
    editor.addEventListener('dragover', updateRichImageDrop, true);
    editor.addEventListener('drop', finishRichImageDrop, true);
    editor.addEventListener('dragend', finishRichImageDrag);
    editor.addEventListener('dragleave', event => { if (!editor.contains(event.relatedTarget)) clearRichDropMarkers(); });
    editor.addEventListener('beforeinput', event => { if (state.richDragging && event.inputType === 'insertFromDrop') event.preventDefault(); });
    editor.addEventListener('input', () => { normalizeRichImages(); saveRichSelection(); });
    editor.addEventListener('keyup', saveRichSelection);
    editor.addEventListener('mouseup', saveRichSelection);
    editor.addEventListener('input', () => editor.querySelectorAll('br[data-rich-editor-ui="start"]').forEach(node => node.remove()));
    editor.addEventListener('paste', handleRichPaste);
    $('shop-rich-uniform').addEventListener('click', () => {
      selectRichImage(null);
      window.cubisDescription.uniformDescription(editor, richDescriptionHtml());
      saveRichSelection();
      markRichDescriptionChanged();
    });
    $('shop-rich-undo').addEventListener('click', () => {
      editor.focus();
      document.execCommand('undo');
      saveRichSelection();
      markRichDescriptionChanged();
    });
    $('shop-rich-paste').addEventListener('change', event => {
      $('shop-rich-hint').textContent = event.target.value === 'source'
        ? 'Păstrezi culorile, mărimea și alinierea textului copiat. Fontul rămâne cel al magazinului.'
        : 'Textul preia stilul magazinului. Se păstrează listele, linkurile, imaginile și evidențierile.';
    });
    document.querySelectorAll('[data-rich-command], [data-rich-image-action]').forEach(button => button.addEventListener('mousedown', event => event.preventDefault()));
    document.querySelectorAll('[data-rich-command]').forEach(button => button.addEventListener('click', () => {
      restoreRichSelection(); editor.focus(); document.execCommand(button.dataset.richCommand, false, null); saveRichSelection();
    }));
    $('shop-rich-image-add').addEventListener('click', () => $('shop-rich-image-input').click());
    $('shop-rich-image-input').addEventListener('change', async event => {
      const files = Array.from(event.target.files || []).slice(0, 6);
      event.target.value = '';
      for (const file of files) await uploadRichImage(file);
    });
    document.querySelectorAll('[data-rich-image-action]').forEach(button => button.addEventListener('click', () => richImageAction(button.dataset.richImageAction)));
    $('shop-rich-image-menu').querySelectorAll('[data-rich-context-action]').forEach(button => button.addEventListener('click', () => richImageContextAction(button.dataset.richContextAction)));
    document.addEventListener('pointerdown', event => { if (!event.target.closest?.('#shop-rich-image-menu')) closeRichImageMenu(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') closeRichImageMenu(); });
    window.addEventListener('resize', closeRichImageMenu);
  }

  function clearRichSelection() {
    if (!state.richRange && !state.richImage) return;
    const selection = window.getSelection();
    const editor = $('shop-product-description');
    if (!selection?.isCollapsed && editor.contains(selection?.anchorNode)) selection.collapseToEnd();
    state.richRange = null;
    selectRichImage(null);
    syncRichFormatting();
  }

  function saveRichSelection() {
    const editor = $('shop-product-description');
    const selection = window.getSelection();
    if (!selection?.rangeCount || !editor.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      if (document.activeElement === editor && state.richRange) {
        state.richRange = null;
        if (!state.richImage) selectRichImage(null);
        syncRichFormatting();
      }
      return;
    }
    if (document.activeElement !== editor) return;
    const range = selection.getRangeAt(0);
    if (range.collapsed && !state.richImage && !state.richRange?.collapsed) selectRichImage(null);
    state.richRange = range.cloneRange();
    syncRichFormatting();
  }

  function syncRichFormatting() {
    $('shop-product-form').querySelectorAll('[data-rich-command]').forEach(button => {
      const active = state.richRange && !state.richRange.collapsed && document.queryCommandState(button.dataset.richCommand);
      button.setAttribute('aria-pressed', String(Boolean(active)));
    });
  }

  function restoreRichSelection() {
    if (!state.richRange) return;
    const selection = window.getSelection();
    selection.removeAllRanges(); selection.addRange(state.richRange);
  }

  function applyRichTextSize(size) {
    const editor = $('shop-product-description');
    const range = state.richRange;
    if (!range || range.collapsed || !editor.contains(range.commonAncestorContainer)) {
      $('shop-rich-hint').textContent = 'Selectează întâi textul căruia vrei să îi schimbi mărimea.';
      return;
    }
    // Format only the selected text, keeping links, lists and images in place.
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    const parts = [];
    while (walker.nextNode()) {
      const text = walker.currentNode;
      if (!range.intersectsNode(text) || text.parentElement.closest('figure')) continue;
      const start = range.startContainer === text ? range.startOffset : 0;
      const end = range.endContainer === text ? range.endOffset : text.length;
      if (end > start) parts.push({ text, start, end });
    }
    if (!parts.length) return;
    for (const part of parts) {
      if (part.end < part.text.length) part.text.splitText(part.end);
      if (part.start) part.text = part.text.splitText(part.start);
      let span = part.text.parentElement;
      if (span.tagName !== 'SPAN' || span.childNodes.length !== 1) {
        span = document.createElement('span');
        part.text.replaceWith(span);
        span.append(part.text);
      }
      span.style.fontSize = size + 'px';
    }
    range.setStart(parts[0].text, 0);
    const last = parts[parts.length - 1].text;
    range.setEnd(last, last.length);
    editor.focus({ preventScroll: true });
    state.richRange = range;
    restoreRichSelection();
    markRichDescriptionChanged();
    $('shop-rich-hint').textContent = `Text selectat · ${size} px`;
  }

  function richWidthTarget() {
    const editor = $('shop-product-description');
    if (state.richImage && editor.contains(state.richImage)) return state.richImage;
    const figures = editor.querySelectorAll('figure[data-rich-image]');
    return figures.length === 1 ? figures[0] : null;
  }

  function syncRichWidth() {
    const target = richWidthTarget();
    const width = $('shop-rich-width');
    width.disabled = !target;
    width.value = target ? parseInt(target.dataset.richWidth, 10) : '';
    width.closest('label').title = target ? width.title : 'Adaugă sau selectează o imagine în descriere.';
  }

  function selectRichImage(figure) {
    state.richImage?.classList.remove('selected');
    state.richImage = figure || null;
    if (state.richImage) {
      ensureRichImageUi(state.richImage);
      state.richImage.classList.add('selected');
      updateRichImageWidthLabel(state.richImage);
    }
    document.querySelectorAll('[data-rich-image-action]').forEach(button => { button.disabled = !state.richImage; });
    syncRichWidth();
    $('pe-image-tools').hidden = !state.richImage;
    $('shop-rich-hint').textContent = state.richImage ? 'Ajustează lățimea în procente sau trage de colțul fotografiei.' : 'Selectează textul pentru formatare sau o fotografie pentru redimensionare.';
  }

  function ensureRichImageUi(figure) {
    figure.contentEditable = 'false';
    figure.draggable = true;
    let handle = figure.querySelector(':scope > [data-rich-editor-ui="resize"]');
    if (!handle) {
      handle = document.createElement('span');
      handle.className = 'shop-rich-resize-handle';
      handle.dataset.richEditorUi = 'resize';
      handle.title = 'Trage pentru redimensionare';
      handle.setAttribute('aria-label', 'Redimensioneaza imaginea');
      handle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16 16 8M11 16h5v-5"></path></svg>';
      figure.append(handle);
    }
    handle.draggable = false;
  }

  function updateRichImageWidthLabel(figure) {
    const width = Math.round(Number.parseFloat(figure.style.width || '100')) || 100;
    figure.dataset.richWidth = `${width}%`;
  }

  function normalizeRichImages() {
    const editor = $('shop-product-description');
    editor.querySelectorAll('img').forEach(image => {
      let figure = image.closest('figure[data-rich-image]');
      if (!figure) {
        figure = document.createElement('figure'); figure.dataset.richImage = ''; figure.style.cssText = 'width:100%;max-width:100%;margin:18px auto;';
        image.parentNode.insertBefore(figure, image); figure.append(image);
      }
      ensureRichImageUi(figure);
      updateRichImageWidthLabel(figure);
      image.draggable = false; image.loading = 'lazy';
      image.style.width = '100%'; image.style.maxWidth = '100%'; image.style.height = 'auto'; image.style.display = 'block'; image.style.objectFit = 'contain'; image.style.borderRadius = '14px';
    });
    if (state.richImage && !editor.contains(state.richImage)) selectRichImage(null);
    else syncRichWidth();
  }

  function richDescriptionHtml() {
    const clone = $('shop-product-description').cloneNode(true);
    clone.querySelectorAll('[data-rich-editor-ui]').forEach(node => node.remove());
    clone.querySelectorAll('.selected,.dragging,.resizing,.drop-before,.drop-after').forEach(node => node.classList.remove('selected', 'dragging', 'resizing', 'drop-before', 'drop-after'));
    clone.querySelectorAll('figure[data-rich-image]').forEach(node => { node.removeAttribute('draggable'); delete node.dataset.richWidth; });
    clone.querySelectorAll('[contenteditable]').forEach(node => node.removeAttribute('contenteditable'));
    return clone.innerHTML;
  }

  function insertRichImage(url) {
    if (!url) return;
    const editor = $('shop-product-description');
    const figure = document.createElement('figure'); figure.dataset.richImage = ''; figure.contentEditable = 'false'; figure.style.cssText = 'width:100%;max-width:100%;margin:18px auto;';
    figure.innerHTML = `<img src="${esc(url)}" alt="Imagine din descriere" loading="lazy" style="width:100%;max-width:100%;height:auto;display:block;object-fit:contain;border-radius:14px">`;
    restoreRichSelection();
    const range = state.richRange;
    const anchor = range?.startContainer?.nodeType === Node.TEXT_NODE ? range.startContainer.parentElement : range?.startContainer;
    const block = anchor?.closest?.('p,div,h2,h3,h4,blockquote,li');
    if (block && block.parentElement === editor) block.insertAdjacentElement('afterend', figure);
    else if (range) range.insertNode(figure);
    else editor.append(figure);
    const paragraph = document.createElement('p'); paragraph.innerHTML = '<br>'; figure.insertAdjacentElement('afterend', paragraph);
    ensureRichImageUi(figure); updateRichImageWidthLabel(figure);
    selectRichImage(figure);
  }

  async function uploadRichImage(fileOrBase64) {
    const hint = $('shop-rich-hint');
    try {
      hint.textContent = 'Imaginea se incarca...';
      const base64 = typeof fileOrBase64 === 'string' ? fileOrBase64 : await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || '')); reader.onerror = reject; reader.readAsDataURL(fileOrBase64); });
      const uploaded = await window.SHOP_API.uploadRichDescriptionImage(base64);
      insertRichImage(uploaded.url);
      hint.textContent = 'Imagine adaugata. Apasa pe ea pentru optiuni.';
    } catch (error) { hint.textContent = 'Imaginea nu a putut fi incarcata.'; toast(error.message || hint.textContent, 'error'); }
  }

  function handleRichPaste(event) {
    if (window.cubisDescription.pasteDescription(event, $('shop-rich-paste').value)) {
      saveRichSelection();
      markRichDescriptionChanged();
      return;
    }
    const files = Array.from(event.clipboardData?.items || []).filter(item => item.type.startsWith('image/')).map(item => item.getAsFile()).filter(Boolean);
    if (!files.length) { setTimeout(normalizeRichImages, 0); return; }
    event.preventDefault();
    files.forEach(file => void uploadRichImage(file));
  }

  function richImageAction(action) {
    const editor = $('shop-product-description'); const figure = state.richImage;
    if (!figure) return;
    const container = figure.parentElement || editor;
    if (action === 'move-up') { const previous = figure.previousElementSibling; if (previous) container.insertBefore(figure, previous); }
    else if (action === 'move-down') { const next = figure.nextElementSibling; if (next) container.insertBefore(figure, next.nextSibling); }
    markRichDescriptionChanged();
  }

  function setRichImageWidth(figure, width) {
    const safeWidth = Math.max(24, Math.min(100, Math.round(width)));
    figure.style.width = `${safeWidth}%`; figure.style.maxWidth = '100%'; figure.style.marginInline = 'auto';
    updateRichImageWidthLabel(figure);
    syncRichWidth();
    $('shop-rich-hint').textContent = `Imagine · ${safeWidth}% din lățimea descrierii`;
  }

  function markRichDescriptionChanged() {
    normalizeRichImages();
    $('shop-product-description').dispatchEvent(new Event('input', { bubbles: true }));
  }

  function startRichImageResize(event) {
    const handle = event.target.closest?.('[data-rich-editor-ui="resize"]');
    if (!handle) return;
    const editor = $('shop-product-description'); const figure = handle.closest('figure[data-rich-image]');
    if (!figure) return;
    event.preventDefault(); event.stopPropagation(); closeRichImageMenu(); selectRichImage(figure);
    const editorWidth = Math.max(1, editor.getBoundingClientRect().width - 36);
    state.richResize = { figure, pointerId: event.pointerId, startX: event.clientX, startWidth: figure.getBoundingClientRect().width / editorWidth * 100, editorWidth };
    figure.draggable = false; figure.classList.add('resizing'); handle.setPointerCapture?.(event.pointerId);
    const onMove = moveEvent => {
      if (!state.richResize || moveEvent.pointerId !== state.richResize.pointerId) return;
      moveEvent.preventDefault();
      setRichImageWidth(figure, state.richResize.startWidth + ((moveEvent.clientX - state.richResize.startX) / state.richResize.editorWidth * 100));
    };
    const onEnd = endEvent => {
      if (!state.richResize || endEvent.pointerId !== state.richResize.pointerId) return;
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onEnd); window.removeEventListener('pointercancel', onEnd);
      figure.classList.remove('resizing'); figure.draggable = true; state.richResize = null; markRichDescriptionChanged();
    };
    window.addEventListener('pointermove', onMove, { passive: false }); window.addEventListener('pointerup', onEnd); window.addEventListener('pointercancel', onEnd);
  }

  function startRichImageDrag(event) {
    const figure = event.target.closest?.('figure[data-rich-image]');
    if (!figure || state.richResize || event.target.closest?.('[data-rich-editor-ui]')) return event.preventDefault();
    closeRichImageMenu(); selectRichImage(figure); state.richDragging = figure;
    event.stopPropagation(); event.dataTransfer?.clearData(); event.dataTransfer?.setData('application/x-cubisshop-rich-image', 'move');
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    requestAnimationFrame(() => figure.classList.add('dragging'));
    $('shop-rich-hint').textContent = 'Trage imaginea în locul dorit.';
  }

  function directRichEditorBlock(target) {
    const editor = $('shop-product-description'); let block = target?.nodeType === Node.TEXT_NODE ? target.parentElement : target;
    if (!block || block === editor || !editor.contains(block)) return null;
    while (block.parentElement && block.parentElement !== editor) block = block.parentElement;
    return block.parentElement === editor ? block : null;
  }

  function clearRichDropMarkers() {
    $('shop-product-description').querySelectorAll('.drop-before,.drop-after').forEach(node => node.classList.remove('drop-before', 'drop-after'));
  }

  function updateRichImageDrop(event) {
    if (!state.richDragging) return;
    event.preventDefault(); event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    clearRichDropMarkers();
    const target = directRichEditorBlock(event.target);
    if (!target || target === state.richDragging) return;
    const after = event.clientY > target.getBoundingClientRect().top + target.getBoundingClientRect().height / 2;
    target.classList.add(after ? 'drop-after' : 'drop-before');
  }

  function finishRichImageDrop(event) {
    const editor = $('shop-product-description'); const figure = state.richDragging;
    if (!figure) return;
    event.preventDefault(); event.stopPropagation();
    const target = directRichEditorBlock(event.target); const oldParent = figure.parentElement;
    if (target && target !== figure) {
      const after = event.clientY > target.getBoundingClientRect().top + target.getBoundingClientRect().height / 2;
      editor.insertBefore(figure, after ? target.nextSibling : target);
    } else if (!target) editor.append(figure);
    if (oldParent && oldParent !== editor && !oldParent.textContent.trim() && !oldParent.querySelector('img')) oldParent.remove();
    finishRichImageDrag(); markRichDescriptionChanged(); selectRichImage(figure);
  }

  function finishRichImageDrag() {
    state.richDragging?.classList.remove('dragging'); state.richDragging = null; clearRichDropMarkers();
    if (state.richImage) $('shop-rich-hint').textContent = 'Imagine mutată. O poți trage din nou pentru a-i schimba poziția.';
  }

  function openRichImageMenu(clientX, clientY) {
    const menu = $('shop-rich-image-menu'); menu.hidden = false;
    const margin = 12; const width = menu.offsetWidth || 250; const height = menu.offsetHeight || 126;
    menu.style.left = `${Math.max(margin, Math.min(clientX, window.innerWidth - width - margin))}px`;
    menu.style.top = `${Math.max(margin, Math.min(clientY, window.innerHeight - height - margin))}px`;
    requestAnimationFrame(() => menu.classList.add('visible'));
  }

  function closeRichImageMenu() {
    const menu = $('shop-rich-image-menu'); if (!menu) return;
    menu.classList.remove('visible'); menu.hidden = true;
  }

  async function copyRichImage(figure) {
    const image = figure?.querySelector('img'); const source = image?.currentSrc || image?.src || '';
    if (!source) throw new Error('Imaginea nu poate fi copiata.');
    try {
      const { clipboard, nativeImage, net } = require('electron');
      let clipboardImage;
      if (source.startsWith('data:')) clipboardImage = nativeImage.createFromDataURL(source);
      else {
        const response = await net.fetch(source); if (!response.ok) throw new Error('Imagine indisponibila');
        clipboardImage = nativeImage.createFromBuffer(Buffer.from(await response.arrayBuffer()));
      }
      if (clipboardImage?.isEmpty?.()) throw new Error('Imagine invalida');
      clipboard.writeImage(clipboardImage); return;
    } catch (electronError) {
      const response = await fetch(source); const blob = await response.blob();
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw electronError;
      await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
    }
  }

  async function richImageContextAction(action) {
    const editor = $('shop-product-description'); const figure = state.richImage;
    if (!figure) return closeRichImageMenu();
    if (action === 'copy') {
      try { await copyRichImage(figure); toast('Imaginea a fost copiata.'); }
      catch (error) { toast(error.message || 'Imaginea nu a putut fi copiata.', 'error'); }
    } else if (action === 'delete') {
      const next = figure.nextElementSibling || figure.previousElementSibling;
      figure.remove(); closeRichImageMenu(); selectRichImage(null);
      if (!editor.childNodes.length) { const paragraph = document.createElement('p'); paragraph.innerHTML = '<br>'; editor.append(paragraph); }
      const caretTarget = next?.isConnected ? next : editor.lastChild;
      if (caretTarget) { const range = document.createRange(); range.selectNodeContents(caretTarget); range.collapse(false); state.richRange = range; restoreRichSelection(); }
      editor.focus(); markRichDescriptionChanged(); toast('Imaginea a fost stearsa din descriere.');
    }
    closeRichImageMenu();
  }

  function openModal(id) {
    const modal = $(id); if (!modal) return;
    const opened = [...document.querySelectorAll('.shop-commerce-overlay.visible')].filter(item => item !== modal);
    modal.style.zIndex = String(750 + opened.length + 1);
    modal.hidden = false;
    requestAnimationFrame(() => modal.classList.add('visible'));
  }
  function closeModal(id) {
    if (id === 'shop-customer-modal') customerRequest++;
    if (id === 'shop-nir-reverse-dialog') {
      if (state.nirReversing) return;
      if ($('shop-nir-reverse-reason')) $('shop-nir-reverse-reason').value = '';
      $('shop-nir-reverse-reason')?.classList.remove('invalid');
      if ($('shop-nir-reverse-error')) $('shop-nir-reverse-error').hidden = true;
      if ($('shop-nir-storno-selection-error')) $('shop-nir-storno-selection-error').hidden = true;
      ['shop-nir-storno-invoice-series', 'shop-nir-storno-invoice-number', 'shop-nir-storno-invoice-date'].forEach(fieldId => {
        if ($(fieldId)) $(fieldId).value = '';
        $(fieldId)?.classList.remove('invalid');
      });
      if ($('shop-nir-storno-invoice-error')) $('shop-nir-storno-invoice-error').hidden = true;
      if ($('shop-nir-storno-lines')) $('shop-nir-storno-lines').innerHTML = '';
      state.nirStornoPendingFiles = [];
      state.nirStornoDocument = null;
      state.nirSupplierReturnContext = null;
      renderNirStornoFiles();
    }
    if (id === 'shop-nir-modal' && state.nirCorrectionOriginal) {
      if (state.nirSaving || state.nirSavePromise) return toast('Așteaptă finalizarea corectării înainte să închizi.', 'error');
      const leave = confirm('Sigur vrei să ieși?\n\nModificările nu se salvează, iar NIR-ul rămâne confirmat exact cum era înainte.');
      if (!leave) return;
      state.nirEditor = JSON.parse(JSON.stringify(state.nirCorrectionOriginal));
      state.nirCorrectionOriginal = null;
      state.nirPendingFiles = [];
      state.nirEditRevision = 0;
    } else if (id === 'shop-nir-modal' && state.nirEditor?.status === 'draft' && state.nirEditRevision > 0) {
      const leave = confirm('Există modificări nesalvate.\n\nDacă închizi acum, datele introduse după ultima salvare vor fi eliminate. Nimic nu se salvează în fundal.');
      if (!leave) return;
    }
    const modal = $(id);
    modal?.classList.remove('visible');
    setTimeout(() => { if (modal && !modal.classList.contains('visible')) { modal.hidden = true; modal.classList.remove('over-order'); modal.style.zIndex = ''; } }, 180);
  }

  async function metadata() {
    [state.categories, state.brands, state.manufacturers, state.sources] = await Promise.all([window.SHOP_API.listCategories(), window.SHOP_API.listBrands(), window.SHOP_API.listManufacturers(), window.SHOP_API.listProductSources()]);
    state.categories = secondHandCategoryFirst(Array.isArray(state.categories) ? state.categories : []);
  }
  function loading(id, text) {
    const host = $(id);
    if (!host || (quietShopContent.has(id) && host.childElementCount)) return;
    host.innerHTML = `<div class="shop-commerce-loading">${esc(text)}</div>`;
  }
  function failure(id, error) {
    const host = $(id);
    if (!host || (quietShopContent.has(id) && host.childElementCount)) return;
    host.innerHTML = `<div class="shop-commerce-error">${esc(error.message || 'Datele nu au putut fi incarcate.')}</div>`;
  }
  function pageData(items, key, pageSizeOptions = PAGE_SIZE_OPTIONS) {
    const pageSize = pageSizeOptions.includes(state.pageSizes[key]) ? state.pageSizes[key] : pageSizeOptions[0];
    const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
    const page = Math.min(Math.max(1, state.pages[key] || 1), pageCount);
    state.pages[key] = page;
    state.pageSizes[key] = pageSize;
    return { page, pageCount, pageSize, items: items.slice((page - 1) * pageSize, page * pageSize) };
  }
  function pagination(key, total, page, pageCount, pageSize, pageSizeOptions = PAGE_SIZE_OPTIONS) {
    if (!total) return '';
    const first = (page - 1) * pageSize + 1;
    const last = Math.min(total, page * pageSize);
    const selectId = `shop-${key}-page-size`;
    const options = pageSizeOptions.map(value => `<option value="${value}" ${value === pageSize ? 'selected' : ''}>${value}</option>`).join('');
    const chevron = direction => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${direction === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'}"/></svg>`;
    const catalogLabel = { products: 'produse', orders: 'comenzi', customers: 'clienți', invoices: 'facturi', newsletter: 'abonați', discounts: 'reduceri' }[key];
    if (catalogLabel) {
      const current = Math.min(pageCount, Math.max(1, page));
      const start = Math.max(1, Math.min(current - 2, pageCount - 4));
      const end = Math.min(pageCount, start + 4);
      const pageLink = n => `<button type="button" aria-label="Pagina ${n}" ${n === current ? 'aria-current="page" disabled' : `data-page-key="${key}" data-page="${n}"`}>${n}</button>`;
      const gap = '<span class="catalog-page-gap" aria-hidden="true">…</span>';
      const pages = [];
      if (start > 1) pages.push(pageLink(1));
      if (start > 2) pages.push(gap);
      for (let n = start; n <= end; n++) pages.push(pageLink(n));
      if (end < pageCount - 1) pages.push(gap);
      if (end < pageCount) pages.push(pageLink(pageCount));
      return `<nav class="catalog-pager" aria-label="Paginare ${catalogLabel}">
        <label for="${selectId}">${editorIcon('list')}Rânduri pe pagină
          <span><select id="${selectId}" data-page-size-key="${key}">${options}</select>${editorIcon('down')}</span>
        </label>
        <span class="catalog-range" aria-live="polite"><b>${first}–${last}</b> din ${total}</span>
        <div>
          <button type="button" aria-label="Pagina anterioară" data-page-key="${key}" data-page="${current - 1}" ${current <= 1 ? 'disabled' : ''}>${chevron('left')}</button>
          ${pages.join('')}
          <button type="button" aria-label="Pagina următoare" data-page-key="${key}" data-page="${current + 1}" ${current >= pageCount ? 'disabled' : ''}>${chevron('right')}</button>
        </div>
      </nav>`;
    }
    return `<nav class="shop-commerce-pagination" aria-label="Paginare"><div class="shop-commerce-page-size"><label for="${selectId}">Randuri pe pagina:</label><span><select id="${selectId}" data-page-size-key="${key}" aria-label="Randuri pe pagina">${options}</select><i aria-hidden="true">⌄</i></span></div><span class="shop-commerce-pagination-range" aria-live="polite">${first}–${last} din ${total}</span><div class="shop-commerce-pagination-arrows"><button type="button" data-page-key="${key}" data-page="${page - 1}" aria-label="Pagina anterioara" title="Pagina anterioara" ${page === 1 ? 'disabled' : ''}>${chevron('left')}</button><button type="button" data-page-key="${key}" data-page="${page + 1}" aria-label="Pagina urmatoare" title="Pagina urmatoare" ${page === pageCount ? 'disabled' : ''}>${chevron('right')}</button></div></nav>`;
  }
  function bindPagination(containerId, key, render, pageSizeOptions = PAGE_SIZE_OPTIONS) {
    $(containerId).querySelectorAll(`[data-page-key="${key}"]`).forEach(button => button.addEventListener('click', () => { state.pages[key] = Number(button.dataset.page); render(); $(containerId).scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
    $(containerId).querySelector(`[data-page-size-key="${key}"]`)?.addEventListener('change', event => {
      const pageSize = Number(event.target.value);
      if (!pageSizeOptions.includes(pageSize)) return;
      state.pageSizes[key] = pageSize;
      state.pages[key] = 1;
      render();
    });
  }
  function imageBackground(image, size = 'cover') {
    const url = image?.preview || image?.url || '';
    if (!url) return '';
    const sprite = Number(image.sprite_index || 0);
    const position = sprite ? `${((sprite - 1) % 3) * 50}% ${Math.floor((sprite - 1) / 3) * 100}%` : 'center';
    return `background-image:url('${esc(url)}');background-size:${sprite ? '300% 200%' : size};background-position:${position}`;
  }
  function productPicture(image, className = 'shop-commerce-thumb') {
    return image?.url || image?.preview ? `<span class="${className}" style="${imageBackground(image, className === 'shop-product-gallery-image' ? 'contain' : 'cover')}" role="img"></span>` : `<span class="${className} empty">□</span>`;
  }

  function dashboardSeries(dashboard) {
    const rows = Array.isArray(dashboard.daily_stats) ? dashboard.daily_stats : [];
    return rows.map(row => ({
      date: String(row.date || ''),
      revenue: Number(row.revenue || 0),
      returns: Number(row.returns_total || 0),
      returnsCount: Number(row.returns_count || 0),
      pending: Number(row.pending_cash || 0),
      orders: Number(row.orders_count || 0),
      profit: Number(row.profit || 0),
      acquisitions: Number(row.acquisitions || 0),
    }));
  }
  const dashboardGranularityLabels = { hour: 'Orar', day: 'Zilnic', week: 'Săptămânal', month: 'Lunar' };
  function dashboardDateCount(startDate = '', endDate = '') {
    const start = new Date(`${String(startDate).slice(0, 10)}T12:00:00`);
    const end = new Date(`${String(endDate).slice(0, 10)}T12:00:00`);
    return Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) ? 30 : Math.max(1, Math.round((end - start) / 86400000) + 1);
  }
  function dashboardGranularityOptions(period = state.dashboardPeriod, startDate = state.dashboardStartDate, endDate = state.dashboardEndDate) {
    if (['24h', 'today', 'yesterday'].includes(period)) return ['hour'];
    if (['7d', '14d', 'current_week_sun', 'current_week_mon', 'previous_week_sun', 'previous_week_mon'].includes(period)) return ['day'];
    if (['28d', '30d', 'current_month', 'previous_month'].includes(period)) return ['day', 'week', 'month'];
    if (['3m', '6m', '12m', '16m', 'current_year', 'all'].includes(period)) return ['day', 'week', 'month'];
    const days = dashboardDateCount(startDate, endDate);
    if (days <= 14) return ['day'];
    if (days < 28) return ['day', 'week'];
    if (days <= 730) return ['day', 'week', 'month'];
    return ['month'];
  }
  function dashboardPreferredGranularity(period = state.dashboardPeriod, startDate = state.dashboardStartDate, endDate = state.dashboardEndDate) {
    const allowed = dashboardGranularityOptions(period, startDate, endDate);
    if (['6m', '12m', '16m', 'current_year', 'all'].includes(period) || (period === 'custom' && dashboardDateCount(startDate, endDate) > 120)) return 'month';
    return allowed.includes('hour') ? 'hour' : allowed.includes('day') ? 'day' : allowed.includes('month') ? 'month' : 'week';
  }
  function dashboardBucketDate(value) {
    const source = String(value || '');
    const normalized = /^\d{4}-\d{2}$/.test(source) ? `${source}-01` : source;
    const date = new Date(normalized.includes(' ') ? normalized.replace(' ', 'T') : `${normalized.slice(0, 10)}T12:00:00`);
    return Number.isNaN(date.getTime()) ? new Date(2000, 0, 1, 12) : date;
  }
  function dashboardBucketLabel(value, granularity, rowCount) {
    const options = granularity === 'hour'
      ? { hour: '2-digit' }
      : granularity === 'month'
        ? (rowCount > 12 ? { month: 'short', year: '2-digit' } : { month: 'short' })
        : granularity === 'week'
          ? { day: '2-digit', month: 'short' }
          : rowCount <= 8 ? { weekday: 'short' } : { day: '2-digit', month: 'short' };
    return new Intl.DateTimeFormat('ro-RO', options).format(dashboardBucketDate(value)).replace('.', '');
  }
  function dashboardBucketTooltip(value, granularity) {
    const options = granularity === 'hour'
      ? { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
      : granularity === 'month'
        ? { month: 'long', year: 'numeric' }
        : { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
    return new Intl.DateTimeFormat('ro-RO', options).format(dashboardBucketDate(value)).replace('.', '');
  }
  function dashboardPath(values, width, height, inset = 8, forcedMaximum = 0, visualOffset = 0) {
    const maximum = Math.max(forcedMaximum, ...values, 1);
    const step = values.length > 1 ? (width - inset * 2) / (values.length - 1) : 0;
    return values.map((value, index) => {
      const x = inset + index * step;
      const numericValue = Math.max(0, Number(value || 0));
      const rawY = height - inset - (numericValue / maximum) * (height - inset * 2);
      const y = numericValue > 0 ? Math.max(inset - 6, Math.min(height - inset, rawY + visualOffset)) : rawY;
      return [Number(x.toFixed(1)), Number(y.toFixed(1))];
    });
  }
  function dashboardSparkline(values, color) {
    const points = dashboardPath(values.length ? values : [0, 0, 0, 0, 0, 0, 0], 112, 38, 3);
    const line = points.map(point => point.join(',')).join(' ');
    const area = `M ${points[0][0]} 38 L ${points.map(point => point.join(' ')).join(' L ')} L ${points[points.length - 1][0]} 38 Z`;
    return `<svg class="shop-metric-sparkline" viewBox="0 0 112 38" preserveAspectRatio="none" aria-hidden="true"><path d="${area}" fill="${color}" opacity=".10"/><polyline points="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  function dashboardTrendChart(series, range = {}) {
    const safeSeries = series.length ? series : Array.from({ length: 7 }, (_, index) => ({ date: new Date(Date.now() - (6 - index) * 86400000).toISOString().slice(0, 10), revenue: 0, returns: 0, returnsCount: 0, pending: 0, orders: 0 }));
    const granularity = ['hour', 'day', 'week', 'month'].includes(range.granularity) ? range.granularity : state.dashboardGranularity;
    const moneyMaximum = Math.max(...safeSeries.flatMap(row => [row.revenue, row.returns, row.pending]), 1);
    const orderMaximum = Math.max(...safeSeries.map(row => row.orders), 1);
    const chartSeries = [
      { key: 'revenue', label: 'Încasări', color: '#4285f4', values: safeSeries.map(row => row.revenue), maximum: moneyMaximum, visualOffset: 0 },
      { key: 'returns', label: 'Retururi', color: '#f472b6', values: safeSeries.map(row => row.returns), maximum: moneyMaximum, visualOffset: 0 },
      { key: 'pending', label: 'De încasat', color: '#fbbf24', values: safeSeries.map(row => row.pending), maximum: moneyMaximum, visualOffset: 0 },
      { key: 'orders', label: 'Comenzi', color: '#a78bfa', values: safeSeries.map(row => row.orders), maximum: orderMaximum, visualOffset: -5 },
    ];
    const allPoints = Object.fromEntries(chartSeries.map(item => [item.key, dashboardPath(item.values, 700, 198, 18, item.maximum, item.visualOffset)]));
    const revenuePoints = allPoints.revenue;
    const area = `M ${revenuePoints[0][0]} 198 L ${revenuePoints.map(point => point.join(' ')).join(' L ')} L ${revenuePoints[revenuePoints.length - 1][0]} 198 Z`;
    const lines = chartSeries.map(item => `<polyline class="shop-chart-line series-${item.key}${state.dashboardSeries.has(item.key) ? '' : ' is-hidden'}" data-chart-line="${item.key}" points="${allPoints[item.key].map(point => point.join(',')).join(' ')}" style="--series-color:${item.color}"/>`).join('');
    const labelStep = Math.max(1, Math.ceil(safeSeries.length / 7));
    const labels = safeSeries.map((row, index) => {
      const show = index === 0 || index === safeSeries.length - 1 || index % labelStep === 0;
      return `<span class="${show ? '' : 'is-muted'}">${show ? esc(dashboardBucketLabel(row.date, granularity, safeSeries.length)) : ''}</span>`;
    }).join('');
    const allowedGranularities = dashboardGranularityOptions();
    const granularityShortLabels = { hour: 'OR', day: 'ZI', week: 'SĂP', month: 'LUN' };
    const granularityDescriptions = { hour: 'Detaliu pe fiecare oră', day: 'Detaliu pentru fiecare zi', week: 'Rezumat pe săptămâni', month: 'Rezumat pe luni' };
    const granularityOptions = Object.entries(dashboardGranularityLabels).map(([value, label]) => {
      const enabled = allowedGranularities.includes(value);
      const active = granularity === value;
      return `<button type="button" class="shop-chart-granularity-option${active ? ' is-active' : ''}" data-dashboard-granularity-option="${value}" role="option" aria-selected="${active}" ${enabled ? '' : 'disabled'}><i>${granularityShortLabels[value]}</i><span><strong>${label}</strong><small>${enabled ? granularityDescriptions[value] : 'Indisponibil pentru interval'}</small></span><b aria-hidden="true">${active ? '<svg viewBox="0 0 20 20"><path d="m5 10 3 3 7-7"/></svg>' : ''}</b></button>`;
    }).join('');
    return `<article class="shop-dashboard-chart"><header><div><span>EVOLUȚIE</span><h2>Performanța în timp</h2></div><div class="shop-chart-granularity" data-dashboard-granularity-picker><button type="button" class="shop-chart-granularity-trigger" data-dashboard-granularity-trigger aria-haspopup="listbox" aria-expanded="false"><span><small>GRUPARE</small><strong>${dashboardGranularityLabels[granularity]}</strong></span><svg class="shop-chart-granularity-chevron" viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4"/></svg></button><div class="shop-chart-granularity-menu" data-dashboard-granularity-menu role="listbox" aria-label="Gruparea graficului" hidden><header><small>AFIȘARE GRAFIC</small><strong>Alege nivelul de detaliu</strong></header>${granularityOptions}</div></div></header><div class="shop-chart-stage"><div class="shop-chart-scale"><span>${money(moneyMaximum)}</span><span>${money(moneyMaximum / 2)}</span><span>0 lei</span></div><svg viewBox="0 0 700 210" preserveAspectRatio="none" role="img" aria-label="Graficul performanței magazinului"><defs><linearGradient id="shopSalesArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4285f4" stop-opacity=".22"/><stop offset="1" stop-color="#4285f4" stop-opacity="0"/></linearGradient></defs><g class="shop-chart-grid"><line x1="18" y1="18" x2="682" y2="18"/><line x1="18" y1="102" x2="682" y2="102"/><line x1="18" y1="198" x2="682" y2="198"/></g><path class="shop-chart-area${state.dashboardSeries.has('revenue') ? '' : ' is-hidden'}" data-chart-area="revenue" d="${area}"/>${lines}<line class="shop-chart-cursor" x1="18" y1="18" x2="18" y2="198"/></svg><div class="shop-chart-tooltip" aria-hidden="true"></div><div class="shop-chart-labels" style="grid-template-columns:repeat(${safeSeries.length},1fr)">${labels}</div></div></article>`;
  }

  function dashboardPeriodControls() {
    const buttons = [['24h', '24 ore'], ['7d', '7 zile'], ['28d', '28 zile'], ['3m', '3 luni']].map(([value, label]) => `<button type="button" class="${state.dashboardPeriod === value ? 'active' : ''}" data-dashboard-period="${value}">${state.dashboardPeriod === value ? '<i>✓</i>' : ''}${label}</button>`).join('');
    const moreActive = !['24h', '7d', '28d', '3m'].includes(state.dashboardPeriod);
    const today = new Date().toISOString().slice(0, 10);
    const defaultStart = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
    return `<section class="shop-dashboard-period"><div>${buttons}<button type="button" class="${moreActive ? 'active' : ''}" data-dashboard-more>${moreActive ? '<i>✓</i>' : ''}<span class="shop-period-more-label">Mai mult</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4"/></svg></button></div><small>Perioada selectată actualizează toate valorile și graficele.</small></section><div class="shop-dashboard-range-overlay" data-dashboard-range-overlay hidden><form class="shop-dashboard-range-dialog"><header><div><span>INTERVAL RAPORT</span><h2>Alege perioada</h2></div><button type="button" data-dashboard-range-close aria-label="Închide"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg></button></header><div class="shop-dashboard-range-options">${[['6m','Ultimele 6 luni'],['12m','Ultimele 12 luni'],['16m','Ultimele 16 luni'],['all','Toată perioada'],['custom','Interval personalizat']].map(([value,label]) => `<label><input type="radio" name="dashboard-range" value="${value}" ${state.dashboardPeriod === value || (!moreActive && value === '6m') ? 'checked' : ''}/><span></span>${label}</label>`).join('')}</div><div class="shop-dashboard-custom-dates"><label>Data de început<input type="date" name="start_date" value="${esc(state.dashboardStartDate || defaultStart)}" max="${today}"/></label><em>—</em><label>Data de sfârșit<input type="date" name="end_date" value="${esc(state.dashboardEndDate || today)}" max="${today}"/></label></div><footer><button type="button" data-dashboard-range-close>Anulează</button><button type="submit">Aplică</button></footer></form></div>`;
  }

  async function loadDashboard(options = {}) {
    const host = document.querySelector('#tab-shop-dashboard .shop-page-scroll');
    if (!host || !window.SHOP_API?.getDashboardStats) return;
    dashboardGranularityPickerCleanup?.();
    dashboardGranularityPickerCleanup = null;
    const requestId = ++state.dashboardRequestId;
    if (options.quiet) host.classList.add('is-dashboard-refreshing');
    else host.innerHTML = '<div class="shop-commerce-loading">Se actualizeaza dashboardul...</div>';
    try {
      const dashboard = await window.SHOP_API.getDashboardStats({ period: state.dashboardPeriod, start_date: state.dashboardStartDate, end_date: state.dashboardEndDate, granularity: state.dashboardGranularity });
      if (requestId !== state.dashboardRequestId) return;
      if (['hour', 'day', 'week', 'month'].includes(dashboard.range?.granularity)) {
        state.dashboardGranularity = dashboard.range.granularity;
        saveDashboardPreferences();
      }
      const recentNewOrders = (Array.isArray(dashboard.recent_orders) ? dashboard.recent_orders : []).filter(order => order.status === 'new');
      const dashboardPaymentLabels = { pending: 'În așteptare', paid: 'Plătită', failed: 'Eșuată', refunded: 'Rambursată' };
      const recent = recentNewOrders.map(order => {
        const paymentState = ['pending', 'paid', 'failed', 'refunded'].includes(order.payment_status) ? order.payment_status : 'pending';
        const paymentMethod = order.payment_method_label || (order.payment_method === 'card' ? 'Card online' : 'Ramburs');
        const paymentMethodClass = order.payment_method === 'card' ? 'card' : 'cash';
        return `<button type="button" class="shop-dashboard-order" data-dashboard-order-open="${esc(order.id)}"><span class="shop-dashboard-order-marker" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 5h2l1.7 9.1a2 2 0 0 0 2 1.6h7.9a2 2 0 0 0 1.9-1.4L20 8H6"/><circle cx="9" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/></svg><i></i></span><span class="shop-dashboard-order-copy"><span class="shop-dashboard-order-head"><strong>${esc(order.order_number)}</strong><em class="new"><i></i>Comandă nouă</em></span><small>${esc(orderCustomerDisplayName(order))} · ${esc(dateTime(order.created_at))}</small><span class="shop-dashboard-order-payment"><i class="method ${paymentMethodClass}">${esc(paymentMethod)}</i><i class="state ${paymentState}"><b></b>${esc(dashboardPaymentLabels[paymentState])}</i></span></span><span class="shop-dashboard-order-total"><small>Total comandă</small><b>${money(order.total)}</b><em class="shop-dashboard-order-open-label">Deschide <svg viewBox="0 0 20 20"><path d="M4 10h11m-4-4 4 4-4 4"/></svg></em></span></button>`;
      }).join('') || '<p class="shop-dashboard-empty">Nu există comenzi noi.</p>';
      const quickActions = [
        { target: 'shop-products', tone: 'orange', code: 'CATALOG', title: 'Produse', description: 'Adaugă sau editează catalogul.', icon: '<svg viewBox="0 0 24 24"><path d="m12 3 8 4.5-8 4.5-8-4.5L12 3Z"/><path d="m4 12 8 4.5 8-4.5M4 16.5l8 4.5 8-4.5"/></svg>' },
        { target: 'shop-orders', tone: 'blue', code: 'FLUX', title: 'Comenzi', description: 'Verifică și procesează comenzile.', icon: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6m-6 4h6"/></svg>', filter: 'all' },
        { target: 'shop-invoices', tone: 'amber', code: 'DOCUMENTE', title: 'Facturi emise', description: 'Vezi documentele fiscale și starea lor.', icon: '<svg viewBox="0 0 24 24"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2V2Z"/><path d="M9 7h6M9 11h6M9 15h4"/></svg>' },
        { target: 'shop-payments', tone: 'purple', code: 'CONFIGURARE', title: 'Metode de plată', description: 'Configurează plata cu cardul, Google Pay, Apple Pay și rambursul.', icon: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h3"/></svg>' },
      ].map((action, index) => `<button type="button" class="shop-dashboard-action ${action.tone}" style="--action-delay:${index * 70}ms" data-shop-open="${action.target}" ${action.filter ? `data-shop-order-filter="${action.filter}"` : ''} aria-label="Deschide ${action.title}"><i class="shop-dashboard-action-orbit" aria-hidden="true"></i><span class="shop-dashboard-action-top"><span class="shop-dashboard-action-icon">${action.icon}</span><em>0${index + 1} · ${action.code}</em></span><span class="shop-dashboard-action-copy"><strong>${action.title}</strong><small>${action.description}</small></span><b><span>Deschide secțiunea</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11m-4-4 4 4-4 4"/></svg></b></button>`).join('');
      const series = dashboardSeries(dashboard);
      const newOrdersCount = Number(dashboard.new_orders_count || 0);
      const newOrdersLabel = newOrdersCount === 1 ? 'comandă nouă' : 'comenzi noi';
      host.innerHTML = `<section class="shop-dashboard-header"><div><span>DASHBOARD COMERCIAL</span><h1>Magazinul tău, pe scurt</h1><p>Performanța magazinului, actualizată direct din baza de date.</p></div><div class="shop-dashboard-header-actions"><b><i></i>Sincronizat acum</b><button type="button" class="shop-dashboard-new-orders" data-shop-open="shop-orders" data-shop-order-filter="new" aria-label="Deschide ${newOrdersCount} ${newOrdersLabel}"><i class="shop-dashboard-new-orders-icon"><svg viewBox="0 0 24 24"><path d="M3 5h2l1.7 9.1a2 2 0 0 0 2 1.6h7.9a2 2 0 0 0 1.9-1.4L20 8H6"/><circle cx="9" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/></svg><b></b></i><span><strong>${newOrdersCount}</strong><small>${newOrdersLabel}</small></span><em><svg viewBox="0 0 20 20"><path d="M4 10h11m-4-4 4 4-4 4"/></svg></em></button></div></section>${dashboardPeriodControls()}<section class="shop-dashboard-metrics">${dashboardMetric('Încasări', money(dashboard.revenue), '#4285f4', series.map(row => row.revenue), 'revenue')}${dashboardMetric(`Retururi · ${Number(dashboard.returns_count || 0)}`, money(dashboard.returns_total), '#f472b6', series.map(row => row.returns), 'returns')}${dashboardMetric('De încasat', money(dashboard.pending_cash), '#fbbf24', series.map(row => row.pending), 'pending')}${dashboardMetric('Comenzi', dashboard.orders_count, '#a78bfa', series.map(row => row.orders), 'orders')}</section><section class="shop-dashboard-insights">${dashboardTrendChart(series, dashboard.range || {})}</section><section class="shop-dashboard-columns"><div><div class="shop-section-head"><div><span>ACȚIUNI RAPIDE</span><h2>Administrează magazinul</h2></div></div><div class="shop-dashboard-actions">${quickActions}</div></div><div><div class="shop-section-head"><div><span>ACTIVITATE RECENTĂ</span><h2>Ultimele comenzi</h2></div><button type="button" class="shop-dashboard-see-all" data-shop-open="shop-orders" data-shop-order-filter="new">Vezi toate <b>→</b></button></div><div class="shop-dashboard-orders">${recent}</div></div></section>`;
      host.classList.remove('is-dashboard-refreshing');
      host.querySelectorAll('[data-dashboard-period]').forEach(button => button.addEventListener('click', () => {
        state.dashboardPeriod = button.dataset.dashboardPeriod;
        state.dashboardStartDate = '';
        state.dashboardEndDate = '';
        state.dashboardGranularity = dashboardPreferredGranularity(state.dashboardPeriod);
        saveDashboardPreferences();
        void loadDashboard({ quiet: true });
      }));
      const rangeOverlay = host.querySelector('[data-dashboard-range-overlay]');
      host.querySelector('[data-dashboard-more]')?.addEventListener('click', () => { rangeOverlay.hidden = false; });
      host.querySelectorAll('[data-dashboard-range-close]').forEach(button => button.addEventListener('click', () => { rangeOverlay.hidden = true; }));
      rangeOverlay?.addEventListener('click', event => { if (event.target === rangeOverlay) rangeOverlay.hidden = true; });
      const rangeForm = host.querySelector('.shop-dashboard-range-dialog');
      rangeForm?.addEventListener('submit', event => {
        event.preventDefault();
        const data = new FormData(rangeForm);
        const period = String(data.get('dashboard-range') || '');
        if (!period) return;
        const startDate = String(data.get('start_date') || '');
        const endDate = String(data.get('end_date') || '');
        if (period === 'custom' && (!startDate || !endDate || startDate > endDate)) return toast('Alege un interval de date valid.', 'error');
        state.dashboardPeriod = period;
        state.dashboardStartDate = period === 'custom' ? startDate : '';
        state.dashboardEndDate = period === 'custom' ? endDate : '';
        state.dashboardGranularity = dashboardPreferredGranularity(period, state.dashboardStartDate, state.dashboardEndDate);
        saveDashboardPreferences();
        rangeOverlay.hidden = true;
        void loadDashboard({ quiet: true });
      });
      const granularityPicker = host.querySelector('[data-dashboard-granularity-picker]');
      const granularityTrigger = granularityPicker?.querySelector('[data-dashboard-granularity-trigger]');
      const granularityMenu = granularityPicker?.querySelector('[data-dashboard-granularity-menu]');
      let granularityCloseTimer = 0;
      const closeGranularityPicker = (immediate = false) => {
        if (!granularityPicker || !granularityMenu || !granularityTrigger) return;
        window.clearTimeout(granularityCloseTimer);
        granularityPicker.classList.remove('is-open');
        granularityTrigger.setAttribute('aria-expanded', 'false');
        document.removeEventListener('pointerdown', handleGranularityOutside, true);
        if (immediate) granularityMenu.hidden = true;
        else granularityCloseTimer = window.setTimeout(() => { granularityMenu.hidden = true; }, 150);
      };
      const handleGranularityOutside = event => { if (!granularityPicker?.contains(event.target)) closeGranularityPicker(); };
      const openGranularityPicker = () => {
        if (!granularityPicker || !granularityMenu || !granularityTrigger) return;
        window.clearTimeout(granularityCloseTimer);
        granularityMenu.hidden = false;
        requestAnimationFrame(() => granularityPicker.classList.add('is-open'));
        granularityTrigger.setAttribute('aria-expanded', 'true');
        document.addEventListener('pointerdown', handleGranularityOutside, true);
      };
      granularityTrigger?.addEventListener('click', () => granularityPicker.classList.contains('is-open') ? closeGranularityPicker() : openGranularityPicker());
      granularityPicker?.addEventListener('keydown', event => { if (event.key === 'Escape') { closeGranularityPicker(); granularityTrigger?.focus(); } });
      granularityPicker?.querySelectorAll('[data-dashboard-granularity-option]').forEach(button => button.addEventListener('click', () => {
        state.dashboardGranularity = button.dataset.dashboardGranularityOption;
        saveDashboardPreferences();
        closeGranularityPicker(true);
        void loadDashboard({ quiet: true });
      }));
      dashboardGranularityPickerCleanup = () => { window.clearTimeout(granularityCloseTimer); document.removeEventListener('pointerdown', handleGranularityOutside, true); };
      host.querySelectorAll('[data-dashboard-series]').forEach(card => card.addEventListener('click', () => {
        const key = card.dataset.dashboardSeries;
        if (state.dashboardSeries.has(key) && state.dashboardSeries.size === 1) return;
        if (state.dashboardSeries.has(key)) state.dashboardSeries.delete(key); else state.dashboardSeries.add(key);
        const active = state.dashboardSeries.has(key);
        card.classList.toggle('is-selected', active);
        card.setAttribute('aria-pressed', String(active));
        const check = card.querySelector('.shop-metric-check');
        if (check) check.textContent = active ? '✓' : '';
        host.querySelector(`[data-chart-line="${key}"]`)?.classList.toggle('is-hidden', !active);
        if (key === 'revenue') host.querySelector('[data-chart-area="revenue"]')?.classList.toggle('is-hidden', !active);
      }));
      host.querySelectorAll('[data-dashboard-series]').forEach(card => card.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); card.click(); } }));
      const chartStage = host.querySelector('.shop-chart-stage');
      const chartSvg = host.querySelector('.shop-chart-stage>svg');
      const tooltip = host.querySelector('.shop-chart-tooltip');
      const cursor = host.querySelector('.shop-chart-cursor');
      chartSvg?.addEventListener('mousemove', event => {
        if (!series.length) return;
        const bounds = chartSvg.getBoundingClientRect();
        const chartX = Math.max(18, Math.min(682, (event.clientX - bounds.left) / bounds.width * 700));
        const index = Math.max(0, Math.min(series.length - 1, Math.round((chartX - 18) / 664 * (series.length - 1))));
        const x = 18 + (series.length > 1 ? index * 664 / (series.length - 1) : 0);
        cursor.setAttribute('x1', x); cursor.setAttribute('x2', x); cursor.classList.add('visible');
        const row = series[index];
        tooltip.innerHTML = `<strong>${esc(dashboardBucketTooltip(row.date, state.dashboardGranularity))}</strong><span><i style="--tip:#4285f4"></i>Încasări <b>${money(row.revenue)}</b></span><span><i style="--tip:#f472b6"></i>Retururi (${row.returnsCount}) <b>${money(row.returns)}</b></span><span><i style="--tip:#fbbf24"></i>De încasat <b>${money(row.pending)}</b></span><span><i style="--tip:#a78bfa"></i>Comenzi <b>${row.orders}</b></span>`;
        const stageBounds = chartStage.getBoundingClientRect();
        const pointerX = event.clientX - stageBounds.left;
        const pointerY = event.clientY - stageBounds.top;
        const tooltipWidth = tooltip.offsetWidth || 205;
        const tooltipHeight = tooltip.offsetHeight || 142;
        const gap = 14;
        let tooltipLeft = pointerX + gap;
        if (tooltipLeft + tooltipWidth > stageBounds.width - 8) tooltipLeft = pointerX - tooltipWidth - gap;
        tooltip.style.left = `${Math.max(8, Math.min(stageBounds.width - tooltipWidth - 8, tooltipLeft))}px`;
        tooltip.style.top = `${Math.max(8, Math.min(stageBounds.height - tooltipHeight - 24, pointerY - tooltipHeight / 2))}px`;
        tooltip.classList.add('visible');
      });
      chartSvg?.addEventListener('mouseleave', () => { tooltip?.classList.remove('visible'); cursor?.classList.remove('visible'); });
      host.querySelectorAll('[data-dashboard-order-open]').forEach(button => button.addEventListener('click', async () => {
        state.orderStatusFilter = 'new';
        state.pages.orders = 1;
        window.switchTab('shop-orders');
        await loadOrders();
        await openOrder(button.dataset.dashboardOrderOpen);
      }));
    } catch (error) {
      if (requestId !== state.dashboardRequestId) return;
      if (options.quiet) { host.classList.remove('is-dashboard-refreshing'); toast(error.message || 'Dashboardul nu a putut fi încărcat.', 'error'); }
      else host.innerHTML = `<div class="shop-commerce-error">${esc(error.message || 'Dashboardul nu a putut fi incarcat.')}</div>`;
    }
  }
  function dashboardMetric(label, value, color, values = [], key = '') { const selected = state.dashboardSeries.has(key); return `<article class="${selected ? 'is-selected' : ''}" style="--metric:${color}" data-dashboard-series="${key}" role="button" tabindex="0" aria-pressed="${selected}"><span class="shop-metric-check">${selected ? '✓' : ''}</span><div class="shop-metric-copy"><i></i><small>${esc(label)}</small><strong>${esc(value)}</strong></div>${dashboardSparkline(values, color)}</article>`; }

  async function loadProducts(options = {}) {
    clearTimeout(state.productSearchTimer);
    const requestId = ++state.productLoadRequestId;
    const results = $('shop-products-results');
    if (!results) loading('shop-products-content', 'Se încarcă produsele…');
    else results.setAttribute('aria-busy', 'true');
    const includeMetadata = !state.productFilterGroups || options.refreshMetadata === true;
    try {
      const bootstrap = await window.SHOP_API.loadProductManager({
        page: state.pages.products, page_size: state.pageSizes.products, q: state.productQuery.trim(),
        sort: state.productSort, filters: { ...state.productFilters }, include_metadata: includeMetadata,
      });
      if (requestId !== state.productLoadRequestId) return;
      if (!bootstrap.product_filters_version && (state.productSort !== 'default' || Object.keys(state.productFilters).length)) {
        throw new Error('Actualizează API-ul magazinului pentru a folosi filtrele și sortarea.');
      }
      state.products = Array.isArray(bootstrap.products) ? bootstrap.products : [];
      state.productTotal = Number(bootstrap.total ?? state.products.length);
      state.pages.products = Number(bootstrap.page || state.pages.products || 1);
      if (includeMetadata) {
        for (const key of ['categories', 'brands', 'manufacturers', 'sources']) {
          if (Array.isArray(bootstrap[key])) state[key] = bootstrap[key];
        }
        state.productFilterGroups = window.cubisCatalog.productFilterGroups(state);
        if ($('pm-toggle')) renderProductFilters();
      }
      renderProducts();
    } catch (error) {
      if (requestId !== state.productLoadRequestId) return;
      if (!results) return failure('shop-products-content', error);
      results.innerHTML = `<div class="shop-commerce-error" role="alert">${esc(error.message)} <button type="button" class="pm-reset">Reîncearcă</button></div>`;
      results.querySelector('button').onclick = () => loadProducts();
    } finally {
      if (requestId === state.productLoadRequestId) $('shop-products-results')?.removeAttribute('aria-busy');
    }
  }
  function productExportIcon() {
    return '<img class="excel-icon" src="assets/excel.png" alt="" width="24" height="24" />';
  }
  function showExcelAction(dialog, excel) {
    const button = dialog.querySelector('.shop-nir-registry-download-confirm');
    if (!button) return;
    if (!button.querySelector('.excel-icon')) button.insertAdjacentHTML('afterbegin', productExportIcon());
    button.classList.toggle('is-excel', excel);
  }
  function openProductExport() {
    if ($('shop-product-export-panel')) return;
    const overlay = document.createElement('div');
    overlay.id = 'shop-product-export-panel';
    overlay.className = 'shop-product-export-overlay';
    const sources = [...state.sources, { id: '__unassigned', name: 'Fără sursă asociată', domain: 'Produse fără sursă selectată' }];
    const fields = [
      ['photo', 'Produse și fotografii'],
      ['box', 'Stocuri, vânzări și vizualizări'],
      ['barcode', 'Coduri și furnizori'],
    ];
    overlay.innerHTML = `
      <section class="shop-product-export-panel" role="dialog" aria-modal="true" aria-labelledby="shop-product-export-title">
        <header>
          <i>${productExportIcon()}</i>
          <div><h2 id="shop-product-export-title">Exportă produse</h2><small>Fișier Excel · XLSX</small></div>
          <button type="button" data-export-close aria-label="Închide">${editorIcon('close')}</button>
        </header>
        <p>${state.sources.length ? 'Alege sursele pe care vrei să le incluzi în fișier.' : 'Fișierul va include toate produsele din catalog.'}</p>
        <div class="export-fields">${fields.map(([icon, text]) => `<span>${editorIcon(icon)}${text}</span>`).join('')}</div>
        <div class="export-options" ${state.sources.length ? '' : 'hidden'}>
          <label class="shop-export-source all"><span><strong>Toate sursele</strong></span>
            <input type="checkbox" data-export-all checked /><i></i>
          </label>
          <div class="shop-export-sources">${sources.map(source => `
            <label class="shop-export-source">
              <span><strong>${esc(source.name)}</strong><small>${source.product_count != null ? `${esc(source.product_count)} produse · ` : ''}${esc(source.domain || '')}</small></span>
              <input type="checkbox" data-export-source="${esc(source.id)}" checked aria-label="Exportă ${esc(source.name)}" /><i></i>
            </label>`).join('')}
          </div>
        </div>
        <footer>
          <button type="button" data-export-cancel>Renunță</button>
          <button type="button" class="shop-export-start">${productExportIcon()}Exportă XLSX</button>
        </footer>
      </section>`;
    document.body.appendChild(overlay);
    let busy = false;
    const close = () => { if (!busy) { document.removeEventListener('keydown', keydown); overlay.remove(); $('shop-product-export-trigger')?.focus(); } };
    const keydown = event => {
      if (event.key === 'Escape') close();
      if (event.key !== 'Tab') return;
      const controls = [...overlay.querySelectorAll('button:enabled,input:enabled')].filter(el => el.offsetWidth);
      if (!controls.length) return event.preventDefault();
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keydown);
    overlay.querySelector('[data-export-close]').onclick = close;
    overlay.querySelector('[data-export-cancel]').onclick = close;
    overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
    const choices = [...overlay.querySelectorAll('[data-export-source]')];
    const all = overlay.querySelector('[data-export-all]');
    const start = overlay.querySelector('.shop-export-start');
    all.onchange = () => { choices.forEach(input => { input.checked = all.checked; }); start.disabled = !all.checked; };
    choices.forEach(input => { input.onchange = () => { all.checked = choices.every(item => item.checked); start.disabled = !choices.some(item => item.checked); }; });
    start.onclick = async () => {
      if (busy) return;
      const ids = choices.filter(input => input.checked).map(input => input.dataset.exportSource);
      if (!ids.length) return;
      busy = true;
      const estimate = Math.max(3, sources.reduce((sum, source) => sum + (ids.includes(source.id) ? Number(source.product_count || 0) : 0), 0) * 0.014);
      overlay.querySelector('section').innerHTML = '<div class="shop-product-export-progress" role="status"><div class="shop-export-orbit"><img data-cubis-brand="icon" alt="Cubis Shop" /><i></i></div><small>EXPORT XLSX</small><h2 id="shop-product-export-title">Pregătim catalogul</h2><p data-export-stage>Centralizăm produsele și furnizorii…</p><div class="shop-export-progress-labels"><b data-export-percent>0%</b><span data-export-eta>Estimăm timpul rămas…</span></div><div class="shop-export-track"><i data-export-fill></i></div><p class="shop-export-note">Progres estimat până la primirea fișierului.</p></div>';
      const started = Date.now();
      const showProgress = value => { overlay.querySelector('[data-export-percent]').textContent = `${value}%`; overlay.querySelector('[data-export-fill]').style.width = `${value}%`; };
      const timer = setInterval(() => {
        const seconds = (Date.now() - started) / 1000;
        showProgress(Math.min(92, Math.round(92 * (1 - Math.exp(-seconds / estimate)))));
        overlay.querySelector('[data-export-stage]').textContent = 'Pregătim catalogul XLSX și imaginile produselor…';
        overlay.querySelector('[data-export-eta]').textContent = seconds < estimate ? `Estimare: ~${Math.max(1, Math.ceil(estimate - seconds))} secunde` : 'Catalog mare · procesarea continuă…';
      }, 400);
      try {
        const file = await window.SHOP_API.exportProducts(ids.length === sources.length ? null : ids);
        clearInterval(timer); showProgress(100);
        overlay.querySelector('[data-export-stage]').textContent = `${file.product_count} produse · Export finalizat`;
        overlay.querySelector('[data-export-eta]').textContent = 'Fișierul este pregătit';
        saveNirDownload(file);
        await new Promise(resolve => setTimeout(resolve, 250));
        toast(`Catalogul cu ${file.product_count} produse a fost exportat în XLSX.`);
      } catch (error) { toast(error.message || 'Exportul nu a putut fi finalizat.', 'error'); }
      finally { clearInterval(timer); busy = false; close(); }
    };
    overlay.querySelector('[data-export-close]').focus();
  }

  function openRegistryExport(kind, trigger) {
    if ($('shop-registry-export-panel')) return;
    const titles = { categories: 'Categorii', brands: 'Compatibilități', manufacturers: 'Producători', invoices: 'Facturi emise' };
    if (!titles[kind]) return;
    let overlay;
    let period = 'current_month'; let complete = false; let busy = false;
    if (kind === 'invoices') {
      const template = document.createElement('template');
      template.innerHTML = nirRegistryDownloadModal();
      overlay = template.content.firstElementChild;
      overlay.querySelectorAll('[id]').forEach(node => { node.id = node.id.replace('shop-nir-', 'shop-invoice-export-'); });
      overlay.querySelector('section').setAttribute('aria-labelledby', 'shop-invoice-export-registry-download-title');
      overlay.querySelector('h2').textContent = 'Exportă facturile emise';
      overlay.querySelector('header p').textContent = 'Alege perioada și conținutul exportului. Nu se emit facturi și nu se trimit documente în SPV.';
      overlay.querySelector('.shop-nir-registry-section-title small').textContent = 'Centralizator XLSX cu toate datele și starea SPV în coloana a doua.';
      overlay.querySelector('[data-nir-registry-content="registry"] strong').textContent = 'Doar centralizatorul';
      overlay.querySelector('[data-nir-registry-content="complete"] strong').textContent = 'Centralizator + toate facturile';
      overlay.querySelector('[data-nir-registry-content="complete"] small').textContent = 'ZIP · folder Serie-Număr cu PDF, XLSX și RO_e-Factura XML';
      overlay.querySelector('[data-nir-registry-period="all"] small').textContent = 'Toate facturile, inclusiv retururile';
    } else {
      overlay = document.createElement('div'); overlay.className = 'shop-product-export-overlay';
      overlay.innerHTML = `<section class="shop-product-export-panel" role="dialog" aria-modal="true" aria-labelledby="shop-registry-export-title"><header><i>${productExportIcon()}</i><div><small>CATALOG CUBIS SHOP</small><h2 id="shop-registry-export-title">Exportă ${titles[kind].toLowerCase()}</h2></div><button type="button" data-commerce-close aria-label="Închide">${editorIcon('close')}</button></header><p>Fișierul Excel include toate înregistrările, inclusiv cele inactive, cu starea și numărul produselor asociate. Sigla și logo-ul se preiau din Personalizare → Logo-uri.</p><footer><button type="button" class="shop-export-start">${productExportIcon()} Descarcă XLSX</button></footer></section>`;
    }
    overlay.id = 'shop-registry-export-panel'; overlay.hidden = false; document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('visible'));
    const close = () => { if (!busy) { document.removeEventListener('keydown', keydown); overlay.remove(); trigger?.focus(); } };
    const keydown = event => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', keydown);
    overlay.querySelectorAll('[data-commerce-close]').forEach(button => { button.onclick = close; });
    overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
    const dates = () => period === 'custom'
      ? { from: overlay.querySelector('input[type="date"]')?.value || '', to: overlay.querySelectorAll('input[type="date"]')[1]?.value || '', label: 'perioada aleasă' }
      : nirRegistryPeriodRange(period);
    const update = () => {
      if (kind !== 'invoices') return;
      showExcelAction(overlay, !complete);
      overlay.querySelectorAll('[data-nir-registry-content]').forEach(button => { button.classList.toggle('active', (button.dataset.nirRegistryContent === 'complete') === complete); });
      overlay.querySelectorAll('[data-nir-registry-period]').forEach(button => { button.classList.toggle('active', button.dataset.nirRegistryPeriod === period); });
      overlay.querySelector('.shop-nir-registry-custom').hidden = period !== 'custom';
      const selected = dates();
      overlay.querySelector('.shop-nir-registry-download-summary strong').textContent = `${complete ? 'Arhivă completă' : 'Centralizator Excel'} pentru ${selected.label}`;
      overlay.querySelector('.shop-nir-registry-download-summary p').textContent = selected.from && selected.to ? `${selected.from} — ${selected.to}` : period === 'custom' ? 'Completează ambele date.' : 'Toate facturile emise, inclusiv retururile.';
    };
    overlay.querySelectorAll('[data-nir-registry-content]').forEach(button => { button.onclick = () => { complete = button.dataset.nirRegistryContent === 'complete'; update(); }; });
    overlay.querySelectorAll('[data-nir-registry-period]').forEach(button => { button.onclick = () => { period = button.dataset.nirRegistryPeriod; update(); }; });
    overlay.querySelectorAll('input[type="date"]').forEach(input => { input.onchange = update; });
    update();
    overlay.querySelector('.shop-nir-registry-download-confirm, .shop-export-start').onclick = async () => {
      if (busy) return;
      const selected = dates();
      if (kind === 'invoices' && period === 'custom' && (!selected.from || !selected.to || selected.from > selected.to)) { toast('Completează un interval valid, în ordine cronologică.', 'error'); return; }
      busy = true;
      const section = overlay.querySelector('section'); section.className = 'shop-product-export-panel';
      section.removeAttribute('aria-labelledby'); section.setAttribute('aria-label', 'Export în curs');
      section.innerHTML = '<div class="shop-product-export-progress"><div class="shop-export-orbit"><img data-cubis-brand="icon" alt="Cubis Shop" /><i></i></div><small>EXPORT CUBIS SHOP CRM</small><h2>Pregătim fișierele</h2><p data-stage></p><div class="shop-export-progress-labels"><b data-percent>0%</b><span data-eta>Estimăm timpul rămas…</span></div><div class="shop-export-track"><i data-fill></i></div><p class="shop-export-note">Progres estimat până la primirea fișierului.</p></div>';
      section.querySelector('[data-stage]').textContent = kind === 'invoices' && complete ? 'Centralizator, PDF, XLSX și XML pentru fiecare factură.' : `Centralizăm ${titles[kind].toLowerCase()} în XLSX.`;
      const estimate = Math.max(3, kind === 'invoices' && complete ? state.invoices.length * 1.1 : 3);
      const started = Date.now();
      const show = value => { section.querySelector('[data-percent]').textContent = `${value}%`; section.querySelector('[data-fill]').style.width = `${value}%`; };
      const timer = setInterval(() => {
        const seconds = (Date.now() - started) / 1000; show(Math.min(92, Math.round(92 * (1 - Math.exp(-seconds / estimate)))));
        section.querySelector('[data-eta]').textContent = seconds < estimate ? `Estimare: ~${Math.max(1, Math.ceil(estimate - seconds))} secunde` : 'Procesarea continuă…';
      }, 400);
      try {
        const file = kind === 'invoices' ? await window.SHOP_API.exportInvoiceRegistry(selected.from, selected.to, complete) : await window.SHOP_API.exportCatalog(kind);
        clearInterval(timer); show(100); section.querySelector('[data-stage]').textContent = `${file.item_count} înregistrări · Export finalizat`;
        saveNirDownload(file); await new Promise(resolve => setTimeout(resolve, 200)); toast('Exportul a fost descărcat.');
      } catch (error) { toast(error.message || 'Exportul nu a putut fi finalizat.', 'error'); }
      finally { clearInterval(timer); busy = false; close(); }
    };
    overlay.querySelector('[data-commerce-close]')?.focus();
  }

  function catalogRow(product) {
    const id = esc(product.id);
    const price = product.promotion_price ?? product.sale_price ?? product.price;
    const original = product.price_before_promotion ?? product.price;
    const unlimited = product.stock_mode === 'unlimited';
    const count = Number(product.stock_quantity);
    const stockState = unlimited ? 'unlimited' : count <= 0 ? 'empty-stock' : count <= product.low_stock_threshold ? 'low' : 'available';
    const unit = String(product.unit_of_measure || 'buc').trim();
    const stock = unlimited ? 'Nelimitat' : count <= 0 ? 'Epuizat' : `${quantity(count)} ${esc(unit)}`;
    const photo = product.images?.[0];
    const url = '/magazin/produs/' + (product.slug || '');
    return `<tr data-product-open="${id}">
      <td><button class="catalog-product" type="button" data-open-details="${id}" title="${esc(product.name)}&#10;${esc(url)}">
        <span class="catalog-photo">${photo?.url ? productPicture(photo, 'shop-product-gallery-image') : editorIcon('box')}</span>
        <span class="catalog-copy"><strong>${esc(product.name)}</strong>
          <span class="catalog-meta"><b>${esc(product.sku || 'Fără SKU')}</b><span>${esc(product.source_domain || 'cubisshop.ro')}</span>${product.is_featured ? editorIcon('star') : ''}</span>
        </span>
      </button></td>
      <td><div class="catalog-price">${money(price)}${Number(original) > Number(price) ? `<del>${money(original)}</del>` : ''}</div></td>
      <td><div class="catalog-stock ${stockState}">${stock}${stockState === 'low' ? '<span>Stoc mic</span>' : ''}</div></td>
      <td>${smartBillWarehouseBadge(product)}</td>
      <td><span class="catalog-status ${product.is_active ? 'online' : ''}">${product.is_active ? 'Activ' : 'Inactiv'}</span></td>
      <td><span class="shop-product-row-actions">
        <button type="button" class="commerce-icon edit" data-product-edit="${id}" title="Editează" aria-label="Editează produsul"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button>
        <button type="button" class="commerce-icon delete" data-product-delete="${id}" title="Șterge" aria-label="Șterge produsul"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 10v6M14 10v6"/></svg></button>
      </span></td>
    </tr>`;
  }

  function changeProductList(delay = 0) {
    state.pages.products = 1;
    state.productLoadRequestId++;
    clearTimeout(state.productSearchTimer);
    $('shop-products-results')?.setAttribute('aria-busy', 'true');
    if (delay) state.productSearchTimer = setTimeout(() => loadProducts(), delay);
    else void loadProducts();
  }

  function renderProductFilters() {
    window.renderShopListFilters({
      host: $('shop-products-content'), groups: state.productFilterGroups || [],
      filters: state.productFilters, expanded: state.productFiltersOpen, wireInput: wireKeyboardInputRecovery,
      onToggle: open => { state.productFiltersOpen = open; renderProductFilters(); },
      onChange: filters => { state.productFilters = filters; renderProductFilters(); changeProductList(); },
    });
  }

  function mountProductTools(host) {
    host.innerHTML = `<section class="pm-tools" aria-label="Instrumente catalog">
      <div class="pm-bar">
        <div class="pm-total" aria-live="polite">${editorIcon('box')}<b></b><span></span></div>
        <label class="pm-query">${editorIcon('search')}<input id="shop-products-search" type="search" autocomplete="off" spellcheck="false"
          aria-label="Caută produse" placeholder="Nume, SKU, EAN, model sau compatibilitate" /></label>
        <label class="pm-order">${editorIcon('sortList')}<select id="pm-sort" aria-label="Sortează produsele">${window.cubisCatalog.productSorts.map(([id, label]) => `<option value="${id}">${esc(label)}</option>`).join('')}</select>${editorIcon('down')}</label>
        <button id="pm-toggle" class="pm-toggle" type="button" aria-controls="pm-filter-panel" aria-expanded="false"></button>
        <button type="button" id="shop-product-export-trigger" class="shop-product-export-trigger" aria-label="Exportă XLSX" title="Exportă catalogul după sursă">${productExportIcon()}<span>Exportă XLSX</span></button>
      </div>
      <div id="pm-filter-panel" class="pm-filter-panel" hidden></div><div id="pm-active" class="pm-active" hidden></div>
    </section><div id="shop-products-results"></div>`;
    const search = $('shop-products-search');
    const sort = $('pm-sort');
    search.value = state.productQuery;
    sort.value = state.productSort;
    wireKeyboardInputRecovery(search);
    search.oninput = () => {
      state.productQuery = search.value;
      sort.options[0].text = search.value.trim() ? 'Relevanță' : 'Ordine implicită';
      changeProductList(search.value.trim() ? 220 : 0);
    };
    search.onkeydown = event => {
      if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); changeProductList(); }
    };
    sort.onchange = () => { state.productSort = sort.value; changeProductList(); };
    $('shop-product-export-trigger').onclick = openProductExport;
    renderProductFilters();
  }

  function renderProducts() {
    const host = $('shop-products-content');
    if (!$('shop-products-search') || !$('shop-products-results')) mountProductTools(host);
    const pageCount = Math.max(1, Math.ceil(state.productTotal / state.pageSizes.products));
    const rows = state.products.map(catalogRow).join('');
    const narrowed = Boolean(state.productQuery.trim() || Object.keys(state.productFilters).length);
    const countLabel = narrowed
      ? (state.productTotal === 1 ? 'rezultat' : 'rezultate')
      : (state.productTotal === 1 ? 'produs' : 'produse');
    host.querySelector('.pm-total b').textContent = String(state.productTotal);
    host.querySelector('.pm-total span').textContent = countLabel;
    const sort = $('pm-sort');
    sort.options[0].text = state.productQuery.trim() ? 'Relevanță' : 'Ordine implicită';
    sort.value = state.productSort;
    const heading = (field, title) => {
      const active = state.productSort.startsWith(field + '_');
      const descending = active && state.productSort.endsWith('_desc');
      return `<th aria-sort="${active ? (descending ? 'descending' : 'ascending') : 'none'}"><button type="button" class="pm-heading" data-sort="${field}_${active && !descending ? 'desc' : 'asc'}">${title}${editorIcon(active ? (descending ? 'downArrow' : 'upArrow') : 'sortList')}</button></th>`;
    };
    const results = $('shop-products-results');
    results.innerHTML = rows ? `<div class="shop-commerce-table-wrap"><table class="shop-commerce-table products" aria-label="Catalog produse"><thead><tr>${heading('name', 'Produs')}${heading('price', 'Preț')}${heading('stock', 'Stoc online')}<th>Gestiune SmartBill</th><th>Status</th><th>Acțiuni</th></tr></thead><tbody>${rows}</tbody></table></div>${pagination('products', state.productTotal, state.pages.products, pageCount, state.pageSizes.products)}`
      : narrowed ? `<div class="pm-empty">${editorIcon('search')}<strong>Niciun produs găsit</strong><span>Verifică termenii căutării sau elimină un filtru.</span><button type="button" class="pm-reset">Resetează căutarea și filtrele</button></div>`
      : empty('Catalogul nu conține produse', 'Adaugă primul produs pentru a începe.');
    results.querySelectorAll('[data-sort]').forEach(button => button.onclick = () => {
      state.productSort = sort.value = button.dataset.sort;
      changeProductList();
    });
    const reset = results.querySelector('.pm-reset');
    if (reset) reset.onclick = () => {
      state.productFilters = {};
      state.productQuery = '';
      $('shop-products-search').value = '';
      $('shop-products-search').focus();
      renderProductFilters();
      changeProductList();
    };
    host.querySelectorAll('[data-open-details]').forEach(button => button.addEventListener('click', () => openProductDetail(button.dataset.openDetails)));
    $('shop-products-content').querySelectorAll('[data-product-edit]').forEach(button => button.addEventListener('click', () => openProduct(button.dataset.productEdit)));
    $('shop-products-content').querySelectorAll('[data-product-delete]').forEach(button => button.addEventListener('click', () => deleteProduct(button.dataset.productDelete)));
    $('shop-products-content').querySelectorAll('[data-product-open]').forEach(row => row.addEventListener('click', event => { if (!event.target.closest('button')) openProductDetail(row.dataset.productOpen); }));
    bindPagination('shop-products-content', 'products', loadProducts);
  }
  function isSmartBillProductLinked(product) {
    return product.smartbill_link_status === 'linked' && Boolean(product.smartbill_product_id);
  }
  function smartBillAssociationMark(label = 'SmartBill') {
    return `<small class="smartbill-association-mark"><img src="assets/smartbill-logo.png" alt="" /><span>${esc(label)}</span></small>`;
  }
  function stockBadge(product) {
    const smartBill = isSmartBillProductLinked(product);
    if (product.stock_mode === 'unlimited') return `<span class="commerce-stock unlimited">Nelimitat${smartBill ? smartBillAssociationMark('Asociat') : ''}</span>`;
    const low = product.stock_quantity <= product.low_stock_threshold;
    return `<span class="commerce-stock ${low ? 'low' : ''}">${product.stock_quantity} buc.${low ? ' · stoc mic' : ''}${smartBill ? smartBillAssociationMark('SmartBill') : ''}</span>`;
  }
  function smartBillWarehouseBadge(product) {
    const linked = isSmartBillProductLinked(product);
    const warehouse = String(product.smartbill_warehouse_name || '').trim();
    if (!linked) return '<span class="catalog-warehouse unlinked">Neasociat</span>';
    return `<span class="catalog-warehouse" title="Gestiune SmartBill · ${esc(warehouse || 'Asociată')}"><img src="assets/smartbill-logo.png" alt=""><span>${esc(warehouse || 'Asociată')}</span></span>`;
  }
  async function openProductDetail(id, options = {}) {
    const detailModal = $('shop-product-detail-modal');
    const preserveLayer = !detailModal.hidden && detailModal.classList.contains('over-order');
    detailModal.classList.toggle('over-order', options.overOrder === true || (options.overOrder == null && preserveLayer));
    state.pages.productSales = 1;
    state.pages.productReviews = 1;
    state.pages.productPurchases = 1;
    $('shop-product-detail-edit').disabled = true;
    $('shop-product-detail-title').textContent = 'Se încarcă…';
    $('shop-product-detail-code').textContent = '—';
    $('shop-product-detail-content').innerHTML = '<div class="shop-commerce-loading">Se încarcă fișa produsului…</div>';
    openModal('shop-product-detail-modal');
    try {
      const detail = await window.SHOP_API.getProductStats(id);
      state.productDetail = detail;
      $('shop-product-detail-edit').disabled = false;
      $('shop-product-detail-title').textContent = detail.product.name;
      $('shop-product-detail-code').textContent = detail.product.sku || detail.product.supplier_product_code || 'FĂRĂ COD';
      renderProductDetail(options.tab);
    } catch (error) { $('shop-product-detail-content').innerHTML = `<div class="shop-commerce-error">${esc(error.message)}</div>`; }
  }
  function renderProductDetail(selected = 'summary') {
    const detail = state.productDetail;
    if (!detail) return;
    const product = detail.product;
    const productCode = String(product.sku || product.supplier_product_code || '').trim() || 'FĂRĂ COD';
    const price = product.promotion_price ?? product.sale_price ?? product.price;
    const original = product.price_before_promotion ?? product.price;
    const productIdentity = `<div class="shop-product-detail-identity">
      <span>${editorIcon('hash')} ${esc(productCode)}</span>
      ${product.ean ? `<span>${editorIcon('barcode')} EAN ${esc(product.ean)}</span>` : ''}
    </div>`;
    const gallery = product.images.length ? `
      <div class="sheet-photo" role="img" aria-label="Fotografia principală" style="${imageBackground(product.images[0], 'contain')}"></div>
      ${product.images.length > 1 ? `<div class="sheet-thumbs">${product.images.map((image, index) =>
        `<button type="button" data-sheet-image="${index}" aria-pressed="${index === 0}" aria-label="${index === 0 ? 'Fotografia principală' : 'Fotografia ' + (index + 1)}" style="${imageBackground(image, 'contain')}"></button>`
      ).join('')}</div>` : ''}` : `<div class="sheet-photo empty">${editorIcon('photo')}Fără fotografii</div>`;
    const salesPage = pageData(Array.isArray(detail.orders) ? detail.orders : [], 'productSales', PRODUCT_SALES_PAGE_SIZE_OPTIONS);
    const reviewsPage = pageData(Array.isArray(detail.reviews) ? detail.reviews : [], 'productReviews', [5]);
    const purchaseRows = Array.isArray(detail.purchase_history?.items) ? detail.purchase_history.items : [];
    const purchasesPage = pageData(purchaseRows, 'productPurchases', [5]);
    const orders = salesPage.items.map((order, index) => {
      const salePrice = Number(order.unit_price || 0);
      return `<tr data-product-sale-order="${esc(order.id)}" style="--product-sale-index:${index}"><td><strong>${esc(order.order_number)}</strong><small>${esc(order.created_at)}</small><em>${esc(order.customer_display_name || orderCustomerDisplayName(order))}</em></td><td>${order.quantity} buc.</td><td><b>${money(salePrice)}</b><small>pe bucată</small></td><td><span class="commerce-pill" style="--pill:${statusColors[order.status] || '#aaa'}">${esc(statusLabels[order.status] || order.status)}</span></td></tr>`;
    }).join('');
    const reviews = reviewsPage.items.map((review, index) => `<article class="shop-detail-review" style="--product-review-index:${index}"><header><div><strong>${esc(review.customer_name)}</strong>${review.verified_purchase ? '<em class="shop-review-verified">✓ ACHIZIȚIE VERIFICATĂ</em>' : review.review_source && review.review_source !== 'cubisshop.ro' ? `<em class="shop-review-source">Sursa: ${esc(review.review_source)}</em>` : ''}<small>${'★'.repeat(review.rating)}${'☆'.repeat(5 - review.rating)} · ${esc(review.created_at)}</small></div><button type="button" class="danger" data-detail-review-delete="${review.id}" aria-label="Șterge recenzia">${editorIcon('trash')}</button></header><p>${esc(review.message)}</p><label>Răspunsul magazinului<textarea rows="3" data-detail-review-reply="${review.id}">${esc(review.admin_reply || '')}</textarea></label><button type="button" class="btn-primary" data-detail-review-save="${review.id}">${editorIcon('reply')}Salvează răspunsul</button></article>`).join('') || '<p class="shop-detail-empty">Produsul nu are încă recenzii.</p>';
    const soldUnits = Number(detail.units_sold || 0);
    const averageSalePrice = soldUnits ? Number(detail.revenue || 0) / soldUnits : 0;
    const averageAcquisitionPrice = Number(detail.purchase_history?.statistics?.weighted_average_gross_unit_cost_ron || 0);
    const averageProfit = soldUnits ? Number(detail.profit || 0) / soldUnits : 0;
    const reviewAverage = Number(product.review_average || 0);
    const supplierManaged = String(product.source_domain || '').toLowerCase() === 'boomag.ro';
    const accountingTracked = product.is_accounting_stock_tracked !== false && Number(product.is_accounting_stock_tracked ?? 1) !== 0;
    const smartBillLinked = isSmartBillProductLinked(product);
    const smartBillWarehouse = String(product.smartbill_warehouse_name || '').trim();
    const stockOverview = `<section class="shop-detail-stock-overview">
      <div class="sheet-headline">
        <div><small>Preț pe site</small><strong>${money(price)}</strong>${Number(original) > Number(price) ? `<del>${money(original)}</del>` : ''}</div>
        <span class="sheet-status ${product.is_active ? 'online' : ''}">${product.is_active ? 'Activ' : 'Inactiv'}</span>
      </div>
      <div class="sheet-inventory">${editorIcon('box')}<span>Stoc online</span><b>${product.stock_mode === 'unlimited' ? 'Nelimitat' : quantity(product.stock_quantity) + ' ' + esc(product.unit_of_measure || 'buc')}</b></div>
      <div class="sheet-inventory"><img src="assets/smartbill-logo.png" alt=""><span>Gestiune SmartBill</span><b>${esc(smartBillLinked ? (smartBillWarehouse || 'Asociată') : 'Neasociată')}</b></div>
      ${supplierManaged ? `<div class="sheet-inventory">${editorIcon('truck')}<span>Stoc Boomag</span><b>${quantity(product.supplier_stock_quantity)} buc.</b></div>` : ''}
      ${productIdentity}
    </section>`;
    const numberedPagination = (key, total, page, pageCount, sectionId) => { const labels = { productReviews: 'recenzii', productSales: 'comenzi', productPurchases: 'achizitii' }; return `<nav class="shop-customer-pagination compact shop-product-detail-pagination" aria-label="Paginare"><button type="button" class="direction" data-product-detail-page="${page - 1}" data-product-detail-key="${key}" data-product-detail-section="${sectionId}" ${page === 1 ? 'disabled' : ''} aria-label="Pagina anterioară">${editorIcon('left')}</button>${customerPaginationItems(pageCount, page).map(item => item === '…' ? '<span>…</span>' : `<button type="button" data-product-detail-page="${item}" data-product-detail-key="${key}" data-product-detail-section="${sectionId}" class="${item === page ? 'active' : ''}">${item}</button>`).join('')}<button type="button" class="direction" data-product-detail-page="${page + 1}" data-product-detail-key="${key}" data-product-detail-section="${sectionId}" ${page === pageCount ? 'disabled' : ''} aria-label="Pagina următoare">${editorIcon('right')}</button><small>${total} ${labels[key] || 'inregistrari'}</small></nav>`; };
    const salesPagination = numberedPagination('productSales', detail.orders.length, salesPage.page, salesPage.pageCount, 'shop-product-sales-section');
    const reviewsPagination = numberedPagination('productReviews', detail.reviews.length, reviewsPage.page, reviewsPage.pageCount, 'shop-product-reviews-section');
    const purchasesPagination = numberedPagination('productPurchases', purchaseRows.length, purchasesPage.page, purchasesPage.pageCount, 'shop-product-purchases-section');
    const referencesBySupplier = new Map();
    const aliasesBySupplier = new Map();
    const addSupplierAlias = (key, type, rawValue) => {
      const value = String(rawValue || '').trim();
      if (!value) return;
      const aliases = aliasesBySupplier.get(key) || [];
      if (!aliases.some(alias => alias.type === type && alias.value.toLocaleLowerCase('ro-RO') === value.toLocaleLowerCase('ro-RO'))) aliases.push({ type, value });
      aliasesBySupplier.set(key, aliases);
    };
    (detail.supplier_references || []).forEach(reference => {
      const key = reference.supplier_id || String(reference.supplier_name || '').trim().toLocaleLowerCase('ro-RO');
      const current = referencesBySupplier.get(key);
      if (!current || reference.is_primary_for_supplier || (!current.last_confirmed_at && reference.last_confirmed_at)) referencesBySupplier.set(key, reference);
      (reference.aliases || []).forEach(alias => addSupplierAlias(key, alias.type, alias.value));
      addSupplierAlias(key, 'code', reference.supplier_product_code_original);
      addSupplierAlias(key, 'name', reference.supplier_product_name);
      addSupplierAlias(key, 'ean', reference.supplier_ean);
    });
    const purchasedSuppliers = new Map();
    (detail.purchase_history?.items || []).forEach(purchase => {
      const supplierName = supplierDisplayName(purchase, 'Furnizor');
      const key = purchase.supplier_id || supplierName.toLocaleLowerCase('ro-RO');
      addSupplierAlias(key, 'code', purchase.supplier_code);
      addSupplierAlias(key, 'name', purchase.supplier_product_name);
      addSupplierAlias(key, 'ean', purchase.supplier_ean);
      const current = purchasedSuppliers.get(key);
      if (current) { current.purchase_count += 1; current.aliases = aliasesBySupplier.get(key) || current.aliases; return; }
      const reference = referencesBySupplier.get(key);
      purchasedSuppliers.set(key, { supplier_name: supplierName, is_active: reference?.is_active !== false, purchase_count: 1, last_confirmed_price_ron: purchase.gross_unit_cost_ron || reference?.last_confirmed_price_ron || null, last_confirmed_at: purchase.reception_date || reference?.last_confirmed_at || null, aliases: aliasesBySupplier.get(key) || [] });
    });
    const supplierRows = purchasedSuppliers.size ? [...purchasedSuppliers.entries()].map(([key, value]) => value) : [...referencesBySupplier.entries()].map(([key, reference]) => ({ ...reference, purchase_count: reference.last_confirmed_at ? 1 : 0, aliases: aliasesBySupplier.get(key) || [] }));
    const references = supplierRows.map(reference => {
      const invoiceNames = (reference.aliases || []).filter(alias => alias.type === 'name').map(alias => alias.value);
      const supplierCodes = (reference.aliases || []).filter(alias => alias.type === 'code').map(alias => alias.value);
      const aliasSummary = [`Pe factura: ${invoiceNames.join(', ')}`, `Cod: ${supplierCodes.join(', ')}`].filter(part => !part.endsWith(': ')).join(' · ');
      return `<article class="shop-detail-supplier-ref supplier-only ${reference.is_active === false ? 'inactive' : ''}"><span class="shop-detail-ref-icon">${supplierIconSvg('building')}</span><div><span class="shop-detail-ref-head"><strong>${esc(supplierDisplayName(reference, 'Furnizor'))}</strong><b>CUMPARAT PRIN NIR</b></span><span class="shop-detail-ref-data"><small>${reference.purchase_count ? `${reference.purchase_count} ${reference.purchase_count === 1 ? 'receptie confirmata' : 'receptii confirmate'}` : 'Furnizor asociat produsului'}</small></span>${aliasSummary ? `<small class="shop-detail-ref-aliases">${esc(aliasSummary)}</small>` : ''}<em>${reference.last_confirmed_price_ron ? `Ultimul cost cu TVA ${money(reference.last_confirmed_price_ron)}${reference.last_confirmed_at ? ` · ${esc(reference.last_confirmed_at)}` : ''}` : 'Fara cost confirmat'}</em></div></article>`;
    }).join('') || '<p class="shop-detail-empty">Produsul nu are furnizori in istoricul NIR.</p>';
    const history = purchasesPage.items.map(item => `<tr><td><strong>${esc(item.nir_number)}</strong><small>${esc(item.reception_date)}</small></td><td>${esc(supplierDisplayName(item, '—'))}</td><td>${esc(item.supplier_code || '—')}</td><td>${esc(item.stock_quantity)}</td><td><strong>${money(item.gross_unit_cost_ron || 0)}</strong><small>TVA inclus / unitate</small></td></tr>`).join('') || '<tr><td colspan="5">Nu exista achizitii confirmate.</td></tr>';
    const tabs = [['summary', 'box', 'Sumar'], ['orders', 'list', 'Comenzi'], ['reviews', 'reply', 'Recenzii']];
    const metrics = [
      ['money', 'Total vânzări', money(detail.revenue)], ['tag', 'Preț mediu', money(averageSalePrice)],
      ['box', 'Bucăți vândute', soldUnits], ['eye', 'Vizualizări', product.view_count || 0],
      ['reply', 'Recenzii', detail.reviews.length], ['star', 'Notă medie', reviewAverage ? reviewAverage.toFixed(1) + ' / 5' : '—'],
    ];
    const content = $('shop-product-detail-content');
    content.innerHTML = `
      <nav class="sheet-tabs" aria-label="Fișa produsului">${tabs.map(([key, symbol, label]) =>
        `<button type="button" data-sheet-tab="${key}" aria-controls="sheet-${key}">${editorIcon(symbol)}${label}</button>`
      ).join('')}</nav>
      <section id="sheet-summary" class="sheet-panel">
        <div class="sheet-overview">
          <div class="sheet-gallery">${gallery}</div>
          <div class="sheet-summary">
            ${stockOverview}
            <div class="sheet-metrics">${metrics.map(([icon, name, value]) =>
              `<article><small>${editorIcon(icon)}${name}</small><strong>${esc(value)}</strong></article>`
            ).join('')}</div>
          </div>
        </div>
      </section>
      <section id="sheet-orders" class="sheet-panel" hidden>
        <div id="shop-product-sales-section">
          <div class="shop-commerce-table-wrap">
            <table class="shop-commerce-table shop-product-sales-table">
              <thead><tr><th>Număr comandă</th><th>Cantitate</th><th>Preț de vânzare</th><th>Status</th></tr></thead>
              <tbody>${orders || '<tr><td colspan="4">Produsul nu apare în nicio comandă.</td></tr>'}</tbody>
            </table>
          </div>
          ${salesPage.pageCount > 1 ? salesPagination : ''}</div>
      </section>
      <section id="sheet-reviews" class="sheet-panel" hidden>
        <div id="shop-product-reviews-section"><div class="shop-detail-reviews">${reviews}</div>${reviewsPage.pageCount > 1 ? reviewsPagination : ''}</div>
      </section>`;
    function showTab(tab) {
      content.querySelectorAll('[data-sheet-tab]').forEach(button => {
        const active = button.dataset.sheetTab === tab;
        button.setAttribute('aria-pressed', String(active));
        $(button.getAttribute('aria-controls')).hidden = !active;
      });
      content.scrollTop = 0;
    }
    content.querySelectorAll('[data-sheet-tab]').forEach(button => button.onclick = () => showTab(button.dataset.sheetTab));
    showTab(selected);
    content.querySelectorAll('[data-sheet-image]').forEach(button => button.onclick = () => {
      const photo = content.querySelector('.sheet-photo');
      photo.style.cssText = button.style.cssText;
      photo.setAttribute('aria-label', button.getAttribute('aria-label'));
      content.querySelectorAll('[data-sheet-image]').forEach(item => item.setAttribute('aria-pressed', String(button === item)));
    });
    $('shop-product-detail-content').querySelectorAll('[data-ref-primary],[data-ref-active]').forEach(button => button.addEventListener('click', async () => {
      const id = button.dataset.refPrimary || button.dataset.refActive;
      const reference = (detail.supplier_references || []).find(item => item.id === id);
      if (!reference) return;
      try {
        await window.SHOP_API.updateSupplierProductReference(id, button.dataset.refPrimary ? { row_version: reference.row_version, is_primary_for_supplier: true } : { row_version: reference.row_version, is_active: !reference.is_active });
        await openProductDetail(product.id);
      } catch (error) { toast(error.message || 'Asocierea nu a putut fi actualizata.', 'error'); }
    }));
    $('shop-product-detail-content').querySelectorAll('[data-product-detail-key]').forEach(button => button.addEventListener('click', () => {
      if (button.disabled) return;
      const key = button.dataset.productDetailKey;
      state.pages[key] = Number(button.dataset.productDetailPage || 1);
      renderProductDetail(key === 'productSales' ? 'orders' : 'reviews');
    }));
    $('shop-product-detail-content').querySelectorAll('[data-product-sale-order]').forEach(row => row.addEventListener('click', () => { closeModal('shop-product-detail-modal'); setTimeout(() => openOrder(row.dataset.productSaleOrder), 190); }));
    $('shop-product-detail-content').querySelectorAll('[data-detail-review-save]').forEach(button => button.addEventListener('click', async () => { try { const id = button.dataset.detailReviewSave; const reply = $(`shop-product-detail-content`).querySelector(`[data-detail-review-reply="${id}"]`).value; await window.SHOP_API.replyProductReview(id, reply); toast('Răspunsul a fost salvat.'); await openProductDetail(product.id, { tab: 'reviews' }); } catch (error) { toast(error.message, 'error'); } }));
    $('shop-product-detail-content').querySelectorAll('[data-detail-review-delete]').forEach(button => button.addEventListener('click', async () => { if (!confirm('Stergi aceasta recenzie de pe site?')) return; try { await window.SHOP_API.deleteProductReview(button.dataset.detailReviewDelete); toast('Recenzia a fost ștearsă.'); await openProductDetail(product.id, { tab: 'reviews' }); } catch (error) { toast(error.message, 'error'); } }));
  }
  function detailMetric(label, value, accent = false) { return `<article class="${accent ? 'accent' : ''}"><small>${esc(label)}</small><strong>${esc(value)}</strong></article>`; }

  function verifiedProductUnit() {
    const lookup = state.smartBillSkuLookup;
    if (!['verified', 'linked'].includes(lookup?.status) || lookup.sku !== $('shop-product-sku').value.trim()) return '';
    return String(lookup.match?.measuring_unit || '').trim();
  }

  function selectProductUnit(unit) {
    if (!unit || unit.length > 20) return;
    const input = $('shop-product-unit');
    input.value = unit;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function renderProductUnit() {
    const current = $('shop-product-unit').value.trim() || 'buc';
    $('pe-price-unit').textContent = '/ ' + current;
    $('pe-unit-tip').textContent = current === 'SET' ? 'Prețul se aplică întregului set' : 'Alege SET dacă vinzi un pachet';
    document.querySelectorAll('[data-product-unit]').forEach(button => {
      button.setAttribute('aria-pressed', String(current === button.dataset.productUnit));
    });
    const unit = verifiedProductUnit();
    const difference = $('pe-unit-difference');
    difference.hidden = !unit || unit === current;
    difference.querySelector('span').textContent = difference.hidden ? '' : `În SmartBill, UM pentru acest SKU este „${unit}”.`;
    $('pe-unit-use-smartbill').hidden = unit.length > 20;
  }

  function renderSmartBillProductLink() {
    const status = $('shop-smartbill-product-status');
    const match = $('shop-smartbill-product-match');
    const stock = $('shop-smartbill-product-stock');
    const feedback = $('shop-product-sku-feedback');
    const feedbackText = $('shop-product-sku-feedback-text');
    if (!status || !match || !stock) return;
    renderProductUnit();
    const sku = String($('shop-product-sku')?.value || '').trim();
    const saved = state.editingProduct && state.editingProduct.smartbill_link_status === 'linked' && state.editingProduct.smartbill_sku === sku;
    const lookup = state.smartBillSkuLookup;
    const pending = state.smartBillBusy === 'sku';
    const found = ['verified', 'linked'].includes(lookup?.status);
    const warehouseSelected = Boolean(String($('shop-smartbill-product-warehouse')?.value || '').trim());
    const readyToAssociate = found && warehouseSelected;
    const kind = pending ? 'pending' : saved ? 'linked' : found ? (warehouseSelected ? 'pending' : 'missing') : ['ambiguous', 'not_found'].includes(lookup?.status) ? 'missing' : 'idle';
    status.className = kind;
    status.textContent = pending ? 'Se verifică' : saved ? 'Asociat' : readyToAssociate ? 'Găsit · salvează' : found ? 'Alege gestiunea' : lookup?.status === 'ambiguous' ? 'SKU ambiguu' : lookup?.status === 'not_found' ? 'Negăsit' : 'În așteptare';
    match.innerHTML = lookup?.match
      ? `<strong>${esc(lookup.match.name)}</strong><small>Unitate SmartBill · ${esc(lookup.match.measuring_unit || $('shop-product-unit')?.value || 'buc')}</small>`
      : saved
        ? `<strong>${esc(state.editingProduct.name)}</strong><small>Asociere SmartBill salvată</small>`
        : lookup?.status === 'not_found'
          ? `<span>Niciun produs SmartBill nu corespunde SKU-ului „${esc(sku)}”.</span>`
          : lookup?.status === 'ambiguous'
            ? '<span>Există mai multe rezultate pentru acest SKU. Folosește un cod unic.</span>'
            : '<span>Introdu un SKU pentru verificare exactă în SmartBill.</span>';
    match.hidden = !lookup?.match && !saved;
    stock.textContent = lookup?.stock
      ? `Stoc în ${lookup.stock.warehouse_name || lookup.warehouse?.name}: ${quantity(lookup.stock.quantity)} ${lookup.match?.measuring_unit || $('shop-product-unit')?.value || 'buc'}`
      : saved && state.editingProduct?.smartbill_stock_quantity != null
        ? `Ultimul stoc SmartBill salvat: ${quantity(state.editingProduct.smartbill_stock_quantity)}`
        : '';
    if (feedback && feedbackText) {
      let feedbackKind = 'idle';
      let message = 'Introdu un SKU pentru verificare în SmartBill.';
      if (!state.smartBillSettings?.read_enabled) message = 'Verificarea SmartBill nu este disponibilă momentan.';
      else if (!sku) message = 'Introdu un SKU pentru verificare în SmartBill.';
      else if (pending) { feedbackKind = 'pending'; message = 'Căutăm SKU-ul în SmartBill…'; }
      else if (saved) { feedbackKind = 'found'; message = 'Produs găsit și asociat în SmartBill.'; }
      else if (found && !warehouseSelected) { feedbackKind = 'missing'; message = 'Produs găsit. Alege gestiunea SmartBill pentru a putea salva asocierea.'; }
      else if (found) { feedbackKind = 'pending'; message = `Produs găsit în SmartBill${lookup?.match?.name ? `: ${lookup.match.name}` : ''}. Asocierea va fi confirmată când salvezi produsul.`; }
      else if (lookup?.status === 'ambiguous') { feedbackKind = 'missing'; message = 'SKU-ul nu este unic în SmartBill. Verifică valoarea introdusă.'; }
      else if (lookup?.status === 'not_found') { feedbackKind = 'missing'; message = `Produsul cu SKU „${sku}” nu a fost găsit în SmartBill.`; }
      feedback.className = `shop-sku-feedback ${feedbackKind}`;
      feedbackText.textContent = message;
    }
  }

  function scheduleSmartBillProductLookup() {
    clearTimeout(state.smartBillSkuTimer);
    const sku = String($('shop-product-sku')?.value || '').trim();
    const warehouseId = String($('shop-smartbill-product-warehouse')?.value || '');
    const requestId = ++state.smartBillSkuRequestId;
    state.smartBillSkuLookup = null;
    if (!state.smartBillSettings?.read_enabled || !sku) { state.smartBillBusy = ''; renderSmartBillProductLink(); return; }
    state.smartBillBusy = 'sku'; renderSmartBillProductLink();
    state.smartBillSkuTimer = setTimeout(async () => {
      try {
        const result = await window.SHOP_API.lookupSmartBillSku(sku, warehouseId);
        if (requestId !== state.smartBillSkuRequestId || String($('shop-product-sku')?.value || '').trim() !== sku) return;
        state.smartBillSkuLookup = result;
      } catch (error) {
        if (requestId === state.smartBillSkuRequestId) state.smartBillSkuLookup = { status: 'not_found', sku, match: null, error: error.message };
      } finally {
        if (requestId === state.smartBillSkuRequestId) { state.smartBillBusy = ''; renderSmartBillProductLink(); }
      }
    }, 450);
  }

  function productImportPanel(enabled) {
    const host = $('shop-product-ai');
    host.replaceChildren();
    if (!enabled) return;
    host.innerHTML = `<details class="product-ai"><summary>✦ &nbsp; Importă din răspunsul AI</summary>
      <div><p>1. Copiază instrucțiunile în chat, apoi trimite detaliile produsului și pozele. Nu ai nevoie de cheie.</p>
        <button type="button" class="ai-copy">Copiază instrucțiunile</button>
        <p>2. Lipește răspunsul și verifică fotografiile în ordinea propusă.</p>
        <textarea aria-label="Răspuns AI" rows="4" placeholder="Lipește aici răspunsul JSON…" maxlength="200000"></textarea>
        <button type="button" class="ai-check">Verifică răspunsul</button>
        <p role="status"></p><div class="ai-next" hidden>
          <div class="ai-pick"><button type="button" class="ai-files">Alege fotografiile în ordine</button><input hidden type="file" multiple accept="image/png,image/webp,image/jpeg" aria-label="Fotografii în ordinea indicată"><div class="ai-previews"></div></div>
          <p>3. Formularul curent va fi înlocuit cu o ciornă. Poți modifica datele, pozele și opțiunile înainte de salvare.</p>
          <button type="button" class="ai-apply">Completează formularul</button>
        </div></div></details>`;
    const el = selector => host.querySelector(selector);
    const status = el('[role=status]'), file = el('input'), next = el('.ai-next'), previews = el('.ai-previews');
    let parsed, photos = [], revision = 0;
    el('.ai-copy').onclick = async () => {
      try { await navigator.clipboard.writeText(window.cubisProductAI.prompt); el('.ai-copy').textContent = '✓ Instrucțiuni copiate'; }
      catch { status.textContent = window.cubisProductAI.prompt; }
    };
    function reset() {
      revision++;
      next.hidden = true; parsed = null; photos = []; file.value = ''; previews.replaceChildren(); status.textContent = '';
    }
    el('textarea').oninput = reset;
    el('.ai-files').onclick = () => file.click();
    previews.onclick = event => {
      const move = event.target.closest('[data-ai-from]');
      if (!move) return;
      const a = Number(move.dataset.aiFrom), b = Number(move.dataset.aiTo);
      if (!photos[a] || !photos[b]) return;
      for (const field of ['preview','base64']) [photos[a][field],photos[b][field]] = [photos[b][field],photos[a][field]];
      render();
    };
    function render() {
      el('.ai-apply').disabled = photos.length !== parsed.images.length;
      el('.ai-files').textContent = photos.length ? 'Alege pozele din nou' : 'Alege fotografiile în ordine';
      const move = (a,b,icon) => photos[b] ? `<button type="button" title="Mută poza ${a+1} pe poziția ${b+1}" data-ai-from="${a}" data-ai-to="${b}">${icon}</button>` : '';
      previews.innerHTML = parsed.images.map((item,i) => `<span>${photos[i] ? `<img alt="" src="${photos[i].preview}">` : ''}<div><b>${i+1}.</b> ${esc(item.alt_text)}<div>${move(i,i-1,'←')}${move(i,i+1,'→')}</div></div></span>`).join('');
    }
    el('.ai-check').onclick = () => {
      reset();
      try {
        parsed = window.cubisProductAI.parseProduct(el('textarea').value, state);
        status.textContent = window.cubisProductAI.overview(parsed);
        next.hidden = false; el('.ai-pick').hidden = !parsed.images.length; render();
      } catch (e) { status.textContent = e.message; }
    };
    file.onchange = async () => {
      const current = ++revision;
      photos = []; render();
      const files = Array.from(file.files);
      if (files.length !== parsed.images.length || files.some(f=>!['image/png','image/jpeg','image/webp'].includes(f.type))) {
        status.textContent = 'Alege exact ' + parsed.images.length + ' fotografii JPG, PNG sau WebP în ordinea de mai jos.'; return;
      }
      try {
        const values = await Promise.all(files.map(f=>new Promise((resolve,reject)=>{
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(f);
        })));
        if (revision !== current) return;
        photos = values.map((value,i)=>({...parsed.images[i],preview:value,base64:value}));
        status.textContent = window.cubisProductAI.overview(parsed); render();
      } catch { if (revision === current) status.textContent = 'Nu am putut citi fotografiile. Alege-le din nou.'; }
    };
    el('.ai-apply').onclick = () => {
      if (!parsed || photos.length !== parsed.images.length) return;
      const {fields, specifications, questions, variants} = parsed;
      openProduct('', {...fields, slug:slugify(fields.name), specifications, questions, variants, images:photos});
    };
  }
  async function openProduct(id = '', imported = null) {
    try {
      if (!state.sources.length) await metadata();
      if (!state.smartBillSettings) {
        try { state.smartBillSettings = await window.SHOP_API.getSmartBillSettings(); }
        catch (_) { state.smartBillSettings = null; }
      }
      const product = id ? await window.SHOP_API.getProduct(id) : imported;
      state.editingProduct = id ? product : null;
      productImportPanel(!id && !imported);
      state.slugTouched = Boolean(id && product?.slug);
      state.metaTitleTouched = Boolean(product?.meta_title?.trim());
      state.metaDescriptionTouched = Boolean(product?.meta_description?.trim());
      state.slugAvailability = { status: 'idle', slug: '', message: 'Adresa se verifică automat.' };
      state.productImages = (product?.images || []).map((image, index) => ({ ...image, key: image.id || image.key || `existing-${index}`, preview: image.url || image.preview }));
      state.productSpecifications = (product?.specifications || []).map(item => ({ ...item }));
      state.productQuestions = (product?.questions || []).map(item => ({ ...item }));
      $('shop-product-modal-title').textContent = id ? 'Editează produsul' : imported ? 'Produs nou · Ciornă din AI' : 'Produs nou';
      fillSelect($('shop-product-source'), state.sources.filter(item => item.is_active || (product && item.id === product.source_id)), product?.source_id || '', item => `${item.name} · ${item.domain}${item.is_active ? '' : ' · ascunsa pe site'}`, product ? '' : 'Alege sursa produsului');
      renderCategoryDropdown(product?.category_ids?.length ? product.category_ids : (product?.category_id ? [product.category_id] : []));
      renderManufacturerDropdown(product?.manufacturer_id || '');
      renderBrandDropdown(product?.brand_ids || []);
      const values = { 'shop-product-sku': product?.sku, 'shop-product-supplier-code': product?.supplier_product_code, 'shop-product-ean': product?.ean, 'shop-product-name': product?.name, 'shop-product-slug': product?.slug, 'shop-product-short': product?.short_description, 'shop-product-description-title': product?.description_title, 'shop-product-price': product?.price, 'shop-product-supplier-base-price': product?.supplier_base_price ?? '', 'shop-product-price-difference': product?.supplier_price_difference ?? '', 'shop-product-discount-value': product?.discount_value || '', 'shop-product-unit': product?.unit_of_measure || 'buc', 'shop-product-stock': product?.stock_quantity ?? 0, 'shop-product-low-stock': product?.low_stock_threshold ?? 3, 'shop-product-meta-title': product?.meta_title, 'shop-product-meta-description': product?.meta_description, 'shop-product-manufacturer-address': product?.manufacturer_address, 'shop-product-manufacturer-email': product?.manufacturer_email, 'shop-product-eu-name': product?.eu_responsible_person_name, 'shop-product-eu-address': product?.eu_responsible_person_address, 'shop-product-eu-email': product?.eu_responsible_person_email, 'shop-product-model': product?.product_model, 'shop-product-identifier': product?.product_identifier, 'shop-product-safety-warnings': product?.safety_warnings_ro, 'shop-product-safety-documents': (product?.safety_documents || []).join('\n'), 'shop-product-compliance-documents': (product?.compliance_documents || []).join('\n'), 'shop-product-legal-warranty': product?.legal_warranty_months ?? '', 'shop-product-commercial-warranty': product?.commercial_warranty_months ?? '', 'shop-product-software-updates': product?.software_updates_until ?? '', 'shop-product-repairability': product?.repairability_info, 'shop-product-spare-parts': product?.spare_parts_info };
      Object.entries(values).forEach(([key, value]) => $(key).value = value ?? '');
      renderSmartBillWarehousePicker(state.smartBillSettings?.warehouses || [], product?.smartbill_warehouse_id || '');
      state.smartBillSkuLookup = null;
      if (!product) $('shop-product-legal-warranty').value = '';
      $('shop-product-discount-type').value = product?.discount_type || 'percent';
      window.SHOP_COMPLIANCE.start(product?.id);
      $('shop-product-ce').value = product?.ce_marking_applicable == null ? '' : product.ce_marking_applicable ? 'yes' : 'no';
      state.richRange = null;
      syncRichFormatting();
      selectRichImage(null);
      $('shop-rich-paste').value = 'cubis';
      $('shop-product-description').innerHTML = product?.description_html || '';
      normalizeRichImages();
      $('shop-product-stock-mode').value = product?.stock_mode || 'tracked';
      $('shop-product-active').checked = product?.is_active ?? true;
      $('shop-product-featured').checked = product?.is_featured ?? false;
      const productModal = $('shop-product-modal');
      productModal.classList.toggle('over-order', !$('shop-order-modal').hidden && $('shop-order-modal').classList.contains('visible'));
      showProductStep(0);
      state.variantEditor = window.createVariantEditor($('shop-variants'), product, () => state.productImages, esc);
      renderProductGallery(); renderProductSpecifications(); renderProductQuestions(); validateProductName(); updateProductPreview(); updateStockInputs(); renderSmartBillProductLink(); renderProductSlugAvailability(); openModal('shop-product-modal'); scheduleSmartBillProductLookup(); scheduleProductSlugCheck();
    } catch (error) { toast(error.message || 'Produsul nu a putut fi deschis.', 'error'); }
  }
  function fillSelect(select, items, selected, label, emptyLabel = '') { select.innerHTML = (emptyLabel ? `<option value="">${esc(emptyLabel)}</option>` : '') + items.map(item => `<option value="${item.id}" ${item.id === selected ? 'selected' : ''}>${esc(label(item))}</option>`).join(''); }
  function closeSmartBillWarehousePicker() {
    const toggle = $('shop-smartbill-product-warehouse-toggle');
    const options = $('shop-smartbill-product-warehouse-options');
    if (!toggle || !options) return;
    options.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
  }
  function toggleSmartBillWarehousePicker(event) {
    event?.stopPropagation?.();
    const toggle = $('shop-smartbill-product-warehouse-toggle');
    const options = $('shop-smartbill-product-warehouse-options');
    if (!toggle || !options) return;
    const willOpen = options.hidden;
    options.hidden = !willOpen;
    toggle.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) options.querySelector('[aria-selected="true"]')?.focus();
  }
  function renderSmartBillWarehousePicker(items = [], selected = '') {
    const input = $('shop-smartbill-product-warehouse');
    const toggle = $('shop-smartbill-product-warehouse-toggle');
    const summary = $('shop-smartbill-product-warehouse-summary');
    const options = $('shop-smartbill-product-warehouse-options');
    if (!input || !toggle || !summary || !options) return;
    const selectedId = String(selected || '');
    const selectedItem = items.find(item => String(item.id) === selectedId);
    input.value = selectedItem ? selectedId : '';
    summary.textContent = selectedItem?.name || 'Alege gestiunea SmartBill';
    summary.classList.toggle('placeholder', !selectedItem);
    const choice = (id, name, note) => `<button type="button" role="option" data-smartbill-warehouse="${esc(id)}" aria-selected="${String(id === input.value)}"><span class="shop-smartbill-warehouse-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V9l8-5 8 5v11M8 20v-6h8v6M8 10h.01M12 10h.01M16 10h.01"/></svg></span><span><strong>${esc(name)}</strong><small>${esc(note)}</small></span><svg class="shop-smartbill-warehouse-check" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 12 3 3 7-7"/></svg></button>`;
    options.innerHTML = choice('', 'Alege gestiunea SmartBill', 'Selectează locul din care se verifică stocul') + items.map(item => choice(String(item.id), item.name, 'Gestiune disponibilă în SmartBill')).join('');
    options.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    options.querySelectorAll('[data-smartbill-warehouse]').forEach(option => option.addEventListener('click', event => {
      event.stopPropagation();
      const id = String(option.dataset.smartbillWarehouse || '');
      const item = items.find(candidate => String(candidate.id) === id);
      input.value = item ? id : '';
      summary.textContent = item?.name || 'Alege gestiunea SmartBill';
      summary.classList.toggle('placeholder', !item);
      options.querySelectorAll('[role="option"]').forEach(candidate => candidate.setAttribute('aria-selected', String(candidate === option)));
      closeSmartBillWarehousePicker();
      scheduleSmartBillProductLookup();
      state.variantEditor?.lookup();
      toggle.focus();
    }));
  }
  function categoryDepth(id) { const byId = new Map(state.categories.map(item => [item.id, item])); let depth = 0; let item = byId.get(id); const seen = new Set(); while (item?.parent_id && !seen.has(item.parent_id)) { seen.add(item.parent_id); depth += 1; item = byId.get(item.parent_id); } return depth; }
  function orderedCategories() { const children = new Map(); state.categories.forEach(item => { const key = item.parent_id || ''; children.set(key, [...(children.get(key) || []), item]); }); children.forEach(list => list.sort((a,b) => a.name.localeCompare(b.name, 'ro'))); const result=[]; const visit=parent => (children.get(parent)||[]).forEach(item => { result.push(item); visit(item.id); }); visit(''); state.categories.filter(item => !result.includes(item)).forEach(item => result.push(item)); return result; }
  function renderCategoryDropdown(selectedIds = []) {
    const options = $('shop-product-categories'); options.hidden = true; $('shop-product-categories-toggle').setAttribute('aria-expanded','false');
    options.innerHTML = `<div class="shop-dropdown-search">${editorIcon('search')}<input type="search" placeholder="Caută categoria sau subcategoria" /></div>` + orderedCategories().map(category => `<label style="--tree-depth:${categoryDepth(category.id)}"><input type="checkbox" value="${category.id}" data-category-name="${esc(category.name)}" ${selectedIds.includes(category.id) ? 'checked' : ''}/><span><i>✓</i>${categoryDepth(category.id) ? '↳ ' : ''}${esc(category.name)}</span></label>`).join('');
    options.querySelector('input[type="search"]').addEventListener('input', event => { const term=event.target.value.trim().toLocaleLowerCase('ro-RO'); options.querySelectorAll('label').forEach(label => label.hidden = Boolean(term) && !label.textContent.toLocaleLowerCase('ro-RO').includes(term)); });
    options.querySelectorAll('input[type="checkbox"]').forEach(input => input.addEventListener('change', () => updateCategoryTree(input)));
    updateCategorySummary();
  }
  function updateCategoryTree(input) {
    const inputs = Array.from($('shop-product-categories').querySelectorAll('input[type="checkbox"]')); const byId = new Map(state.categories.map(item => [item.id,item])); const byInput = new Map(inputs.map(item => [item.value,item]));
    if (input.checked) { let parent=byId.get(input.value)?.parent_id; while(parent){ if(byInput.get(parent)) byInput.get(parent).checked=true; parent=byId.get(parent)?.parent_id; } }
    else { const remove=id => state.categories.filter(item => item.parent_id === id).forEach(child => { if(byInput.get(child.id)) byInput.get(child.id).checked=false; remove(child.id); }); remove(input.value); let parent=byId.get(input.value)?.parent_id; while(parent){ const hasChild=state.categories.some(item => item.parent_id===parent && byInput.get(item.id)?.checked); if(hasChild) break; if(byInput.get(parent)) byInput.get(parent).checked=false; parent=byId.get(parent)?.parent_id; } }
    updateCategorySummary();
  }
  function selectedCategoryIds() { return Array.from($('shop-product-categories').querySelectorAll('input[type="checkbox"]:checked')).map(input => input.value); }
  function updateCategorySummary() { const names=Array.from($('shop-product-categories').querySelectorAll('input[type="checkbox"]:checked')).map(input=>input.dataset.categoryName); $('shop-product-categories-summary').textContent=names.length?`${names.length} selectate · ${names.join(', ')}`:'Alege categoriile'; }
  function renderManufacturerDropdown(selectedId = '') {
    const options = $('shop-product-manufacturers');
    options.hidden = true;
    $('shop-product-manufacturer-toggle').setAttribute('aria-expanded', 'false');
    options.innerHTML = `<div class="shop-dropdown-search">${editorIcon('search')}<input type="search" placeholder="Caută producătorul" /></div>
      <label><input type="radio" name="shop-manufacturer" value="" ${!selectedId ? 'checked' : ''}/><span><i>✓</i>Fără producător</span></label>`
      + state.manufacturers.map(item => `<label><input type="radio" name="shop-manufacturer" value="${esc(item.id)}" data-manufacturer-name="${esc(item.name)}" ${item.id === selectedId ? 'checked' : ''}/><span><i>✓</i>${esc(item.name)}</span></label>`).join('');
    options.querySelector('input[type="search"]').addEventListener('input', event => {
      const term = event.target.value.trim().toLocaleLowerCase('ro-RO');
      options.querySelectorAll('label').forEach(label => label.hidden = Boolean(term) && !label.textContent.toLocaleLowerCase('ro-RO').includes(term));
    });
    let previous = state.manufacturers.find(item => item.id === selectedId)?.name || '';
    $('shop-product-manufacturer-summary').textContent = previous || 'Fără producător';
    options.querySelectorAll('input[type="radio"]').forEach(input => input.addEventListener('change', () => {
      const name = input.dataset.manufacturerName || '';
      state.productSpecifications = window.cubisCatalog.syncManufacturerAttribute(state.productSpecifications, previous, name);
      renderProductSpecifications();
      previous = name;
      $('shop-product-manufacturer-summary').textContent = name || 'Fără producător';
      options.hidden = true;
      $('shop-product-manufacturer-toggle').setAttribute('aria-expanded', 'false');
    }));
  }
  function renderBrandDropdown(selectedIds = []) {
    const options = $('shop-product-brands');
    options.hidden = true;
    $('shop-product-brands-toggle').setAttribute('aria-expanded', 'false');
    options.innerHTML = state.brands.length ? `<div class="shop-dropdown-search">${editorIcon('search')}<input type="search" placeholder="Caută compatibilitatea" /></div>` + state.brands.map(brand => `<label><input type="checkbox" value="${brand.id}" data-brand-name="${esc(brand.name)}" ${selectedIds.includes(brand.id) ? 'checked' : ''} /><span><i>✓</i>${esc(brand.name)}</span></label>`).join('') : '<p>Nu există modele compatibile disponibile.</p>';
    options.querySelector('input[type="search"]')?.addEventListener('input', event => { const term=event.target.value.trim().toLocaleLowerCase('ro-RO'); options.querySelectorAll('label').forEach(label => label.hidden = Boolean(term) && !label.textContent.toLocaleLowerCase('ro-RO').includes(term)); });
    options.querySelectorAll('input').forEach(input => input.addEventListener('change', updateBrandDropdownSummary));
    updateBrandDropdownSummary();
  }
  function updateBrandDropdownSummary() {
    const selected = Array.from($('shop-product-brands').querySelectorAll('input:checked')).map(input => input.dataset.brandName);
    $('shop-product-brands-summary').textContent = selected.length ? selected.join(', ') : 'Alege modelele compatibile';
  }
  function renderProductGallery() {
    state.variantEditor?.render();
    const glyph = shape => `<svg viewBox="0 0 24 24" aria-hidden="true">${shape}</svg>`;
    const grip = glyph('<path stroke-width="3.5" d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01"/>');
    const star = glyph('<path d="m12 2.5 3 6.1 6.7 1-4.9 4.7 1.2 6.6-6-3.1-6 3.1 1.2-6.6-4.9-4.7 6.7-1Z"/>');
    const cards = state.productImages.map((image, index) => {
      const first = index === 0;
      const label = first ? 'Fotografia principală' : `Alege fotografia ${index + 1} ca principală`;
      return `<article draggable="true" data-gallery-index="${index}" class="shop-gallery-card ${first ? 'main' : ''}">
        <div class="shop-gallery-photo">
          ${productPicture(image, 'shop-product-gallery-image')}
          <button type="button" class="remove" data-image-remove="${index}" aria-label="Șterge fotografia ${index + 1}" title="Șterge fotografia">${glyph('<path d="M6 6l12 12M6 18 18 6"/>')}</button>
        </div>
        <footer>
          <span class="drag-handle" title="Trage pentru reordonare">${grip}${String(index + 1).padStart(2, '0')}</span>
          <button type="button" class="make-main ${first ? 'selected' : ''}" data-image-main="${index}" ${first ? 'disabled' : ''} aria-label="${label}" title="${label}">
            ${star}${first ? 'Principală' : 'Alege'}
          </button>
        </footer>
      </article>`;
    });
    if (cards.length < 12) cards.push(`<button type="button" class="add-images" id="shop-product-add-images">
      <span>${glyph('<path d="M12 5v14M5 12h14"/>')}</span><b>Adaugă fotografii</b><small>${cards.length} din 12</small>
    </button>`);
    $('shop-product-gallery').innerHTML = cards.join('');
    $('shop-product-add-images')?.addEventListener('click', () => $('shop-product-images-input').click());
    $('shop-product-gallery').querySelectorAll('[data-image-remove]').forEach(button => button.addEventListener('click', () => { state.productImages.splice(Number(button.dataset.imageRemove), 1); renderProductGallery(); updateProductPreview(); }));
    $('shop-product-gallery').querySelectorAll('[data-image-main]').forEach(button => button.addEventListener('click', () => { const [image] = state.productImages.splice(Number(button.dataset.imageMain), 1); state.productImages.unshift(image); renderProductGallery(); updateProductPreview(); }));
    let dragged = -1;
    const clearDragStyles = () => $('shop-product-gallery').querySelectorAll('.shop-gallery-card').forEach(card => card.classList.remove('dragging', 'drag-over'));
    $('shop-product-gallery').querySelectorAll('.shop-gallery-card').forEach(card => {
      card.addEventListener('dragstart', event => { dragged = Number(card.dataset.galleryIndex); event.dataTransfer.effectAllowed = 'move'; requestAnimationFrame(() => card.classList.add('dragging')); });
      card.addEventListener('dragend', () => { dragged = -1; clearDragStyles(); });
      card.addEventListener('dragover', event => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; if (dragged !== Number(card.dataset.galleryIndex)) card.classList.add('drag-over'); });
      card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
      card.addEventListener('drop', event => { event.preventDefault(); const target = Number(card.dataset.galleryIndex); if (dragged < 0 || dragged === target) return clearDragStyles(); const [image] = state.productImages.splice(dragged, 1); state.productImages.splice(target, 0, image); renderProductGallery(); updateProductPreview(); });
    });
    $('shop-product-add-images')?.addEventListener('dragover', event => { if (dragged >= 0) event.preventDefault(); });
    $('shop-product-add-images')?.addEventListener('drop', event => { event.preventDefault(); if (dragged < 0 || dragged === state.productImages.length - 1) return; const [image] = state.productImages.splice(dragged, 1); state.productImages.push(image); renderProductGallery(); updateProductPreview(); });
  }
  async function loadAttributeNames() {
    const select = $('shop-attribute-names');
    const token = window.AUTH?.getToken();
    if (!select) return;
    const show = names => {
      const options = window.cubisCatalog.productAttributeNames(names);
      select.replaceChildren(new Option('Adaugă un atribut existent…',''), ...options.map(name => new Option(name,name)));
      select.hidden = false;
    };
    if (!select.options.length) show();
    if (!token || !window.cubisFilters) return;
    const answer = await window.cubisFilters.request(token, {source:'cubis-filters',type:'names'}).catch(() => null);
    if (token !== window.AUTH?.getToken() || !select.isConnected) return;
    show(answer?.names);
  }
  function addProductSpecification(label) {
    const isMaker = window.cubisCatalog.isManufacturerAttribute(label);
    let index = isMaker ? state.productSpecifications.findIndex(row => window.cubisCatalog.isManufacturerAttribute(row.label)) : -1;
    if (index === -1) {
      if (state.productSpecifications.length >= 60) return toast('Ai atins limita de 60 de specificații.', 'error');
      const value = isMaker ? $('shop-product-manufacturers').querySelector('input:checked')?.dataset.manufacturerName || '' : '';
      index = state.productSpecifications.push({ group:'Caracteristici generale', label, value }) - 1;
      renderProductSpecifications();
    }
    const field = label ? 'value' : 'label';
    const input = $('shop-product-specifications').querySelector(`[data-specification-index="${index}"][data-specification-field="${field}"]`);
    input?.scrollIntoView({block:'nearest'});
    input?.focus();
  }
  function renderProductSpecifications() {
    $('shop-product-specifications').innerHTML = state.productSpecifications.map((item, index) => `<article><header><strong>Specificație ${index + 1}</strong><button type="button" data-specification-remove="${index}" aria-label="Șterge specificația">${editorIcon('close')}</button></header><div class="shop-commerce-columns three"><label>${editorLabel('layers', 'Grupă')}<input data-specification-field="group" data-specification-index="${index}" value="${esc(item.group || '')}" placeholder="Caracteristici generale"></label><label>${editorLabel('text', 'Denumire')}<input data-specification-field="label" data-specification-index="${index}" value="${esc(item.label || '')}" placeholder="Ex: Greutate"></label><label>${editorLabel('ruler', 'Valoare')}<input data-specification-field="value" data-specification-index="${index}" value="${esc(item.value || '')}" placeholder="Ex: 1,2 kg"></label></div></article>`).join('') || '<p class="shop-subeditor-empty">Nu ai adăugat specificații.</p>';
    $('shop-product-specifications').querySelectorAll('[data-specification-field]').forEach(input => input.addEventListener('input', () => { state.productSpecifications[Number(input.dataset.specificationIndex)][input.dataset.specificationField] = input.value; }));
    $('shop-product-specifications').querySelectorAll('[data-specification-remove]').forEach(button => button.addEventListener('click', () => { state.productSpecifications.splice(Number(button.dataset.specificationRemove), 1); renderProductSpecifications(); }));
  }
  function renderProductQuestions() {
    $('shop-product-questions').innerHTML = state.productQuestions.map((item, index) => `<article><header><strong>Întrebare ${index + 1}</strong><button type="button" data-question-remove="${index}" aria-label="Șterge întrebarea">${editorIcon('close')}</button></header><label>${editorLabel('reply', 'Întrebare')}<textarea rows="2" data-question-field="question" data-question-index="${index}" placeholder="Întrebarea clientului">${esc(item.question || '')}</textarea></label><label>${editorLabel('lines', 'Răspuns')}<textarea rows="3" data-question-field="answer" data-question-index="${index}" placeholder="Răspunsul magazinului">${esc(item.answer || '')}</textarea></label></article>`).join('') || '<p class="shop-subeditor-empty">Nu ai adăugat întrebări și răspunsuri.</p>';
    $('shop-product-questions').querySelectorAll('[data-question-field]').forEach(input => input.addEventListener('input', () => { state.productQuestions[Number(input.dataset.questionIndex)][input.dataset.questionField] = input.value; }));
    $('shop-product-questions').querySelectorAll('[data-question-remove]').forEach(button => button.addEventListener('click', () => { state.productQuestions.splice(Number(button.dataset.questionRemove), 1); renderProductQuestions(); }));
  }
  async function addProductImages(event) { const files = Array.from(event.target.files || []).slice(0, 12 - state.productImages.length); const results = await Promise.all(files.map(file => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve({ key: `new-${Date.now()}-${Math.random()}`, preview: reader.result, base64: reader.result, alt_text: $('shop-product-name').value || file.name }); reader.onerror = reject; reader.readAsDataURL(file); }))); state.productImages.push(...results); event.target.value = ''; renderProductGallery(); updateProductPreview(); }
  function updateStockInputs() {
    const source = state.sources.find(item => item.id === $('shop-product-source').value);
    const supplierManaged = String(source?.domain || '').toLowerCase() === 'boomag.ro';
    const tracked = $('shop-product-stock-mode').value === 'tracked';
    const smartBillManaged = tracked
      && state.editingProduct?.smartbill_link_status === 'linked'
      && Boolean(state.editingProduct?.smartbill_product_id);
    const supplierStock = Number(state.editingProduct?.supplier_stock_quantity || 0);
    const physicalStock = Number(state.editingProduct?.accounting_stock_quantity || 0);
    const smartBillStock = Number(state.editingProduct?.smartbill_stock_quantity ?? state.editingProduct?.stock_quantity ?? 0);
    const onlineStock = Number(state.editingProduct?.stock_quantity || 0);
    const hint = $('shop-product-boomag-stock-hint');
    $('shop-product-stock-mode').disabled = false;
    $('shop-product-stock').disabled = !tracked || smartBillManaged || supplierManaged;
    $('shop-product-low-stock').disabled = !tracked;
    if (smartBillManaged) $('shop-product-stock').value = String(Math.max(0, Math.floor(smartBillStock)));
    $('shop-product-stock').title = smartBillManaged
      ? `Stoc preluat din SmartBill · ${state.editingProduct?.smartbill_warehouse_name || 'gestiunea asociată'}`
      : supplierManaged
        ? `Online: ${onlineStock} buc. · Boomag: ${supplierStock} buc. · fizic NIR: ${physicalStock} buc.`
        : '';
    hint.hidden = !supplierManaged && !smartBillManaged;
    hint.textContent = smartBillManaged
      ? `Stoc SmartBill: ${Math.max(0, Math.floor(smartBillStock))} buc. · ${state.editingProduct?.smartbill_warehouse_name || 'gestiunea asociată'}. Cantitatea este protejată și se sincronizează automat.`
      : supplierManaged
        ? (tracked ? `Online ${onlineStock} buc. · Boomag ${supplierStock} · fizic NIR ${physicalStock}. Se foloseste automat stocul disponibil, indiferent de furnizorul NIR.` : `Ramane disponibil indiferent de stocul Boomag (${supplierStock} buc.) si de stocul fizic (${physicalStock} buc.).`)
        : '';
  }
  function validateProductName() {
    const input = $('shop-product-name');
    const message = $('shop-product-name-error');
    const normalized = input.value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ro-RO');
    const duplicate = Boolean(normalized && state.products.some(product => product.id !== state.editingProduct?.id && String(product.name || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ro-RO') === normalized));
    input.classList.toggle('is-invalid', duplicate);
    input.setAttribute('aria-invalid', duplicate ? 'true' : 'false');
    message.hidden = !duplicate;
    return !duplicate;
  }
  function generatedProductMetaTitle(name) {
    const cleanName = String(name || '').trim().replace(/\s+/g, ' ');
    return cleanName ? `${cleanName} | Cubis Shop`.slice(0, 180) : '';
  }
  function generatedProductMetaDescription(name, shortDescription = '') {
    const cleanDescription = String(shortDescription || '').trim().replace(/\s+/g, ' ');
    if (cleanDescription) return cleanDescription.slice(0, 320);
    const cleanName = String(name || '').trim().replace(/\s+/g, ' ');
    return cleanName ? `Descoperă ${cleanName} la Cubis Shop. Vezi detaliile produsului, prețul și disponibilitatea actualizată.`.slice(0, 320) : '';
  }
  function renderProductSlugAvailability() {
    const feedback = $('shop-product-slug-feedback');
    const feedbackText = $('shop-product-slug-feedback-text');
    const input = $('shop-product-slug');
    if (!feedback || !feedbackText || !input) return;
    const status = state.slugAvailability?.status || 'idle';
    const kind = status === 'available' ? 'found' : status === 'unavailable' || status === 'error' ? 'missing' : status === 'checking' ? 'pending' : 'idle';
    feedback.className = `shop-sku-feedback ${kind}`;
    feedbackText.textContent = state.slugAvailability?.message || 'Adresa se verifică automat.';
    input.classList.toggle('is-invalid', status === 'unavailable');
    input.setAttribute('aria-invalid', status === 'unavailable' ? 'true' : 'false');
  }
  function scheduleProductSlugCheck() {
    clearTimeout(state.slugCheckTimer);
    const slug = slugify($('shop-product-slug')?.value || '');
    const requestId = ++state.slugCheckRequestId;
    if (!slug) {
      state.slugAvailability = { status: 'idle', slug: '', message: 'Scrie numele pentru a genera adresa.' };
      renderProductSlugAvailability();
      return;
    }
    state.slugAvailability = { status: 'checking', slug, message: `Verificăm adresa…` };
    renderProductSlugAvailability();
    state.slugCheckTimer = setTimeout(async () => {
      try {
        const result = await window.SHOP_API.checkProductSlug(slug, state.editingProduct?.id || '');
        if (requestId !== state.slugCheckRequestId || slugify($('shop-product-slug')?.value || '') !== slug) return;
        state.slugAvailability = result.available
          ? { status: 'available', slug: result.slug, message: `Adresa este disponibilă.` }
          : { status: 'unavailable', slug: result.slug, message: `Adresa este deja folosită de alt produs.` };
      } catch (_) {
        if (requestId === state.slugCheckRequestId) state.slugAvailability = { status: 'error', slug, message: 'Nu am putut verifica adresa. Încearcă din nou.' };
      } finally {
        if (requestId === state.slugCheckRequestId) renderProductSlugAvailability();
      }
    }, 420);
  }
  async function validateProductSlugAvailability() {
    clearTimeout(state.slugCheckTimer);
    const slug = slugify($('shop-product-slug')?.value || '');
    if (!slug) throw new Error('Adresa produsului este obligatorie.');
    state.slugAvailability = { status: 'checking', slug, message: `Verificăm adresa…` };
    renderProductSlugAvailability();
    try {
      const result = await window.SHOP_API.checkProductSlug(slug, state.editingProduct?.id || '');
      state.slugAvailability = result.available
        ? { status: 'available', slug: result.slug, message: `Adresa este disponibilă.` }
        : { status: 'unavailable', slug: result.slug, message: `Adresa este deja folosită de alt produs.` };
      renderProductSlugAvailability();
      if (!result.available) throw new Error('Adresa este deja folosită de alt produs. Alege o altă adresă.');
      return true;
    } catch (error) {
      if (state.slugAvailability.status === 'checking') {
        state.slugAvailability = { status: 'error', slug, message: 'Nu am putut verifica adresa. Încearcă din nou.' };
        renderProductSlugAvailability();
      }
      throw error;
    }
  }
  function updateProductPreview() { const price = Number($('shop-product-price').value || 0); const source = state.sources.find(item => item.id === $('shop-product-source').value); const isBoomag = String(source?.domain || '').trim().toLowerCase() === 'boomag.ro'; const supplierBaseInput = $('shop-product-supplier-base-price'); const differenceInput = $('shop-product-price-difference'); const supplierBase = supplierBaseInput.value === '' ? null : Number(supplierBaseInput.value); $('shop-product-boomag-pricing').hidden = !isBoomag; $('shop-product-price-hint').hidden = !isBoomag; differenceInput.value = isBoomag && supplierBase !== null && Number.isFinite(supplierBase) ? (price - supplierBase).toFixed(2) : ''; const discount = Math.max(0, Number($('shop-product-discount-value').value || 0)); const discountType = $('shop-product-discount-type').value; const finalPrice = discount ? Math.max(0, discountType === 'fixed' ? price - discount : price * (1 - discount / 100)) : price; $('shop-product-discount-label').textContent = discountType === 'fixed' ? 'Reducere (lei)' : 'Reducere (%)'; $('shop-product-final-price').textContent = money(finalPrice); $('shop-google-title').textContent = $('shop-product-meta-title').value.trim() || $('shop-product-name').value.trim() || 'Titlul produsului'; $('shop-google-description').textContent = $('shop-product-meta-description').value.trim() || $('shop-product-short').value.trim() || 'Descrierea produsului va apărea aici.'; const slug = $('shop-product-slug').value;
    $('shop-google-url').textContent = 'https://cubisshop.ro › magazin › produs' + (slug ? ' › ' + slug : '');
    $('shop-google-url').title = 'https://cubisshop.ro/magazin/produs/' + slug; const image = $('shop-google-image'); if (state.productImages[0]) { image.setAttribute('style', imageBackground(state.productImages[0], 'contain')); image.hidden = false; } else { image.removeAttribute('style'); image.hidden = true; } }
  function updateProductSaveProgress(mode, elapsedMs) {
    const estimatedSeconds = mode === 'create' ? 24 : 17;
    const seconds = elapsedMs / 1000;
    const progress = Math.min(94, Math.max(5, Math.round((1 - Math.exp(-seconds / (estimatedSeconds * .48))) * 100)));
    const remaining = Math.max(0, Math.ceil(estimatedSeconds - seconds));
    const stages = mode === 'create'
      ? ['Validăm datele și imaginile', 'Salvăm produsul în catalog', 'Sincronizăm canalele de vânzare', 'Generăm pagina publică și SEO', 'Pregătim noutatea pentru abonați']
      : ['Validăm modificările', 'Actualizăm produsul în catalog', 'Sincronizăm prețul și stocul', 'Regenerăm pagina publică', 'Reîmprospătăm lista de produse'];
    const stepLabels = mode === 'create'
      ? ['Validare', 'Catalog', 'Sincronizare', 'Pagină', 'Finalizare']
      : ['Validare', 'Catalog', 'Sincronizare', 'Pagină', 'Actualizare'];
    const stageIndex = Math.min(stages.length - 1, Math.floor(progress / 20));
    $('shop-product-save-fill').style.width = `${progress}%`;
    $('shop-product-save-percent').textContent = `${progress}%`;
    $('shop-product-save-track').setAttribute('aria-valuenow', String(progress));
    $('shop-product-save-eta').textContent = remaining > 0 ? `aprox. ${remaining} sec.` : 'ultimele verificări…';
    $('shop-product-save-stage').textContent = stages[stageIndex];
    $('shop-product-save-steps').innerHTML = stages.map((stage, index) => `<span class="${index <= stageIndex ? 'active' : ''} ${index < stageIndex ? 'done' : ''}" aria-label="${esc(stage)}" ${index === stageIndex ? 'aria-current="step"' : ''}><i>${index < stageIndex ? '✓' : index + 1}</i><small>${esc(stepLabels[index])}</small></span>`).join('');
  }

  function startProductSaveProgress(mode) {
    const overlay = $('shop-product-save-progress');
    if (!overlay) return;
    clearInterval(state.productSaveProgressTimer);
    overlay.dataset.state = 'saving';
    overlay.dataset.mode = mode;
    $('shop-product-save-kicker').textContent = mode === 'create' ? 'Produs nou' : 'Actualizare produs';
    $('shop-product-save-status').innerHTML = '<i></i>Se salvează';
    $('shop-product-save-title').textContent = mode === 'create' ? 'Îl pregătim pentru magazin.' : 'Salvăm toate modificările.';
    overlay.hidden = false;
    const startedAt = Date.now();
    updateProductSaveProgress(mode, 0);
    state.productSaveProgressTimer = setInterval(() => updateProductSaveProgress(mode, Date.now() - startedAt), 300);
  }

  function stopProductSaveProgress(success = true) {
    clearInterval(state.productSaveProgressTimer);
    state.productSaveProgressTimer = null;
    const overlay = $('shop-product-save-progress');
    if (!overlay || overlay.hidden) return;
    if (!success) {
      overlay.hidden = true;
      overlay.dataset.state = '';
      return;
    }
    overlay.dataset.state = 'complete';
    $('shop-product-save-fill').style.width = '100%';
    $('shop-product-save-percent').textContent = '100%';
    $('shop-product-save-track').setAttribute('aria-valuenow', '100');
    $('shop-product-save-status').innerHTML = '<i></i>Salvat';
    $('shop-product-save-stage').textContent = 'Toate actualizările sunt în regulă.';
    $('shop-product-save-title').textContent = overlay.dataset.mode === 'create' ? 'Produsul este pregătit.' : 'Modificările au fost salvate.';
    $('shop-product-save-eta').textContent = 'finalizat';
    $('shop-product-save-steps').querySelectorAll('span').forEach(step => { step.className = 'active done'; step.removeAttribute('aria-current'); });
    window.setTimeout(() => { overlay.hidden = true; overlay.dataset.state = ''; }, 520);
  }

  async function saveProduct(event) {
    event.preventDefault();
    const invalid = $('shop-product-form').querySelector('input:invalid, select:invalid, textarea:invalid');
    if (invalid) {
      const panel = invalid.closest('[data-product-panel]');
      if (panel?.hidden) showProductStep(Number(panel.dataset.productPanel));
      invalid.reportValidity();
      return;
    }
    const button = $('shop-product-save');
    button.disabled = true;
    let saveSucceeded = false;
    try {
      if (!validateProductName()) { showProductStep(0); $('shop-product-name').focus(); throw new Error('Acest nume de produs exista deja.'); }
      try { await validateProductSlugAvailability(); }
      catch (error) { showProductStep(0); $('shop-product-slug').focus(); throw error; }
      const price = Number($('shop-product-price').value); const costPrice = Number(state.editingProduct?.cost_price || 0); const discount = Number($('shop-product-discount-value').value || 0); const discountType = $('shop-product-discount-type').value; const source = state.sources.find(item => item.id === $('shop-product-source').value);
      if (discount < 0 || (discount > 0 && (discountType === 'percent' ? discount >= 100 : discount >= price))) {
        showProductStep(1);
        $('shop-product-discount-value').focus();
        throw new Error(discountType === 'percent' ? 'Reducerea procentuală trebuie să fie sub 100%.' : 'Reducerea fixă trebuie să fie mai mică decât prețul.');
      }
      const salePrice = discount ? Math.round((discountType === 'fixed' ? price - discount : price * (1 - discount / 100)) * 100) / 100 : null;
      const categoryIds = selectedCategoryIds();
      const primaryCategoryId = [...categoryIds].sort((a, b) => categoryDepth(b) - categoryDepth(a))[0] || null;
      const payload = { source_id: source?.id || null, source_domain: source?.domain || 'cubisshop.ro', source_url: '', sku: $('shop-product-sku').value.trim(), supplier_product_code: $('shop-product-supplier-code').value.trim(), ean: $('shop-product-ean').value.trim(), name: $('shop-product-name').value.trim(), slug: $('shop-product-slug').value.trim(), short_description: $('shop-product-short').value.trim(), description_title: $('shop-product-description-title').value.trim(), description_html: richDescriptionHtml(), specifications: state.productSpecifications.map(item => ({ group: item.group.trim(), label: item.label.trim(), value: item.value.trim() })), questions: state.productQuestions.map(item => ({ question: item.question.trim(), answer: item.answer.trim() })), manufacturer_address: $('shop-product-manufacturer-address').value.trim(), manufacturer_email: $('shop-product-manufacturer-email').value.trim(), eu_responsible_person_name: $('shop-product-eu-name').value.trim(), eu_responsible_person_address: $('shop-product-eu-address').value.trim(), eu_responsible_person_email: $('shop-product-eu-email').value.trim(), product_model: $('shop-product-model').value.trim(), product_identifier: $('shop-product-identifier').value.trim(), safety_warnings_ro: $('shop-product-safety-warnings').value.trim(), safety_documents: $('shop-product-safety-documents').value.split(/\r?\n/).map(value => value.trim()).filter(Boolean), ce_marking_applicable: $('shop-product-ce').value === '' ? null : $('shop-product-ce').value === 'yes', compliance_documents: $('shop-product-compliance-documents').value.split(/\r?\n/).map(value => value.trim()).filter(Boolean), legal_warranty_months: $('shop-product-legal-warranty').value === '' ? null : Math.max(0, Number($('shop-product-legal-warranty').value)), commercial_warranty_months: $('shop-product-commercial-warranty').value === '' ? null : Math.max(0, Number($('shop-product-commercial-warranty').value)), software_updates_until: $('shop-product-software-updates').value || null, repairability_info: $('shop-product-repairability').value.trim(), spare_parts_info: $('shop-product-spare-parts').value.trim(), meta_title: $('shop-product-meta-title').value.trim(), meta_description: $('shop-product-meta-description').value.trim(), cost_price: costPrice, price, discount_type: discountType, discount_value: discount || null, discount_percent: discountType === 'percent' ? discount || null : null, sale_price: salePrice, category_id: primaryCategoryId, category_ids: categoryIds, manufacturer_id: $('shop-product-manufacturers').querySelector('input[type="radio"]:checked')?.value || null, brand_ids: Array.from($('shop-product-brands').querySelectorAll('input:checked')).map(input => input.value), unit_of_measure: $('shop-product-unit').value.trim() || 'buc', stock_mode: $('shop-product-stock-mode').value, stock_quantity: Math.max(0, Number($('shop-product-stock').value || 0)), is_accounting_stock_tracked: false, low_stock_threshold: Math.max(0, Number($('shop-product-low-stock').value || 0)), currency: 'RON', is_active: $('shop-product-active').checked, is_featured: $('shop-product-featured').checked, images: state.productImages.map((image, index) => ({ id: image.id, base64: image.base64, alt_text: image.alt_text || $('shop-product-name').value.trim(), sort_order: index })) };
      payload.legal_warranty_months = $('shop-product-legal-warranty').value === '' ? null : Math.max(0, Number($('shop-product-legal-warranty').value));
      if (!payload.name || !payload.slug || !Number.isFinite(price) || !Number.isFinite(costPrice) || costPrice < 0) throw new Error('Completeaza numele, slug-ul si preturile valide.');
      const saveMode = state.editingProduct ? 'edit' : 'create';
      const smartBillWarehouseId = String($('shop-smartbill-product-warehouse')?.value || '').trim();
      try { payload.variants = state.variantEditor.payload(); }
      catch (error) { showProductStep(2); throw error; }
      payload.variant_warehouse_id = smartBillWarehouseId;
      const smartBillLookup = state.smartBillSkuLookup;
      const smartBillAssociationRequested = Boolean(smartBillWarehouseId);
      if (smartBillAssociationRequested && (
        smartBillLookup?.status !== 'verified'
        || !smartBillLookup?.match?.id
        || payload.sku.toLocaleUpperCase('ro-RO') !== String(smartBillLookup?.sku || '').trim().toLocaleUpperCase('ro-RO')
      )) {
        showProductStep(0);
        throw new Error('Așteaptă verificarea SKU-ului în SmartBill înainte de salvare. Asocierea nu poate rămâne neconfirmată.');
      }
      startProductSaveProgress(saveMode);
      let saved = state.editingProduct ? await window.SHOP_API.updateProduct(state.editingProduct.id, payload) : await window.SHOP_API.createProduct(payload);
      state.editingProduct = saved;
      if (smartBillAssociationRequested) {
        try {
          const linkResult = await window.SHOP_API.linkProductSmartBill(saved.id, saved.sku, smartBillWarehouseId);
          if (!linkResult?.success || linkResult.status !== 'linked') throw new Error('API-ul nu a confirmat asocierea.');
          saved = await window.SHOP_API.getProduct(saved.id);
          const associationPersisted = saved.smartbill_link_status === 'linked'
            && Boolean(saved.smartbill_product_id)
            && String(saved.smartbill_sku || '').trim() === String(saved.sku || '').trim()
            && String(saved.smartbill_warehouse_id || '').trim() === smartBillWarehouseId;
          if (!associationPersisted) throw new Error('Verificarea finală a produsului nu conține asocierea salvată.');
          state.editingProduct = saved;
        } catch (linkError) {
          throw new Error(`Produsul a fost salvat, dar asocierea SmartBill nu a fost confirmată: ${linkError.message || 'eroare necunoscută'}`);
        }
      }
      const noticeWarning = await window.SHOP_COMPLIANCE.saveNotice(saved.id);
      closeModal('shop-product-modal');
      const warnings = noticeWarning ? [noticeWarning] : [];
      if (saved.stripe_sync_status === 'error') warnings.push(`Stripe: ${saved.stripe_sync_error || 'sincronizarea trebuie reincercata.'}`);
      if (saved.seo_page && !saved.seo_page.success) warnings.push(`Pagina Google: ${saved.seo_page.error || 'generarea trebuie reincercata.'}`);
      if (saved.newsletter_notification?.failed) warnings.push(`Newsletter: ${saved.newsletter_notification.failed} e-mailuri nu au putut fi trimise. Detaliile apar în Abonați newsletter.`);
      saveSucceeded = true;
      toast(warnings.length ? `Produs salvat. ${warnings.join(' · ')}` : 'Produsul, pagina SEO si sincronizarea au fost salvate.', warnings.length ? 'error' : 'success');
      await loadProducts();
    } catch (error) { toast(error.message || 'Produsul nu a putut fi salvat.', 'error'); } finally { stopProductSaveProgress(saveSucceeded); button.disabled = false; }
  }
  async function deleteProduct(id) { const product = state.products.find(item => item.id === id); if (!product || !confirm(`Stergi definitiv produsul „${product.name}”? Toate pozele lui vor fi sterse de pe server.`)) return; try { const result = await window.SHOP_API.deleteProduct(id); if (!result?.success || result.deleted_id !== id) throw new Error('Serverul nu a confirmat stergerea produsului.'); state.products = state.products.filter(item => item.id !== id); renderProducts(); await loadProducts(); if (state.products.some(item => item.id === id)) throw new Error('Produsul apare inca in catalog dupa stergere. Reincarca si incearca din nou.'); toast(`Produsul a fost sters definitiv${result.deleted_files ? ` impreuna cu ${result.deleted_files} fisiere` : ''}.`); } catch (error) { toast(error.message, 'error'); } }

  function shopDateTime(value) {
    if (!value) return '—';
    const normalized = String(value).replace(' ', 'T');
    const date = new Date(normalized);
    return Number.isNaN(date.getTime()) ? esc(value) : esc(new Intl.DateTimeFormat('ro-RO', { dateStyle: 'medium', timeStyle: 'short' }).format(date));
  }
  const invoiceThemeColors = { cubis: '#0066e6', smartbill: '#06b6d4', orange: '#ff8a00', green: '#19a86b', red: '#ef4056', purple: '#8b72e8' };
  const invoiceMoney = (value, currency = 'RON') => `${new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value || 0))} ${esc(currency || 'RON')}`;
  const invoiceAssetUrl = value => { const path = String(value || '').trim(); return !path || /^(?:https?:|data:)/i.test(path) ? path : `${String(window.SHOP_API_URL || 'https://cubisshop.ro/shop-api').replace(/\/$/, '')}/${path.replace(/^\/+/, '')}`; };
  function invoiceItemAmounts(item) {
    const quantityValue = Math.max(0, Number(item?.quantity || 0));
    const discount = Math.max(0, Math.min(100, Number(item?.discount_percent || 0)));
    const base = quantityValue * Number(item?.unit_price || 0);
    const net = base * (1 - discount / 100);
    const vat = net * Math.max(0, Number(item?.vat_rate || 0)) / 100;
    const discountNet = Math.max(0, base - net);
    return { base, net, vat, gross: net + vat, discountNet, discountGross: discountNet * (1 + Math.max(0, Number(item?.vat_rate || 0)) / 100) };
  }
  function invoicePartyCard(kind, party = {}) {
    const seller = kind === 'seller';
    const icon = seller
      ? '<svg viewBox="0 0 24 24"><path d="M4 21V5l8-3 8 3v16"/><path d="M9 21v-5h6v5M8 8h1m3 0h1m3 0h1M8 12h1m3 0h1m3 0h1"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>';
    const fiscal = party.cui ? `CUI ${esc(party.cui)}${party.registration_number ? ` · ${esc(party.registration_number)}` : ''}` : 'Persoană fizică';
    const location = [party.address, party.city, party.county, party.postal_code].filter(Boolean).map(esc).join(', ') || 'Adresă necompletată';
    return `<article class="shop-invoice-party ${seller ? 'seller' : 'buyer'}"><span>${icon}</span><small>${seller ? 'Furnizor' : 'Client'}</small><strong>${esc(party.name || '—')}</strong><em>${fiscal}</em><p>${location}</p>${party.email || party.phone ? `<p>${[party.email, party.phone].filter(Boolean).map(esc).join(' · ')}</p>` : ''}</article>`;
  }
  function renderInvoiceDetail(invoice) {
    const root = $('shop-invoice-detail-content');
    const payload = invoice?.payload;
    if (!root || !payload) return;
    const accent = invoiceThemeColors[invoice.theme] || invoiceThemeColors.cubis;
    const items = Array.isArray(payload.items) ? payload.items : [];
    const totals = items.reduce((sum, item) => { const line = invoiceItemAmounts(item); return { net: sum.net + line.net, vat: sum.vat + line.vat, gross: sum.gross + line.gross }; }, { net: 0, vat: 0, gross: 0 });
    const calculatedDiscount = items.reduce((sum, item) => sum + invoiceItemAmounts(item).discountGross, 0);
    const discountTotal = Math.max(0, Number(payload.discount_total || calculatedDiscount));
    const discountCode = String(payload.discount_code || '').trim();
    const productIcon = '<svg viewBox="0 0 24 24"><path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="M3 7v10l9 5 9-5V7M12 12v10"/></svg>';
    const courierIcon = '<svg viewBox="0 0 24 24"><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></svg>';
    const rows = items.map((item, index) => {
      const line = invoiceItemAmounts(item);
      const unitGross = line.gross / Math.max(1, Number(item.quantity || 1));
      const isDelivery = String(item.sku || '').trim().toUpperCase() === 'TRANSPORT';
      const imageUrl = invoiceAssetUrl(item.image_path);
      const thumbnail = isDelivery
        ? `<span class="shop-invoice-product-icon delivery" aria-label="Serviciu de curierat">${courierIcon}</span>`
        : imageUrl
          ? `<span class="shop-invoice-product-icon image"><img src="${esc(imageUrl)}" alt="Miniatură ${esc(item.name || 'produs')}" loading="lazy" decoding="async"></span>`
          : `<span class="shop-invoice-product-icon">${productIcon}</span>`;
      const discount = Number(item.discount_percent || 0) > 0
        ? `<em class="shop-invoice-line-discount"><b>−${esc(new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 2 }).format(Number(item.discount_percent)))}%</b><span>Reducere ${invoiceMoney(item.discount_amount_gross || line.discountGross, payload.currency)}</span></em>`
        : '';
      const content = `${thumbnail}<span class="shop-invoice-product-copy"><strong>${esc(item.name || 'Produs')}</strong><small>${esc(item.sku || 'Fără cod')} · ${esc(item.quantity)} ${esc(item.unit || 'buc.')} × ${invoiceMoney(unitGross, payload.currency)}</small><em>TVA ${esc(new Intl.NumberFormat('ro-RO').format(Number(item.vat_rate || 0)))}%</em>${discount}</span><b>${invoiceMoney(line.gross, payload.currency)}</b>${item.product_id ? '<span class="shop-invoice-product-arrow"><svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></span>' : ''}`;
      return item.product_id
        ? `<button type="button" class="shop-invoice-product interactive" data-invoice-product="${esc(item.product_id)}" title="Deschide fișa completă a produsului">${content}</button>`
        : `<div class="shop-invoice-product service">${content}</div>`;
    }).join('');
    const discountTotalRow = discountTotal > 0 ? `<span class="discount"><small>Reducere${discountCode ? ` · ${esc(discountCode)}` : ''}<em>inclusă în subtotal</em></small><strong>−${invoiceMoney(discountTotal, payload.currency)}</strong></span>` : '';
    const returnReference = invoice.status === 'return' ? `<p><strong>Retur pentru factura fiscală emisă ${esc(`${payload.related_invoice?.series || ''} ${payload.related_invoice?.number || ''}`.trim())}</strong> · comanda ${esc(payload.order_reference || invoice.order_number)}</p>` : '';
    root.innerHTML = `<section class="shop-invoice-detail-hero">
        <div><h3>Comanda ${esc(invoice.order_number)}</h3>
          <p>${invoice.status === 'return' ? 'Factură de retur' : 'Factură fiscală'} emisă pe ${esc(invoiceDate(invoice.issue_date))}</p>
          ${returnReference}
        </div>
        <div class="invoice-origin">${invoiceProvider(invoice)}${invoiceStatus(invoice.status)}</div>
      </section>
      <section class="shop-invoice-parties">${invoicePartyCard('seller', payload.seller)}${invoicePartyCard('buyer', payload.buyer)}</section>
      <section class="shop-invoice-products">
        <header><strong>Poziții facturate (${items.length})</strong><span>${productIcon}</span></header>
        ${rows || '<p class="shop-detail-empty">Factura nu conține poziții.</p>'}
      </section>
      <section class="shop-invoice-detail-bottom">
        <article class="shop-invoice-payment">
          <small>Plată și emitere</small><strong>${esc(payload.payment?.method || 'Metodă neprecizată')}</strong>
          <p>Scadență ${esc(invoiceDate(payload.due_date || payload.issue_date))} · emisă de ${esc(invoice.issued_by || 'Administrator')}</p>
          ${payload.notes ? `<em class="shop-invoice-payment-note">${esc(payload.notes)}</em>` : ''}
        </article>
        <article class="shop-invoice-totals">
          ${discountTotalRow}
          <span><small>Subtotal fără TVA</small><strong>${invoiceMoney(totals.net, payload.currency)}</strong></span>
          <span><small>TVA</small><strong>${invoiceMoney(totals.vat, payload.currency)}</strong></span>
          <span class="grand" style="--invoice-accent:${accent}"><small>Total factură</small><strong>${invoiceMoney(invoice.total, payload.currency)}</strong></span>
        </article>
      </section>`;
    renderInvoiceRecipient(invoice);
    root.querySelectorAll('[data-invoice-product]').forEach(button => button.addEventListener('click', () => void openProductDetail(button.dataset.invoiceProduct, { overOrder: true })));
    $('shop-invoice-detail-delete').hidden = !invoice.can_delete;
  }
  function renderInvoiceRecipient(invoice) {
    $('shop-invoice-detail-modal').querySelector('.shop-invoice-detail-footer-note').innerHTML = `${editorIcon(invoice.email_sent_at ? 'sent' : 'mail')}
      <span><small>${invoice.email_sent_at ? 'Trimisă la' : 'E-mail client'}</small><strong>${esc(invoice.customer_email || 'Adresă indisponibilă')}</strong></span>`;
    $('shop-invoice-detail-email').disabled = !invoice.customer_email;
  }
  let invoiceDetailRequest = 0;
  async function openInvoiceDetail(id) {
    if (!id) return;
    const request = ++invoiceDetailRequest;
    const summary = state.invoices.find(item => item.id === id) || null;
    state.invoiceDetail = summary ? { ...summary, can_delete: false } : null;
    $('shop-invoice-detail-title').textContent = summary?.display_number || 'Se încarcă...';
    $('shop-invoice-detail-content').innerHTML = '<div class="shop-invoice-detail-loading"><span class="shop-invoice-loading-icon"><i></i></span><strong>Încărcăm fișa facturii</strong><small>Produsele, clientul și documentele vor apărea imediat.</small></div>';
    $('shop-invoice-detail-delete').hidden = true;
    $('shop-invoice-detail-modal').querySelector('.shop-invoice-detail-footer-note').replaceChildren();
    $('shop-invoice-detail-email').disabled = !summary?.customer_email;
    openModal('shop-invoice-detail-modal');
    try {
      const invoice = await window.SHOP_API.getInvoice(id);
      if (request !== invoiceDetailRequest) return;
      if (!invoice?.payload) throw new Error('Serverul nu a trimis datele complete ale facturii. Reîncearcă după actualizare.');
      state.invoiceDetail = invoice;
      $('shop-invoice-detail-title').textContent = invoice.display_number;
      renderInvoiceDetail(invoice);
    } catch (error) {
      if (request !== invoiceDetailRequest) return;
      $('shop-invoice-detail-content').innerHTML = `<div class="shop-commerce-error">${esc(error.message || 'Factura nu a putut fi încărcată.')}</div>`;
    }
  }
  function navigateToIssuedInvoice(id) {
    if (!id) return;
    closeModal('shop-order-modal');
    closeModal('shop-invoice-issue-modal');
    window.switchTab?.('shop-invoices');
    requestAnimationFrame(() => void openInvoiceDetail(id));
  }
  async function copyInvoicePublicLink(id) {
    if (!id || state.invoiceBusy) return;
    state.invoiceBusy = id;
    try {
      const result = await window.SHOP_API.getInvoicePublicLink(id, 'pdf');
      clipboard.writeText(result.url);
      toast(`Linkul pentru ${state.invoiceDetail?.display_number || 'factură'} a fost copiat.`);
    } catch (error) { toast(error.message || 'Linkul facturii nu a putut fi obținut.', 'error'); }
    finally { state.invoiceBusy = ''; }
  }
  async function loadInvoices() {
    loading('shop-invoices-content', 'Se încarcă facturile emise...');
    try {
      const invoices = await window.SHOP_API.listInvoices();
      state.invoices = Array.isArray(invoices) ? invoices : [];
      renderInvoices();
    } catch (error) { failure('shop-invoices-content', error); }
  }
  function invoiceDate(value) {
    return String(value || '').replace(/^(\d{4})-(\d{2})-(\d{2}).*/, '$3.$2.$1');
  }
  function invoiceStatus(status) {
    const [key, label] = status === 'return' ? ['return', 'Retur'] : status === 'paid' ? ['paid', 'Plătită'] : ['unpaid', 'Neplătită'];
    return `<span class="invoice-badge ${key}">${label}</span>`;
  }
  function invoiceProvider(invoice) {
    return invoice.provider === 'smartbill'
      ? '<span class="invoice-source"><img src="assets/smartbill-logo.png" alt="">SmartBill</span>'
      : `<span class="invoice-source legacy">${editorIcon('pending')}Istoric</span>`;
  }
  function renderInvoiceResults() {
    const root = $('shop-invoice-results');
    if (!root) return;
    const term = normalizeSemanticSearch(state.invoiceQuery);
    const matching = state.invoices.filter(invoice => !term || normalizeSemanticSearch([
      invoice.display_number, invoice.order_number, invoice.buyer_name, invoice.buyer_cui, invoice.customer_email,
      invoice.total, invoice.currency, invoiceDate(invoice.issue_date), invoice.provider === 'smartbill' ? 'SmartBill' : 'Istoric',
    ].join(' ')).includes(term));
    const status = state.invoiceStatusFilter;
    const filtered = status === 'all' ? matching : matching.filter(item => item.status === status);
    const page = pageData(filtered, 'invoices');
    $('shop-invoices-search-clear').hidden = !state.invoiceQuery;
    $('shop-invoice-count').textContent = filtered.length === 1 ? '1 factură' : `${filtered.length} facturi`;
    $('shop-invoices-content').querySelectorAll('[data-invoice-status]').forEach(button => {
      const key = button.dataset.invoiceStatus;
      button.setAttribute('aria-pressed', String(status === key));
      button.querySelector('b').textContent = key === 'all' ? matching.length : matching.filter(item => item.status === key).length;
    });
    if (!page.items.length) {
      const hasData = state.invoices.length > 0;
      root.innerHTML = `<section class="records-empty">${editorIcon(hasData ? 'search' : 'receipt')}
        <strong>${hasData ? 'Nu am găsit facturi' : 'Nu există facturi emise'}</strong>
        <p>${hasData ? 'Încearcă alt număr de factură sau schimbă filtrul.' : 'Prima factură va apărea aici după emiterea dintr-o comandă.'}</p>
        ${hasData ? '<button type="button">Resetează filtrele</button>' : ''}
      </section>`;
      root.querySelector('button')?.addEventListener('click', () => {
        state.invoiceStatusFilter = 'all';
        $('shop-invoices-search-clear').click();
      });
      return;
    }
    const rows = page.items.map(invoice => {
      const number = esc(invoice.display_number);
      const email = esc(invoice.customer_email || 'Fără e-mail');
      const sent = Boolean(invoice.email_sent_at);
      const id = esc(invoice.id);
      const order = esc(invoice.order_number || '—');
      const buyer = esc(invoice.buyer_name || '—');
      const date = esc(invoiceDate(invoice.issue_date));
      return `<tr data-invoice-open="${id}">
        <td><div class="invoice-identity"><span class="invoice-paper">${editorIcon('receipt')}</span>
          <div><strong title="${number}">${number}</strong><small>${date}</small></div>
        </div></td>
        <td class="invoice-buyer"><strong title="${buyer}">${buyer}</strong>
          <small class="invoice-email ${sent ? 'sent' : ''}" title="${sent ? 'Trimisă la ' : ''}${email}">${editorIcon(sent ? 'sent' : 'mail')}<span>${email}</span></small>
        </td>
        <td class="invoice-order"><span title="${order}">${order}</span>${invoiceProvider(invoice)}</td>
        <td class="invoice-state">${invoiceStatus(invoice.status)}</td>
        <td class="invoice-amount"><strong class="catalog-price">${invoiceMoney(invoice.total, invoice.currency)}</strong></td>
        <td><button class="invoice-open" type="button" data-invoice-detail="${id}" aria-label="Deschide fișa facturii ${number}">${editorIcon('right')}</button></td>
      </tr>`;
    }).join('');
    root.innerHTML = `<div class="shop-commerce-table-wrap"><table class="shop-commerce-table invoices" aria-label="Lista facturilor emise">
      <thead><tr><th>Factură</th><th>Client</th><th class="invoice-order">Comandă</th><th class="invoice-state">Stare</th><th class="invoice-amount">Total</th><th aria-label="Fișă"></th></tr></thead>
      <tbody>${rows}</tbody></table></div>${pagination('invoices', filtered.length, page.page, page.pageCount, page.pageSize)}`;
    root.querySelectorAll('[data-invoice-open]').forEach(row => row.addEventListener('click', event => {
      if (event.target.closest('button') || !window.getSelection()?.toString()) void openInvoiceDetail(row.dataset.invoiceOpen);
    }));
    bindPagination('shop-invoice-results', 'invoices', renderInvoiceResults);
  }

  function renderInvoices() {
    const root = $('shop-invoices-content');
    if (!root) return;
    const total = status => {
      const sums = new Map();
      state.invoices.forEach(invoice => {
        if (invoice.status !== status) return;
        const currency = invoice.currency || 'RON';
        sums.set(currency, (sums.get(currency) || 0) + Number(invoice.total || 0));
      });
      return Array.from(sums, ([currency, sum]) => invoiceMoney(sum, currency)).join('<br>') || invoiceMoney(0);
    };
    const metric = (key, label, icon) => `<article data-tone="${key}"><span>${editorIcon(icon)}</span>
      <div><small>${label}</small><strong>${key === 'all' ? state.invoices.length : total(key)}</strong></div></article>`;
    const filter = (key, label) => `<button type="button" data-invoice-status="${key}">${label}<b></b></button>`;
    root.innerHTML = `<section class="records-metrics invoice-summary" aria-label="Rezumatul tuturor facturilor">
        ${metric('all', 'Facturi emise', 'receipt')}
        ${metric('paid', 'Încasat', 'wallet')}
        ${metric('unpaid', 'De încasat', 'pending')}
        ${metric('return', 'Retururi', 'refund')}
      </section>
      <section class="records-tools">
        <span class="records-count" id="shop-invoice-count" aria-live="polite"></span>
        <div class="records-search">${editorIcon('search')}
          <input id="shop-invoices-search" type="search" value="${esc(state.invoiceQuery)}" aria-label="Caută în facturile emise" placeholder="Factură, comandă, client, CUI sau e-mail" autocomplete="off">
          <button type="button" id="shop-invoices-search-clear" aria-label="Șterge căutarea">${editorIcon('close')}</button>
        </div>
        <div class="records-filters" role="group" aria-label="Stare factură">
          ${filter('all', 'Toate')}${filter('paid', 'Plătite')}${filter('unpaid', 'Neplătite')}${filter('return', 'Retururi')}
        </div>
      </section><div id="shop-invoice-results"></div>`;
    const search = $('shop-invoices-search');
    const update = () => {
      state.invoiceQuery = search.value;
      state.pages.invoices = 1;
      renderInvoiceResults();
    };
    search.addEventListener('input', update);
    $('shop-invoices-search-clear').addEventListener('click', () => { search.value = ''; search.focus(); update(); });
    root.querySelectorAll('[data-invoice-status]').forEach(button => button.addEventListener('click', () => {
      state.invoiceStatusFilter = button.dataset.invoiceStatus;
      update();
    }));
    renderInvoiceResults();
  }
  async function downloadIssuedInvoice(id, format = 'pdf') {
    if (!id || state.invoiceBusy) return;
    state.invoiceBusy = id;
    try { saveNirDownload(await window.SHOP_API.downloadInvoice(id, format)); }
    catch (error) { toast(error.message || 'Factura nu a putut fi descărcată.', 'error'); }
    finally { state.invoiceBusy = ''; }
  }
  async function deleteIssuedInvoice(id) {
    if (!id || state.invoiceBusy) return;
    state.invoiceBusy = id;
    let invoice;
    try {
      invoice = await window.SHOP_API.getInvoice(id);
      state.invoiceDetail = invoice;
      state.invoices = state.invoices.map(item => item.id === id ? { ...item, can_delete: Boolean(invoice?.can_delete), spv_status: invoice?.spv_status || item.spv_status } : item);
      $('shop-invoice-detail-delete').hidden = !invoice?.can_delete;
    } catch (error) {
      $('shop-invoice-detail-delete').hidden = true;
      toast(error.message || 'Permisiunea de ștergere nu a putut fi verificată.', 'error');
      return;
    } finally { state.invoiceBusy = ''; }
    if (!invoice?.can_delete) return;
    if (!confirm(`Ștergi ${invoice.display_number}?\n\nOperația este disponibilă numai pentru documente istorice locale. Facturile SmartBill nu pot fi șterse din Cubis.`)) return;
    state.invoiceBusy = id;
    try {
      const result = await window.SHOP_API.deleteInvoice(id);
      if (state.invoiceDetail?.id === id) closeModal('shop-invoice-detail-modal');
      state.invoiceDetail = null;
      state.invoices = state.invoices.filter(item => item.id !== id);
      toast(`${result.released_number || invoice.display_number} a fost eliberat pentru următoarea factură.`);
      await Promise.all([loadInvoices(), loadOrders()]);
    } catch (error) { toast(error.message || 'Factura nu a putut fi ștearsă.', 'error'); }
    finally { state.invoiceBusy = ''; }
  }
  async function emailIssuedInvoice(id) {
    if (!id || state.invoiceBusy) return;
    const invoice = state.invoices.find(item => item.id === id) || state.editingOrder?.invoice;
    if (!invoice?.customer_email) return toast('Factura nu are o adresă de e-mail validă.', 'error');
    if (!confirm(`Trimiți ${invoice.display_number} la ${invoice.customer_email}?`)) return;
    state.invoiceBusy = id;
    try {
      const result = await window.SHOP_API.sendInvoiceEmail(id);
      if (!result.sent) throw new Error(result.error || 'E-mailul nu a putut fi trimis.');
      if (state.invoiceDetail?.id === id) renderInvoiceRecipient({ ...state.invoiceDetail, email_sent_at: new Date().toISOString() });
      toast(`Factura a fost trimisă la ${result.recipient}.`);
      await loadInvoices();
    } catch (error) { toast(error.message || 'Factura nu a putut fi trimisă.', 'error'); }
    finally { state.invoiceBusy = ''; }
  }
  function openInvoiceIssue(orderId) {
    const order = state.orders.find(item => item.id === orderId) || (state.editingOrder?.id === orderId ? state.editingOrder : null);
    if (!order) return;
    if (order.invoice) { navigateToIssuedInvoice(order.invoice.id); return; }
    if (['cancelled', 'refunded'].includes(order.status)) return toast('Nu poți emite o factură normală pentru o comandă anulată sau rambursată.', 'error');
    state.invoiceIssueOrder = order;
    const paired = order.status === 'return_confirmed';
    const modal = $('shop-invoice-issue-modal');
    const title = modal?.querySelector('header h2');
    const lead = modal?.querySelector('.shop-invoice-issue-lead p');
    const note = modal?.querySelector('.shop-invoice-issue-note span');
    if (title) title.textContent = paired ? 'Emite factura și returul' : 'Emite factura';
    if (lead) lead.textContent = paired ? 'Emiterea SmartBill pentru documentele de retur rămâne blocată până la aprobarea fluxului fiscal dedicat.' : 'SmartBill verifică SKU-ul și stocul, alocă numărul real și descarcă fiecare poziție din gestiunea asociată.';
    if (note) note.textContent = paired ? 'Returul nu va fi emis automat în această etapă.' : 'Numărul este atribuit exclusiv de SmartBill. Factura emisă nu este regenerată local.';
    $('shop-invoice-issue-order').textContent = order.order_number;
    $('shop-invoice-issue-client').textContent = orderCustomerDisplayName(order) || 'Client';
    $('shop-invoice-issue-total').textContent = `${new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2 }).format(Number(order.total || 0))} ${order.currency || 'RON'}`;
    $('shop-invoice-issue-email').textContent = !state.smartBillSettings?.email_enabled ? 'Trimiterea prin e-mail este dezactivată în setările SmartBill.' : order.customer_email ? `PDF-ul original va fi trimis la ${order.customer_email}` : 'Comanda nu are o adresă de e-mail validă.';
    $('shop-invoice-issue-email-title').textContent = paired ? 'Trimite factura pozitivă' : 'Trimite și pe e-mail';
    $('shop-invoice-issue-send-email').checked = Boolean(order.customer_email && state.smartBillSettings?.email_enabled);
    $('shop-invoice-issue-send-email').disabled = !order.customer_email || !state.smartBillSettings?.email_enabled;
    $('shop-invoice-return-email-option').hidden = !paired;
    $('shop-invoice-issue-return-email').textContent = order.customer_email ? `PDF separat la ${order.customer_email}` : 'Comanda nu are o adresă de e-mail validă.';
    $('shop-invoice-issue-send-return-email').checked = paired && Boolean(order.customer_email);
    $('shop-invoice-issue-send-return-email').disabled = !order.customer_email;
    syncInvoiceIssuePanel();
    openModal('shop-invoice-issue-modal');
  }
  function syncInvoiceIssuePanel() {
    ['shop-invoice-issue-send-email', 'shop-invoice-issue-send-return-email'].forEach(id => {
      const toggle = $(id);
      const label = toggle?.closest('.shop-invoice-email-switch');
      label?.classList.toggle('active', Boolean(toggle?.checked));
      label?.classList.toggle('disabled', Boolean(toggle?.disabled));
    });
    const sendEmailToggle = $('shop-invoice-issue-send-email');
    const text = $('shop-invoice-issue-confirm')?.querySelector('span');
    if (text) text.textContent = state.invoiceIssueOrder?.status === 'return_confirmed' ? 'Emite ambele' : sendEmailToggle?.checked ? 'Emite și trimite' : 'Emite factura';
  }
  async function submitInvoiceIssue(event) {
    event.preventDefault();
    const order = state.invoiceIssueOrder;
    if (!order || state.invoiceBusy) return;
    const sendEmail = Boolean($('shop-invoice-issue-send-email')?.checked);
    const sendReturnEmail = order.status === 'return_confirmed' && Boolean($('shop-invoice-issue-send-return-email')?.checked);
    const button = $('shop-invoice-issue-confirm');
    button.disabled = true;
    state.invoiceBusy = order.id;
    try {
      const invoice = await window.SHOP_API.issueInvoice(order.id, sendEmail, sendReturnEmail);
      closeModal('shop-invoice-issue-modal');
      state.invoiceIssueOrder = null;
      const notification = invoice.email_notification;
      const pairedMessage = invoice.return_invoice ? (invoice.return_invoice_email?.sent ? ` ${invoice.return_invoice.display_number} a fost emisă ca retur, cu referință la factura pozitivă și comanda ${order.order_number}, apoi trimisă clientului.` : invoice.return_invoice_email?.requested === false ? ` ${invoice.return_invoice.display_number} a fost emisă și nu a fost trimisă pe e-mail, conform selecției tale.` : ` ${invoice.return_invoice.display_number} a fost emisă cu referințele complete, dar PDF-ul de retur nu a putut fi trimis: ${invoice.return_invoice_email?.error || 'verifică SMTP.'}`) : '';
      toast((sendEmail ? (notification?.sent ? `${invoice.display_number} a fost emisă și trimisă la ${notification.recipient}.` : `${invoice.display_number} a fost emisă, dar e-mailul nu a plecat: ${notification?.error || 'verifică SMTP.'}`) : `${invoice.display_number} a fost emisă.`) + pairedMessage, sendEmail && !notification?.sent ? 'error' : 'success');
      const refreshed = await window.SHOP_API.getOrder(order.id);
      state.orders = state.orders.map(item => item.id === refreshed.id ? refreshed : item);
      if (state.editingOrder?.id === refreshed.id) renderOrderDetails(refreshed);
      renderOrders();
      await loadInvoices();
    } catch (error) { toast(error.message || 'Factura nu a putut fi emisă.', 'error'); }
    finally { state.invoiceBusy = ''; button.disabled = false; }
  }

  async function loadOrders() { loading('shop-orders-content', 'Se incarca comenzile...'); try { const orders = await window.SHOP_API.listOrders(); state.orders = Array.isArray(orders) ? orders : []; renderOrders(); } catch (error) { failure('shop-orders-content', error); } }
  function orderCustomerKind(order) {
    const company = String(order?.customer_type || '').toLowerCase() === 'company'
      || Boolean(String(order?.company_name || '').trim())
      || Boolean(String(order?.company_cui || '').trim())
      || Boolean(String(order?.company_registration_number || '').trim());
    return company
      ? { key: 'company', short: 'PJ', label: 'Persoană juridică' }
      : { key: 'individual', short: 'PF', label: 'Persoană fizică' };
  }
  function orderCustomerBadge(order) {
    const kind = orderCustomerKind(order);
    return `<span class="shop-order-customer-type ${kind.key}" title="${kind.label}" aria-label="${kind.label}">${kind.short}</span>`;
  }
  function orderCustomerDisplayName(order) {
    const serverName = String(order?.customer_display_name || '').trim();
    if (serverName) return serverName.toLocaleUpperCase('ro-RO');
    const companyName = String(order?.company_name || '').trim();
    const displayName = String(order?.customer_type || '').toLowerCase() === 'company' && companyName
      ? companyName
      : String(order?.customer_name || '').trim();
    return displayName.toLocaleUpperCase('ro-RO');
  }
  function orderPaymentChips(order, labels) {
    const isCard = order.payment_method === 'card';
    const methodLabel = order.payment_method_label || (isCard ? 'Card online' : 'Ramburs');
    const methodIcon = isCard
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h3"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="3"/><circle cx="12" cy="12" r="2.5"/><path d="M7 9.5a2.5 2.5 0 0 1-1.5 2.3M17 14.5a2.5 2.5 0 0 1 1.5-2.3"/></svg>';
    const paymentState = ['pending', 'paid', 'failed', 'refunded'].includes(order.payment_status) ? order.payment_status : 'pending';
    return `<div class="order-payment"><span>${methodIcon}${esc(methodLabel)}</span>
      <small class="${paymentState}">${esc(labels[paymentState] || paymentState)}</small></div>`;
  }
  function orderListRow(order, paymentLabels) {
    const number = esc(order.order_number);
    const date = new Date(String(order.created_at || '').replace(' ', 'T'));
    const invoice = order.invoice;
    const invoiceTitle = invoice ? `Deschide ${esc(invoice.display_number)} în Facturi emise` : 'Emite factura';
    const invoiceAction = !invoice && terminalStatuses.includes(order.status)
      ? '<span class="order-no-invoice" title="Nu se poate emite o factură pentru o comandă anulată sau rambursată">Fără factură</span>'
      : `<button type="button" class="order-invoice${invoice ? ' issued' : ''}" data-order-invoice="${esc(order.id)}"
           title="${invoiceTitle}" aria-label="${invoiceTitle} · ${number}">
           <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2V2Z"/><path d="M9 7h6M9 11h6M9 15h4"/></svg>
           <span>${invoice ? esc(invoice.display_number) : 'Emite'}</span>
         </button>`;
    return `<tr data-order-open="${esc(order.id)}">
      <td><strong>${number}</strong><small>${Number.isNaN(date.getTime()) ? '—' : esc(date.toLocaleString('ro-RO'))}</small></td>
      <td><div class="order-client"><strong>${esc(orderCustomerDisplayName(order))}</strong>${orderCustomerBadge(order)}</div>
          <small>${esc(order.customer_phone)}</small></td>
      <td><span class="order-badge" data-status="${esc(order.status)}">${esc(statusShortLabels[order.status] || order.status)}</span></td>
      <td>${orderPaymentChips(order, paymentLabels)}</td>
      <td><span class="catalog-price">${money(order.total)}</span></td>
      <td>${invoiceAction}</td>
      <td><button type="button" class="order-open" aria-label="Deschide comanda ${number}">${editorIcon('right')}</button></td>
    </tr>`;
  }
  function renderOrders() {
    const normalizeSearch = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const paymentStatusLabels = { pending: 'În așteptare', paid: 'Plătită', failed: 'Eșuată', refunded: 'Rambursată' };
    const term = normalizeSearch(state.orderQuery);
    const searchTerms = term.split(/\s+/).filter(Boolean);
    const filtered = state.orders.filter(order => {
      const created = new Date(String(order.created_at || '').replace(' ', 'T'));
      const createdLabels = Number.isNaN(created.getTime()) ? [] : [created.toLocaleDateString('ro-RO'), created.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' }), created.toLocaleString('ro-RO')];
      const customerKind = orderCustomerKind(order);
      const searchText = normalizeSearch([order.order_number, orderCustomerDisplayName(order), order.customer_name, order.customer_phone, order.customer_email, customerKind.short, customerKind.label, order.company_name, order.company_cui, order.company_registration_number, order.company_address, order.address, order.city, order.county, order.postal_code, order.created_at, ...createdLabels, order.status, statusLabels[order.status], statusShortLabels[order.status], order.payment_method, order.payment_method_label, order.payment_method === 'card' ? 'card online plata cu cardul' : 'ramburs la curier plata ramburs numerar cash', order.payment_status, paymentStatusLabels[order.payment_status], ...(Array.isArray(order.items) ? order.items.flatMap(item => [item.product_name, item.product_sku]) : [])].join(' '));
      const compactSearchText = searchText.replace(/\s+/g, '');
      if (searchTerms.length && !searchTerms.every(searchTerm => searchText.includes(searchTerm) || compactSearchText.includes(searchTerm.replace(/\s+/g, '')))) return false;
      if (state.orderStatusFilter === 'returned' && !['return_confirmed', 'refunded'].includes(order.status)) return false;
      if (!['all', 'returned'].includes(state.orderStatusFilter) && order.status !== state.orderStatusFilter) return false;
      if (state.orderPaymentMethodFilter === 'card' && order.payment_method !== 'card') return false;
      if (state.orderPaymentMethodFilter === 'cash' && order.payment_method === 'card') return false;
      if (state.orderPaymentStatusFilter !== 'all' && order.payment_status !== state.orderPaymentStatusFilter) return false;
      return true;
    });
    const page = pageData(filtered, 'orders');
    const rows = page.items.map(order => orderListRow(order, paymentStatusLabels)).join('');
    const activeOrders = state.orders.filter(item => !terminalStatuses.includes(item.status));
    const grossCollected = activeOrders.filter(item => item.payment_status === 'paid').reduce((sum, item) => sum + Number(item.total || 0), 0);
    const returnsTotal = state.orders.reduce((sum, item) => sum + Math.abs(Number(item.return_invoice?.total || 0)), 0);
    const collectedReturnDeduction = activeOrders.filter(item => item.payment_status === 'paid').reduce((sum, item) => sum + Math.abs(Number(item.return_invoice?.total || 0)), 0);
    const collected = grossCollected - collectedReturnDeduction;
    const pendingCash = activeOrders.filter(item => item.payment_method !== 'card' && item.payment_status === 'pending').reduce((sum, item) => sum + Number(item.total || 0), 0);
    const orderMetrics = [
      { tone: 'blue', icon: statusIcon('new'), label: 'Comenzi noi', value: String(state.orders.filter(item => item.status === 'new').length), help: 'Comenzi în procesare' },
      { tone: 'orange', icon: statusIcon('processing'), label: 'În pregătire', value: String(state.orders.filter(item => item.status === 'processing').length), help: 'Se pregătesc pentru livrare' },
      { tone: 'pink', icon: statusIcon('return_confirmed'), label: `Retururi · ${state.orders.filter(item => item.return_invoice).length}`, value: money(returnsTotal), help: 'Facturi de retur emise' },
      { tone: 'purple', icon: '<svg viewBox="0 0 24 24"><path d="M4 7h16v11H4z"/><path d="M7 7V5h10v2M8 13h4"/></svg>', label: 'Total', value: money(collected + pendingCash), help: 'Încasări + ramburs în așteptare' },
      { tone: 'green', icon: statusIcon('completed'), label: 'Încasat', value: money(collected), help: 'Toate plățile încasate' },
      { tone: 'amber', icon: editorIcon('money'), label: 'De încasat', value: money(pendingCash), help: 'Ramburs în așteptare' },
    ];
    const metricsHtml = `<section class="orders-summary" aria-label="Rezumatul tuturor comenzilor">${orderMetrics.map(item => `
      <article class="${item.tone}" title="${esc(item.help)}">
        <span aria-hidden="true">${item.icon}</span>
        <div><small>${esc(item.label)}</small><strong>${esc(item.value)}</strong></div>
      </article>`).join('')}</section>`;
    const option = (key, text, selected) => `<option value="${key}" ${key === selected ? 'selected' : ''}>${esc(text)}</option>`;
    const options = (labels, selected) => Object.entries(labels).map(([key,text]) => option(key, text, selected)).join('');
    const filter = (id, label, icon, selected, choices) => `<label class="order-select${selected !== 'all' ? ' active' : ''}">
      ${icon}<select id="shop-orders-${id}-filter" aria-label="${label}" title="${label}">
        ${choices}
      </select>${editorIcon('down')}</label>`;
    const hasFilters = state.orderQuery || state.orderStatusFilter !== 'all' || state.orderPaymentMethodFilter !== 'all' || state.orderPaymentStatusFilter !== 'all';
    const countLabel = hasFilters ? (filtered.length === 1 ? 'rezultat' : 'rezultate') : (filtered.length === 1 ? 'comandă' : 'comenzi');
    const filtersHtml = `<section class="orders-tools" aria-label="Căutare și filtre">
      <div class="orders-count" aria-live="polite">${editorIcon('list')}<b>${filtered.length}</b> ${countLabel}</div>
      <label class="order-search">${editorIcon('search')}<input id="shop-orders-search" type="search" autocomplete="off" spellcheck="false"
        aria-label="Caută comenzi" placeholder="Client, comandă, telefon sau produs" value="${esc(state.orderQuery)}"></label>
      ${filter('status', 'Status comandă', editorIcon('box'), state.orderStatusFilter,
        option('all', 'Toate statusurile', state.orderStatusFilter) + option('returned', 'Returnate', state.orderStatusFilter) + options(statusLabels, state.orderStatusFilter))}
      ${filter('payment-method', 'Metodă de plată', editorIcon('money'), state.orderPaymentMethodFilter,
        options({all:'Toate metodele', card:'Card online', cash:'Ramburs la curier'}, state.orderPaymentMethodFilter))}
      ${filter('payment-status', 'Status plată', statusIcon('completed'), state.orderPaymentStatusFilter,
        options({all:'Toate plățile', ...paymentStatusLabels}, state.orderPaymentStatusFilter))}
      <button type="button" id="shop-orders-filter-reset" title="Resetează filtrele" aria-label="Resetează filtrele" ${hasFilters ? '' : 'disabled'}>
        ${statusIcon('return_requested')}</button>
    </section>`;
    const tableHtml = rows ? `<div class="shop-commerce-table-wrap"><table class="shop-commerce-table orders" aria-label="Comenzi">
      <thead><tr><th>Comandă</th><th>Client</th><th>Status</th><th>Plată</th><th>Total</th><th>Factură</th><th aria-label="Deschide"></th></tr></thead>
      <tbody>${rows}</tbody></table></div>${pagination('orders', filtered.length, page.page, page.pageCount, page.pageSize)}`
      : empty('Nicio comandă găsită', 'Schimbă căutarea sau resetează filtrele.');
    const host = $('shop-orders-content');
    if (!state.orders.length) {
      host.innerHTML = empty('Nicio comandă', 'Comenzile trimise de pe site vor apărea automat aici.');
      return;
    }
    host.innerHTML = metricsHtml + filtersHtml + tableHtml;
    host.querySelectorAll('[data-order-open]').forEach(row => row.addEventListener('click', () => openOrder(row.dataset.orderOpen)));
    host.querySelectorAll('[data-order-invoice]').forEach(button => button.addEventListener('click', event => { event.stopPropagation(); openInvoiceIssue(button.dataset.orderInvoice); }));
    $('shop-orders-search')?.addEventListener('input', event => {
      const input = event.currentTarget;
      state.orderQuery = input.value;
      state.pages.orders = 1;
      const caret = input.selectionStart ?? state.orderQuery.length;
      clearTimeout(state.orderSearchTimer);
      state.orderSearchTimer = setTimeout(() => {
        const restoreFocus = document.activeElement === input;
        renderOrders();
        if (!restoreFocus) return;
        const nextInput = $('shop-orders-search');
        nextInput?.focus({ preventScroll: true });
        nextInput?.setSelectionRange?.(Math.min(caret, state.orderQuery.length), Math.min(caret, state.orderQuery.length));
      }, 90);
    });
    [['shop-orders-status-filter', 'orderStatusFilter'], ['shop-orders-payment-method-filter', 'orderPaymentMethodFilter'], ['shop-orders-payment-status-filter', 'orderPaymentStatusFilter']].forEach(([id, key]) => $(id)?.addEventListener('change', event => { state[key] = event.target.value; state.pages.orders = 1; renderOrders(); }));
    $('shop-orders-filter-reset')?.addEventListener('click', () => { clearTimeout(state.orderSearchTimer); state.orderQuery = ''; state.orderStatusFilter = 'all'; state.orderPaymentMethodFilter = 'all'; state.orderPaymentStatusFilter = 'all'; state.pages.orders = 1; renderOrders(); });
    bindPagination('shop-orders-content', 'orders', renderOrders);
  }
  const orderGlyphs = {
    note: 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 7h6M9 11h6M9 15h4',
    next: 'm9 6 6 6-6 6',
    edit: 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z',
    bin: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
    mail: 'M3 5h18v14H3z M3 6l9 7 9-7',
    lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3',
    time: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
    card: 'M2 5h20v14H2zM2 10h20M6 15h4',
    check: 'm5 12 4 4L19 6',
    add: 'M5 12h14M12 5v14'
  };
  function orderGlyph(name) {
    return `<svg class="od-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="${orderGlyphs[name]}"/></svg>`;
  }
  function orderTimeline(order) {
    const events = [...(order.status_history || [])];
    if (events.at(-1)?.to_status !== order.status) events.push({ to_status: order.status });
    const steps = events.reverse().map((entry, index) => {
      const label = statusLabels[entry.to_status] || entry.to_status;
      const meta = [entry.created_at && dateTime(entry.created_at), entry.changed_by].filter(Boolean).join(' · ');
      const mail = entry.email_status === 'failed' ? '<small class="od-error">E-mail netrimis</small>'
        : entry.customer_notified || entry.email_status === 'sent' ? '<small class="od-ok">Client notificat prin e-mail</small>' : '';
      return `<li><span>${statusIcon(entry.to_status)}</span><div><b>${esc(label)}</b>${index === 0 ? '<em>Acum</em>' : ''}
        ${meta ? `<small>${esc(meta)}</small>` : ''}${mail}</div></li>`;
    }).join('');
    return `<section class="od-card"><h3>${orderGlyph('time')}Activitate</h3><ol class="od-events">${steps}
      <li><span>${orderGlyph('note')}</span><div><b>Comandă plasată</b><small>${esc(dateTime(order.created_at))}</small></div></li>
    </ol></section>`;
  }
  function orderStatusPicker(order) {
    const choices = statusDefinitions.map(item => {
      const allowed = canChangeOrderStatus(order.status, item.value);
      return `<label class="od-state ${allowed ? '' : 'locked'}" title="${esc(item.description)}">
        <input type="radio" name="shop-order-status" value="${item.value}" ${order.status === item.value ? 'checked' : ''} ${allowed ? '' : 'disabled'}>
        ${statusIcon(item.value)}<span>${esc(statusShortLabels[item.value])}</span>
        ${allowed ? `<i>${orderGlyph('check')}</i>` : orderGlyph('lock')}
      </label>`;
    });
    const returnsAt = statusDefinitions.findIndex(item => item.value === 'return_requested');
    return `<div class="od-columns">
      <section class="od-card"><h3>${statusIcon('shipped')}Procesare și livrare</h3>${choices.slice(0, returnsAt).join('')}</section>
      <section class="od-card"><h3>${statusIcon('return_requested')}Retur și anulare</h3>${choices.slice(returnsAt).join('')}</section>
    </div><p id="order-status-help" aria-live="polite"></p>`;
  }

  function syncOrderOverview() {
    const status = document.querySelector('input[name="shop-order-status"]:checked')?.value;
    const payment = $('shop-order-payment-status')?.selectedOptions[0];
    if (!status || !payment) return;
    $('order-selected-status').innerHTML = statusIcon(status) + esc(statusShortLabels[status] || status);
    $('order-selected-payment').textContent = payment.textContent;
    $('order-status-help').textContent = statusDefinitions.find(item => item.value === status)?.description || '';
  }
  function normalizeWhatsAppPhone(value) {
    let digits = String(value || '').replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.startsWith('0') && digits.length === 10) digits = `40${digits.slice(1)}`;
    if (digits.length === 9) digits = `40${digits}`;
    return digits;
  }
  function orderDetailRow(label, value, strong = false) {
    return `<div class="shop-order-detail-row"><small>${esc(label)}</small><span class="${strong ? 'strong' : ''}">${esc(String(value || '').trim() || '—')}</span></div>`;
  }
  function orderDeliveryInput(label, id, value, strong = false) {
    return `<label class="shop-order-delivery-field ${strong ? 'strong' : ''}"><small>${esc(label)}</small><input id="${id}" value="${esc(value || '')}" readonly></label>`;
  }
  function orderCustomerInput(label, id, value, strong = false, type = 'text') {
    return `<label class="shop-order-delivery-field shop-order-customer-field ${strong ? 'strong' : ''}"><small>${esc(label)}</small><input id="${id}" type="${type}" value="${esc(value || '')}" readonly autocomplete="off"></label>`;
  }
  async function openOrderContact(kind, phone) {
    try {
      if (kind === 'call') {
        const target = String(phone || '').replace(/[^\d+]/g, '');
        if (!target) throw new Error('Comanda nu are un număr de telefon valid.');
        await shell.openExternal(`tel:${target}`);
        return;
      }
      const target = normalizeWhatsAppPhone(phone);
      if (!target) throw new Error('Comanda nu are un număr de telefon valid.');
      try { await shell.openExternal(`whatsapp://send?phone=${target}`); }
      catch (_error) { await shell.openExternal(`https://web.whatsapp.com/send?phone=${target}&type=phone_number&app_absent=0`); }
    } catch (error) { toast(error.message || 'Acțiunea nu a putut fi deschisă.', 'error'); }
  }
  function syncOrderNotify() {
    const notify = $('shop-order-notify');
    const helper = $('shop-order-notify-helper');
    const title = notify?.closest('label')?.querySelector('strong');
    const status = document.querySelector('input[name="shop-order-status"]:checked')?.value || state.editingOrder?.status;
    if (!notify || !state.editingOrder) return;
    const hasEmail = Boolean(state.editingOrder.customer_email);
    const changed = status !== state.editingOrder.status;
    const isCancellation = status === 'cancelled' && changed;
    const isReturnRequest = status === 'return_requested' && changed;
    const isReturnConfirmation = status === 'return_confirmed' && changed;
    const cancellationField = $('shop-order-cancellation-field');
    const cancellationReason = $('shop-order-cancellation-reason');
    const returnField = $('shop-order-return-field');
    if (cancellationField) cancellationField.hidden = status !== 'cancelled';
    if (cancellationReason) cancellationReason.disabled = state.editingOrder.status === 'cancelled';
    if (returnField) returnField.hidden = !['return_requested', 'return_refused', 'return_confirmed', 'refunded'].includes(status);
    notify.disabled = isCancellation || !hasEmail || !changed;
    if (isCancellation) notify.checked = true;
    else if (notify.disabled) notify.checked = false;
    if (helper) helper.textContent = !hasEmail ? 'Comanda nu are o adresă de e-mail.' : isReturnRequest ? `Clientul va primi e-mailul „Am primit solicitarea ta de retur” la ${state.editingOrder.customer_email}.` : isReturnConfirmation ? `Clientul poate primi confirmarea aprobării. Factura de retur, dacă există factura pozitivă, se trimite automat separat.` : isCancellation ? `Confirmarea anulării va fi trimisă automat la ${state.editingOrder.customer_email}.` : !changed ? 'Alege un status diferit, apoi poți trimite automat rezumatul comenzii.' : `Rezumatul și linkul de urmărire vor fi trimise la ${state.editingOrder.customer_email}.`;
    if (title) title.textContent = isReturnRequest ? 'Trimite confirmarea solicitării' : isReturnConfirmation ? 'Trimite confirmarea returului' : isCancellation ? 'Confirmare automată pe e-mail' : 'Trimite actualizarea pe e-mail';
    syncOrderOverview();
    syncReturnEstimate();
  }

  // This is a draft preview. Confirmed amounts always come from the order.
  function syncReturnEstimate() {
    const field = $('shop-order-return-field');
    if (!field || field.hidden) return;
    const order = state.editingOrder;
    const rows = [...field.querySelectorAll('.shop-order-return-item')];
    const locked = ['return_confirmed', 'refunded'].includes(order.status);
    const refused = rows.length > 0 && rows.every(row => row.dataset.returnStatus === 'refused');
    const partial = rows.some(row => ['partial', 'refused'].includes(row.dataset.returnStatus));
    const payer = field.querySelector('[name="shop-order-return-shipping-payer"]:checked')?.value || order.return_shipping_payer;
    const draft = field.querySelector('[data-return-shipping-cost]')?.value;
    const cost = Number(String(draft ?? order.return_shipping_cost ?? 0).replace(',', '.'));
    const deduction = payer === 'company' || refused ? 0 : Math.max(0, cost || 0);
    const estimate = Math.max(0, Number(order.return_items_gross ?? order.total ?? 0) + Number(order.return_delivery_refund || 0) - deduction);
    field.querySelector('[data-return-deduction]').textContent = (deduction ? '−' : '') + money(deduction);
    field.querySelector('[data-return-estimate]').textContent = locked && order.return_refund_amount != null
      ? money(order.return_refund_amount) : refused ? money(0) : partial ? 'După verificare' : money(estimate);
  }

  async function sendCurrentOrderStatus() {
    const order = state.editingOrder;
    const button = $('shop-order-send-current-status');
    if (!order || !button || button.disabled) return;
    button.disabled = true;
    button.classList.add('busy');
    try {
      const notification = await window.SHOP_API.sendOrderStatusEmail(order.id);
      if (!notification?.sent) throw new Error(notification?.error || 'E-mailul nu a putut fi trimis.');
      toast(`Statusul curent al comenzii ${order.order_number} a fost trimis la ${notification.recipient || order.customer_email}.`, 'success');
    } catch (error) {
      toast(error.message || 'Statusul curent nu a putut fi trimis.', 'error');
    } finally {
      button.classList.remove('busy');
      button.disabled = !order.customer_email;
    }
  }
  function closeOrderProductPicker() {
    clearTimeout(state.orderProductPickerTimer);
    document.getElementById('shop-order-product-picker')?.remove();
  }
  function closeOrderReplacementDialog() {
    document.getElementById('shop-order-replacement-dialog')?.remove();
  }
  function openOrderReplacementTransportDialog() {
    const order = state.editingOrder;
    if (!order || order.status !== 'completed' || !order.invoice) return;
    closeOrderReplacementDialog();
    const overlay = document.createElement('div');
    overlay.id = 'shop-order-replacement-dialog';
    overlay.className = 'shop-order-replacement-dialog';
    const returnCost = Number(state.orderReplacementReturnCost || 0).toFixed(2);
    const shippingCost = Number(state.orderReplacementShippingCost || 0).toFixed(2);
    overlay.innerHTML = `<section><header><span><small>COMANDĂ LIVRATĂ ȘI FACTURATĂ</small><strong>Transportul înlocuirii</strong></span><button type="button" data-replacement-close aria-label="Închide">×</button></header><p>Se emit factura de retur pentru produsul vechi și o factură nouă pentru produsul înlocuitor. Completează separat cele două valori.</p><label class="money"><span>TRANSPORT PE FACTURA NOUĂ</span><span><input data-replacement-shipping inputmode="decimal" value="${shippingCost}"><i>lei</i></span></label><fieldset><legend>CINE SUPORTĂ TRANSPORTUL RETURULUI?</legend><div><label><input type="radio" name="shop-order-replacement-return-payer" value="customer" ${state.orderReplacementReturnPayer === 'customer' ? 'checked' : ''}><span>Clientul</span></label><label><input type="radio" name="shop-order-replacement-return-payer" value="company" ${state.orderReplacementReturnPayer === 'company' ? 'checked' : ''}><span>Firma</span></label></div><label class="money return-cost" ${state.orderReplacementReturnPayer === 'company' ? 'hidden' : ''}><span>VALOARE TRANSPORT RETUR</span><span><input data-replacement-return-cost inputmode="decimal" value="${returnCost}"><i>lei</i></span></label><small>Alegerea este obligatorie. Valoarea inițială este preluată din comandă și poate fi modificată.</small></fieldset><footer><button type="button" data-replacement-back>Înapoi</button><button type="button" class="primary" data-replacement-confirm>Confirmă transportul</button></footer></section>`;
    document.body.appendChild(overlay);
    const syncPayer = () => {
      const payer = overlay.querySelector('input[name="shop-order-replacement-return-payer"]:checked')?.value || '';
      const returnField = overlay.querySelector('.return-cost');
      if (returnField) returnField.hidden = payer === 'company';
    };
    overlay.querySelectorAll('input[name="shop-order-replacement-return-payer"]').forEach(input => input.addEventListener('change', syncPayer));
    const close = () => closeOrderReplacementDialog();
    overlay.querySelector('[data-replacement-close]').addEventListener('click', close);
    overlay.querySelector('[data-replacement-back]').addEventListener('click', close);
    overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
    overlay.querySelector('[data-replacement-confirm]').addEventListener('click', () => {
      const nextShipping = Number(String(overlay.querySelector('[data-replacement-shipping]').value || '').replace(',', '.'));
      const payer = overlay.querySelector('input[name="shop-order-replacement-return-payer"]:checked')?.value || '';
      const nextReturn = Number(String(overlay.querySelector('[data-replacement-return-cost]').value || '').replace(',', '.'));
      if (!Number.isFinite(nextShipping) || nextShipping < 0) return toast('Introdu costul transportului pentru factura nouă.', 'error');
      if (!['customer', 'company'].includes(payer)) return toast('Alege dacă transportul returului este suportat de client sau de firmă.', 'error');
      if (payer === 'customer' && (!Number.isFinite(nextReturn) || nextReturn < 0)) return toast('Introdu valoarea transportului de retur suportat de client.', 'error');
      state.orderReplacementShippingCost = nextShipping;
      state.orderReplacementReturnPayer = payer;
      state.orderReplacementReturnCost = payer === 'customer' ? nextReturn : 0;
      state.orderReplacementTransportConfirmed = true;
      closeOrderReplacementDialog();
      renderOrderDetails(state.editingOrder, true);
    });
    setTimeout(() => overlay.querySelector('[data-replacement-shipping]')?.focus(), 30);
  }
  function openOrderReplacementPriceDialog(orderItemId, product, mode = 'replace') {
    closeOrderReplacementDialog();
    const price = Number(product.sale_price) > 0 ? Number(product.sale_price) : Number(product.price || 0);
    const image = product.images?.[0]?.url;
    const overlay = document.createElement('div');
    overlay.id = 'shop-order-replacement-dialog';
    overlay.className = 'shop-order-replacement-dialog price-only';
    const adding = mode === 'add';
    overlay.innerHTML = `<section><header><span><small>${adding ? 'PRODUS NOU ÎN COMANDĂ' : 'PRODUS ÎNLOCUITOR'}</small><strong>${adding ? 'Cantitate și preț' : 'Prețul de vânzare'}</strong></span><button type="button" data-replacement-close aria-label="Închide">×</button></header><p>Prețul afișat pe site este completat automat. Poți seta cantitatea și prețul unitar convenit cu clientul.</p><article>${image ? `<img src="${esc(image)}" alt="">` : '<b class="placeholder">P</b>'}<span><strong>${esc(product.name)}</strong><small>${esc(product.sku || product.supplier_product_code || 'Fără cod')}</small></span></article>${adding ? `<label class="money"><span>CANTITATE</span><span><input data-replacement-quantity inputmode="numeric" value="1"><i>${esc(product.unit_of_measure || 'buc')}</i></span></label>` : ''}<label class="money"><span>PREȚ UNITAR</span><span><input data-replacement-price inputmode="decimal" value="${price.toFixed(2)}"><i>lei</i></span></label><footer><button type="button" data-replacement-back>Renunță</button><button type="button" class="primary" data-replacement-confirm>${adding ? 'Adaugă în comandă' : 'Confirmă prețul'}</button></footer></section>`;
    document.body.appendChild(overlay);
    const close = () => closeOrderReplacementDialog();
    overlay.querySelector('[data-replacement-close]').addEventListener('click', close);
    overlay.querySelector('[data-replacement-back]').addEventListener('click', close);
    overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
    overlay.querySelector('[data-replacement-confirm]').addEventListener('click', () => {
      const salePrice = Number(String(overlay.querySelector('[data-replacement-price]').value || '').replace(',', '.'));
      if (!Number.isFinite(salePrice) || salePrice <= 0) return toast('Introdu un preț de vânzare mai mare decât zero.', 'error');
      const addedQuantity = adding ? Number(overlay.querySelector('[data-replacement-quantity]').value || 0) : 0;
      if (adding && (!Number.isInteger(addedQuantity) || addedQuantity < 1 || addedQuantity > 99)) return toast('Introdu o cantitate între 1 și 99.', 'error');
      if (adding && state.orderItemDrafts.some(item => String(item.product_id || '') === String(product.id || ''))) return toast('Produsul selectat există deja în comandă. Alege un alt produs.', 'error');
      if (adding) {
        state.orderItemDrafts.push({ order_item_id: `new-${product.id}-${Date.now()}`, product_id: product.id, product_name: product.name, product_sku: product.sku || product.supplier_product_code || '', image_url: product.images?.[0]?.url || '', unit_of_measure: product.unit_of_measure || 'buc', quantity: addedQuantity, unit_price: salePrice, is_new: true });
        closeOrderReplacementDialog();
        renderOrderDetails(state.editingOrder, true);
        return;
      }
      const original = (state.editingOrder?.items || []).find(item => item.id === orderItemId);
      if (original && String(original.product_id || '') === String(product.id || '')) return toast('Alege un produs diferit de cel existent în comandă.', 'error');
      state.orderItemDrafts = state.orderItemDrafts.map(item => item.order_item_id === orderItemId ? { ...item, product_id: product.id, product_name: product.name, product_sku: product.sku || product.supplier_product_code || '', image_url: product.images?.[0]?.url || '', unit_of_measure: product.unit_of_measure || 'buc', unit_price: salePrice } : item);
      const deliveredAndInvoiced = state.editingOrder?.status === 'completed' && Boolean(state.editingOrder?.invoice);
      if (deliveredAndInvoiced) {
        state.orderReplacementShippingCost = Number(state.editingOrder.shipping_cost || 0);
        state.orderReplacementReturnPayer = '';
        state.orderReplacementReturnCost = Number(state.editingOrder.return_shipping_cost ?? state.editingOrder.configured_return_shipping_cost ?? state.editingOrder.shipping_cost ?? 0);
        state.orderReplacementTransportConfirmed = false;
      }
      closeOrderReplacementDialog();
      renderOrderDetails(state.editingOrder, true);
      if (deliveredAndInvoiced) openOrderReplacementTransportDialog();
    });
    setTimeout(() => overlay.querySelector(adding ? '[data-replacement-quantity]' : '[data-replacement-price]')?.focus(), 30);
  }
  function openOrderProductPicker(orderItemId = '', mode = 'replace') {
    closeOrderProductPicker();
    const overlay = document.createElement('div');
    overlay.id = 'shop-order-product-picker';
    overlay.className = 'shop-order-product-picker';
    const adding = mode === 'add';
    overlay.innerHTML = `<section><header><span><small>${adding ? 'ADAUGĂ ÎN COMANDĂ' : 'SCHIMBĂ PRODUSUL'}</small><strong>Caută după nume sau cod</strong></span><button type="button" data-picker-close aria-label="Închide">×</button></header><label><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input autofocus placeholder="Denumire, cod, SKU sau EAN"><i data-picker-loading></i></label><div data-picker-results><p>Scrie denumirea sau codul produsului.</p></div></section>`;
    document.body.appendChild(overlay);
    const input = overlay.querySelector('input');
    const results = overlay.querySelector('[data-picker-results]');
    const loading = overlay.querySelector('[data-picker-loading]');
    const renderResults = products => {
      results.innerHTML = products.length ? products.map(product => {
        const image = product.images?.[0]?.url;
        const price = Number(product.sale_price) > 0 ? Number(product.sale_price) : Number(product.price || 0);
        const existing = adding && state.orderItemDrafts.some(item => String(item.product_id || '') === String(product.id || ''));
        return `<button type="button" data-picker-product="${esc(product.id)}" ${existing ? 'disabled' : ''}>${image ? `<img src="${esc(image)}" alt="">` : '<b class="placeholder">P</b>'}<span><strong>${esc(product.name)}</strong><small>${esc(product.sku || product.supplier_product_code || 'Fără cod')} · stoc ${product.stock_mode === 'unlimited' ? 'nelimitat' : quantity(product.stock_quantity)}</small></span><em><small>${existing ? 'DEJA ÎN COMANDĂ' : 'PREȚ SITE'}</small><b>${money(price)}</b></em></button>`;
      }).join('') : '<p>Nu am găsit produse. Încearcă denumirea sau codul.</p>';
      results.querySelectorAll('[data-picker-product]').forEach(button => button.addEventListener('click', () => {
        const product = products.find(item => item.id === button.dataset.pickerProduct);
        if (!product) return;
        closeOrderProductPicker();
        openOrderReplacementPriceDialog(orderItemId, product, mode);
      }));
    };
    const search = async () => {
      const query = input.value.trim();
      if (!query) { results.innerHTML = '<p>Scrie denumirea sau codul produsului.</p>'; return; }
      loading.classList.add('active');
      try { renderResults(await window.SHOP_API.listProductOptions({ q: query, limit: 50 })); }
      catch (error) { results.innerHTML = `<p>${esc(error.message || 'Produsele nu au putut fi încărcate.')}</p>`; }
      finally { loading.classList.remove('active'); }
    };
    input.addEventListener('input', () => { clearTimeout(state.orderProductPickerTimer); state.orderProductPickerTimer = setTimeout(() => void search(), 220); });
    overlay.querySelector('[data-picker-close]').addEventListener('click', closeOrderProductPicker);
    overlay.addEventListener('click', event => { if (event.target === overlay) closeOrderProductPicker(); });
    setTimeout(() => input.focus(), 30);
  }
  const orderSections = [
    ['customer', 'Client și livrare', 'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M16 5a4 4 0 0 1 0 8m2 2a5 5 0 0 1 4 5'],
    ['items', 'Produse și facturi', 'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5'],
    ['status', 'Status și plată', 'M3 4h18v16H3ZM3 9h18M7 15h4'],
    ['history', 'Istoric și notițe', 'M3 11a9 9 0 1 1 2 7M3 4v7h6M12 7v5l3 2'],
  ];

  function orderNavigation() {
    return `<div class="order-navigation" role="tablist" aria-label="Secțiunile comenzii">
      ${orderSections.map(([id, label, path]) => `<button role="tab" type="button" id="order-tab-${id}" data-order-tab="${id}" aria-controls="order-panel-${id}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${label}</button>`).join('')}
    </div>`;
  }

  function bindOrderNavigation(active) {
    const root = $('shop-order-details');
    const tabs = [...root.querySelectorAll('[data-order-tab]')];
    const tablist = root.querySelector('.order-navigation');
    const syncOrientation = () => tablist.setAttribute('aria-orientation', getComputedStyle(tablist).gridTemplateColumns.split(' ').length === 1 ? 'vertical' : 'horizontal');
    syncOrientation();
    tablist.onfocusin = syncOrientation;
    function select(id, focus = false) {
      tabs.forEach(tab => {
        const selected = tab.dataset.orderTab === id;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        $(tab.getAttribute('aria-controls')).hidden = !selected;
        if (selected && focus) tab.focus({ preventScroll: true });
      });
      root.scrollTop = 0;
    }
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => select(tab.dataset.orderTab));
      tab.addEventListener('keydown', event => {
        const keys = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 };
        if (tablist.getAttribute('aria-orientation') === 'vertical') {
          keys.ArrowDown = keys.ArrowRight;
          keys.ArrowUp = keys.ArrowLeft;
        }
        if (!Object.hasOwn(keys, event.key)) return;
        event.preventDefault();
        select(tabs[keys[event.key]].dataset.orderTab, true);
      });
    });
    root.querySelectorAll('[role="tabpanel"]').forEach(panel => {
      panel.addEventListener('invalid', event => {
        if (root.querySelector(':invalid') === event.target) select(panel.id.replace('order-panel-', ''));
      }, true);
    });
    root.querySelectorAll('[data-order-jump]').forEach(button => {
      button.addEventListener('click', () => select(button.dataset.orderJump, true));
    });
    select(active);
  }

  function bindOrderProductRows() {
    $('shop-order-details').querySelectorAll('[data-order-product-open]').forEach(button => button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      void openProductDetail(button.dataset.orderProductOpen, { overOrder: true });
    }));
    $('shop-order-details').querySelectorAll('[data-order-item-change]').forEach(button => button.addEventListener('click', () => openOrderProductPicker(button.dataset.orderItemChange)));
    $('shop-order-details').querySelectorAll('[data-order-item-remove]').forEach(button => button.addEventListener('click', () => {
      const draft = state.orderItemDrafts.find(item => item.order_item_id === button.dataset.orderItemRemove);
      if (!draft) return;
      if (state.orderItemDrafts.length <= 1) return toast('Comanda trebuie să păstreze cel puțin un produs.', 'error');
      if (!draft.is_new && !confirm(`Ștergi „${draft.product_name}” din comandă? Modificarea este permisă numai înainte de emiterea facturii SmartBill.`)) return;
      state.orderItemDrafts = state.orderItemDrafts.filter(item => item.order_item_id !== button.dataset.orderItemRemove);
      renderOrderDetails(state.editingOrder, true);
    }));
  }

  function renderOrderDetails(order, preserveItemDrafts = false) {
    state.editingOrder = order;
    $('shop-order-title').textContent = order.order_number;
    $('order-date').textContent = dateTime(order.created_at);
    const orderItems = Array.isArray(order.items) ? order.items : [];
    if (!preserveItemDrafts) {
      state.orderItemDrafts = orderItems.map(item => ({ order_item_id: item.id, product_id: item.product_id || '', product_name: item.product_name, product_sku: item.product_sku || '', image_url: item.image_url || '', unit_of_measure: item.unit_of_measure || 'buc', quantity: Number(item.quantity || 0), unit_price: Number(item.discount_total > 0 ? item.discounted_unit_price ?? item.unit_price : item.unit_price ?? 0) }));
      state.orderReplacementTransportConfirmed = false;
      state.orderReplacementShippingCost = Number(order.shipping_cost || 0);
      state.orderReplacementReturnPayer = '';
      state.orderReplacementReturnCost = Number(order.return_shipping_cost ?? order.configured_return_shipping_cost ?? order.shipping_cost ?? 0);
    }
    const invoiceLocked = Boolean(order.invoice);
    const orderItemsEditable = !invoiceLocked && !['return_requested', 'return_refused', 'return_confirmed', 'refunded', 'cancelled'].includes(order.status)
      && (order.status !== 'completed' || (Boolean(order.invoice) && order.invoice?.spv_status !== 'processing'));
    const canAddOrderItems = !['return_requested', 'return_refused', 'return_confirmed', 'refunded', 'cancelled'].includes(order.status)
      && !invoiceLocked;
    function lineAmount(item) {
      const original = orderItems.find(entry => entry.id === item.order_item_id);
      // The exact discounted line may differ from the rounded unit price.
      if (original?.discount_total > 0 && original.product_id === item.product_id
        && Number(original.quantity) === item.quantity && Number(original.discounted_unit_price) === item.unit_price
        && original.discounted_line_total != null) return Number(original.discounted_line_total);
      return Number(item.unit_price || 0) * Number(item.quantity || 0);
    }
    const orderItemsHtml = state.orderItemDrafts.map(item => {
      const id = esc(item.order_item_id);
      const change = !item.is_new && orderItemsEditable
        ? `<button type="button" data-order-item-change="${id}">${orderGlyph('edit')}Schimbă produsul</button>` : '';
      const remove = canAddOrderItems
        ? `<button type="button" class="remove" data-order-item-remove="${id}">${orderGlyph('bin')}${item.is_new ? 'Elimină' : 'Șterge'}</button>` : '';
      const productOpen = item.product_id ? `<button type="button" class="od-open" data-order-product-open="${esc(item.product_id)}" aria-label="Deschide fișa produsului ${esc(item.product_name)}" title="Deschide fișa produsului">${orderGlyph('next')}</button>` : '';
      return `<article class="od-product" data-order-item-line="${id}">
        <div class="od-thumb">${item.image_url ? `<img src="${esc(item.image_url)}" alt="">` : statusIcon('processing')}</div>
        <div class="od-copy"><b>${esc(item.product_name)}${item.is_new ? '<em>Nou</em>' : ''}</b>
          <small class="shop-order-product-meta">
            <span title="COD PRODUS">SKU · ${esc(item.product_sku || 'Fără cod')}</span>
            <span title="CANTITATE">${quantity(item.quantity)} ${esc(item.unit_of_measure || 'buc')}</span>
            <span title="PREȚ UNITAR">${money(item.unit_price)} / ${esc(item.unit_of_measure || 'buc')}</span>
          </small>
          ${change || remove ? `<div class="od-line-actions">${change}${remove}</div>` : ''}
        </div><b class="od-price shop-order-line-total">${money(lineAmount(item))}</b>${productOpen}</article>`;
    }).join('');
    const productsTotal = state.orderItemDrafts.reduce((sum, item) => sum + lineAmount(item), 0);
    const discountInfo = Number(order.discount_total) > 0
      ? `<small class="od-ok">Reducere inclusă în preț${order.promotion_code ? ' · ' + esc(order.promotion_code) : ''} · ${money(order.discount_total)}</small>` : '';
    const contactIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h3l1.2 4-2 1.5a14 14 0 0 0 5.3 5.3l1.5-2L20 14v3c0 1.1-.9 2-2 2C10.8 19 5 13.2 5 6c0-1.1.9-2 2-2Z"/></svg>';
    const whatsappIcon = '<svg class="whatsapp-brand" viewBox="0 0 24 24" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.981.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.895 6.99c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.14 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>';
    const editIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>';

    const deliveryIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s6-5.1 6-11a6 6 0 1 0-12 0c0 5.9 6 11 6 11Z"/><circle cx="12" cy="10" r="2"/></svg>';
    const lockIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="3"/><path d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10"/></svg>';
    const customerKind = orderCustomerKind(order);
    const initials = orderCustomerDisplayName(order).trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join('').toLocaleUpperCase('ro-RO');
    const editButton = (target, label) => invoiceLocked
      ? `<span class="od-locked" title="Datele sunt protejate după facturare">${lockIcon}Facturată</span>`
      : `<button type="button" class="od-edit" data-order-${target}-edit aria-expanded="false" aria-label="Editează ${label}">${editIcon}<span>Editează</span></button>`;
    const companyRows = customerKind.key === 'company'
      ? `<div class="od-company">${orderDetailRow('CUI / CIF', order.company_cui)}${orderDetailRow('Registrul Comerțului', order.company_registration_number)}${orderDetailRow('Sediu social', order.company_address)}</div>` : '';
    const clientCard = `<section class="od-card od-client">
      <div class="od-heading"><div class="od-avatar">${esc(initials)}</div>
        <div class="od-copy"><b>${esc(orderCustomerDisplayName(order))}</b><small>${customerKind.label}</small></div>
        ${editButton('customer', 'datele clientului')}</div>
      <div class="od-read">
        ${customerKind.key === 'company' ? orderDetailRow('Persoană de contact', order.customer_contact_name || order.customer_name) : ''}
        <p>${contactIcon}${esc(order.customer_phone || 'Fără telefon')}</p>
        <p>${orderGlyph('mail')}${esc(order.customer_email || 'Fără e-mail')}</p>
      </div>
      <div class="od-edit-fields">
        ${orderCustomerInput(customerKind.key === 'company' ? 'Persoană de contact' : 'Nume', 'shop-order-customer-name', String(order.customer_name || '').toLocaleUpperCase('ro-RO'), customerKind.key !== 'company')}
        ${orderCustomerInput('Telefon', 'shop-order-customer-phone', order.customer_phone, false, 'tel')}
        ${orderCustomerInput('E-mail', 'shop-order-customer-email', order.customer_email, false, 'email')}
      </div>${companyRows}
      ${order.customer_phone ? `<div class="od-contact">
        <button type="button" data-order-call>${contactIcon}Apelează</button>
        <button type="button" data-order-whatsapp>${whatsappIcon}WhatsApp</button>
      </div>` : ''}
    </section>`;
    const paymentText = esc(order.payment_method_label || (order.payment_method === 'card' ? 'Card online' : 'Ramburs la curier'));
    const deliveryCard = `<section class="od-card od-delivery">
      <div class="od-heading"><h3>${deliveryIcon}Livrare</h3>${editButton('delivery', 'adresa de livrare')}</div>
      <div class="od-read od-address"><b>${esc(order.address || 'Adresă nespecificată')}</b>
        <small>${esc([order.city, order.county, order.postal_code].filter(Boolean).join(' · '))}</small></div>
      <div class="od-edit-fields">
        ${orderDeliveryInput('Adresă completă', 'shop-order-address', order.address, true)}
        ${orderDeliveryInput('Localitate', 'shop-order-city', order.city)}
        ${orderDeliveryInput('Județ', 'shop-order-county', order.county)}
        ${orderDeliveryInput('Cod poștal', 'shop-order-postal-code', order.postal_code)}
      </div>
      <div class="od-services">
        <div>${statusIcon('shipped')}<span>${esc(order.shipping_method_name || 'Transport')}</span><b>${money(order.shipping_cost)}</b></div>
        <div>${orderGlyph('card')}<span>${paymentText}</span></div>
      </div>
    </section>`;

    const invoiceCard = order.invoice
      ? `<section class="od-card od-invoice issued"><span class="od-file">✓</span><div><small>FACTURĂ ${order.invoice.provider === 'smartbill' ? 'SMARTBILL' : 'ISTORICĂ'}</small><strong>${esc(order.invoice.display_number)}</strong><p>${order.invoice.status === 'paid' ? 'Plătită' : 'Neplătită'} · ${invoiceMoney(order.invoice.total, order.invoice.currency)} · ${order.invoice.provider === 'smartbill' ? 'stoc descărcat prin SmartBill' : 'document local istoric'}</p></div><aside><button type="button" class="od-action" data-order-invoice-open="${esc(order.invoice.id)}"><svg viewBox="0 0 24 24"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2V2Z"/><path d="M9 7h6M9 11h6M9 15h4"/></svg>Vezi factura</button></aside></section>`
      : `<section class="od-card od-invoice"><span class="od-file"><svg viewBox="0 0 24 24"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2V2Z"/><path d="M9 7h6M9 11h6M9 15h4"/></svg></span><div><small>Factură SmartBill</small><strong>În așteptarea emiterii</strong><p>Verifică produsele și datele clientului înainte de emitere.</p></div><aside><button type="button" class="od-action" data-order-invoice-issue="${esc(order.id)}">Emite factura</button></aside></section>`;
    const returnInvoiceCard = order.return_invoice
      ? `<section class="od-card od-invoice issued return"><span class="od-file">↩</span><div><small>${order.return_invoice.invoice_type === 'correction_return' ? 'FACTURĂ NEGATIVĂ DE CORECȚIE' : 'FACTURĂ DE RETUR'}</small><strong>${esc(order.return_invoice.display_number)}</strong><p>Referință fiscală și comanda ${esc(order.order_number)}</p></div><aside><button type="button" class="od-action" data-order-invoice-open="${esc(order.return_invoice.id)}">Vezi returul</button></aside></section>`
      : '';
    const returnLocked = ['return_confirmed', 'refunded'].includes(order.status);
    const returnShippingPayer = ['customer', 'company'].includes(order.return_shipping_payer) ? order.return_shipping_payer : '';
    const returnShippingCostValue = Number(order.return_shipping_cost ?? order.configured_return_shipping_cost ?? order.shipping_cost ?? 0).toFixed(2);
    const returnShippingChoice = `<section class="shop-order-return-shipping-choice" data-return-shipping-choice>
      <header><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></svg></span><div><small>TRANSPORT RETUR</small><strong>Cine suportă costul?</strong><p>Alege partea care achită curierul pentru acest retur.</p></div></header>
      <div class="shop-order-return-payer-options"><label><input type="radio" name="shop-order-return-shipping-payer" value="customer" ${returnShippingPayer === 'customer' ? 'checked' : ''}><i></i><span><strong>Clientul</strong><small>Costul se scade din suma rambursată</small></span></label><label><input type="radio" name="shop-order-return-shipping-payer" value="company" ${returnShippingPayer === 'company' ? 'checked' : ''}><i></i><span><strong>Firma</strong><small>Clientului nu i se reține transportul</small></span></label></div>
      <label class="shop-order-return-shipping-amount" ${returnShippingPayer === 'company' ? 'hidden' : ''}><span><small>COST CURIER</small><strong>Valoare transport retur</strong></span><span><input data-return-shipping-cost inputmode="decimal" value="${returnShippingCostValue}"><i>lei</i></span></label>
      <p>Valoarea inițială provine din comandă și poate fi ajustată înainte de confirmare.</p>
    </section>`;
    const returnDecisionItems = (Array.isArray(order.return_items) && order.return_items.length ? order.return_items : orderItems.map(item => ({ order_item_id: item.id, product_name: item.product_name, product_sku: item.product_sku, requested_quantity: item.quantity, decision_status: 'pending', accepted_quantity: item.quantity, decision_reason: '' })));
    const returnDecisionHtml = returnDecisionItems.map(item => {
      const requested = Number(item.requested_quantity || 0);
      const accepted = Math.max(0, Math.min(requested, Number(item.accepted_quantity ?? requested)));
      const refused = Math.max(0, requested - accepted);
      const decision = item.decision_status === 'pending' ? 'pending' : (accepted <= 0 ? 'refused' : refused <= 0 ? 'accepted' : 'partial');
      return `<article class="shop-order-return-item ${decision === 'partial' ? 'partial' : ''}" data-return-order-item="${esc(item.order_item_id)}" data-requested="${requested}" data-return-status="${decision}">
        <div class="shop-order-return-product"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 8 4.5-8 4.5-8-4.5L12 3Z"/><path d="m4 7.5 8 4.5 8-4.5M4 12v5l8 4 8-4v-5"/></svg></span><div><strong>${esc(item.product_name)}</strong><small>${esc(item.product_sku || 'Fără SKU')} · solicitat ${quantity(requested)}</small></div></div>
        <div class="shop-order-return-decisions"><button type="button" data-return-decision="accepted" class="${decision === 'accepted' ? 'active accepted' : ''}" ${returnLocked ? 'disabled' : ''}><i>✓</i>Acceptă tot</button><button type="button" data-return-decision="refused" class="${decision === 'refused' ? 'active refused' : ''}" ${returnLocked ? 'disabled' : ''}><i>×</i>Refuză tot</button></div>
        <div class="shop-order-return-quantity" ${decision === 'pending' ? 'hidden' : ''}><span class="shop-order-return-split"><em>Acceptată <strong data-return-accepted-label>${quantity(accepted)}</strong></em><em>Refuzată <strong data-return-refused-label>${quantity(refused)}</strong></em></span><button type="button" data-return-qty="minus" ${returnLocked ? 'disabled' : ''}>−</button><b>${accepted}</b><button type="button" data-return-qty="plus" ${returnLocked ? 'disabled' : ''}>+</button></div>
        <input data-return-refusal-reason value="${esc(item.decision_reason || '')}" placeholder="Motivul refuzului pentru ${quantity(refused)} ${refused === 1 ? 'bucată' : 'bucăți'}" ${decision !== 'pending' && refused > 0 ? '' : 'hidden'} ${returnLocked ? 'disabled' : ''}>
      </article>`;
    }).join('');
    const returnSummary = order.return_reason
      ? `<section class="shop-order-return-summary"><small>DETALII RETUR</small><strong>${esc(order.return_reason)}</strong><p>Titular: ${esc(order.return_bank_account_holder || '—')} · IBAN: ${esc(order.return_bank_iban || order.return_bank_iban_masked || '—')}</p><p>Cost retur ${money(Number(order.return_shipping_cost || 0))} · estimare restituire <b>${money(Number(order.return_refund_amount || 0))}</b></p></section>`
      : '';
    const returnPolicyLine = order.return_deadline_at
      ? `<section class="shop-order-return-summary"><small>${order.return_policy_type === 'b2b_commercial' ? 'RETUR COMERCIAL PJ' : 'DREPT DE RETRAGERE PF'}</small><strong>Termenul cererii: ${esc(dateTime(order.return_deadline_at))}</strong></section>`
      : '';
    const returnRequestCard = `<section id="shop-order-return-field" class="shop-order-return-field" ${['return_requested','return_refused','return_confirmed','refunded'].includes(order.status) ? '' : 'hidden'}><header><span class="shop-order-return-header-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7v5h5"/><path d="M5.6 16a8 8 0 1 0 .2-8.2L4 12"/><path d="m10 12 2 2 4-4"/></svg></span><div><span>RETUR · VERIFICARE PE CANTITATE</span><strong>${returnLocked ? 'Decizia returului' : 'Verifică produsele returnate'}</strong><small>Acceptă sau refuză exact cantitatea recepționată pentru fiecare produs.</small></div><em>${returnLocked ? 'DECIZIE SALVATĂ' : 'ÎN VERIFICARE'}</em></header><label class="shop-order-return-reason"><span>Motivul returului</span><textarea id="shop-order-return-reason" rows="4" maxlength="1000" ${order.return_reason ? 'disabled' : ''} placeholder="Scrie motivul returului...">${esc(order.return_reason || '')}</textarea></label><div class="shop-commerce-columns"><label>Titular cont<input id="shop-order-return-holder" maxlength="180" ${order.return_reason ? 'disabled' : ''} value="${esc(order.return_bank_account_holder || '')}" placeholder="Numele titularului"></label><label>IBAN rambursare<input id="shop-order-return-iban" maxlength="40" ${order.return_reason ? 'disabled' : ''} value="${esc(order.return_bank_iban || '')}" placeholder="RO..." autocomplete="off"></label></div><div class="shop-order-return-guidance"><span>i</span><p>Corecția SmartBill folosește exclusiv cantitatea acceptată. Retururile parțiale care necesită intervenție sunt marcate automat; Cubis nu generează NIR.</p></div><div class="shop-order-return-items">${returnDecisionHtml}</div>${returnLocked ? '' : returnShippingChoice}<footer><span><small>COST RETUR</small><b data-return-deduction></b></span><span><small>ESTIMARE RESTITUIRE</small><strong data-return-estimate></strong></span></footer></section>`;
    const displayedShippingCost = order.status === 'completed' && state.orderReplacementTransportConfirmed ? Number(state.orderReplacementShippingCost || 0) : Number(order.shipping_cost || 0);
    const overviewPaymentLabels = { pending: 'În așteptare', paid: 'Plătită', failed: 'Eșuată', refunded: 'Rambursată' };
    const overviewUnits = state.orderItemDrafts.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    const total = state.orderItemDrafts.length ? productsTotal + displayedShippingCost : Number(order.total || 0);
    const orderTotal = `<section class="od-card od-totals">
      <div>Produse${order.vat_payer ? ' (TVA inclus)' : ''}<b data-order-products-total>${money(productsTotal)}</b></div>
      ${discountInfo}
      <div>Transport<b data-order-shipping-total>${money(displayedShippingCost)}</b></div>
      <div>Total de plată<b data-order-grand-total>${money(total)}</b></div>
    </section>`;
    const orderOverview = `<section class="od-overview">
      <span id="order-selected-status"></span><div class="od-amount"><small>Total comandă</small><b>${money(total)}</b></div>
      <div class="od-facts"><span>Plată <b id="order-selected-payment"></b></span>
      <span>Produse <b>${quantity(overviewUnits)} ${overviewUnits === 1 ? 'bucată' : 'bucăți'}</b></span></div></section>`;
    const productPreview = `<span class="od-thumb">${statusIcon('processing')}</span>
      <span class="od-copy"><b>Produse și facturi</b><small>${esc(state.orderItemDrafts[0]?.product_name || 'Detaliile comenzii')}
      ${state.orderItemDrafts.length > 1 ? ' + ' + (state.orderItemDrafts.length - 1) : ''}</small></span>
      <span class="od-more">Vezi produsele ${orderGlyph('next')}</span>`;
    // Product edits must not reset unsaved changes in any of the other tabs.
    if (preserveItemDrafts && $('order-panel-items')) {
      const root = $('shop-order-details');
      root.querySelector('.shop-order-items').innerHTML = orderItemsHtml;
      root.querySelector('.od-overview').outerHTML = orderOverview;
      root.querySelector('.od-totals').outerHTML = orderTotal;
      root.querySelector('[data-order-jump="items"]').innerHTML = productPreview;
      syncOrderOverview();
      bindOrderProductRows();
      return;
    }
    $('shop-order-details').innerHTML = `
      <aside class="order-sidebar" aria-label="Rezumat și navigare">
        ${orderOverview}
        ${orderNavigation()}
      </aside>
      <div role="tabpanel" id="order-panel-customer" aria-labelledby="order-tab-customer">
        <div class="od-columns">${clientCard}${deliveryCard}</div>
        <button type="button" class="od-card od-jump" data-order-jump="items">${productPreview}</button>
        ${order.customer_notes ? `<section class="od-card od-message"><h3>${orderGlyph('mail')}Observații client</h3><p>${esc(order.customer_notes)}</p></section>` : ''}
        <div class="od-shortcuts">
          <button type="button" class="od-card" data-order-jump="status">${orderGlyph('card')}Status și plată${orderGlyph('next')}</button>
          <button type="button" class="od-card" data-order-jump="history">${orderGlyph('note')}${order.admin_notes ? 'Vezi notițele interne' : 'Adaugă o notiță'}${orderGlyph('next')}</button>
        </div>
      </div>
      <div role="tabpanel" id="order-panel-items" aria-labelledby="order-tab-items" hidden>
        <div class="od-heading"><h3>Produse comandate</h3>${canAddOrderItems ? `<button type="button" class="od-action" data-order-item-add>${orderGlyph('add')}Adaugă produs</button>` : ''}</div>
        <div class="shop-order-items">${orderItemsHtml}</div>
        ${order.invoice ? `<p class="od-hint">Produsele sunt blocate după facturare. Modificările din catalog nu schimbă factura emisă.${order.invoice.provider === 'smartbill' ? ' Descarci PDF-ul original din SmartBill.' : ''}</p>` : ''}
        <div class="od-breakdown"><div>${invoiceCard}${returnInvoiceCard}</div>${orderTotal}</div>
        ${returnSummary}${returnPolicyLine}
      </div>
      <div role="tabpanel" id="order-panel-status" aria-labelledby="order-tab-status" hidden>
        <div class="od-card od-payment">
          <h3>${orderGlyph('card')}${paymentText}</h3>
          <label for="shop-order-payment-status">Status plată</label>
          <select id="shop-order-payment-status">${Object.entries(overviewPaymentLabels).map(([value, label]) => `<option value="${value}" ${order.payment_status === value ? 'selected' : ''}>${label}</option>`).join('')}</select>
        </div>
      ${orderStatusPicker(order)}${returnRequestCard}
      <label id="shop-order-cancellation-field" class="shop-order-cancellation-field" ${order.status === 'cancelled' ? '' : 'hidden'}><span><b>ANULARE COMANDĂ · MOTIV OBLIGATORIU</b><strong>${order.status === 'cancelled' ? 'Motivul înregistrat' : 'De ce anulăm comanda?'}</strong><small>Clientul va fi notificat automat, iar factura și stocul vor fi corectate după regulile fiscale.</small></span><textarea id="shop-order-cancellation-reason" rows="4" maxlength="1000" placeholder="Scrie motivul transmis clientului...">${esc(order.customer_cancellation_reason || '')}</textarea></label>
        <label class="od-card od-mail">
          <input id="shop-order-notify" type="checkbox">${orderGlyph('mail')}
          <span class="od-copy"><strong>Trimite actualizarea pe e-mail</strong><small id="shop-order-notify-helper"></small></span><i aria-hidden="true"></i>
        </label>
        <button type="button" class="od-card od-mail" id="shop-order-send-current-status" ${order.customer_email ? '' : 'disabled'}>
          ${orderGlyph('mail')}<span class="od-copy"><strong>Retrimite statusul salvat</strong>
          <small>${order.customer_email ? `Trimite „${esc(statusShortLabels[order.status] || order.status)}” la ${esc(order.customer_email)}` : 'Comanda nu are o adresă de e-mail.'}</small></span>
          <span class="od-more">Trimite ${orderGlyph('next')}</span>
        </button>
      </div>
      <div role="tabpanel" id="order-panel-history" aria-labelledby="order-tab-history" hidden>
        <div class="od-columns">
          <div class="od-notes">
            <section class="od-card">
              <h3><label for="shop-order-admin-notes">${orderGlyph('edit')}Notițe interne</label></h3>
              <textarea id="shop-order-admin-notes" rows="6" placeholder="Adaugă o notiță vizibilă doar în CRM">${esc(order.admin_notes || '')}</textarea>
            </section>
            ${order.customer_notes ? `<section class="od-card od-message"><h3>${orderGlyph('mail')}Observații client</h3><p>${esc(order.customer_notes)}</p></section>` : ''}
          </div>
          ${orderTimeline(order)}
        </div>
      </div>`;
    bindOrderNavigation('customer');
    $('shop-order-details').querySelector('[data-order-item-add]')?.addEventListener('click', () => openOrderProductPicker('', 'add'));
    bindOrderProductRows();
    $('shop-order-details').querySelector('[data-order-call]')?.addEventListener('click', () => void openOrderContact('call', order.customer_phone));
    $('shop-order-details').querySelector('[data-order-whatsapp]')?.addEventListener('click', () => void openOrderContact('whatsapp', order.customer_phone));
    const customerEditButton = $('shop-order-details').querySelector('[data-order-customer-edit]');
    const customerInputs = ['shop-order-customer-name', 'shop-order-customer-phone', 'shop-order-customer-email'].map(id => $(id)).filter(Boolean);
    const customerOriginal = customerInputs.map(input => input.value);
    let customerEditing = false;
    customerEditButton?.addEventListener('click', () => {
      customerEditing = !customerEditing;
      customerInputs.forEach((input, index) => { input.readOnly = !customerEditing; if (!customerEditing) input.value = customerOriginal[index]; });
      customerEditButton.classList.toggle('active', customerEditing);
      customerEditButton.querySelector('span').textContent = customerEditing ? 'Anulează' : 'Editează';

      customerEditButton.setAttribute('aria-expanded', String(customerEditing));
      if (customerEditing) customerInputs[0]?.focus();
    });
    $('shop-order-customer-name')?.addEventListener('input', event => {
      const start = event.currentTarget.selectionStart;
      event.currentTarget.value = event.currentTarget.value.toLocaleUpperCase('ro-RO');
      if (start !== null) event.currentTarget.setSelectionRange(start, start);
    });
    $('shop-order-details').querySelector('[data-order-invoice-issue]')?.addEventListener('click', () => openInvoiceIssue(order.id));
    $('shop-order-details').querySelectorAll('[data-order-invoice-open]').forEach(button => button.addEventListener('click', event => { event.preventDefault(); navigateToIssuedInvoice(event.currentTarget.dataset.orderInvoiceOpen); }));
    $('shop-order-details').querySelectorAll('[data-return-shipping-choice]').forEach(choice => {
      choice.addEventListener('input', syncReturnEstimate);
      const refresh = () => {
        const payer = document.querySelector('input[name="shop-order-return-shipping-payer"]:checked')?.value || '';
        const amount = choice.querySelector('.shop-order-return-shipping-amount');
        if (amount) amount.hidden = payer === 'company';
      };
      choice.querySelectorAll('input[name="shop-order-return-shipping-payer"]').forEach(input => input.addEventListener('change', () => {
        $('shop-order-details').querySelectorAll('[data-return-shipping-choice]').forEach(section => {
          const amount = section.querySelector('.shop-order-return-shipping-amount');
          if (amount) amount.hidden = input.value === 'company';
        });
      }));
      refresh();
    });
    const deliveryEditButton = $('shop-order-details').querySelector('[data-order-delivery-edit]');
    const deliveryInputs = ['shop-order-address', 'shop-order-city', 'shop-order-county', 'shop-order-postal-code'].map(id => $(id)).filter(Boolean);
    const deliveryOriginal = deliveryInputs.map(input => input.value);
    let deliveryEditing = false;
    deliveryEditButton?.addEventListener('click', () => {
      deliveryEditing = !deliveryEditing;
      deliveryInputs.forEach((input, index) => { input.readOnly = !deliveryEditing; if (!deliveryEditing) input.value = deliveryOriginal[index]; });
      deliveryEditButton.classList.toggle('active', deliveryEditing);
      deliveryEditButton.querySelector('span').textContent = deliveryEditing ? 'Anulează' : 'Editează';
      deliveryEditButton.setAttribute('aria-expanded', String(deliveryEditing));
      if (deliveryEditing) deliveryInputs[0]?.focus();
    });
    document.querySelectorAll('input[name="shop-order-status"]').forEach(input => input.addEventListener('change', () => {
      const notify = $('shop-order-notify');
      if (notify) notify.checked = Boolean(order.customer_email) && input.value !== order.status;
      syncOrderNotify();
    }));
    $('shop-order-notify')?.addEventListener('change', syncOrderNotify);
    $('shop-order-payment-status').addEventListener('change', syncOrderOverview);
    $('shop-order-send-current-status')?.addEventListener('click', () => void sendCurrentOrderStatus());
    $('shop-order-details').querySelectorAll('.shop-order-return-item').forEach(row => {
      const syncReturnRow = acceptedValue => {
        const requested = Number(row.dataset.requested || 0);
        const accepted = Math.max(0, Math.min(requested, Number(acceptedValue || 0)));
        const refused = Math.max(0, requested - accepted);
        const decision = accepted <= 0 ? 'refused' : refused <= 0 ? 'accepted' : 'partial';
        row.dataset.returnStatus = decision;
        row.classList.toggle('partial', decision === 'partial');
        row.querySelectorAll('[data-return-decision]').forEach(item => item.classList.toggle('active', item.dataset.returnDecision === decision));
        row.querySelector('[data-return-decision="accepted"]')?.classList.toggle('accepted', decision === 'accepted');
        row.querySelector('[data-return-decision="refused"]')?.classList.toggle('refused', decision === 'refused');
        const quantityBox = row.querySelector('.shop-order-return-quantity');
        quantityBox.hidden = false;
        quantityBox.querySelector('b').textContent = String(accepted);
        row.querySelector('[data-return-accepted-label]').textContent = quantity(accepted);
        row.querySelector('[data-return-refused-label]').textContent = quantity(refused);
        const reason = row.querySelector('[data-return-refusal-reason]');
        reason.hidden = refused <= 0;
        reason.placeholder = `Motivul refuzului pentru ${quantity(refused)} ${refused === 1 ? 'bucată' : 'bucăți'}`;
        if (refused <= 0) reason.value = '';
        syncReturnEstimate();
      };
      row.querySelectorAll('[data-return-decision]').forEach(button => button.addEventListener('click', () => {
        syncReturnRow(button.dataset.returnDecision === 'accepted' ? Number(row.dataset.requested || 0) : 0);
      }));
      row.querySelectorAll('[data-return-qty]').forEach(button => button.addEventListener('click', () => {
        const output = row.querySelector('.shop-order-return-quantity b'); const current = Number(output.textContent || 0); const max = Number(row.dataset.requested || 0);
        syncReturnRow(button.dataset.returnQty === 'plus' ? Math.min(max, current + 1) : Math.max(0, current - 1));
      }));
    });
    syncOrderNotify();
  }
  async function openOrder(id) {
    const summary = state.orders.find(item => item.id === id);
    state.editingOrder = summary || null;
    $('shop-order-title').textContent = summary?.order_number || 'Comandă';
    $('order-date').textContent = '';
    $('shop-order-details').innerHTML = '<div class="shop-commerce-loading">Se încarcă istoricul comenzii...</div>';
    openModal('shop-order-modal');
    try { renderOrderDetails(await window.SHOP_API.getOrder(id)); }
    catch (error) {
      if (summary) renderOrderDetails(summary);
      else $('shop-order-details').innerHTML = `<div class="shop-commerce-error">${esc(error.message || 'Comanda nu a putut fi încărcată.')}</div>`;
      toast(error.message || 'Istoricul nu a putut fi încărcat.', 'error');
    }
  }
  async function saveOrder(event) {
    event.preventDefault();
    if (!state.editingOrder) return;
    const button = $('shop-order-save');
    button.disabled = true;
    try {
      const status = document.querySelector('input[name="shop-order-status"]:checked')?.value || state.editingOrder.status;
      const cancellationReason = $('shop-order-cancellation-reason')?.value.trim() || '';
      const returnReason = $('shop-order-return-reason')?.value.trim() || '';
      const returnHolder = $('shop-order-return-holder')?.value.trim() || '';
      const returnIban = ($('shop-order-return-iban')?.value || '').trim().toUpperCase().replace(/\s+/g, '');
      const returnItems = Array.from(document.querySelectorAll('.shop-order-return-item')).map(row => { const decision = row.dataset.returnStatus || 'pending'; const requested = Number(row.dataset.requested || 0); const accepted = decision === 'pending' ? 0 : Number(row.querySelector('.shop-order-return-quantity b')?.textContent || 0); return { order_item_id: row.dataset.returnOrderItem, quantity: requested, decision_status: decision === 'pending' ? undefined : decision, accepted_quantity: accepted, refused_quantity: decision === 'pending' ? 0 : Math.max(0, requested - accepted), decision_reason: row.querySelector('[data-return-refusal-reason]')?.value.trim() || '' }; });
      const paymentStatus = $('shop-order-payment-status').value;
      const adminNotes = $('shop-order-admin-notes').value.trim();
      const orderIdentityEditAllowed = !state.editingOrder.invoice;
      const customerEditAllowed = orderIdentityEditAllowed;
      const customerName = ($('shop-order-customer-name')?.value || state.editingOrder.customer_name || '').trim().toLocaleUpperCase('ro-RO');
      const customerPhone = ($('shop-order-customer-phone')?.value || state.editingOrder.customer_phone || '').trim();
      const customerEmail = ($('shop-order-customer-email')?.value || '').trim().toLocaleLowerCase('ro-RO');
      const address = $('shop-order-address')?.value.trim() || '';
      const city = $('shop-order-city')?.value.trim() || '';
      const county = $('shop-order-county')?.value.trim() || '';
      const postalCode = $('shop-order-postal-code')?.value.trim() || '';
      const changedOrderItems = state.orderItemDrafts.filter(draft => {
        if (draft.is_new) return false;
        const original = (state.editingOrder.items || []).find(item => item.id === draft.order_item_id);
        if (!original) return false;
        return draft.product_id !== String(original.product_id || '');
      });
      const addedOrderItems = state.orderItemDrafts.filter(draft => draft.is_new);
      const removedOrderItemIds = (state.editingOrder.items || []).filter(item => !state.orderItemDrafts.some(draft => !draft.is_new && draft.order_item_id === item.id)).map(item => item.id);
      const orderProductsChanged = changedOrderItems.length > 0 || addedOrderItems.length > 0 || removedOrderItemIds.length > 0;
      if (changedOrderItems.some(item => !item.product_id || !Number.isFinite(Number(item.unit_price)) || Number(item.unit_price) <= 0)) throw new Error('Alege produsul și introdu un preț de vânzare mai mare decât zero.');
      if (addedOrderItems.some(item => !item.product_id || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 || Number(item.quantity) > 99 || !Number.isFinite(Number(item.unit_price)) || Number(item.unit_price) <= 0)) throw new Error('Verifică produsul adăugat, cantitatea și prețul unitar.');
      const isDeliveredReplacement = state.editingOrder.status === 'completed' && Boolean(state.editingOrder.invoice) && changedOrderItems.length > 0;
      if (isDeliveredReplacement && !state.orderReplacementTransportConfirmed) {
        openOrderReplacementTransportDialog();
        return;
      }
      const shippingCost = isDeliveredReplacement ? Number(state.orderReplacementShippingCost) : Number(state.editingOrder.shipping_cost || 0);
      if (isDeliveredReplacement && (!Number.isFinite(shippingCost) || shippingCost < 0)) throw new Error('Introdu un cost de transport egal sau mai mare decât zero.');
      const needsReturnShippingChoice = ['return_confirmed','refunded'].includes(status) && !['return_confirmed','refunded'].includes(state.editingOrder.status);
      const visibleShippingChoice = Array.from(document.querySelectorAll('[data-return-shipping-choice]')).find(choice => choice.offsetParent !== null);
      const returnShippingPayer = isDeliveredReplacement ? state.orderReplacementReturnPayer : (visibleShippingChoice?.querySelector('input[name="shop-order-return-shipping-payer"]:checked')?.value || '');
      const returnShippingCost = isDeliveredReplacement ? Number(state.orderReplacementReturnCost) : Number(String(visibleShippingChoice?.querySelector('[data-return-shipping-cost]')?.value || '0').replace(',', '.'));
      if ((isDeliveredReplacement || needsReturnShippingChoice) && !['customer','company'].includes(returnShippingPayer)) throw new Error('Alege dacă transportul returului este suportat de client sau de firmă.');
      if ((isDeliveredReplacement || needsReturnShippingChoice) && returnShippingPayer === 'customer' && (!Number.isFinite(returnShippingCost) || returnShippingCost < 0)) throw new Error('Introdu valoarea transportului de retur suportat de client.');
      const savedReturnIban = String(state.editingOrder.return_bank_iban || '').trim().toUpperCase().replace(/\s+/g, '');
      const hasChanges = status !== state.editingOrder.status
        || paymentStatus !== state.editingOrder.payment_status
        || adminNotes !== String(state.editingOrder.admin_notes || '').trim()
        || (customerEditAllowed && customerName !== String(state.editingOrder.customer_name || '').trim())
        || (customerEditAllowed && customerPhone !== String(state.editingOrder.customer_phone || '').trim())
        || (customerEditAllowed && customerEmail !== String(state.editingOrder.customer_email || '').trim().toLocaleLowerCase('ro-RO'))
        || (orderIdentityEditAllowed && address !== String(state.editingOrder.address || '').trim())
        || (orderIdentityEditAllowed && city !== String(state.editingOrder.city || '').trim())
        || (orderIdentityEditAllowed && county !== String(state.editingOrder.county || '').trim())
        || (orderIdentityEditAllowed && postalCode !== String(state.editingOrder.postal_code || '').trim())
        || returnReason !== String(state.editingOrder.return_reason || '').trim()
        || returnHolder !== String(state.editingOrder.return_bank_account_holder || '').trim()
        || returnIban !== savedReturnIban
        || changedOrderItems.length > 0
        || addedOrderItems.length > 0
        || removedOrderItemIds.length > 0
        || (['return_requested','return_refused','return_confirmed','refunded'].includes(status) && JSON.stringify(returnItems.map(item => ({ order_item_id: item.order_item_id, decision_status: item.decision_status || 'pending', accepted_quantity: Number(item.accepted_quantity || 0), decision_reason: item.decision_reason }))) !== JSON.stringify((state.editingOrder.return_items || []).map(item => ({ order_item_id: item.order_item_id, decision_status: item.decision_status || 'pending', accepted_quantity: Number(item.accepted_quantity || 0), decision_reason: item.decision_reason || '' }))));
      if (!hasChanges) {
        toast('Comanda este deja salvată. Nu a fost trimis niciun e-mail.', 'info');
        return;
      }
      if (customerEditAllowed && (!customerName || !customerPhone)) throw new Error('Numele și numărul de telefon ale clientului sunt obligatorii.');
      if (customerEditAllowed && customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) throw new Error('Introdu o adresă de e-mail validă sau lasă câmpul gol.');
      if (status === 'cancelled' && state.editingOrder.status !== 'cancelled' && cancellationReason.length < 3) throw new Error('Scrie motivul anulării, de cel puțin 3 caractere.');
      if (status === 'cancelled' && state.editingOrder.status !== 'cancelled' && !confirm('Anulezi comanda? Anularea se salvează imediat, clientul este notificat automat, iar factura și stocul sunt corectate după regulile fiscale.')) return;
      const returnTarget = ['return_requested', 'return_refused', 'return_confirmed', 'refunded'].includes(status);
      if (returnTarget && !state.editingOrder.return_reason && (returnReason.length < 3 || returnHolder.length < 3 || !returnIban)) throw new Error('Completează motivul, titularul contului și IBAN-ul pentru retur.');
      if (status === 'return_refused' && (returnItems.some(item => item.accepted_quantity > 0) || returnItems.some(item => item.decision_reason.length < 3))) throw new Error('Pentru Retur refuzat, cantitatea acceptată trebuie să fie zero și fiecare produs trebuie motivat. Dacă accepți cel puțin o bucată, folosește Retur confirmat.');
      if (['return_confirmed','refunded'].includes(status) && (returnItems.some(item => !item.decision_status) || !returnItems.some(item => item.accepted_quantity > 0))) throw new Error('Evaluează toate produsele și acceptă cel puțin o bucată înainte de confirmarea returului.');
      if (['return_confirmed','refunded'].includes(status) && returnItems.some(item => item.refused_quantity > 0 && item.decision_reason.length < 3)) throw new Error('Scrie motivul pentru fiecare cantitate refuzată integral sau parțial. Motivul va apărea în e-mailul clientului.');
      const shippingChoiceRequired = isDeliveredReplacement || needsReturnShippingChoice;
      const updated = await window.SHOP_API.updateOrder(state.editingOrder.id, { status, payment_status: paymentStatus, admin_notes: adminNotes, notify_customer: status !== state.editingOrder.status && (status === 'cancelled' ? true : Boolean($('shop-order-notify')?.checked)), cancellation_reason: status === 'cancelled' ? cancellationReason : undefined, return_reason: returnTarget ? returnReason : undefined, return_bank_iban: returnTarget ? returnIban : undefined, return_bank_account_holder: returnTarget ? returnHolder : undefined, return_shipping_payer: shippingChoiceRequired ? returnShippingPayer : undefined, return_shipping_cost: shippingChoiceRequired ? (returnShippingPayer === 'customer' ? returnShippingCost : 0) : undefined, return_items: returnTarget ? returnItems : undefined, items: changedOrderItems.length ? changedOrderItems.map(item => ({ order_item_id: item.order_item_id, product_id: item.product_id, unit_price: Number(item.unit_price) })) : undefined, added_items: addedOrderItems.length ? addedOrderItems.map(item => ({ product_id: item.product_id, quantity: Number(item.quantity), unit_price: Number(item.unit_price) })) : undefined, removed_item_ids: removedOrderItemIds.length ? removedOrderItemIds : undefined, shipping_cost: isDeliveredReplacement ? shippingCost : undefined, charge_replacement_shipping: isDeliveredReplacement || undefined, customer_name: customerEditAllowed ? customerName : undefined, customer_phone: customerEditAllowed ? customerPhone : undefined, customer_email: customerEditAllowed ? customerEmail : undefined, address: orderIdentityEditAllowed ? address : undefined, city: orderIdentityEditAllowed ? city : undefined, county: orderIdentityEditAllowed ? county : undefined, postal_code: orderIdentityEditAllowed ? postalCode : undefined });
      closeModal('shop-order-modal');
      const email = updated.email_notification;
      const automation = updated.invoice_automation;
      const orderMessage = email?.requested ? (email.sent ? `Clientul a primit e-mailul comenzii la ${email.recipient}.` : `E-mailul comenzii nu a plecat: ${email.error || 'verifică SMTP.'}`) : 'Comanda a fost actualizată.';
      const automationMessage = automation?.processed ? (automation.status === 'completed' ? (automation.email_sent ? ` ${updated.invoice?.display_number || 'Factura'} a fost emisă și trimisă separat.` : ` ${updated.invoice?.display_number || 'Factura'} a fost emisă automat.`) : ` Factura automată nu s-a finalizat: ${automation.error || 'poate fi reluată.'}`) : '';
      const returnMessage = updated.return_confirmation ? (updated.return_confirmation.return_invoice ? (updated.return_confirmation.return_invoice_email?.sent ? ` ${updated.return_confirmation.return_invoice.display_number} a fost emisă ca retur și trimisă automat clientului.` : ` ${updated.return_confirmation.return_invoice.display_number} a fost emisă, dar PDF-ul nu a putut fi trimis: ${updated.return_confirmation.return_invoice_email?.error || 'verifică SMTP.'}`) : ' Nu s-a emis factură de retur deoarece comanda nu avea o factură pozitivă.') : '';
      const modificationEmail = updated.order_modification_email;
      const modificationMessage = orderProductsChanged ? (modificationEmail?.sent ? ` Sumarul actualizat, cu poze, produse, cantități și prețuri, a fost trimis automat la ${modificationEmail.recipient || updated.customer_email}.` : ` Comanda a fost actualizată, dar sumarul nu a putut fi trimis: ${modificationEmail?.error || 'verifică SMTP.'}`) : '';
      toast(`${orderMessage}${automationMessage}${returnMessage}${modificationMessage}`, (email?.requested && !email.sent) || (orderProductsChanged && !modificationEmail?.sent) || automation?.status === 'failed' ? 'error' : 'success');
      await loadOrders();
    } catch (error) { toast(error.message, 'error'); }
    finally { button.disabled = false; }
  }

  async function loadInventory() { loading('shop-inventory-content', 'Se incarca stocurile...'); try { state.inventory = (await window.SHOP_API.listInventory()).filter(product => product.is_accounting_stock_tracked !== false); renderInventory(); } catch (error) { failure('shop-inventory-content', error); } }

  function inventoryExportPeriodRange(period, overlay) {
    if (period === 'custom') return { from: overlay.querySelectorAll('input[type="date"]')[0]?.value || '', to: overlay.querySelectorAll('input[type="date"]')[1]?.value || '', label: 'perioada aleasă' };
    return nirRegistryPeriodRange(period);
  }

  function inventoryExportProgressLabels(labels = ['NIR-URI', 'POZIȚII', 'FIȘIERE']) {
    const nodes = document.querySelectorAll('#shop-nir-export-progress-dialog .shop-nir-export-progress-stats small');
    nodes.forEach((node, index) => { node.textContent = labels[index] || ''; });
  }

  function openInventoryExport() {
    if ($('shop-inventory-export-overlay')) return;
    let period = 'current_month'; let busy = false;
    const template = document.createElement('template'); template.innerHTML = nirRegistryDownloadModal();
    const overlay = template.content.firstElementChild;
    overlay.id = 'shop-inventory-export-overlay'; overlay.hidden = false;
    overlay.querySelectorAll('[id]').forEach(node => { node.id = node.id.replace('shop-nir-', 'shop-inventory-export-'); });
    overlay.querySelector('section').setAttribute('aria-labelledby', 'shop-inventory-export-registry-download-title');
    overlay.querySelector('h2').textContent = 'Exportă stocurile și mișcările';
    overlay.querySelector('header small').textContent = 'EXPORT CONTABIL DE STOC';
    overlay.querySelector('header p').textContent = 'Alege perioada. Primești un singur Excel cu rezumat, stoc, fișe de magazie, mișcări și documente-sursă.';
    overlay.querySelector('.shop-nir-registry-content-options')?.closest('section')?.remove();
    const sectionTitle = overlay.querySelector('.shop-nir-registry-section-title');
    if (sectionTitle) { sectionTitle.querySelector('span').textContent = '01'; sectionTitle.querySelector('strong').textContent = 'Pentru ce perioadă?'; sectionTitle.querySelector('small').textContent = 'Poți folosi o perioadă rapidă sau un interval ales de tine.'; }
    const summary = overlay.querySelector('.shop-nir-registry-download-summary');
    summary?.querySelector('small') && (summary.querySelector('small').textContent = 'SE VA GENERA');
    showExcelAction(overlay, true);
    overlay.querySelector('.shop-nir-registry-download-orb').innerHTML = productExportIcon();
    overlay.querySelector('.shop-nir-registry-download-confirm span').textContent = 'Generează Excel';
    document.body.appendChild(overlay); requestAnimationFrame(() => overlay.classList.add('visible'));
    const trigger = $('shop-inventory-export-trigger');
    const close = () => { if (!busy) { document.removeEventListener('keydown', keydown); overlay.remove(); trigger?.focus(); } };
    const dispose = () => { document.removeEventListener('keydown', keydown); overlay.remove(); };
    const keydown = event => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', keydown);
    overlay.querySelectorAll('[data-commerce-close]').forEach(button => { button.onclick = close; });
    overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
    const update = () => {
      overlay.querySelectorAll('[data-nir-registry-period]').forEach(button => button.classList.toggle('active', button.dataset.nirRegistryPeriod === period));
      overlay.querySelector('.shop-nir-registry-custom').hidden = period !== 'custom';
      const selected = inventoryExportPeriodRange(period, overlay);
      summary.querySelector('strong').textContent = `Registru Excel complet pentru ${selected.label}`;
      summary.querySelector('p').textContent = selected.from && selected.to ? `${selected.from.split('-').reverse().join('.')} — ${selected.to.split('-').reverse().join('.')}` : period === 'custom' ? 'Completează ambele date.' : 'Toată perioada disponibilă.';
    };
    overlay.querySelectorAll('[data-nir-registry-period]').forEach(button => { button.onclick = () => { period = button.dataset.nirRegistryPeriod; update(); }; });
    overlay.querySelectorAll('input[type="date"]').forEach(input => { input.onchange = update; });
    update();
    overlay.querySelector('.shop-nir-registry-download-confirm').onclick = async () => {
      if (busy) return;
      const selected = inventoryExportPeriodRange(period, overlay);
      if (period === 'custom' && (!selected.from || !selected.to || selected.from > selected.to)) { toast('Alege o perioadă personalizată validă.', 'error'); return; }
      busy = true; dispose();
      inventoryExportProgressLabels(['PRODUSE', 'MIȘCĂRI', 'DOCUMENTE']);
      startNirExportProgress({ estimated_seconds: 2, document_count: state.inventory.length, line_count: 0, attachment_count: 0, bundle_type: 'registry' }, 'Pregătim registrul de stoc');
      try {
        try {
          const estimate = await window.SHOP_API.getInventoryExportEstimate(selected.from, selected.to);
          startNirExportProgress({ estimated_seconds: estimate.estimated_seconds, document_count: estimate.product_count, line_count: estimate.movement_count, attachment_count: estimate.document_count, bundle_type: 'registry' }, 'Pregătim registrul de stoc');
        } catch (_) {
          // Exportul continuă pe servere API mai vechi; estimarea de rezervă rămâne vizibilă.
        }
        const file = await window.SHOP_API.exportInventoryLedger(selected.from, selected.to);
        await finishNirExportProgress(true); saveNirDownload(file);
        toast(`${Number(file.product_count || 0)} produse și ${Number(file.movement_count || 0)} mișcări au fost exportate.`);
      } catch (error) {
        await finishNirExportProgress(false); toast(error.message || 'Registrul de stoc nu a putut fi descărcat.', 'error');
      } finally { inventoryExportProgressLabels(); }
    };
    overlay.querySelector('[data-commerce-close]')?.focus();
  }

  function renderInventory() {
    const root = $('shop-inventory-content');
    if (!$('shop-inventory-search')) {
      root.innerHTML = `<section class="shop-inventory-searchbar"><span class="shop-inventory-search-icon"><svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg></span><label for="shop-inventory-search"><small>CAUTARE INTELIGENTA IN STOCURI</small><input id="shop-inventory-search" type="search" value="${esc(state.inventoryQuery)}" placeholder="Nume, SKU, model, compatibilitate sau link" autocomplete="off" /></label><button type="button" id="shop-inventory-search-clear" aria-label="Sterge cautarea" title="Sterge cautarea" ${state.inventoryQuery ? '' : 'hidden'}><svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg></button><button type="button" id="shop-inventory-export-trigger" class="shop-inventory-export-trigger" aria-label="Exportă registrul de stoc în Excel" title="Exportă registrul de stoc">${productExportIcon()}<span>Exportă</span></button><em id="shop-inventory-search-count"></em></section><div id="shop-inventory-results"></div>`;
      const search = $('shop-inventory-search');
      const clear = $('shop-inventory-search-clear');
      search.addEventListener('input', () => {
        state.inventoryQuery = search.value;
        state.pages.inventory = 1;
        clear.hidden = !state.inventoryQuery;
        renderInventoryResults();
      });
      search.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || !state.inventoryQuery) return;
        event.preventDefault();
        state.inventoryQuery = ''; search.value = ''; clear.hidden = true; state.pages.inventory = 1; renderInventoryResults();
      });
      clear.addEventListener('click', () => {
        state.inventoryQuery = ''; search.value = ''; clear.hidden = true; state.pages.inventory = 1; renderInventoryResults(); search.focus({ preventScroll: true });
      });
      $('shop-inventory-export-trigger')?.addEventListener('click', openInventoryExport);
    }
    renderInventoryResults();
  }
  function renderInventoryResults() {
    const filtered = window.searchProducts(state.inventory, state.inventoryQuery, true);
    const page = pageData(filtered, 'inventory');
    const rows = page.items.map(product => { const supplierManaged = String(product.source_domain || '').toLowerCase() === 'boomag.ro'; return `<tr data-stock-open="${esc(product.id)}"><td>${productPicture(product.images?.[0])}</td><td><strong>${esc(product.name)}</strong><small>${esc(product.sku || 'Fara SKU')}</small></td><td>${supplierManaged ? `<strong class="commerce-supplier-stock">${Number(product.supplier_stock_quantity || 0)} BUC.</strong><small>Sincronizat Boomag</small>` : '<strong>—</strong><small>Fara furnizor conectat</small>'}</td><td>${stockBadge(product)}</td><td><strong class="commerce-accounting-stock">${Number(product.accounting_stock_quantity || 0)} BUC.</strong><small>Doar citire</small></td><td>${product.stock_mode === 'tracked' ? product.low_stock_threshold : '—'}</td><td><span class="shop-stock-open-label">${product.stock_mode === 'tracked' && !supplierManaged ? 'Fisa / ajustare' : 'Vezi fisa'} <i>›</i></span></td></tr>`; }).join('');
    const low = state.inventory.filter(item => item.stock_mode === 'tracked' && item.stock_quantity <= item.low_stock_threshold).length;
    $('shop-inventory-search-count').innerHTML = `<b>${filtered.length}</b> din ${state.inventory.length} produse`;
    $('shop-inventory-results').innerHTML = `<div class="shop-commerce-summary"><span><b>${state.inventory.filter(item => item.stock_mode === 'tracked').length}</b> produse urmarite</span><span class="warn"><b>${low}</b> cu stoc mic</span><span><b>${state.inventory.filter(item => String(item.source_domain || '').toLowerCase() === 'boomag.ro').length}</b> sincronizate cu furnizorul</span></div>${rows ? `<div class="shop-commerce-table-wrap"><table class="shop-commerce-table inventory"><thead><tr><th>Poza</th><th>Produs</th><th>Stoc furnizor</th><th>Stoc online</th><th>Stoc Conta</th><th>Alerta sub</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>${pagination('inventory', filtered.length, page.page, page.pageCount, page.pageSize)}` : empty(state.inventoryQuery ? 'Niciun produs gasit' : 'Niciun produs in stoc', state.inventoryQuery ? `Nu exista rezultate pentru „${esc(state.inventoryQuery)}”.` : 'Adauga produse pentru a le gestiona cantitatile.')}`;
    $('shop-inventory-results').querySelectorAll('[data-stock-open]').forEach(row => row.addEventListener('click', () => openStock(row.dataset.stockOpen)));
    bindPagination('shop-inventory-results', 'inventory', renderInventoryResults);
  }
  function stockMovementDelta(movement) { return Number(movement.accounting_quantity_delta ?? movement.quantity_delta ?? 0); }
  function stockMovementAfter(movement) { return Number(movement.accounting_quantity_after ?? movement.quantity_after ?? 0); }
  function stockMovementType(movement) {
    const labels = { NIR_IN: 'Intrare prin NIR', NIR_REVERSAL: 'Retur către furnizor', RETURN_IN: 'Intrare în stoc – Retur client', sale: 'Ieșire prin factură', adjustment: 'Ajustare manuala', return: 'Intrare în stoc – Retur client', cancellation: 'Anulare comanda', reservation: 'Rezervare', release: 'Eliberare rezervare' };
    return labels[movement.movement_type] || String(movement.movement_type || 'Miscare de stoc').replaceAll('_', ' ');
  }
  function stockMovementDate(value) {
    const parsed = new Date(String(value || '').replace(' ', 'T'));
    return Number.isNaN(parsed.getTime()) ? String(value || '—') : parsed.toLocaleString('ro-RO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function stockMovementSource(movement) {
    if (movement.invoice_series && movement.invoice_number) return `Factura ${movement.invoice_series} ${movement.invoice_number}`;
    if (movement.order_number) return `Comanda ${movement.order_number}`;
    if (movement.nir_document_id) return String(movement.note || '').match(/NIR-[A-Z0-9-]+/i)?.[0] || 'Nota de intrare-receptie';
    return movement.created_by ? `Operat de ${movement.created_by}` : 'Operatiune interna';
  }
  function stockPager(key, total, page, pageCount, sectionId) {
    const first = total ? (page - 1) * 5 + 1 : 0; const last = total ? Math.min(total, page * 5) : 0;
    const pages = customerPaginationItems(pageCount, page);
    return `<nav class="shop-stock-pager" aria-label="Paginare"><small><b>5 / pagină</b>${first}–${last} din ${total}</small><span><button type="button" class="direction" data-stock-page-key="${key}" data-stock-page="${page - 1}" data-stock-section="${sectionId}" ${page === 1 ? 'disabled' : ''} aria-label="Pagina anterioara">‹</button>${pages.map(item => item === '…' ? '<i>…</i>' : `<button type="button" data-stock-page-key="${key}" data-stock-page="${item}" data-stock-section="${sectionId}" class="${item === page ? 'active' : ''}" ${item === page ? 'aria-current="page"' : ''}>${item}</button>`).join('')}<button type="button" class="direction" data-stock-page-key="${key}" data-stock-page="${page + 1}" data-stock-section="${sectionId}" ${page === pageCount ? 'disabled' : ''} aria-label="Pagina urmatoare">›</button></span></nav>`;
  }
  function renderStockDetail() {
    const product = state.editingStock; if (!product) return;
    const supplierManaged = String(product.source_domain || '').toLowerCase() === 'boomag.ro';
    const canAdjust = false; // Stocul contabil și corecțiile sunt exclusiv în SmartBill.
    const movements = Array.isArray(state.inventoryMovements) ? state.inventoryMovements : [];
    const nirEntries = movements.filter(movement => movement.movement_type === 'NIR_IN' && movement.nir_document_id);
    const flowPage = pageData(nirEntries, 'stockFlow', [5]);
    const movementPage = pageData(movements, 'stockMovements', [5]);
    const totalIn = movements.reduce((sum, movement) => sum + Math.max(0, stockMovementDelta(movement)), 0);
    const totalOut = movements.reduce((sum, movement) => sum + Math.abs(Math.min(0, stockMovementDelta(movement))), 0);
    const flowRows = flowPage.items.map((movement, index) => { const quantity = Math.abs(stockMovementDelta(movement)); const documentNumber = String(movement.note || '').match(/NIR-[A-Z0-9-]+/i)?.[0] || 'NIR confirmat'; return `<button type="button" class="shop-stock-document-row" style="--stock-row:${index}" data-stock-nir-open="${esc(movement.nir_document_id)}"><span class="shop-stock-document-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6zM15 3v5h5M9 12h7m-7 4h7"/></svg></span><span class="shop-stock-document-copy"><small>DOCUMENT DE INTRARE</small><strong>${esc(documentNumber)}</strong><em>Deschide nota de intrare-receptie</em></span><span><small>DATA SI ORA</small><strong>${esc(stockMovementDate(movement.created_at))}</strong></span><span><small>CANTITATE</small><strong class="positive">+${quantity.toLocaleString('ro-RO')} buc.</strong></span><span><small>VALOARE UNITARA</small><strong>${money(movement.inventory_unit_cost_ron || 0)}</strong></span><span><small>VALOARE TOTALA</small><strong>${money(movement.inventory_cost_total_ron || 0)}</strong></span><i aria-hidden="true">›</i></button>`; }).join('');
    const movementRows = movementPage.items.map(movement => { const delta = stockMovementDelta(movement); const pendingQuantity = Number(movement.fifo_quantity_pending || 0); const pending = pendingQuantity > 0 ? `<em class="shop-stock-fifo-pending"><b>COST DE ACHIZIȚIE NEASOCIAT · ${quantity(pendingQuantity)} buc.</b><span>Furnizorul și costul de achiziție se completează automat la confirmarea NIR-ului.</span></em>` : ''; const fifo = (movement.fifo_allocations || []).map(allocation => `<em class="shop-stock-fifo-allocation"><b>LOT DE ACHIZIȚIE ASOCIAT · ${quantity(allocation.quantity)} buc.</b><span>${esc(allocation.supplier_display_name)} · ${esc(allocation.nir_number || allocation.invoice_number_snapshot || allocation.source_reference || 'Lot inițial')} · ${esc(allocation.reception_date)} · cost achiziție ${money(allocation.unit_cost_ron)}/buc.</span></em>`).join(''); return `<tr><td><strong>${esc(stockMovementDate(movement.created_at))}</strong><small>${esc(movement.created_by || 'Sistem')}</small></td><td><span class="shop-stock-kind ${delta > 0 ? 'in' : delta < 0 ? 'out' : 'neutral'}">${esc(stockMovementType(movement))}</span></td><td><strong>${esc(stockMovementSource(movement))}</strong><small>${esc(String(movement.note || 'Fara observatii').replace(/FIFO/gi, 'lot'))}</small>${pending}${fifo}</td><td><b class="shop-stock-delta ${delta >= 0 ? 'plus' : 'minus'}">${delta > 0 ? '+' : ''}${delta.toLocaleString('ro-RO')}</b>${movement.sale_unit_price_ron != null ? `<small>vândut cu ${money(movement.sale_unit_price_ron)}/buc.</small>` : ''}</td><td><strong>${stockMovementAfter(movement).toLocaleString('ro-RO')} buc.</strong></td></tr>`; }).join('');
    const adjustment = canAdjust ? '' : `<aside class="shop-stock-readonly"><svg viewBox="0 0 24 24"><path d="M12 3 4 7v5c0 5 3.4 8 8 9 4.6-1 8-4 8-9V7l-8-4Zm-3 9 2 2 4-4"/></svg><span><strong>Stoc gestionat exclusiv în SmartBill</strong><small>Cantitatea afișată este cache-ul stocului din gestiunea asociată produsului. Corecțiile, NIR-ul și FIFO nu se modifică în Cubis.</small></span></aside>`;
    $('shop-stock-details').innerHTML = `<section class="shop-stock-product-hero">${productPicture(product.images?.[0], 'shop-stock-product-image')}<span><small>FISA DE STOC · ${esc(product.source_name || product.source_domain || 'CATALOG INTERN')}</small><strong>${esc(product.name)}</strong><em>${esc(product.sku || 'Fara SKU')} ${product.supplier_product_code ? `· cod furnizor ${esc(product.supplier_product_code)}` : ''}</em></span><b class="${product.stock_mode === 'tracked' ? '' : 'unlimited'}">${product.stock_mode === 'tracked' ? 'URMARIT' : 'NELIMITAT'}</b></section><section class="shop-stock-sheet-metrics"><span><small>STOC ONLINE</small><strong>${product.stock_mode === 'tracked' ? `${Number(product.stock_quantity || 0).toLocaleString('ro-RO')} buc.` : 'Nelimitat'}</strong><em>vizibil in magazin</em></span><span><small>STOC CONTABIL</small><strong>${Number(product.accounting_stock_quantity || 0).toLocaleString('ro-RO')} buc.</strong><em>confirmat prin receptii</em></span><span class="positive"><small>TOTAL INTRARI</small><strong>+${totalIn.toLocaleString('ro-RO')}</strong><em>in istoricul disponibil</em></span><span class="negative"><small>TOTAL IESIRI</small><strong>−${totalOut.toLocaleString('ro-RO')}</strong><em>in istoricul disponibil</em></span></section>${adjustment}${state.inventoryMovementsLoading ? '<div class="shop-commerce-loading">Se incarca intrarile si miscarile de stoc...</div>' : state.inventoryMovementsError ? `<div class="shop-commerce-error">${esc(state.inventoryMovementsError)}</div>` : `<section class="shop-stock-ledger-section documents" id="shop-stock-flow-section"><header><span><small>01 · DOCUMENTE DE INTRARE</small><strong>Intrari din NIR-uri</strong><p>Documentul, momentul receptiei, cantitatea si valorile contabile. Apasa un rand pentru a deschide NIR-ul.</p></span><b>${nirEntries.length} intrari</b></header><div class="shop-stock-document-list">${flowRows || '<p class="shop-stock-empty">Produsul nu are inca intrari confirmate prin NIR.</p>'}</div>${stockPager('stockFlow', nirEntries.length, flowPage.page, flowPage.pageCount, 'shop-stock-flow-section')}<aside class="shop-stock-future-note">Proveniența este stabilită automat din loturile de achiziție. Valorile afișate sunt costurile reale din NIR.</aside></section><section class="shop-stock-ledger-section journal" id="shop-stock-movements-section"><header><span><small>02 · JURNAL COMPLET</small><strong>Miscari de stoc</strong><p>Detalii despre tipul operatiunii, documentul sursa, operator si stocul rezultat.</p></span><b>${movements.length} inregistrari</b></header><div class="shop-stock-movement-table"><table><thead><tr><th>Data</th><th>Tip</th><th>Sursa / proveniență lot</th><th>Delta / preț vânzare</th><th>Stoc dupa</th></tr></thead><tbody>${movementRows || '<tr><td colspan="5">Nu exista miscari inregistrate.</td></tr>'}</tbody></table></div>${stockPager('stockMovements', movements.length, movementPage.page, movementPage.pageCount, 'shop-stock-movements-section')}</section>`}`;
    $('shop-stock-save').hidden = !canAdjust;
    $('shop-stock-details').querySelectorAll('[data-stock-page-key]').forEach(button => button.addEventListener('click', () => {
      if (button.disabled) return;
      const key = button.dataset.stockPageKey; state.pages[key] = Number(button.dataset.stockPage || 1); renderStockDetail();
      requestAnimationFrame(() => $(button.dataset.stockSection)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }));
    $('shop-stock-details').querySelectorAll('[data-stock-nir-open]').forEach(button => button.addEventListener('click', () => void openStockNir(button.dataset.stockNirOpen)));
  }
  async function openStockNir(id) {
    if (!id) return;
    closeModal('shop-stock-modal');
    window.switchTab?.('shop-nirs');
    if (!state.nirBootstrapped) await loadNirs(1);
    await openNir(id);
  }
  async function openStock(id) {
    const product = state.inventory.find(item => item.id === id); if (!product) return;
    state.editingStock = product; state.inventoryMovements = []; state.inventoryMovementsError = ''; state.inventoryMovementsLoading = true; state.pages.stockFlow = 1; state.pages.stockMovements = 1;
    $('shop-stock-title').textContent = product.name; openModal('shop-stock-modal'); renderStockDetail();
    try { state.inventoryMovements = await window.SHOP_API.listInventoryMovements(id); }
    catch (error) { state.inventoryMovementsError = error.message || 'Istoricul de stoc nu a putut fi incarcat.'; }
    finally { state.inventoryMovementsLoading = false; renderStockDetail(); }
  }
  async function saveStock(event) { event.preventDefault(); if (!state.editingStock) return; const button = $('shop-stock-save'); button.disabled = true; try { await window.SHOP_API.adjustStock(state.editingStock.id, { quantity: Math.max(0, Number($('shop-stock-quantity').value || 0)), note: $('shop-stock-note').value.trim() || 'Ajustare manuala din desktop' }); closeModal('shop-stock-modal'); toast('Stocul a fost actualizat.'); await loadInventory(); } catch (error) { toast(error.message, 'error'); } finally { button.disabled = false; } }

  async function loadSourcesPage() { loading('shop-sources-content', 'Se incarca sursele...'); try { state.sources = await window.SHOP_API.listProductSources(); renderSources(); } catch (error) { failure('shop-sources-content', error); } }
  function renderSources() { $('shop-sources-content').innerHTML = state.sources.map(source => `<div class="shop-source-block"><article class="shop-settings-row"><span class="shop-settings-icon">${source.is_default ? '★' : '◎'}</span><div><strong>${esc(source.name)}</strong><small>${esc(source.domain)}</small><em>${source.is_active ? 'Produsele sunt vizibile pe website' : 'Produsele sunt pastrate doar in CRM'}</em></div>${source.is_default ? '<b class="commerce-pill active">IMPLICITA</b>' : ''}<label class="commerce-source-switch" title="Afiseaza sau ascunde produsele pe website"><b>${Number(source.product_count || 0)} ${Number(source.product_count || 0) === 1 ? 'produs' : 'produse'}</b><input type="checkbox" data-source-toggle="${source.id}" ${source.is_active ? 'checked' : ''}><span></span></label><button data-source-edit="${source.id}">✎</button><button class="danger" data-source-delete="${source.id}">×</button></article>${source.domain === 'boomag.ro' ? `<button type="button" class="shop-taxonomy-sync" data-source-stock-sync="${source.id}"><span>↻</span><b>Actualizeaza preturile si stocul</b><small>Preturi furnizor, diferenta comerciala si stoc online din feedul Boomag</small></button>` : ''}</div>`).join('') || empty('Nicio sursa', 'Adauga sursa produselor.'); $('shop-sources-content').querySelectorAll('[data-source-toggle]').forEach(input => input.addEventListener('change', () => toggleSourceVisibility(input.dataset.sourceToggle, input.checked, input))); $('shop-sources-content').querySelectorAll('[data-source-edit]').forEach(button => button.addEventListener('click', () => openSource(button.dataset.sourceEdit))); $('shop-sources-content').querySelectorAll('[data-source-delete]').forEach(button => button.addEventListener('click', () => deleteSource(button.dataset.sourceDelete))); $('shop-sources-content').querySelectorAll('[data-source-stock-sync]').forEach(button => button.addEventListener('click', () => syncBoomagStock(button))); }
  async function toggleSourceVisibility(id, isActive, input) { const source = state.sources.find(item => item.id === id); if (!source) return; input.disabled = true; try { await window.SHOP_API.updateProductSource(id, { ...source, is_active: isActive, is_default: isActive ? source.is_default : false }); toast(isActive ? 'Produsele sursei sunt vizibile pe website.' : 'Produsele sursei au fost ascunse de pe website.'); await loadSourcesPage(); } catch (error) { input.checked = !isActive; input.disabled = false; toast(error.message, 'error'); } }
  function openSource(id = '') { const source = state.sources.find(item => item.id === id) || null; state.editingSource = source; $('shop-source-title').textContent = source ? 'Editeaza sursa' : 'Sursa noua'; $('shop-source-name').value = source?.name || ''; $('shop-source-domain').value = source?.domain || ''; $('shop-source-url').value = source?.base_url || ''; $('shop-source-active').checked = source?.is_active ?? true; $('shop-source-default').checked = source?.is_default ?? false; openModal('shop-source-modal'); }
  async function saveSource(event) { event.preventDefault(); const button = $('shop-source-save'); button.disabled = true; try { const domain = $('shop-source-domain').value.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0]; const payload = { name: $('shop-source-name').value.trim(), domain, base_url: $('shop-source-url').value.trim() || `https://${domain}`, is_active: $('shop-source-active').checked, is_default: $('shop-source-default').checked, sort_order: state.editingSource?.sort_order || state.sources.length }; if (state.editingSource) await window.SHOP_API.updateProductSource(state.editingSource.id, payload); else await window.SHOP_API.createProductSource(payload); closeModal('shop-source-modal'); toast('Sursa a fost salvata.'); await loadSourcesPage(); } catch (error) { toast(error.message, 'error'); } finally { button.disabled = false; } }
  async function deleteSource(id) { const source = state.sources.find(item => item.id === id); if (!source || !confirm(`Stergi sursa ${source.domain}?`)) return; try { await window.SHOP_API.deleteProductSource(id); toast('Sursa a fost stearsa.'); await loadSourcesPage(); } catch (error) { toast(error.message, 'error'); } }
  async function syncBoomagTaxonomy(button) { if (!button || button.disabled) return; button.disabled = true; const previous = button.innerHTML; button.innerHTML = '<span>↻</span><b>Se actualizeaza structura...</b><small>Nu se importa niciun produs</small>'; try { const result = await window.SHOP_API.syncBoomagTaxonomy(); const missing = result.subcategories_without_thumbnail?.length || 0; toast(`${result.categories} categorii · ${result.manufacturers} producatori · ${result.compatibilities} compatibilitati · ${result.subcategories_with_thumbnail} miniaturi${missing ? ` · ${missing} lipsa` : ''}. Produse importate: ${result.products_imported}.`); await loadSourcesPage(); } catch (error) { button.disabled = false; button.innerHTML = previous; toast(error.message, 'error'); } }
  async function syncBoomagStock(button) { if (!button || button.disabled) return; button.disabled = true; const previous = button.innerHTML; button.innerHTML = '<span>↻</span><b>Se actualizeaza preturile si stocul...</b><small>Feedul furnizorului este procesat</small>'; try { const result = await window.SHOP_API.syncBoomagStock(); toast(`${result.matched_products} produse gasite · ${result.prices_changed} preturi si ${result.stocks_changed} stocuri modificate.`); await loadSourcesPage(); } catch (error) { button.disabled = false; button.innerHTML = previous; toast(error.message, 'error'); } }

  async function loadSuppliers() {
    loading('shop-suppliers-content', 'Se incarca furnizorii...');
    try {
      const suppliers = await window.SHOP_API.listSuppliers();
      state.suppliers = Array.isArray(suppliers) ? suppliers : [];
      renderSuppliers();
    } catch (error) { failure('shop-suppliers-content', error); }
  }
  function supplierIconSvg(kind) {
    const paths = {
      building: '<path d="M4 21h16M6 21V5l8-3v19M14 8h4v13M9 7h2M9 11h2M9 15h2M17 11h1M17 15h1"></path>',
      user: '<path d="M20 21a8 8 0 0 0-16 0"></path><circle cx="12" cy="7" r="4"></circle>',
      phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2.1Z"></path>',
      mail: '<rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="m3 7 9 6 9-6"></path>',
      location: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"></path><circle cx="12" cy="10" r="2.5"></circle>',
      web: '<circle cx="12" cy="12" r="9"></circle><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"></path>',
      edit: '<path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"></path>',
      trash: '<path class="shop-supplier-trash-shape" d="M7 21c-.55 0-1.02-.2-1.41-.59C5.2 20.02 5 19.55 5 19V6H4V4h5V3h6v1h5v2h-1v13c0 .55-.2 1.02-.59 1.41-.39.39-.86.59-1.41.59H7Zm2-4h2V8H9v9Zm4 0h2V8h-2v9Z"></path>',
      plus: '<path d="M12 5v14M5 12h14"></path>',
    };
    return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths[kind] || paths.building}</svg>`;
  }
  function supplierContactItem(icon, label, value) {
    if (!value) return '';
    return `<span class="shop-supplier-contact"><i aria-hidden="true">${supplierIconSvg(icon)}</i><span><small>${esc(label)}</small><strong>${esc(value)}</strong></span></span>`;
  }
  function renderSuppliers() {
    const active = state.suppliers.filter(item => item.is_active).length;
    const withContact = state.suppliers.filter(item => item.email || item.phone).length;
    const cards = state.suppliers.map((supplier, index) => `<article class="shop-supplier-card ${supplier.is_active ? '' : 'is-inactive'}" style="--supplier-index:${index}">
      <span class="shop-supplier-avatar"><i></i>${supplierIconSvg('building')}</span>
      <div class="shop-supplier-card-content">
        <div class="shop-supplier-heading"><span class="shop-supplier-name"><small>${esc(`DENUMIRE JURIDICA: ${supplier.name}`)}${supplier.cui ? ` · CUI ${esc(supplier.cui)}` : ''}${supplier.registration_number ? ` · RC ${esc(supplier.registration_number)}` : ''}</small><strong>${esc(supplierDisplayName(supplier))}</strong><em>${supplierIconSvg('user')}${esc(supplier.contact_person || 'Persoana de contact necompletata')}</em></span><span class="shop-supplier-status ${supplier.is_active ? 'active' : 'inactive'}"><i></i>${supplier.is_active ? 'Activ' : 'Inactiv'}</span></div>
        <div class="shop-supplier-contacts">${supplierContactItem('phone', 'Telefon', supplier.phone)}${supplierContactItem('mail', 'E-mail', supplier.email)}${supplierContactItem('location', 'Adresa', supplier.address)}${supplierContactItem('web', 'Website', String(supplier.website || '').replace(/^https?:\/\//i, ''))}${!supplier.phone && !supplier.email && !supplier.address && !supplier.website ? `<button type="button" class="shop-supplier-no-contact" data-supplier-edit="${esc(supplier.id)}">${supplierIconSvg('plus')}<span><strong>Completeaza datele de contact</strong><small>Telefon, e-mail, adresa sau website</small></span></button>` : ''}</div>
        ${supplier.notes ? `<p class="shop-supplier-notes">${esc(supplier.notes)}</p>` : ''}
      </div>
      <aside class="shop-supplier-actions"><button type="button" class="shop-supplier-edit" data-supplier-products="${esc(supplier.id)}">${supplierIconSvg('web')}<span>Produse asociate</span></button><button type="button" class="shop-supplier-edit" data-supplier-edit="${esc(supplier.id)}">${supplierIconSvg('edit')}<span>Editeaza</span></button><button type="button" class="shop-supplier-delete" data-supplier-delete="${esc(supplier.id)}" aria-label="Sterge furnizorul" title="Sterge furnizorul">${supplierIconSvg('trash')}</button></aside><div class="shop-supplier-products" id="shop-supplier-products-${esc(supplier.id)}" hidden></div>
    </article>`).join('');
    $('shop-suppliers-content').innerHTML = `<section class="shop-supplier-summary"><div><small>PARTENERI SALVATI</small><strong>${state.suppliers.length}</strong><span>furnizori in baza comuna</span></div><div class="active"><small>FURNIZORI ACTIVI</small><strong>${active}</strong><span>disponibili pentru achizitii</span></div><div><small>CU DATE DE CONTACT</small><strong>${withContact}</strong><span>telefon sau e-mail completat</span></div></section><section class="shop-supplier-grid">${cards || empty('Niciun furnizor', 'Adauga prima firma partenera si datele de contact.')}</section>`;
    $('shop-suppliers-content').querySelectorAll('[data-supplier-edit]').forEach(button => button.addEventListener('click', () => openSupplier(button.dataset.supplierEdit)));
    $('shop-suppliers-content').querySelectorAll('[data-supplier-products]').forEach(button => button.addEventListener('click', () => void toggleSupplierProducts(button.dataset.supplierProducts)));
    $('shop-suppliers-content').querySelectorAll('[data-supplier-delete]').forEach(button => button.addEventListener('click', () => deleteSupplier(button.dataset.supplierDelete)));
  }
  async function toggleSupplierProducts(id) {
    const panel = $(`shop-supplier-products-${id}`); if (!panel) return;
    if (!panel.hidden) { panel.hidden = true; return; }
    panel.hidden = false; panel.innerHTML = '<div class="shop-commerce-loading">Se incarca produsele asociate...</div>';
    try {
      const references = await window.SHOP_API.listSupplierProducts(id);
      state.supplierProductsBySupplier[id] = Array.isArray(references) ? references : [];
      state.supplierProductPages[id] = 1;
      renderSupplierProductsPage(id);
    } catch (error) { panel.innerHTML = `<p>${esc(error.message)}</p>`; }
  }

  function supplierPageNumbers(page, totalPages) {
    const values = [];
    for (let value = 1; value <= totalPages; value += 1) {
      if (value === 1 || value === totalPages || Math.abs(value - page) <= 2) values.push(value);
      else if (values[values.length - 1] !== '…') values.push('…');
    }
    return values;
  }

  function renderSupplierProductsPage(id) {
    const panel = $(`shop-supplier-products-${id}`); if (!panel) return;
    const references = state.supplierProductsBySupplier[id] || [];
    if (!references.length) { panel.innerHTML = '<p class="shop-supplier-products-empty">Niciun produs asociat acestui furnizor.</p>'; return; }
    const pageSize = 5;
    const totalPages = Math.max(1, Math.ceil(references.length / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(state.supplierProductPages[id] || 1)));
    state.supplierProductPages[id] = page;
    const rows = references.slice((page - 1) * pageSize, page * pageSize).map(reference => {
      const image = reference.product_image_url ? `<img src="${esc(reference.product_image_url)}" alt="" />` : `<span>${nirUiIcon('product')}</span>`;
      return `<article class="shop-supplier-product-row ${reference.is_active ? '' : 'inactive'}"><div class="shop-supplier-product-image">${image}</div><div class="shop-supplier-product-copy"><strong>${esc(reference.product_name)}</strong><span><b>${esc(reference.supplier_product_code_original)}</b><em>${esc(reference.product_sku || 'Fara SKU')}</em></span><small>${reference.last_confirmed_price_ron ? `Ultimul pret confirmat ${money(reference.last_confirmed_price_ron)}` : 'Inca nu are o achizitie confirmata'}</small></div><b class="shop-supplier-product-state ${reference.is_active ? 'active' : ''}">${reference.is_active ? 'ACTIV' : 'INACTIV'}</b></article>`;
    }).join('');
    const numbers = supplierPageNumbers(page, totalPages).map(value => value === '…' ? '<i>…</i>' : `<button type="button" data-supplier-products-page="${value}" class="${value === page ? 'active' : ''}">${value}</button>`).join('');
    panel.innerHTML = `<header class="shop-supplier-products-head"><div><small>CATALOG ASOCIAT</small><strong>Produse si coduri de furnizor</strong><span>Afisam cate 5 produse pentru o lista usor de urmarit.</span></div><b><strong>${references.length}</strong><small>PRODUSE ASOCIATE</small></b></header><div class="shop-supplier-product-list">${rows}</div><nav class="shop-supplier-products-pagination" aria-label="Paginare produse asociate"><button type="button" data-supplier-products-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>‹</button>${numbers}<button type="button" data-supplier-products-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>›</button><span>Pagina ${page} din ${totalPages}</span></nav>`;
    panel.querySelectorAll('[data-supplier-products-page]').forEach(button => button.addEventListener('click', () => { state.supplierProductPages[id] = Number(button.dataset.supplierProductsPage || 1); renderSupplierProductsPage(id); }));
  }
  function openSupplier(id = '') {
    const supplier = state.suppliers.find(item => String(item.id) === String(id)) || null;
    state.editingSupplier = supplier;
    $('shop-supplier-title').textContent = supplier ? 'Editeaza furnizorul' : 'Furnizor nou';
    $('shop-supplier-alias').value = supplier?.alias || supplier?.name || '';
    $('shop-supplier-name').value = supplier?.name || '';
    $('shop-supplier-cui').value = supplier?.cui || '';
    $('shop-supplier-registration').value = supplier?.registration_number || '';
    $('shop-supplier-contact').value = supplier?.contact_person || '';
    $('shop-supplier-phone').value = supplier?.phone || '';
    $('shop-supplier-email').value = supplier?.email || '';
    $('shop-supplier-website').value = supplier?.website || '';
    $('shop-supplier-address').value = supplier?.address || '';
    $('shop-supplier-notes').value = supplier?.notes || '';
    $('shop-supplier-active').checked = supplier?.is_active ?? true;
    openModal('shop-supplier-modal');
    requestAnimationFrame(() => $('shop-supplier-name')?.focus({ preventScroll: true }));
  }
  async function saveSupplier(event) {
    event.preventDefault();
    const button = $('shop-supplier-save');
    button.disabled = true;
    try {
      let website = $('shop-supplier-website').value.trim();
      if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`;
      const payload = {
        alias: $('shop-supplier-alias').value.trim(),
        name: $('shop-supplier-name').value.trim(),
        cui: $('shop-supplier-cui').value.trim().toUpperCase(),
        registration_number: $('shop-supplier-registration').value.trim().toUpperCase(),
        contact_person: $('shop-supplier-contact').value.trim(),
        phone: $('shop-supplier-phone').value.trim(),
        email: $('shop-supplier-email').value.trim().toLowerCase(),
        website,
        address: $('shop-supplier-address').value.trim(),
        notes: $('shop-supplier-notes').value.trim(),
        is_active: $('shop-supplier-active').checked,
      };
      const savedSupplier = state.editingSupplier
        ? await window.SHOP_API.updateSupplier(state.editingSupplier.id, payload)
        : await window.SHOP_API.createSupplier(payload);
      closeModal('shop-supplier-modal');
      toast('Furnizorul a fost salvat.');
      await loadSuppliers();
      if (state.nirPendingSupplierCreate && state.nirEditor && savedSupplier) {
        state.nirPendingSupplierCreate = false;
        state.nirEditor.supplier_id = savedSupplier.id;
        state.nirEditor.supplier_name = savedSupplier.name;
        state.nirEditor.supplier_alias = savedSupplier.alias;
        if (!state.suppliers.some(item => item.id === savedSupplier.id)) state.suppliers.push(savedSupplier);
        renderNirEditor(); scheduleNirAutosave();
      }
    } catch (error) { toast(error.message || 'Furnizorul nu a putut fi salvat.', 'error'); }
    finally { button.disabled = false; }
  }
  async function deleteSupplier(id) {
    const supplier = state.suppliers.find(item => String(item.id) === String(id));
    if (!supplier || !confirm(`Stergi furnizorul „${supplierDisplayName(supplier)}”?`)) return;
    try {
      await window.SHOP_API.deleteSupplier(supplier.id);
      toast('Furnizorul a fost sters.');
      await loadSuppliers();
    } catch (error) { toast(error.message || 'Furnizorul nu a putut fi sters.', 'error'); }
  }

  function loadPayments() {
    return window.CubisPayView.load($('shop-payments-content'), editorIcon, esc);
  }

  const automation = window.cubisAutomations;
  let invoiceAutomationLoadRevision = 0;
  let previewFlow = automation.flows[0];

  function automationRule(flow, rule) {
    const key = flow[rule];
    const label = automation.labels[rule];
    return `<label class="auto-rule" data-automation-rule="${key}">
      ${editorIcon(rule === 'issue' ? 'receipt' : 'mail')}
      <span class="auto-label">${label}
        ${rule === 'email' ? `<small id="hint-${key}">${automation.labels.locked}</small>` : ''}
      </span>
      <span class="settings-toggle">
        <input type="checkbox" role="switch" data-automation-setting="${key}" aria-label="${label} · ${flow.title}">
        <span aria-hidden="true"></span>
      </span>
    </label>`;
  }

  const automationInput = (content, key) => content.querySelector(`[data-automation-setting="${key}"]`);

  function automationPayload(content) {
    const values = {};
    for (const { issue, email } of automation.flows) {
      values[issue] = automationInput(content, issue).checked;
      values[email] = automationInput(content, email).checked;
    }
    return automation.settings(values);
  }

  function showAutomationPreview(content, values) {
    content.querySelectorAll('[data-preview-flow]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.previewFlow === previewFlow.id));
    });
    content.querySelector('[data-automation-steps]').innerHTML = automation.preview(previewFlow, values)
      .map(step => `<li class="${step.active ? 'on' : ''}">
        <span class="auto-symbol">${editorIcon(step.icon)}</span>
        <div><strong>${esc(step.title)}</strong><p>${esc(step.note)}</p></div>
      </li>`).join('');
  }

  function syncAutomationControls(content, values) {
    for (const { issue, email } of automation.flows) {
      const delivery = automationInput(content, email);
      automationInput(content, issue).checked = values[issue];
      delivery.checked = values[email];
      delivery.disabled = !values[issue];
      content.querySelector(`#hint-${email}`).hidden = !delivery.disabled;
      if (delivery.disabled) delivery.setAttribute('aria-describedby', `hint-${email}`);
      else delivery.removeAttribute('aria-describedby');
    }
    const count = Object.values(values).filter(Boolean).length;
    content.querySelector('[data-rule-count]').textContent = `${count} din 4 reguli active`;
    showAutomationPreview(content, values);
  }

  function automationSaveStatus(content, mode, reason = '') {
    const status = content.querySelector('[data-automation-save-status]');
    const refresh = document.querySelector('[data-commerce-refresh="shop-automations-content"]');
    refresh.disabled = mode === 'saving';
    if (!status) return;
    const updated = state.invoiceAutomationSettings?.updated_at;
    const title = { ready: 'Salvare automată', saving: 'Se salvează…', saved: 'Modificări salvate', error: 'Modificarea nu s-a salvat' }[mode];
    const detail = mode === 'error'
      ? `Am revenit la setările salvate. ${reason}`
      : updated ? `Ultima actualizare · ${dateTime(updated)}` : 'Modificările se aplică pe server.';
    status.dataset.state = mode;
    status.innerHTML = `${editorIcon(mode === 'error' ? 'alert' : mode === 'saving' ? 'sync' : 'check')}
      <span><strong>${title}</strong><small>${esc(detail)}</small></span>`;
  }

  function queueInvoiceAutomationSave(content) {
    const payload = automationPayload(content);
    syncAutomationControls(content, payload);
    const revision = ++invoiceAutomationSaveRevision;
    state.invoiceAutomationSaving = true;
    automationSaveStatus(content, 'saving');
    // Keep requests in order, even when two switches change before the first reply.
    invoiceAutomationSaveQueue = invoiceAutomationSaveQueue.catch(() => undefined).then(async () => {
      try {
        const saved = await window.SHOP_API.updateInvoiceAutomationSettings(payload);
        state.invoiceAutomationSettings = saved;
        if (revision === invoiceAutomationSaveRevision) {
          syncAutomationControls(content, automation.settings(saved));
          automationSaveStatus(content, 'saved');
        }
      } catch (error) {
        if (revision === invoiceAutomationSaveRevision) {
          syncAutomationControls(content, automation.settings(state.invoiceAutomationSettings));
          automationSaveStatus(content, 'error', error.message);
        }
      } finally {
        if (revision === invoiceAutomationSaveRevision) state.invoiceAutomationSaving = false;
      }
    });
  }

  function renderInvoiceAutomations(content) {
    const symbol = flow => editorIcon(flow.id === 'card' ? 'card' : 'truck');
    content.innerHTML = `<div class="auto-layout">
      <section class="auto-panel auto-rules" aria-label="Reguli de facturare">
        <div class="auto-heading"><h2>${editorIcon('receipt')}Facturare</h2><span data-rule-count></span></div>
        ${automation.flows.map(flow => `<section class="auto-method" data-flow="${flow.id}" aria-label="${flow.title}">
          <header><span class="auto-symbol">${symbol(flow)}</span><div><h3>${flow.title}</h3><p>${flow.trigger}</p></div></header>
          ${automationRule(flow, 'issue')}
          ${automationRule(flow, 'email')}
        </section>`).join('')}
        <div data-automation-save-status role="status" aria-live="polite"></div>
      </section>
      <aside class="auto-panel auto-preview">
        <h2>${editorIcon('eye')}Previzualizare</h2>
        <div class="auto-segment" role="group" aria-label="Metodă de plată în previzualizare">
          ${automation.flows.map(flow => `<button type="button" data-preview-flow="${flow.id}">${symbol(flow)}${flow.short}</button>`).join('')}
        </div>
        <ol data-automation-steps aria-live="polite"></ol>
        <div class="auto-safety">${editorIcon('shield')}<div>
          <strong>${automation.labels.safety}</strong><p>${automation.labels.explanation}</p>
        </div></div>
      </aside>
    </div>`;
    for (const flow of automation.flows) {
      content.querySelector(`[data-preview-flow="${flow.id}"]`).onclick = () => {
        previewFlow = flow;
        showAutomationPreview(content, automationPayload(content));
      };
      for (const key of [flow.issue, flow.email]) {
        automationInput(content, key).onchange = () => {
          previewFlow = flow;
          queueInvoiceAutomationSave(content);
        };
      }
    }
    syncAutomationControls(content, automation.settings(state.invoiceAutomationSettings));
    automationSaveStatus(content, 'ready');
  }

  async function loadInvoiceAutomations() {
    if (state.invoiceAutomationSaving) return invoiceAutomationSaveQueue;
    const request = ++invoiceAutomationLoadRevision;
    const content = $('shop-automations-content');
    const refresh = document.querySelector('[data-commerce-refresh="shop-automations-content"]');
    refresh.disabled = true;
    content.innerHTML = '<div class="shop-commerce-loading" role="status">Se încarcă automatizările…</div>';
    try {
      const settings = await window.SHOP_API.getInvoiceAutomationSettings();
      if (request !== invoiceAutomationLoadRevision) return;
      state.invoiceAutomationSettings = settings;
      renderInvoiceAutomations(content);
    } catch (error) {
      if (request !== invoiceAutomationLoadRevision) return;
      refresh.disabled = false;
      content.innerHTML = `<div class="auto-panel auto-error" role="alert">
        ${editorIcon('alert')}<div><strong>Automatizările nu s-au încărcat</strong><p>${esc(error.message)}</p></div>
        <button type="button">${editorIcon('sync')}Încearcă din nou</button>
      </div>`;
      content.querySelector('button').onclick = loadInvoiceAutomations;
    }
  }

  async function loadShippingPage() {
    loading('shop-shipping-content', 'Se încarcă livrările…');
    try {
      const [shipping, payments] = await Promise.all([
        window.SHOP_API.listShippingMethods(),
        window.SHOP_API.getPaymentSettings?.().catch(() => null),
      ]);
      state.shipping = Array.isArray(shipping) ? shipping : [];
      state.shippingPayments = payments;
      renderShipping();
    } catch (error) { failure('shop-shipping-content', error); }
  }

  function renderShippingPayments() {
    const host = $('shop-shipping-payments');
    const settings = state.shippingPayments;
    const model = window.cubisPayments;
    if (!settings || !model?.shipping) {
      host.textContent = 'Metodele de plată nu au putut fi încărcate. Reîncarcă pagina de livrări.';
      return;
    }
    const rules = state.shippingRules;
    const view = model.shipping(settings, $('shop-shipping-name').value, rules);
    const arrow = down => `<svg viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${down ? 180 : 0}deg)"><path d="M12 20V4m-7 7 7-7 7 7"/></svg>`;
    const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.8 6.5 1-4.7 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.7-4.5 6.5-1Z"/></svg>';
    host.innerHTML = `<div class="ship-pay-meta"><span>${view.visible.length} din ${view.rows.length} active</span>
      <button type="button" data-reset>Revino la setările generale</button></div>
      ${!settings.shipping_rules_supported ? '<p class="ship-pay-warning">Previzualizare. Pentru salvarea setărilor de plată trebuie actualizat API-ul.</p>' : ''}
      ${view.rows.map((row, i) => {
        const chosen = view.selected === row;
        const name = esc(row.title);
        return `<div class="ship-pay-row${row.enabled ? ' is-on' : ''}" data-ship-method="${row.value}">
          <div class="ship-pay-bar">
            <img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(row.icon.svg)}" alt="" width="${row.icon.width}" height="${row.icon.height}">
            <strong>${name}</strong>
            <button type="button" data-act="preferred" aria-pressed="${chosen}" ${row.enabled ? '' : 'disabled'}
              aria-label="Implicită pentru această livrare · ${name}" title="${view.preferred === row ? 'Revino la alegerea automată' : 'Alege ca metodă implicită'}">${star}${chosen ? 'Implicită' : 'Setează implicită'}</button>
            <button type="button" data-act="up" aria-label="Mută în sus · ${name}" title="Mută în sus" ${i ? '' : 'disabled'}>${arrow(false)}</button>
            <button type="button" data-act="down" aria-label="Mută în jos · ${name}" title="Mută în jos" ${i === view.rows.length-1 ? 'disabled' : ''}>${arrow(true)}</button>
            <button type="button" data-act="toggle" role="switch" aria-label="${name}" aria-checked="${row.enabled}" ${row.active ? '' : 'disabled'}></button>
          </div>
          ${row.enabled ? `<div class="ship-pay-field">
            <input maxlength="120" type="text" aria-label="Titlu în magazin · ${name}" value="${esc(row.custom)}" placeholder="${esc(row.fallback)}">
            <button type="button" data-act="reset" title="Șterge titlul personalizat" aria-label="Titlu automat · ${name}" ${row.custom ? '' : 'disabled'}>Automat</button>
          </div>` : row.active ? '' : '<small>Oprită în „Metode de plată”. Activeaz-o acolo pentru a o folosi aici.</small>'}
        </div>`;
      }).join('')}
      <p class="ship-pay-tip">Titlul apare la finalizarea comenzii, în comandă și în e-mailuri. Lasă câmpul gol pentru titlul automat.</p>
      ${view.error ? `<p class="ship-pay-warning" role="alert">${esc(view.error)}</p>` : ''}`;
    host.querySelector('[data-reset]').onclick = () => {
      state.shippingRules = settings.shipping_rules_supported ? {} : undefined;
      renderShippingPayments();
    };
    host.querySelectorAll('[data-ship-method]').forEach((el, index) => {
      const row = view.rows[index];
      const change = patch => {
        state.shippingRules = model.changeShippingPayment(state.shippingRules, view.rows, row.value, patch);
      };
      const field = el.querySelector('input');
      if (field) field.oninput = () => {
        change({ label: field.value });
        el.querySelector('[data-act="reset"]').disabled = !field.value;
      };
      el.querySelectorAll('button').forEach(button => button.onclick = () => {
        const action = button.dataset.act;
        if (action === 'toggle') change({ enabled: !row.enabled });
        else if (action === 'preferred') change({ preferred: view.preferred !== row });
        else if (action === 'reset') change({ label: '' });
        else change({ delta: action === 'up' ? -1 : 1 });
        renderShippingPayments();
        const moved = host.querySelector(`[data-ship-method="${row.value}"]`);
        const target = action === 'reset' ? moved.querySelector('input') : moved.querySelector(`[data-act="${action}"]:enabled`);
        (target || moved.querySelector('button:enabled'))?.focus({ preventScroll: true });
        moved.scrollIntoView({ block: 'nearest' });
      });
    });
  }
  function renderShipping() {
    const courierIcon = `<svg class="shop-courier-truck" viewBox="0 0 48 32" aria-hidden="true" focusable="false">
      <g class="shop-courier-speed"><path d="M2 8h8"></path><path d="M1 13h6"></path><path d="M4 18h5"></path></g>
      <g class="shop-courier-vehicle"><path class="shop-courier-box" d="M10 5h20v17H10Z"></path><path class="shop-courier-cab" d="M30 11h7l6 6v5H30Z"></path><path class="shop-courier-window" d="M33 13h3l3.6 4H33Z"></path><path class="shop-courier-mark" d="m17 11 3 3 5-6"></path><circle class="shop-courier-wheel wheel-one" cx="17" cy="24" r="3"></circle><circle class="shop-courier-wheel wheel-two" cx="36" cy="24" r="3"></circle><circle class="shop-courier-hub" cx="17" cy="24" r=".8"></circle><circle class="shop-courier-hub" cx="36" cy="24" r=".8"></circle></g>
      <path class="shop-courier-road" d="M6 29h38"></path>
    </svg>`;
    const editIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16-.8 4.8L8 20l10.8-10.8a2.3 2.3 0 0 0-3.2-3.2L4.8 16.8Z"/><path d="m14.5 7.2 3.3 3.3M3 21h18"/></svg>';
    const deleteIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg>';
    const activeCount = state.shipping.filter(item => item.is_active).length;
    const bannerCount = state.shipping.filter(item => item.show_free_shipping_banner).length;
    const prices = state.shipping.map(item => Number(item.cost || 0)).filter(value => Number.isFinite(value));
    const lowestPrice = prices.length ? Math.min(...prices) : 0;
    const rows = state.shipping.map((item, index) => {
      const active = Boolean(item.is_active);
      const freeAbove = item.free_above === null || item.free_above === undefined || item.free_above === '' ? null : Number(item.free_above);
      return `<article class="shop-shipping-row ${active ? 'active' : 'inactive'}" style="--shipping-index:${index}"><div class="shop-shipping-identity"><span class="shop-courier-icon" data-background="${item.icon_background === 'white' ? 'white' : 'transparent'}">${item.icon_url ? `<img alt="" src="${esc(item.icon_url)}">` : courierIcon}</span><div><small>METODĂ DE LIVRARE</small><strong>${esc(item.name)}</strong><p>${esc(item.description || 'Fără descriere suplimentară.')}</p></div></div><b class="shop-shipping-status ${active ? 'active' : 'inactive'}"><i></i>${active ? 'Activă' : 'Inactivă'}</b><div class="shop-shipping-facts"><span><small>Cost livrare</small><strong>${Number(item.cost || 0) > 0 ? money(Number(item.cost)) : 'Gratuită'}</strong></span><span><small>Cost retur</small><strong>${money(Number(item.return_cost || 0))}</strong></span><span><small>Gratuit de la</small><strong>${freeAbove > 0 && Number.isFinite(freeAbove) ? money(freeAbove) : 'Fără prag'}</strong></span><span><small>Termen estimat</small><strong>${esc(item.eta_label || 'Nespecificat')}</strong></span></div><div class="shop-shipping-card-footer"><span class="shop-shipping-banner-state ${item.show_free_shipping_banner ? 'enabled' : ''}"><i></i>${item.show_free_shipping_banner ? 'Bară gratuitate activă' : 'Bară gratuitate oprită'}</span><div class="shop-shipping-actions"><button type="button" data-shipping-edit="${item.id}" aria-label="Editează livrarea" title="Editează livrarea">${editIcon}<span>Editează</span></button><button type="button" class="danger" data-shipping-delete="${item.id}" aria-label="Șterge livrarea" title="Șterge livrarea">${deleteIcon}</button></div></div></article>`;
    }).join('');
    $('shop-shipping-content').innerHTML = `<section class="shop-shipping-overview"><div><small>CONFIGURARE CURIERI</small><strong>Metodele tale de livrare</strong><p>Administrează costurile și disponibilitatea dintr-un singur loc.</p></div><aside><span><small>Metode active</small><b>${activeCount}</b></span><span><small>Cel mai mic cost</small><b>${money(lowestPrice)}</b></span><span><small>Bannere active</small><b>${bannerCount}</b></span></aside></section>${rows ? `<section class="shop-shipping-list"><header><div><small>${state.shipping.length === 1 ? 'O METODĂ CONFIGURATĂ' : `${state.shipping.length} METODE CONFIGURATE`}</small><strong>Opțiuni disponibile în magazin</strong></div><span><i></i>Sincronizat cu site-ul</span></header><div>${rows}</div></section>` : '<section class="shop-shipping-empty"><span>' + courierIcon + '</span><div><small>LIVRARE SHOP</small><strong>Nicio metodă configurată</strong><p>Adaugă prima opțiune de livrare pentru comenzile din magazin.</p></div></section>'}`;
    $('shop-shipping-content').querySelectorAll('.shop-courier-icon img').forEach(image => {
      image.onerror = () => { if (image.parentElement) image.parentElement.innerHTML = courierIcon; };
    });
    $('shop-shipping-content').querySelectorAll('[data-shipping-edit]').forEach(button => button.addEventListener('click', () => openShipping(button.dataset.shippingEdit)));
    $('shop-shipping-content').querySelectorAll('[data-shipping-delete]').forEach(button => button.addEventListener('click', () => deleteShipping(button.dataset.shippingDelete)));
  }
  function openShipping(id = '') {
    const item = state.shipping.find(entry => entry.id === id) || null;
    state.editingShipping = item;
    $('shop-shipping-title').textContent = item ? 'Editează livrarea' : 'Livrare nouă';
    $('shop-shipping-name').value = item?.name || '';
    state.shippingRules = item?.payment_rules;
    $('shop-shipping-name').oninput = renderShippingPayments;
    renderShippingPayments();
    $('shop-shipping-description').value = item?.description || '';
    $('shop-shipping-cost').value = item?.cost ?? 0;
    $('shop-shipping-return-cost').value = item?.return_cost ?? 0;
    $('shop-shipping-free').value = item?.free_above ?? '';
    $('shop-shipping-free-banner').checked = Boolean(item?.show_free_shipping_banner);
    $('shop-shipping-eta').value = item?.eta_label || '';
    $('shop-shipping-active').checked = item?.is_active ?? true;
    const pick = $('shop-shipping-icon');
    const file = $('shop-shipping-file');
    const preview = $('shop-shipping-symbol');
    const defaultIcon = $('shop-shipping-modal').querySelector('.shop-shipping-modal-icon svg');
    const choose = symbol => {
      state.shippingSymbol = symbol;
      const image = new Image();
      image.alt = '';
      image.onerror = () => {
        if (image.parentElement === preview) preview.replaceChildren(defaultIcon.cloneNode(true));
      };
      if (symbol.uri) image.src = symbol.uri;
      preview.replaceChildren(symbol.uri ? image : defaultIcon.cloneNode(true));
      $('shop-shipping-symbol-name').textContent = symbol.label || (symbol.uri ? 'Iconiță personalizată' : 'Camioneta implicită');
    };
    choose(window.cubisCatalog.categoryIconDraft(item));
    const backgrounds = $('shop-shipping-form').querySelectorAll('[data-ship-bg]');
    const setBackground = bg => {
      preview.dataset.background = bg;
      backgrounds.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.shipBg === bg)));
    };
    backgrounds.forEach(btn => { btn.onclick = () => setBackground(btn.dataset.shipBg); });
    setBackground(item?.icon_background || 'transparent');
    pick.onclick = () => window.SHOP_CATALOG.browseIcons(state.shippingSymbol, choose, file, 'Metodă de livrare', true);
    file.onchange = async () => {
      const photo = file.files?.[0];
      file.value = '';
      if (!photo) return;
      const draft = state.shippingSymbol;
      try {
        const symbol = await window.SHOP_CATALOG.readIconFile(photo);
        if (state.shippingSymbol === draft) choose(symbol);
      } catch (error) { toast(error.message, 'error'); }
    };
    openModal('shop-shipping-modal');
    $('shop-shipping-modal').querySelector('.shop-shipping-editor').scrollTop = 0;
  }

  async function saveShipping(event) {
    event.preventDefault();
    const button = $('shop-shipping-save');
    if (button.disabled) return;
    button.disabled = true;
    try {
      const freeAbove = $('shop-shipping-free').value === '' ? null : Number($('shop-shipping-free').value);
      const showFreeShippingBanner = $('shop-shipping-free-banner').checked;
      if (showFreeShippingBanner && !(freeAbove > 0)) throw new Error('Setează un prag mai mare de zero pentru bara de livrare gratuită.');
      const item = state.editingShipping;
      const changes = window.cubisCatalog.categoryIconChanges(item, state.shippingSymbol);
      if (state.shippingRules !== item?.payment_rules && !state.shippingPayments?.shipping_rules_supported) {
        throw new Error('Actualizează API-ul pentru a salva metodele de plată pe livrare.');
      }
      const payload = {
        ...window.cubisPayments.shippingPayload(state.shippingPayments, $('shop-shipping-name').value, state.shippingRules, $('shop-shipping-active').checked),
        name: $('shop-shipping-name').value.trim(), description: $('shop-shipping-description').value.trim(),
        cost: Number($('shop-shipping-cost').value || 0), return_cost: Number($('shop-shipping-return-cost').value || 0),
        free_above: freeAbove, show_free_shipping_banner: showFreeShippingBanner,
        eta_label: $('shop-shipping-eta').value.trim(), is_active: $('shop-shipping-active').checked,
        sort_order: item?.sort_order ?? state.shipping.length, icon_background: $('shop-shipping-symbol').dataset.background, ...changes,
      };
      const saved = item ? await window.SHOP_API.updateShippingMethod(item.id, payload) : await window.SHOP_API.createShippingMethod(payload);
      if (payload.payment_rules && !saved.payment_rules) throw new Error('Livrarea a fost salvată, dar serverul nu a preluat metodele de plată.');
      closeModal('shop-shipping-modal');
      if ((Object.keys(changes).length || payload.icon_background === 'white') && !Object.hasOwn(saved, 'icon_url')) {
        toast('Metoda a fost salvată. Pentru iconiță trebuie actualizat API-ul magazinului.', 'error');
      } else toast('Livrarea a fost salvată.');
      await loadShippingPage();
    } catch (error) { toast(error.message, 'error'); }
    finally { button.disabled = false; }
  }
  async function deleteShipping(id) { const item = state.shipping.find(entry => entry.id === id); if (!item || !confirm(`Stergi metoda ${item.name}?`)) return; try { await window.SHOP_API.deleteShippingMethod(id); toast('Livrarea a fost stearsa.'); await loadShippingPage(); } catch (error) { toast(error.message, 'error'); } }

  function dateTime(value) {
    if (!value) return '—';
    const parsed = new Date(String(value).replace(' ', 'T'));
    return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleString('ro-RO', { dateStyle: 'medium', timeStyle: 'short' });
  }

  async function loadCustomers() {
    loading('shop-customers-content', 'Se încarcă clienții…');
    try {
      const customers = await window.SHOP_API.listCustomers();
      state.customers = Array.isArray(customers) ? customers : [];
      renderCustomers();
    } catch (error) { failure('shop-customers-content', error); }
  }

  function customerPaginationItems(totalPages, currentPage) {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
    const pages = new Set([1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
    if (currentPage <= 3) [2, 3, 4].forEach(page => pages.add(page));
    if (currentPage >= totalPages - 2) [totalPages - 3, totalPages - 2, totalPages - 1].forEach(page => pages.add(page));
    const ordered = [...pages].filter(page => page > 0 && page <= totalPages).sort((a, b) => a - b);
    return ordered.flatMap((page, index) => index && page - ordered[index - 1] > 1 ? ['…', page] : [page]);
  }
  function customerInitials(value) {
    return String(value || 'Client').trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0).toUpperCase()).join('') || 'C';
  }
  function filteredCustomers() {
    const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const query = normalize(state.customerQuery);
    const digits = query.replace(/[+().\s-]/g, '');
    return state.customers.filter(customer => {
      if (state.customerStatus !== 'all' && Boolean(customer.is_active) !== (state.customerStatus === 'active')) return false;
      return !query || normalize(customer.full_name).includes(query) || normalize(customer.email).includes(query)
        || (!!digits && String(customer.phone || '').replace(/\D/g, '').includes(digits));
    });
  }

  function renderCustomerResults() {
    const host = $('shop-customer-results');
    if (!host) return;
    const filtered = filteredCustomers();
    const { items, page, pageCount, pageSize } = pageData(filtered, 'customers');
    const rows = items.map(customer => {
      const name = customer.full_name || 'Client fără nume';
      const lastOrder = dateTime(customer.last_order_at).split(', ');
      return `<tr class="shop-customer-card" data-customer-open="${esc(customer.id)}">
        <td><div class="client-identity">
          <span class="client-avatar" aria-hidden="true">${esc(customerInitials(customer.full_name || customer.email))}</span>
          <div><strong title="${esc(name)}">${esc(name)}</strong>
            <small title="${esc(customer.email)}">${esc(customer.email)}</small>
            <small class="client-inline-phone">${esc(customer.phone || 'Fără telefon')}</small>
          </div>
        </div></td>
        <td class="client-phone">${esc(customer.phone || '—')}</td>
        <td class="client-orders">${Number(customer.orders_count || 0)}<span>${Number(customer.orders_count) === 1 ? ' comandă' : ' comenzi'}</span></td>
        <td class="client-last">${esc(lastOrder[0])}${lastOrder[1] ? `<small>${esc(lastOrder[1])}</small>` : ''}</td>
        <td class="client-sum"><strong class="catalog-price">${money(customer.orders_total)}</strong></td>
        <td><span class="client-status ${customer.is_active ? 'active' : ''}">${customer.is_active ? 'Activ' : 'Dezactivat'}</span></td>
        <td><button class="client-open" type="button" aria-label="Deschide fișa pentru ${esc(name)}">${editorIcon('right')}</button></td>
      </tr>`;
    }).join('');
    const hasFilters = state.customerQuery || state.customerStatus !== 'all';
    host.innerHTML = rows ? `<div class="shop-commerce-table-wrap">
        <table class="shop-commerce-table customers" aria-label="Lista clienților">
          <thead><tr><th>Client</th><th class="client-phone">Telefon</th><th class="client-orders">Comenzi</th>
            <th class="client-last">Ultima comandă</th><th class="client-sum">Valoare totală</th><th>Acces</th><th aria-label="Fișă"></th>
          </tr></thead><tbody>${rows}</tbody>
        </table>
      </div>${pagination('customers', filtered.length, page, pageCount, pageSize)}`
      : `<section class="records-empty">${editorIcon('search')}
        <strong>${hasFilters ? 'Niciun client găsit' : 'Nu există încă niciun client'}</strong>
        ${hasFilters ? '<p>Încearcă alt nume, e-mail sau număr de telefon.</p><button type="button" id="client-reset">Resetează filtrele</button>'
          : '<p>Conturile create în magazin vor apărea aici.</p>'}
      </section>`;
    $('shop-customer-result-count').textContent = `${filtered.length} ${filtered.length === 1 ? 'client' : 'clienți'}`;
    $('shop-customer-search-clear').hidden = !state.customerQuery;
    document.querySelectorAll('#shop-customers-content [data-customer-status]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.customerStatus === state.customerStatus));
    });
    $('client-reset')?.addEventListener('click', () => {
      state.customerStatus = 'all';
      $('shop-customer-search-clear').click();
    });
    host.querySelectorAll('[data-customer-open]').forEach(row => row.addEventListener('click', () => openCustomer(row.dataset.customerOpen)));
    bindPagination('shop-customer-results', 'customers', renderCustomerResults);
  }

  function renderCustomers() {
    const active = state.customers.filter(item => item.is_active).length;
    const inactive = state.customers.length - active;
    const orders = state.customers.reduce((sum, item) => sum + Number(item.orders_count || 0), 0);
    const value = state.customers.reduce((sum, item) => sum + Number(item.orders_total || 0), 0);
    const metric = (label, metricValue, icon, tone) => `<article data-tone="${tone}">
      <span>${editorIcon(icon)}</span><div><small>${label}</small><strong>${esc(metricValue)}</strong></div>
    </article>`;
    const filter = (key, label, count) => `<button type="button" data-customer-status="${key}">${label}<b>${count}</b></button>`;
    $('shop-customers-content').innerHTML = `<section class="shop-customer-metrics records-metrics" aria-label="Rezumat clienți">
        ${metric('Clienți înregistrați', state.customers.length, 'people', 'people')}
        ${metric('Conturi active', active, 'shield', 'active')}
        ${metric('Comenzi', orders, 'bag', 'orders')}
        ${metric('Valoare comenzi', money(value), 'wallet', 'value')}
      </section>
      <section class="records-tools">
        <span id="shop-customer-result-count" class="records-count" aria-live="polite"></span>
        <div class="records-search">${editorIcon('search')}
          <input id="shop-customer-search" type="search" value="${esc(state.customerQuery)}" aria-label="Caută un client" placeholder="Nume, e-mail sau telefon" autocomplete="off" />
          <button type="button" id="shop-customer-search-clear" aria-label="Șterge căutarea">${editorIcon('close')}</button>
        </div>
        <div class="shop-customer-filters records-filters" role="group" aria-label="Acces la cont">
          ${filter('all', 'Toți', state.customers.length)}
          ${filter('active', 'Activi', active)}
          ${filter('inactive', 'Dezactivați', inactive)}
        </div>
      </section><div id="shop-customer-results"></div>`;
    const inbox = $('shop-privacy-inbox');
    inbox.replaceChildren();
    if (window.AUTH?.isAdmin?.()) window.mountPrivacyInbox(inbox, { esc, dateTime, reloadCustomers: loadCustomers });
    const search = $('shop-customer-search');
    search.addEventListener('input', () => { state.customerQuery = search.value; state.pages.customers = 1; renderCustomerResults(); });
    $('shop-customer-search-clear').addEventListener('click', () => { state.customerQuery = ''; state.pages.customers = 1; search.value = ''; search.focus(); renderCustomerResults(); });
    $('shop-customers-content').querySelectorAll('[data-customer-status]').forEach(button => button.addEventListener('click', () => {
      state.customerStatus = button.dataset.customerStatus || 'all';
      state.pages.customers = 1;
      renderCustomerResults();
    }));
    renderCustomerResults();
  }

  async function loadNewsletterSubscribers() {
    loading('shop-newsletter-content', 'Se încarcă abonații newsletter...');
    try {
      const subscribers = await window.SHOP_API.listNewsletterSubscribers();
      state.newsletterSubscribers = Array.isArray(subscribers) ? subscribers : [];
      renderNewsletterSubscribers();
    } catch (error) { failure('shop-newsletter-content', error); }
  }

  function newsletterConsentSourceLabel(source) {
    const value = String(source || '').toLowerCase();
    if (value.startsWith('website_newsletter')) return 'Formular pe site';
    if (value === 'checkout_historical') return 'Comandă din istoric';
    if (value === 'checkout') return 'Finalizare comandă';
    return 'Sursă neprecizată';
  }

  function subscriberStatus(person) {
    return person.status === 'subscribed'
      ? '<span class="client-status active">Abonat</span>'
      : '<span class="client-status">Dezabonat</span>';
  }

  function subscriberEmail(email) {
    if (!email) return 'Fără adresă de e-mail';
    const target = encodeURIComponent(email).replace(/%40/g, '@');
    return `<a class="subscriber-email" title="${esc(email)}" href="mailto:${esc(target)}">${esc(email)}</a>`;
  }

  function openSubscriber(person) {
    const dialog = document.createElement('dialog');
    dialog.className = 'subscriber-dialog';
    dialog.setAttribute('aria-labelledby', 'subscriber-title');
    const fact = (icon, label, value) => `<div class="subscriber-fact">
      <span>${editorIcon(icon)}</span><div><small>${label}</small><strong>${value}</strong></div>
    </div>`;
    dialog.innerHTML = `<div class="subscriber-sheet">
      <header>
        <span class="client-avatar">${esc(customerInitials(person.full_name || person.email))}</span>
        <div><small>Fișă abonat</small><h2 id="subscriber-title">${esc(person.full_name || person.email || 'Abonat')}</h2></div>
        <button type="button" class="subscriber-open" aria-label="Închide fișa" autofocus>${editorIcon('close')}</button>
      </header>
      <div class="subscriber-details">
        <div class="subscriber-state"><strong>Abonare la newsletter</strong>${subscriberStatus(person)}</div>
        <section>
          ${fact('mail', 'E-mail', subscriberEmail(person.email))}
          ${fact('call', 'Telefon', esc(person.phone || 'Necompletat'))}
        </section>
        <h3>Consimțământ și notificări</h3>
        <section>
          ${fact('globe', 'Sursa abonării', newsletterConsentSourceLabel(person.consent_source))}
          ${fact('shield', 'Data consimțământului', esc(dateTime(person.consent_at)))}
          ${!person.consent_at && person.created_at ? fact('pending', 'Înregistrare', esc(dateTime(person.created_at))) : ''}
          ${person.status === 'unsubscribed' ? fact('mailOff', 'Dezabonare', esc(dateTime(person.unsubscribed_at))) : ''}
          ${fact('sent', 'Ultima notificare trimisă', person.last_notified_at ? esc(dateTime(person.last_notified_at)) : 'Nicio notificare trimisă')}
        </section>
        ${person.last_error ? `<aside>${editorIcon('alert')}<div><strong>Eroare la ultima trimitere</strong><p>${esc(person.last_error)}</p></div></aside>` : ''}
      </div>
    </div>`;
    dialog.querySelector('button').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
      else openSubscriberEmail(event);
    });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    $('tab-shop-newsletter').append(dialog);
    dialog.showModal();
  }

  function openSubscriberEmail(event) {
    const link = event.target.closest('a.subscriber-email');
    if (!link) return;
    event.preventDefault();
    void shell.openExternal(link.href).catch(() => toast('Nu am putut deschide aplicația de e-mail.', 'error'));
  }

  function subscriberRow(person) {
    const name = person.full_name?.trim();
    const unsubscribed = person.status === 'unsubscribed';
    const activity = unsubscribed ? 'Dezabonare' : person.last_error ? 'Eroare la trimitere'
      : person.last_notified_at ? 'Notificare trimisă' : 'Fără notificări';
    const lastDate = unsubscribed ? person.unsubscribed_at : person.last_error ? null : person.last_notified_at;
    const source = newsletterConsentSourceLabel(person.consent_source);
    return `<tr data-subscriber-id="${esc(person.id)}">
      <td><div class="subscriber-person">
        <span class="client-avatar">${esc(customerInitials(name || person.email))}</span>
        <div>${name ? `<strong title="${esc(name)}">${esc(name)}</strong>` : ''}
          ${subscriberEmail(person.email)}
          ${person.phone ? `<small class="subscriber-inline-phone">${esc(person.phone)}</small>` : ''}
        </div></div></td>
      <td class="subscriber-phone">${esc(person.phone || '—')}</td>
      <td class="subscriber-consent"><span>${source}</span>
        <small>${person.consent_at ? esc(dateTime(person.consent_at)) : 'Dată neprecizată'}</small></td>
      <td class="subscriber-activity">
        <span class="${!unsubscribed && person.last_error ? 'failed' : ''}">${activity}</span>
        ${lastDate ? `<small>${esc(dateTime(lastDate))}</small>` : ''}
        ${person.last_error ? `<small class="failed" title="${esc(person.last_error)}">${unsubscribed ? 'Eroare la trimitere' : esc(person.last_error)}</small>` : ''}
      </td>
      <td class="subscriber-badge">${subscriberStatus(person)}</td>
      <td><button class="subscriber-open" type="button" aria-label="Deschide fișa pentru ${esc(name || person.email)}">${editorIcon('right')}</button></td>
    </tr>`;
  }

  function renderNewsletterResults() {
    const host = $('shop-newsletter-results');
    if (!host) return;
    const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const query = normalize(state.newsletterQuery);
    const phone = query.replace(/[+().\s-]/g, '');
    const matching = state.newsletterSubscribers.filter(item => !query || normalize(item.full_name).includes(query)
      || normalize(item.email).includes(query) || (!!phone && String(item.phone || '').replace(/\D/g, '').includes(phone)));
    const matches = (item, key) => key === 'all' || (key === 'error' ? Boolean(item.last_error) : item.status === key);
    const filtered = matching.filter(item => matches(item, state.newsletterStatus));
    const { items, page, pageCount, pageSize } = pageData(filtered, 'newsletter');
    $('shop-newsletter-result-count').textContent = filtered.length === 1 ? '1 persoană' : `${filtered.length} persoane`;
    $('shop-newsletter-search-clear').hidden = !state.newsletterQuery;
    $('shop-newsletter-content').querySelectorAll('[data-newsletter-status]').forEach(button => {
      const key = button.dataset.newsletterStatus;
      button.setAttribute('aria-pressed', String(key === state.newsletterStatus));
      button.querySelector('b').textContent = matching.filter(item => matches(item, key)).length;
    });
    if (!items.length) {
      const hasData = state.newsletterSubscribers.length > 0;
      host.innerHTML = `<section class="records-empty">${editorIcon(hasData ? 'search' : 'mail')}
        <strong>${hasData ? 'Nu am găsit abonați' : 'Nu există încă abonați'}</strong>
        <p>${hasData ? 'Încearcă alt nume, e-mail sau telefon ori schimbă filtrul.' : 'Abonările de pe site și din comenzi vor apărea aici.'}</p>
        ${hasData ? '<button type="button">Resetează filtrele</button>' : ''}
      </section>`;
      host.querySelector('button')?.addEventListener('click', () => {
        state.newsletterStatus = 'all';
        $('shop-newsletter-search-clear').click();
      });
      return;
    }
    host.innerHTML = `<div class="shop-commerce-table-wrap"><table class="shop-commerce-table subscribers" aria-label="Lista abonaților">
      <thead><tr><th>Persoană</th><th class="subscriber-phone">Telefon</th><th class="subscriber-consent">Abonare</th>
        <th class="subscriber-activity">Ultima activitate</th><th class="subscriber-badge">Stare</th><th aria-label="Fișă"></th>
      </tr></thead><tbody>${items.map(subscriberRow).join('')}</tbody></table></div>
      ${pagination('newsletter', filtered.length, page, pageCount, pageSize)}`;
    host.querySelector('tbody').addEventListener('click', event => {
      if (event.target.closest('a')) return openSubscriberEmail(event);
      const row = event.target.closest('[data-subscriber-id]');
      if (!row || (!event.target.closest('button') && window.getSelection()?.toString())) return;
      const person = items.find(item => String(item.id) === row.dataset.subscriberId);
      if (person) openSubscriber(person);
    });
    bindPagination('shop-newsletter-results', 'newsletter', renderNewsletterResults);
  }

  function renderNewsletterSubscribers() {
    const list = state.newsletterSubscribers;
    const subscribed = list.filter(item => item.status === 'subscribed').length;
    const metric = (label, count, icon, tone) => `<article data-tone="${tone}">
      <span>${editorIcon(icon)}</span><div><small>${label}</small><strong>${count}</strong></div>
    </article>`;
    const filter = (key, label) => `<button type="button" data-newsletter-status="${key}">${label}<b></b></button>`;
    const root = $('shop-newsletter-content');
    root.innerHTML = `<section class="records-metrics" aria-label="Rezumat abonați">
        ${metric('Abonați activi', subscribed, 'mail', 'people')}
        ${metric('Dezabonați', list.length - subscribed, 'mailOff', 'inactive')}
        ${metric('Notificați', list.filter(item => item.last_notified_at).length, 'sent', 'active')}
        ${metric('Erori la trimitere', list.filter(item => item.last_error).length, 'alert', 'error')}
      </section>
      <section class="records-tools">
        <span class="records-count" id="shop-newsletter-result-count" aria-live="polite"></span>
        <div class="records-search">${editorIcon('search')}
          <input id="shop-newsletter-search" type="search" value="${esc(state.newsletterQuery)}" aria-label="Caută abonați" placeholder="Nume, e-mail sau telefon" autocomplete="off">
          <button type="button" id="shop-newsletter-search-clear" aria-label="Șterge căutarea">${editorIcon('close')}</button>
        </div>
        <div class="records-filters" role="group" aria-label="Filtrează abonații">
          ${filter('all', 'Toți')}${filter('subscribed', 'Abonați')}${filter('unsubscribed', 'Dezabonați')}${filter('error', 'Erori')}
        </div>
      </section><div id="shop-newsletter-results"></div>`;
    const search = $('shop-newsletter-search');
    const update = () => {
      state.newsletterQuery = search.value;
      state.pages.newsletter = 1;
      renderNewsletterResults();
    };
    search.addEventListener('input', update);
    $('shop-newsletter-search-clear').addEventListener('click', () => { search.value = ''; search.focus(); update(); });
    root.querySelectorAll('[data-newsletter-status]').forEach(button => button.addEventListener('click', () => {
      state.newsletterStatus = button.dataset.newsletterStatus;
      update();
    }));
    renderNewsletterResults();
  }

  let customerRequest = 0;
  async function openCustomer(id) {
    const request = ++customerRequest;
    state.customerDetail = null;
    $('shop-customer-title').textContent = 'Se încarcă…';
    $('client-initials').innerHTML = editorIcon('people');
    $('client-access').hidden = true;
    const statusButton = $('shop-customer-status');
    statusButton.hidden = true;
    $('shop-customer-details').innerHTML = '<div class="shop-commerce-loading">Se pregătește fișa clientului…</div>';
    openModal('shop-customer-modal');
    try {
      const customer = await window.SHOP_API.getCustomer(id);
      if (request !== customerRequest) return;
      state.customerDetail = customer;
      state.pages.customerOrders = 1;
      $('shop-customer-title').textContent = customer.full_name || customer.email || 'Client fără nume';
      $('client-initials').textContent = customerInitials(customer.full_name || customer.email);
      const access = $('client-access');
      access.hidden = false;
      access.classList.toggle('active', customer.is_active);
      access.textContent = customer.is_active ? 'Cont activ' : 'Cont dezactivat';
      statusButton.hidden = false;
      statusButton.disabled = false;
      statusButton.querySelector('span').textContent = customer.is_active ? 'Dezactivează contul' : 'Reactivează contul';
      statusButton.classList.toggle('activate', !customer.is_active);
      renderCustomerDetail();
      $('shop-customer-details').scrollTop = 0;
    } catch (error) {
      if (request !== customerRequest) return;
      $('shop-customer-title').textContent = 'Fișă indisponibilă';
      $('shop-customer-details').innerHTML = `<div class="shop-commerce-error">${esc(error.message)}</div>`;
    }
  }

  function renderCustomerDetail() {
    const customer = state.customerDetail;
    if (!customer) return;
    const allOrders = Array.isArray(customer.orders) ? customer.orders : [];
    const { items, page, pageCount } = pageData(allOrders, 'customerOrders', [state.pageSizes.customerOrders]);
    const orderIcon = editorIcon('bag');
    const orders = items.map(order => `<button type="button" class="shop-customer-order" data-customer-order="${esc(order.id)}">
      <span class="client-order-icon">${orderIcon}</span>
      <span class="client-order-id"><strong>${esc(order.order_number)}</strong><small>${esc(dateTime(order.created_at))}</small></span>
      <em class="commerce-pill" style="--pill:${statusColors[order.status] || '#6b7f91'}">${esc(statusLabels[order.status] || order.status)}</em>
      <b>${money(order.total)}</b>${editorIcon('right')}
    </button>`).join('');
    const pager = pageCount > 1 ? `<nav class="client-order-pager" aria-label="Paginile comenzilor clientului">
      <button type="button" aria-label="Pagina anterioară" data-customer-orders-page="${page - 1}" ${page === 1 ? 'disabled' : ''}>${editorIcon('left')}</button>
      <span aria-live="polite">${page} din ${pageCount}</span>
      <button type="button" aria-label="Pagina următoare" data-customer-orders-page="${page + 1}" ${page === pageCount ? 'disabled' : ''}>${editorIcon('right')}</button>
    </nav>` : '';
    const mailIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m5 8 7 5 7-5"/></svg>';
    const phoneIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4 5.5 5.5c-.8.8.4 4.2 3.5 7.3s6.5 4.3 7.3 3.5L18 14l3 1.5c.5.3.7.9.5 1.4-.7 1.8-2.1 3.2-4 3.1-3.3-.2-7.3-2.6-10.5-5.8S1.4 7 1.2 3.7c-.1-1.9 1.3-3.3 3.1-4 .5-.2 1.1 0 1.4.5L8 4Z"/></svg>';
    const calendarIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18"/></svg>';
    const loginIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h5v16h-5M10 8l4 4-4 4m4-4H3"/></svg>';
    const contact = (label, value, icon, tone) => `<article data-tone="${tone}"><span>${icon}</span><div><small>${label}</small><strong title="${esc(value)}">${esc(value)}</strong></div></article>`;
    const activityValue = customer.last_login_at ? dateTime(customer.last_login_at) : 'Fără autentificare recentă';
    const ordersEmpty = `<section class="shop-customer-orders-empty">${orderIcon}<strong>Nicio comandă încă</strong></section>`;
    $('shop-customer-details').innerHTML = `<section class="shop-customer-contact-grid" aria-label="Datele contului">
        ${contact('E-mail', customer.email, mailIcon, 'mail')}
        ${contact('Telefon', customer.phone || 'Necompletat', phoneIcon, 'phone')}
        ${contact('Client din', dateTime(customer.created_at), calendarIcon, 'calendar')}
        ${contact('Ultima autentificare', activityValue, loginIcon, 'login')}
      </section>
      <section class="client-summary">
        ${detailMetric('Comenzi', Number(customer.orders_count || 0))}
        ${detailMetric('Valoare totală', money(customer.orders_total), true)}
        ${detailMetric('Ultima comandă', dateTime(customer.last_order_at || allOrders[0]?.created_at))}
      </section>
      <div class="client-history"><h3>Istoric comenzi</h3>${pager}</div>
      <div class="client-order-list">${orders || ordersEmpty}</div>`;
    $('shop-customer-details').querySelectorAll('[data-customer-order]').forEach(button => button.addEventListener('click', () => void navigateToCustomerOrder(button.dataset.customerOrder)));
    $('shop-customer-details').querySelectorAll('[data-customer-orders-page]').forEach(button => button.addEventListener('click', () => {
      const page = Number(button.dataset.customerOrdersPage || 1);
      if (button.disabled || page === state.pages.customerOrders) return;
      state.pages.customerOrders = page;
      renderCustomerDetail();
    }));
  }

  async function navigateToCustomerOrder(id) {
    if (!id) return;
    closeModal('shop-customer-modal');
    state.orderStatusFilter = 'all';
    state.orderQuery = '';
    state.pages.orders = 1;
    window.switchTab?.('shop-orders');
    await loadOrders();
    await openOrder(id);
  }

  function requestCustomerStatusChange() {
    const customer = state.customerDetail;
    if (!customer) return;
    if (!customer.is_active) return void toggleCustomerStatus();
    const name = customer.full_name || customer.email || 'acest client';
    $('shop-customer-confirm-message').innerHTML = `<strong>${esc(name)}</strong> va fi deconectat imediat. Istoricul comenzilor și toate datele comerciale rămân păstrate.`;
    openModal('shop-customer-status-dialog');
  }

  async function toggleCustomerStatus() {
    const customer = state.customerDetail;
    if (!customer) return;
    const next = !customer.is_active;
    const request = customerRequest;
    const button = next ? $('shop-customer-status') : $('shop-customer-status-confirm');
    const buttonLabel = button.querySelector('span');
    const originalLabel = buttonLabel?.textContent || '';
    button.disabled = true;
    if (buttonLabel) buttonLabel.textContent = next ? 'Se reactivează…' : 'Se dezactivează…';
    try {
      await window.SHOP_API.updateCustomerStatus(customer.id, next);
      toast(next ? 'Contul clientului a fost reactivat.' : 'Contul clientului a fost dezactivat.');
      if (request === customerRequest) closeModal('shop-customer-status-dialog');
      await loadCustomers();
      if (request === customerRequest) await openCustomer(customer.id);
    } catch (error) { toast(error.message, 'error'); }
    finally {
      if (!next || request === customerRequest) {
        button.disabled = false;
        if (buttonLabel) buttonLabel.textContent = originalLabel;
      }
    }
  }

  let stopCampaignClock;
  async function loadPromotions() {
    loading('shop-discounts-content', 'Se încarcă reducerile…');
    try {
      const promotions = await window.SHOP_API.listPromotions();
      state.promotions = Array.isArray(promotions) ? promotions : [];
      renderPromotions();
    } catch (error) { failure('shop-discounts-content', error); }
  }

  const offers = window.cubisDiscounts;
  const promotionValue = item => item.discount_type === 'percent'
    ? Number(item.discount_value).toLocaleString('ro-RO') + '%' : money(item.discount_value);
  const campaignStatus = key => `<span class="campaign-status ${key}">${offers.labels[key]}</span>`;
  function campaignPeriod(item, full = false) {
    const display = value => full ? dateTime(value) : dateTime(value).split(',')[0];
    if (item.valid_from && item.valid_until) return `${display(item.valid_from)} – ${display(item.valid_until)}`;
    if (item.valid_until) return 'Până la ' + display(item.valid_until);
    if (item.valid_from) return 'Din ' + display(item.valid_from);
    return 'Fără termen';
  }

  function campaignRow({ item, key }) {
    const id = esc(item.id);
    const action = (name, icon, label) => `<button type="button" data-promotion-${name}="${id}" title="${label}" aria-label="${label} · ${esc(item.code)}">${editorIcon(icon)}</button>`;
    const period = esc(campaignPeriod(item));
    return `<tr data-promotion-open="${id}">
      <td><div class="campaign-title"><span>${editorIcon(item.discount_type === 'percent' ? 'percent' : 'money')}</span>
        <div><strong title="${esc(item.title)}">${esc(item.title)}</strong><small>${esc(item.code)} · ${item.auto_apply ? 'Automată' : 'Cod manual'}</small></div>
      </div></td>
      <td><b>${promotionValue(item)}</b><small>${offers.scope(item)}</small></td>
      <td><strong>${offers.audience(item)}</strong><small title="${esc(campaignPeriod(item, true))}">${period}</small></td>
      <td><strong>${Number(item.application_count || 0)} ${Number(item.application_count) === 1 ? 'aplicare' : 'aplicări'}</strong><small>${money(item.total_discount_given || 0)}</small></td>
      <td>${campaignStatus(key)}</td>
      <td><div class="campaign-actions">${action('edit','edit','Editează')}${action('delete','trash','Șterge')}${action('stats','right','Vezi rezultatele')}</div></td>
    </tr>`;
  }

  function renderCampaignResults() {
    const root = $('shop-discounts-content');
    const host = $('campaign-results');
    if (!host) return;
    const { rows, counts, totals } = offers.list(state.promotions, state.promotionQuery, state.promotionFilter);
    const { items, page, pageCount, pageSize } = pageData(rows, 'discounts');
    root.querySelectorAll('[data-campaign-total]').forEach(node => {
      const field = node.dataset.campaignTotal;
      node.textContent = field === 'discount' ? money(totals.discount) : totals[field];
    });
    $('campaign-count').textContent = rows.length === 1 ? '1 campanie' : `${rows.length} campanii`;
    $('campaign-clear').hidden = !state.promotionQuery;
    root.querySelectorAll('[data-campaign-filter]').forEach(button => {
      const key = button.dataset.campaignFilter;
      button.setAttribute('aria-pressed', String(state.promotionFilter === key));
      button.querySelector('b').textContent = counts[key];
    });
    if (!items.length) {
      const any = state.promotions.length > 0;
      host.innerHTML = `<section class="records-empty">${editorIcon(any ? 'search' : 'tag')}
        <strong>${any ? 'Nu am găsit reduceri' : 'Nu există încă reduceri'}</strong>
        <p>${any ? 'Încearcă alt cod sau schimbă filtrul.' : 'Adaugă o campanie pentru toată comanda sau doar pentru anumite produse.'}</p>
        <button type="button">${any ? 'Resetează filtrele' : 'Adaugă prima reducere'}</button></section>`;
      host.querySelector('button').onclick = () => {
        if (!any) return openPromotion();
        state.promotionFilter = 'all';
        $('campaign-clear').click();
      };
      return;
    }
    host.innerHTML = `<div class="shop-commerce-table-wrap"><table class="shop-commerce-table campaigns" aria-label="Lista reducerilor">
      <thead><tr><th>Campanie</th><th>Reducere</th><th>Public și perioadă</th><th>Rezultate</th><th>Stare</th><th>Acțiuni</th></tr></thead>
      <tbody>${items.map(campaignRow).join('')}</tbody></table></div>
      ${pagination('discounts', rows.length, page, pageCount, pageSize)}`;
    host.querySelector('tbody').onclick = event => {
      const row = event.target.closest('[data-promotion-open]');
      if (!row) return;
      const id = row.dataset.promotionOpen;
      if (event.target.closest('[data-promotion-edit]')) return openPromotion(id);
      if (event.target.closest('[data-promotion-delete]')) return deletePromotion(id);
      if (event.target.closest('button') || !window.getSelection()?.toString()) void openPromotionStats(id);
    };
    bindPagination('campaign-results', 'discounts', renderCampaignResults);
  }

  function renderPromotions() {
    stopCampaignClock?.();
    stopCampaignClock = offers.watchStatus(state.promotions, renderCampaignResults);
    const metric = (label, key, icon, tone) => `<article data-tone="${tone}">
      <span>${editorIcon(icon)}</span><div><small>${label}</small><strong data-campaign-total="${key}"></strong></div>
    </article>`;
    const root = $('shop-discounts-content');
    root.innerHTML = `<section class="records-metrics" aria-label="Rezumat reduceri">
        ${metric('Campanii active','active','tag','active')}
        ${metric('În bara site-ului','banners','globe','people')}
        ${metric('Aplicări','applications','bag','orders')}
        ${metric('Total reduceri','discount','money','value')}
      </section>
      <section class="records-tools">
        <span class="records-count" id="campaign-count" aria-live="polite"></span>
        <div class="records-search">${editorIcon('search')}
          <input type="search" id="campaign-search" aria-label="Caută reduceri" placeholder="Titlu, cod sau descriere" value="${esc(state.promotionQuery)}" autocomplete="off">
          <button type="button" id="campaign-clear" aria-label="Șterge căutarea">${editorIcon('close')}</button>
        </div>
        <div class="records-filters" role="group" aria-label="Stare campanie">
          ${Object.entries(offers.filters).map(([key,label]) => `<button type="button" data-campaign-filter="${key}">${label}<b></b></button>`).join('')}
        </div>
      </section><div id="campaign-results"></div>`;
    const input = $('campaign-search');
    input.oninput = () => {
      state.promotionQuery = input.value;
      state.pages.discounts = 1;
      renderCampaignResults();
    };
    $('campaign-clear').onclick = () => { input.value = ''; input.focus(); input.oninput(); };
    root.querySelectorAll('[data-campaign-filter]').forEach(button => {
      button.onclick = () => { state.promotionFilter = button.dataset.campaignFilter; state.pages.discounts = 1; renderCampaignResults(); };
    });
    renderCampaignResults();
  }

  function campaignReport(item, detail, failure) {
    const summary = detail?.summary;
    const metric = (icon, label, value, tone) => `<div data-tone="${tone}">
      <small>${editorIcon(icon)}${label}</small>
      ${summary ? `<strong>${esc(value)}</strong>` : failure ? '<strong>—</strong>' : '<i class="report-placeholder" aria-hidden="true"></i>'}</div>`;
    const fact = (icon, label, value) => `<div>${editorIcon(icon)}<span><small>${label}</small><strong>${esc(value)}</strong></span></div>`;
    const entries = detail?.applications || [];
    const orders = entries.map(order => `<button type="button" data-promotion-order="${esc(order.id)}">
      <span class="report-order-icon">${editorIcon('receipt')}</span>
      <span><strong>${esc(order.order_number)}</strong><small>${esc(order.customer_display_name || orderCustomerDisplayName(order) || order.customer_email || 'Client')} · ${esc(dateTime(order.created_at))}</small></span>
      <span><b${order.is_counted ? '' : ' class="excluded"'}>${order.is_counted ? '−' : ''}${money(order.discount_total)}</b><small>${order.is_counted ? 'Total ' + money(order.total) : 'Exclusă din total'}</small></span>${editorIcon('right')}</button>`).join('');
    const placeholder = failure ? `<div class="report-message error" role="alert">${editorIcon('alert')}<p>${esc(failure)}</p>
      <button type="button" data-retry-stats>Încearcă din nou</button></div>`
      : !summary ? `<div class="report-message" role="status"><i class="report-spinner"></i>Se încarcă rezultatele…</div>`
      : `<div class="report-message">${editorIcon('bag')}<span><strong>Nicio comandă încă</strong>
        <small>Comenzile cu această reducere vor apărea aici.</small></span></div>`;
    return `<div class="report-offer">
      <div class="report-benefit"><strong>${promotionValue(item)}</strong>${item.min_order_value ? `<small>de la ${money(item.min_order_value)}</small>` : ''}</div>
      <div class="report-copy"><div><strong>${esc(item.code)}</strong><small>${item.auto_apply ? 'Aplicare automată' : 'Cod manual'}</small></div>
        ${item.description ? `<p>${esc(item.description)}</p>` : ''}</div>
      ${campaignStatus(offers.status(item))}
    </div>
    <div class="campaign-metrics" aria-label="Indicatori">
      ${metric('bag', 'Aplicări valide', summary?.application_count, 'blue')}
      ${metric('tag', 'Total reduceri', summary && money(summary.total_discount_given), 'green')}
      ${metric('percent', 'Reducere medie', summary && money(summary.average_discount), 'violet')}
      ${metric('money', 'Valoare comenzi', summary && money(summary.orders_total), 'teal')}
    </div>
    <div class="campaign-facts">
      ${fact('people', 'Public', offers.audience(item))}${fact('box', 'Se aplică la', offers.scope(item))}
      ${fact('calendar', 'Perioadă', campaignPeriod(item, true))}${fact('shield', 'Utilizare', offers.usage[item.usage_mode] || 'Fără limită')}
    </div>
    <div class="report-history"><h3>Aplicări recente</h3>
      <div class="campaign-orders${Number(item.application_count) >= 3 ? ' has-orders' : ''}">${orders || placeholder}</div>
    </div>`;
  }

  let reportRequest = 0;
  async function openPromotionStats(id) {
    const item = state.promotions.find(entry => entry.id === id);
    if (!item) return;
    const request = ++reportRequest;
    const modal = $('shop-promotion-stats-modal');
    const content = $('shop-promotion-stats-content');
    const title = $('shop-promotion-stats-title');
    title.textContent = item.title;
    $('shop-promotion-stats-edit').onclick = () => { modal.close(); openPromotion(id); };
    content.setAttribute('aria-busy', 'true');
    // Show the campaign immediately. Only the aggregate amounts and orders depend on the detail request.
    content.innerHTML = campaignReport(item);
    content.scrollTop = 0;
    if (!modal.open) modal.showModal();
    title.focus({ preventScroll: true });
    try {
      const detail = await window.SHOP_API.getPromotionStats(id);
      if (!modal.open || request !== reportRequest) return;
      title.textContent = detail.promotion.title;
      content.innerHTML = campaignReport(detail.promotion, detail);
      content.querySelectorAll('[data-promotion-order]').forEach(button => {
        button.onclick = () => { modal.close(); void openOrder(button.dataset.promotionOrder); };
      });
    } catch (error) {
      if (!modal.open || request !== reportRequest) return;
      content.innerHTML = campaignReport(item, null, error.message || 'Rezultatele nu au putut fi încărcate.');
      content.querySelector('[data-retry-stats]').onclick = () => openPromotionStats(id);
    } finally {
      if (request === reportRequest) content.removeAttribute('aria-busy');
    }
  }

  function promotionDateInput(value) { return value ? String(value).replace(' ', 'T').slice(0, 16) : ''; }
  // Keep the search results and selection separate from the product and customer pages.
  function campaignPicker(kind) {
    const field = name => $('shop-promotion-' + kind + '-' + name);
    const products = kind === 'product';
    const name = item => products ? item.name : item.full_name || item.email;
    const icon = item => products && item.images?.[0]?.url
      ? `<img src="${esc(item.images[0].url)}" alt="">`
      : `<i>${products ? editorIcon('box') : esc(customerInitials(name(item)))}</i>`;
    const known = new Map();
    const selected = new Set();
    let matches = [], all = null, loading = false, problem = '', request = 0, timer;
    function render() {
      const query = field('search').value.trim();
      const every = all?.length && all.every(id => selected.has(id));
      field('count').textContent = '· ' + selected.size;
      field('all').disabled = loading;
      field('all').textContent = every ? 'Deselectează tot' : products ? 'Toate produsele' : 'Toți clienții';
      field('results-all').hidden = !query || !matches.length || loading;
      const chips = field('selected');
      chips.hidden = !selected.size;
      chips.innerHTML = [...selected].map(id => {
        const item = known.get(id);
        const title = item ? name(item) : (loading ? 'Se încarcă…' : (products ? 'Produs' : 'Client') + ' ' + id.slice(0, 8));
        return `<button type="button" data-remove="${esc(id)}" aria-label="Elimină ${esc(title)}">${item ? icon(item) : ''}<span>${esc(title)}</span>${editorIcon('close')}</button>`;
      }).join('');
      const results = field('results');
      results.hidden = !loading && !problem && !query;
      if (loading || problem || !matches.length) {
        results.textContent = loading ? 'Se încarcă…' : problem || 'Nu am găsit rezultate.';
        return;
      }
      results.innerHTML = matches.map(item => {
        const stock = item.stock_mode === 'unlimited' ? 'Nelimitat' : item.stock_quantity > 0 ? item.stock_quantity + ' în stoc' : 'Stoc epuizat';
        const info = products ? (item.sku || item.supplier_product_code || 'Fără cod') + ' · ' + stock
          : item.email + ' · ' + (item.is_active ? 'Cont activ' : 'Cont dezactivat');
        return `<button type="button" data-choose="${esc(item.id)}" aria-pressed="${selected.has(item.id)}">
          ${icon(item)}<span><strong>${esc(name(item))}</strong><small>${esc(info)}</small></span>${editorIcon('check')}</button>`;
      }).join('');
    }
    function search() {
      const version = ++request;
      const query = field('search').value.trim();
      clearTimeout(timer);
      matches = [];
      problem = '';
      const missing = [...selected].filter(id => !known.has(id));
      loading = products ? !!(query || missing.length) : !all;
      if (!loading && products) return render();
      if (loading) render();
      timer = setTimeout(async () => {
        try {
          if (products) {
            for (let i = 0; i < missing.length; i += 250) {
              const rows = await window.SHOP_API.listProductOptions({ ids: missing.slice(i, i + 250), limit: 250 });
              if (version !== request) return;
              rows.forEach(item => known.set(item.id, item));
            }
            if (query) {
              const rows = await window.SHOP_API.listProductOptions({ q: query, limit: 40 });
              if (version !== request) return;
              rows.forEach(item => known.set(item.id, item));
              matches = rows;
            }
          } else {
            if (!all) {
              const rows = await window.SHOP_API.listCustomers();
              if (version !== request) return;
              rows.forEach(item => known.set(item.id, item));
              all = rows.map(item => item.id);
            }
            matches = query ? [...known.values()].filter(item =>
              offers.normalize([item.full_name, item.email, item.phone].join(' ')).includes(offers.normalize(query))) : [];
          }
        } catch (error) {
          if (version === request) problem = error.message || 'Căutarea nu a reușit.';
        } finally {
          if (version === request) { loading = false; render(); }
        }
      }, query ? 180 : 0);
    }
    field('search').oninput = search;
    field('search').onkeydown = event => { if (event.key === 'Enter') event.preventDefault(); };
    field('selected').onclick = event => {
      const button = event.target.closest('[data-remove]');
      if (button) { selected.delete(button.dataset.remove); render(); }
    };
    field('results').onclick = event => {
      const id = event.target.closest('[data-choose]')?.dataset.choose;
      if (id) { if (selected.has(id)) selected.delete(id); else selected.add(id); render(); }
    };
    field('results-all').onclick = () => { matches.forEach(item => selected.add(item.id)); render(); };
    field('all').onclick = async () => {
      if (!all && products) {
        const version = ++request;
        loading = true;
        render();
        try {
          const ids = await window.SHOP_API.listProductOptionIds();
          if (request !== version) return;
          all = ids;
        } catch (error) {
          if (version === request) { loading = false; problem = error.message; render(); }
          return;
        }
      }
      if (!all) return search();
      const clear = all.every(id => selected.has(id));
      selected.clear();
      if (!clear) all.forEach(id => selected.add(id));
      search();
    };
    return {
      selected,
      reset(ids) {
        ++request;
        clearTimeout(timer);
        known.clear();
        selected.clear();
        ids.forEach(id => selected.add(id));
        field('search').value = '';
        all = null;
      },
      show(visible) {
        field('wrap').hidden = !visible;
        if (visible) search();
      },
    };
  }

  let campaignProducts, campaignCustomers;
  function showCampaignStep(step) {
    const form = $('shop-promotion-form');
    form.dataset.step = step;
    form.querySelectorAll('[data-campaign-step]').forEach(button => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.campaignStep) === step));
    });
    form.querySelectorAll('[data-campaign-panel]').forEach(section => { section.hidden = Number(section.dataset.campaignPanel) !== step; });
    form.querySelector('.campaign-body').scrollTop = 0;
    $('campaign-error').hidden = true;
    $('campaign-back').hidden = step === 0;
    $('campaign-next').hidden = step === 2;
    $('campaign-next').classList.toggle('primary', !state.editingPromotion);
    $('shop-promotion-save').hidden = !state.editingPromotion && step !== 2;
  }

  function updateCampaignSummary() {
    const type = $('shop-promotion-type').value;
    const amount = Number($('shop-promotion-value').value);
    const minimum = Number($('shop-promotion-minimum').value);
    $('shop-promotion-value').max = type === 'percent' ? '100' : '';
    $('shop-promotion-value').parentElement.querySelector('span').innerHTML = editorIcon(type === 'percent' ? 'percent' : 'money') + (type === 'percent' ? 'Valoare (%) *' : 'Valoare (lei) *');
    $('campaign-summary').textContent = amount > 0
      ? promotionValue({ discount_type: type, discount_value: amount }) + ' reducere' + (minimum > 0 ? ' de la ' + money(minimum) : ' fără prag minim')
      : 'Introdu valoarea reducerii.';
    $('shop-promotion-banner').parentElement.hidden = !$('shop-promotion-show-banner').checked;
  }

  function bindCampaignEditor() {
    const form = $('shop-promotion-form');
    campaignProducts = campaignPicker('product');
    campaignCustomers = campaignPicker('customer');
    $('shop-promotion-scope').onchange = event => campaignProducts.show(event.target.value === 'product');
    $('shop-promotion-audience').onchange = event => campaignCustomers.show(event.target.value === 'selected');
    form.querySelectorAll('[data-campaign-step]').forEach(button => {
      button.onclick = () => showCampaignStep(Number(button.dataset.campaignStep));
    });
    $('campaign-next').onclick = () => showCampaignStep(Number(form.dataset.step) + 1);
    $('campaign-back').onclick = () => showCampaignStep(Number(form.dataset.step) - 1);
    form.oninput = () => { $('campaign-error').hidden = true; updateCampaignSummary(); };
    $('shop-promotion-code').oninput = event => { event.target.value = event.target.value.toUpperCase(); };
    document.querySelectorAll('.campaign-dialog').forEach(dialog => {
      dialog.oncancel = event => { if (dialog.hasAttribute('aria-busy')) event.preventDefault(); };
      dialog.onclick = event => {
        if (dialog.hasAttribute('aria-busy')) return;
        if (event.target.closest('[data-promo-close]') || (event.target === dialog && dialog.id !== 'shop-promotion-modal')) dialog.close();
      };
    });
  }

  function openPromotion(id = '') {
    const item = state.promotions.find(entry => entry.id === id) || null;
    state.editingPromotion = item;
    $('shop-promotion-title').textContent = item ? 'Editează reducerea' : 'Reducere nouă';
    $('shop-promotion-code').value = item?.code || '';
    $('shop-promotion-name').value = item?.title || '';
    $('shop-promotion-description').value = item?.description || '';
    $('shop-promotion-type').value = item?.discount_type || 'percent';
    $('shop-promotion-value').value = item?.discount_value ?? 10;
    $('shop-promotion-minimum').value = item?.min_order_value ?? '';
    $('shop-promotion-audience').value = item?.audience || 'all';
    $('shop-promotion-scope').value = item?.scope || 'global';
    $('shop-promotion-usage').value = item?.usage_mode || 'unlimited';
    campaignProducts.reset(item?.product_ids?.length ? item.product_ids : item?.product_id ? [item.product_id] : []);
    campaignCustomers.reset(item?.customer_ids || []);
    $('shop-promotion-from').value = promotionDateInput(item?.valid_from);
    $('shop-promotion-until').value = promotionDateInput(item?.valid_until);
    $('shop-promotion-banner').value = item?.banner_text || '';
    $('shop-promotion-active').checked = item?.is_active ?? true;
    $('shop-promotion-auto').checked = item?.auto_apply ?? true;
    $('shop-promotion-show-banner').checked = item?.show_banner ?? true;
    campaignProducts.show(item?.scope === 'product');
    campaignCustomers.show(item?.audience === 'selected');
    showCampaignStep(0);
    updateCampaignSummary();
    $('shop-promotion-modal').showModal();
    $('shop-promotion-name').focus();
  }

  async function savePromotion(event) {
    event.preventDefault();
    const modal = $('shop-promotion-modal');
    const form = $('shop-promotion-form');
    if (modal.hasAttribute('aria-busy')) return;
    if (!state.editingPromotion && Number(form.dataset.step) < 2) return $('campaign-next').click();
    const field = name => $('shop-promotion-' + name);
    const value = name => field(name).value.trim();
    const scope = value('scope');
    const audience = value('audience');
    const productIds = scope === 'product' ? [...campaignProducts.selected] : [];
    const payload = {
      title: value('name'), code: value('code').toUpperCase(), description: value('description'),
      discount_type: value('type'), discount_value: field('value').valueAsNumber,
      min_order_value: value('minimum') ? field('minimum').valueAsNumber : null,
      audience, customer_ids: audience === 'selected' ? [...campaignCustomers.selected] : [],
      scope, product_ids: productIds, product_id: productIds[0] || null, usage_mode: value('usage'),
      auto_apply: field('auto').checked, show_banner: field('show-banner').checked,
      banner_text: value('banner') || value('name'), is_active: field('active').checked,
      valid_from: value('from') || null, valid_until: value('until') || null,
    };
    const error = $('campaign-error');
    const issue = offers.validate(payload);
    if (issue) {
      showCampaignStep(issue.step);
      error.textContent = issue.message;
      error.hidden = false;
      return;
    }
    const invalid = form.querySelector(':invalid');
    if (invalid) {
      showCampaignStep(Number(invalid.closest('[data-campaign-panel]').dataset.campaignPanel));
      invalid.reportValidity();
      return;
    }
    modal.setAttribute('aria-busy','true');
    form.inert = true;
    try {
      if (state.editingPromotion) await window.SHOP_API.updatePromotion(state.editingPromotion.id, payload);
      else {
        await window.SHOP_API.createPromotion(payload);
        state.promotionQuery = '';
        state.promotionFilter = 'all';
        state.pages.discounts = 1;
      }
      modal.close();
      toast('Reducerea a fost salvată.');
      await loadPromotions();
    } catch (reason) {
      error.textContent = reason.message || 'Reducerea nu a putut fi salvată.';
      error.hidden = false;
    } finally { modal.removeAttribute('aria-busy'); form.inert = false; }
  }

  function deletePromotion(id) {
    const item = state.promotions.find(entry => entry.id === id);
    if (!item) return;
    const modal = $('campaign-delete');
    const button = $('campaign-delete-confirm');
    const error = modal.querySelector('.campaign-error');
    error.hidden = true;
    $('campaign-delete-name').textContent = item.title + ' · ' + item.code;
    modal.showModal();
    button.onclick = async () => {
      button.disabled = true;
      modal.setAttribute('aria-busy','true');
      try {
        await window.SHOP_API.deletePromotion(id);
        modal.close();
        toast('Reducerea a fost ștearsă.');
        await loadPromotions();
      } catch (reason) {
        error.textContent = reason.message || 'Reducerea nu a putut fi ștearsă.';
        error.hidden = false;
      } finally { button.disabled = false; modal.removeAttribute('aria-busy'); }
    };
  }

  const invoiceThemeFallback = {
    cubis: { label: 'Albastru Cubis', accent: '#0066e6', accent_dark: '#064eb5', soft: '#eaf4ff' },
    orange: { label: 'Portocaliu', accent: '#ff8a00', accent_dark: '#d96500', soft: '#fff3e2' },
    green: { label: 'Verde', accent: '#19a86b', accent_dark: '#08794a', soft: '#e9f8f1' },
    red: { label: 'Roșu', accent: '#ef4056', accent_dark: '#b91f36', soft: '#fff0f2' },
    purple: { label: 'Mov', accent: '#7157d9', accent_dark: '#4c35ad', soft: '#f0edff' },
  };
  const invoiceThemeOrder = ['cubis', 'orange', 'green', 'red', 'purple'];
  const invoiceThemeColor = (value, fallback) => /^#[0-9a-f]{6}$/i.test(String(value || '')) ? String(value) : fallback;
  function invoiceThemePalette(theme) {
    const fallback = invoiceThemeFallback[theme] || invoiceThemeFallback.cubis;
    const source = state.invoiceThemeSettings?.themes?.[theme] || fallback;
    return {
      label: String(source.label || fallback.label),
      accent: invoiceThemeColor(source.accent, fallback.accent),
      accentDark: invoiceThemeColor(source.accent_dark, fallback.accent_dark),
      soft: invoiceThemeColor(source.soft, fallback.soft),
    };
  }
  function invoiceThemePreview(palette) {
    const previewNumber = `${String(state.invoiceSettingsDraft.invoice_series || 'CS').trim().toUpperCase() || 'CS'} ${String(Math.max(1, Math.trunc(Number(state.invoiceSettingsDraft.next_number) || 1))).padStart(3, '0')}`;
    return `<div class="shop-invoice-theme-paper" style="--invoice-accent:${palette.accent};--invoice-dark:${palette.accentDark};--invoice-soft:${palette.soft}">
      <i class="paper-accent"></i>
      <header><img data-cubis-brand="icon" alt=""><span><img class="paper-wordmark" data-cubis-brand="logo" alt="Cubis Shop"><small>DATE FIRMĂ NECOMPLETATE</small></span><aside><small>FACTURĂ</small><b>${esc(previewNumber)}</b></aside></header>
      <div class="paper-status"><b>NEACHITATĂ</b><span>Emisă la 02.09.2026</span></div>
      <div class="paper-parties"><span><small>FURNIZOR</small><b>FIRMA CUBIS SHOP</b><em>Completează datele firmei înainte de emitere</em></span><span><small>CLIENT</small><b>EXEMPLU CLIENT SRL</b><em>CUI RO12345678 · România</em></span></div>
      <div class="paper-table"><header><b>PRODUS</b><b>CANT.</b><b>PREȚ</b><b>TOTAL</b></header><div><span><b>Produs demonstrativ A</b><em>SKU CS-DEMO-001</em></span><small>2</small><small>30,00 lei</small><strong>60,00 lei</strong></div><div><span><b>Produs demonstrativ B</b><em>SKU CS-DEMO-002</em></span><small>1</small><small>42,50 lei</small><strong>42,50 lei</strong></div></div>
      <footer><span><small>TVA 21%</small><b>18,00 lei</b></span><strong><small>TOTAL</small>120,50 lei</strong></footer>
    </div>`;
  }
  function invoiceSettingsDirty() {
    const settings = state.invoiceThemeSettings;
    const draft = state.invoiceSettingsDraft;
    return Boolean(settings && (state.selectedInvoiceTheme !== settings.active_theme
      || String(draft.invoice_series || '').trim().toUpperCase() !== String(settings.invoice_series || 'CS')
      || Number(draft.next_number) !== Number(settings.next_number)
      || draft.due_days === '' || Number(draft.due_days) !== Number(settings.due_days)
      || String(draft.default_notes || '').trim() !== String(settings.default_notes || '')));
  }
  function syncInvoiceSettingsSave() {
    const button = $('shop-invoice-theme-save');
    if (!button) return;
    const dirty = invoiceSettingsDirty();
    button.disabled = !dirty || state.invoiceThemeSaving;
    const small = button.querySelector('small');
    const strong = button.querySelector('strong');
    if (small) small.textContent = dirty ? 'APLICĂ SCHIMBĂRILE' : 'CONFIGURAȚIE SALVATĂ';
    if (strong) strong.textContent = dirty ? 'Salvează configurarea facturii' : `${state.invoiceSettingsDraft.invoice_series || 'CS'} ${String(Number(state.invoiceSettingsDraft.next_number) || 1).padStart(3, '0')} este următoarea`;
  }
  function renderInvoiceConfigurator() {
    const content = $('shop-invoice-configurator-content');
    const settings = state.invoiceThemeSettings;
    if (!content || !settings) return;
    const selected = state.selectedInvoiceTheme;
    const active = settings.active_theme;
    const palette = invoiceThemePalette(selected);
    const dirty = invoiceSettingsDirty();
    const last = settings.last_assignment ? `${settings.last_assignment.series || ''} ${settings.last_assignment.number || ''}`.trim() : '';
    const hero = document.querySelector('.shop-invoice-configurator-hero');
    if (hero) {
      hero.style.setProperty('--invoice-accent', palette.accent);
      hero.style.setProperty('--invoice-dark', palette.accentDark);
      hero.style.setProperty('--invoice-soft', palette.soft);
      hero.querySelector('.shop-invoice-hero-theme-name')?.replaceChildren(document.createTextNode(palette.label));
      hero.querySelectorAll('.shop-invoice-showcase-palette i').forEach((dot, index) => dot.classList.toggle('active', invoiceThemeOrder[index] === selected));
    }
    const cards = invoiceThemeOrder.map(theme => {
      const cardPalette = invoiceThemePalette(theme);
      const isSelected = selected === theme;
      const isActive = active === theme;
      return `<button type="button" class="shop-invoice-theme-card ${isSelected ? 'selected' : ''}" data-invoice-theme="${theme}" style="--invoice-accent:${cardPalette.accent};--invoice-dark:${cardPalette.accentDark};--invoice-soft:${cardPalette.soft}" role="radio" aria-checked="${isSelected}">
        <span class="shop-invoice-theme-shine"></span>
        <div class="shop-invoice-theme-preview">${invoiceThemePreview(cardPalette)}</div>
        <footer><i></i><span><strong>${esc(cardPalette.label)}</strong><small>${isActive ? 'TEMA FOLOSITĂ ACUM' : isSelected ? 'PREGĂTITĂ PENTRU SALVARE' : 'PREVIZUALIZARE'}</small></span><b>${isSelected ? '✓' : ''}</b></footer>
      </button>`;
    }).join('');
    content.innerHTML = `<section class="shop-invoice-theme-current" style="--invoice-accent:${palette.accent};--invoice-soft:${palette.soft}"><span class="current-palette">◐</span><div><small>${dirty ? 'SELECȚIE NESALVATĂ' : 'TEMA ACTIVĂ'}</small><strong>${esc(palette.label)}</strong><p>${dirty ? 'Salvează alegerea pentru a o folosi la următoarea factură.' : last ? `Ultimul document fixat: ${esc(last)}. Următoarea factură nouă va folosi această temă.` : 'Prima factură nouă va folosi această temă.'}</p></div><i></i></section>
      <header class="shop-invoice-theme-heading"><div><small>${invoiceThemeOrder.length} PREVIZUALIZĂRI</small><h2>Paleta documentului</h2></div><span>Alege aspectul dorit</span></header>
      <div class="shop-invoice-theme-grid" role="radiogroup" aria-label="Temă factură">${cards}</div>
      <section class="shop-invoice-numbering"><header><span class="numbering-icon"><svg viewBox="0 0 24 24"><path d="M10 3 8 21M16 3l-2 18M4 9h16M3 15h16"/></svg></span><div><small>SERIE FACTURI</small><h2>Numerotare și scadență</h2><p>Setările se aplică începând cu următoarea factură emisă.</p></div></header><div class="shop-invoice-numbering-grid"><label><span>PREFIX</span><div><b>#</b><input id="shop-invoice-series" maxlength="20" value="${esc(state.invoiceSettingsDraft.invoice_series)}" placeholder="CS"></div></label><label><span>URMĂTORUL NUMĂR</span><div><b>№</b><input id="shop-invoice-next-number" type="number" min="1" step="1" value="${esc(state.invoiceSettingsDraft.next_number)}"></div></label><label><span>ZILE SCADENȚĂ</span><div><b>◷</b><input id="shop-invoice-due-days" type="number" min="0" max="365" step="1" value="${esc(state.invoiceSettingsDraft.due_days)}"></div></label></div><label class="shop-invoice-default-notes"><span>NOTE IMPLICITE</span><div><b>≡</b><textarea id="shop-invoice-default-notes" maxlength="2000" rows="3" placeholder="Ex: Vă mulțumim pentru comandă.">${esc(state.invoiceSettingsDraft.default_notes)}</textarea></div><small>Textul apare automat pe facturile noi și poate include condiții de plată sau un mesaj pentru client.</small></label></section>
      <section class="shop-invoice-theme-protection"><span>✓</span><div><strong>Facturile emise își păstrează culorile</strong><p>Paleta aleasă se aplică de la următoarea factură. La regenerare, fiecare factură păstrează paleta folosită la emitere.</p></div></section>
      <button type="button" id="shop-invoice-theme-save" class="shop-invoice-theme-save" style="--invoice-accent:${palette.accent}" ${dirty && !state.invoiceThemeSaving ? '' : 'disabled'}><span><small>${dirty ? 'APLICĂ SCHIMBĂRILE' : 'CONFIGURAȚIE SALVATĂ'}</small><strong>${dirty ? 'Salvează configurarea facturii' : `${esc(state.invoiceSettingsDraft.invoice_series || 'CS')} ${String(Number(state.invoiceSettingsDraft.next_number) || 1).padStart(3, '0')} este următoarea`}</strong></span><b>${state.invoiceThemeSaving ? '…' : dirty ? '✓' : '✦'}</b></button>`;
    content.querySelectorAll('[data-invoice-theme]').forEach(button => button.addEventListener('click', () => {
      state.selectedInvoiceTheme = button.dataset.invoiceTheme;
      renderInvoiceConfigurator();
    }));
    [['shop-invoice-series', 'invoice_series'], ['shop-invoice-next-number', 'next_number'], ['shop-invoice-due-days', 'due_days'], ['shop-invoice-default-notes', 'default_notes']].forEach(([id, key]) => $(id)?.addEventListener('input', event => {
      state.invoiceSettingsDraft[key] = key === 'next_number' || key === 'due_days' ? event.target.value : event.target.value;
      if (key === 'invoice_series' || key === 'next_number') {
        const previewNumber = `${String(state.invoiceSettingsDraft.invoice_series || 'CS').trim().toUpperCase() || 'CS'} ${String(Math.max(1, Math.trunc(Number(state.invoiceSettingsDraft.next_number) || 1))).padStart(3, '0')}`;
        content.querySelectorAll('.shop-invoice-theme-paper header aside b').forEach(label => { label.textContent = previewNumber; });
      }
      syncInvoiceSettingsSave();
    }));
    $('shop-invoice-theme-save')?.addEventListener('click', () => void saveInvoiceTheme());
  }
  function smartBillSettingsDirty() {
    const settings = state.smartBillSettings;
    const draft = state.smartBillDraft;
    return Boolean(settings && draft && (String(draft.invoice_series || '') !== String(settings.invoice_series || '') || draft.due_days === '' || Number(draft.due_days) !== Number(settings.due_days) || String(draft.default_notes || '').trim() !== String(settings.default_notes || '') || Boolean(draft.archive_pdf_enabled) !== Boolean(settings.archive_pdf_enabled) || Boolean(draft.issuing_enabled) !== Boolean(settings.issuing_enabled)));
  }

  function renderSmartBillConfigurator() {
    const root = $('shop-invoice-configurator-content');
    const settings = state.smartBillSettings;
    const draft = state.smartBillDraft;
    if (!root || !settings || !draft) return;
    const disabled = state.smartBillBusy ? 'disabled' : '';
    const series = (settings.series || []).map(item => `<button type="button" class="sb-choice" data-smartbill-series="${esc(item.name)}" aria-pressed="${draft.invoice_series === item.name}" ${disabled}>
      ${editorIcon('receipt')}<span><strong>Seria ${esc(item.name)}</strong><small>Următorul număr · ${esc(item.next_number ?? '—')}</small></span><i></i></button>`).join('') || '<p>Nu există serii sincronizate. Actualizează datele din SmartBill.</p>';
    const capabilityLabels = {
      catalog_read:'Catalog și stoc', invoice_issue:'Emiterea facturilor', invoice_read:'Citirea facturilor', stock_read:'Stoc contabil', series_read:'Serii fiscale', pdf_read:'PDF original',
      multi_warehouse_invoice:'Facturi din mai multe gestiuni', series_numbering:'Numerotarea seriilor', full_reverse:'Stornare integrală', partial_reverse:'Stornare parțială', stock_reentry:'Reintrarea în stoc', goods_receipts_v3:'Recepții marfă V3',
    };
    const capabilityStatusLabels = {
      available:'Disponibil', disponibil:'Disponibil', documented:'Documentat', smartbill_authoritative:'Sursă SmartBill', documented_write_blocked:'Documentat · blocat', manual_required:'Verificare manuală', not_guaranteed_by_api_contract:'Limitare API', draft_write_blocked:'Draft · blocat',
    };
    const capabilityEntries = Object.entries(settings.capabilities || {});
    const capabilities = capabilityEntries.map(([key, item]) => {
      const status = String(item?.status || '').trim().toLowerCase();
      const statusLabel = capabilityStatusLabels[status] || status.replaceAll('_', ' ') || 'Stare necunoscută';
      const tone = status.includes('blocked') ? 'blocked' : (!status || status === 'manual_required' || status === 'not_guaranteed_by_api_contract' ? 'warning' : 'success');
      return `<details class="sb-check ${tone}" data-smartbill-capability><summary><strong>${esc(capabilityLabels[key] || key.replaceAll('_', ' '))}</strong><small>${esc(statusLabel)}</small>${editorIcon('down')}</summary><p>${esc(item?.detail || '')}</p></details>`;
    }).join('');
    const minutes = Math.max(1, Math.round(Number(settings.auto_sync_interval_seconds || 300) / 60));
    const syncIcon = '<svg viewBox="0 0 24 24"><path d="M20 4v6h-6m6 0a8 8 0 1 0-.5 6"/></svg>';
    const metric = (icon, label, value, hint) => `<article class="sb-row"><i>${icon}</i><div><small>${label}</small><strong>${value}</strong><small>${esc(hint)}</small></div></article>`;
    const toggle = (id, icon, title, hint, checked, blocked = false) => `<div class="sb-row"><i>${editorIcon(icon)}</i><div><strong>${title}</strong><p>${esc(hint)}</p></div><button id="shop-smartbill-${id}" class="sb-switch" type="button" role="switch" aria-label="${title}" aria-checked="${checked}" ${blocked || disabled ? 'disabled' : ''}></button></div>`;
    const previous = root.querySelector('[data-smartbill-capability][open]');
    const openIndex = [...root.querySelectorAll('[data-smartbill-capability]')].indexOf(previous);
    root.innerHTML = `<section class="sb-panel sb-metrics">
      ${metric(syncIcon,'Sincronizare',settings.read_enabled ? `La fiecare ${minutes} min` : 'Indisponibilă','Serii și gestiuni')}
      ${metric(editorIcon('layers'),'Serii fiscale',settings.series?.length || 0,settings.series_last_synced_at || 'În așteptare')}
      ${metric(editorIcon('warehouse'),'Gestiuni',settings.warehouses?.length || 0,settings.warehouse_last_synced_at || 'În așteptare')}
      <button class="sb-btn" type="button" data-smartbill-action="sync" ${disabled || !settings.read_enabled ? 'disabled' : ''}>${syncIcon}${state.smartBillBusy === 'sync' ? 'Se sincronizează…' : 'Sincronizează acum'}</button>
    </section>
    <div class="sb-columns">
      <section class="sb-panel sb-fields">
        <h2>${editorIcon('receipt')} Detalii factură</h2>
        <div><h3>Seria facturii</h3><div class="sb-series">${series}</div>
        <p>SmartBill alocă numărul fiscal la emitere.</p></div>
        <label>Scadență <span class="sb-days"><input aria-label="Zile scadență" id="shop-smartbill-due-days" type="number" min="0" max="365" value="${esc(draft.due_days)}" ${disabled}> zile</span></label>
        <label>Note implicite<textarea id="shop-smartbill-notes" maxlength="4000" placeholder="Mesaj opțional afișat pe factură" ${disabled}>${esc(draft.default_notes || '')}</textarea></label>
      </section>
      <section class="sb-panel sb-rules">
        <h2>${editorIcon('shield')} Emitere și livrare</h2>
        ${toggle('issuing','file','Emitere facturi',draft.issuing_enabled ? 'Facturile noi se emit în SmartBill.' : settings.issuing_block_reason || 'Emiterea în SmartBill este oprită.',draft.issuing_enabled,!draft.issuing_enabled && !settings.issuing_ready)}
        ${toggle('archive','box','Arhivare PDF','Păstrează pe server o copie a PDF-ului original.',draft.archive_pdf_enabled)}
        <div class="sb-row"><i>${editorIcon('mail')}</i><div><strong>E-mail prin SmartBill</strong><p>Regulile pentru card și ramburs se aleg în Automatizări.</p></div><span class="client-status ${settings.email_enabled ? 'active' : ''}">${settings.email_enabled ? 'Permis' : 'Blocat'}</span></div>
        <div class="sb-note">${editorIcon('info')}<p>Stocul contabil rămâne în SmartBill. Alege gestiunea în fișa fiecărui produs.</p></div>
      </section>
    </div>
    <section class="sb-panel sb-checks"><h2>${editorIcon('list')} Verificări SmartBill <small>${capabilityEntries.length}</small></h2>
      ${capabilities || '<p>Nu există verificări suplimentare.</p>'}
    </section>`;
    if (openIndex >= 0) root.querySelectorAll('[data-smartbill-capability]')[openIndex]?.setAttribute('open','');
    const save = $('shop-smartbill-save');
    save.querySelector('span').textContent = state.smartBillBusy === 'save' ? 'Se salvează…' : 'Salvează';
    save.disabled = Boolean(disabled) || !smartBillSettingsDirty();
    save.onclick = () => void saveInvoiceTheme();
    root.querySelectorAll('[data-smartbill-series]').forEach(button => button.addEventListener('click', () => { state.smartBillDraft.invoice_series = button.dataset.smartbillSeries; renderSmartBillConfigurator(); }));
    root.querySelectorAll('[data-smartbill-action]').forEach(button => button.addEventListener('click', () => void runSmartBillAction(button.dataset.smartbillAction)));
    root.querySelectorAll('[data-smartbill-capability]').forEach(item => item.addEventListener('toggle', () => {
      if (!item.open) return;
      root.querySelectorAll('[data-smartbill-capability][open]').forEach(other => { if (other !== item) other.removeAttribute('open'); });
    }));
    $('shop-smartbill-due-days')?.addEventListener('input', event => { state.smartBillDraft.due_days = event.target.value; $('shop-smartbill-save').disabled = !smartBillSettingsDirty(); });
    $('shop-smartbill-notes')?.addEventListener('input', event => { state.smartBillDraft.default_notes = event.target.value; $('shop-smartbill-save').disabled = !smartBillSettingsDirty(); });
    $('shop-smartbill-archive')?.addEventListener('click', () => { state.smartBillDraft.archive_pdf_enabled = !state.smartBillDraft.archive_pdf_enabled; renderSmartBillConfigurator(); });
    $('shop-smartbill-issuing')?.addEventListener('click', () => { state.smartBillDraft.issuing_enabled = !state.smartBillDraft.issuing_enabled; renderSmartBillConfigurator(); });
  }

  async function runSmartBillAction(action) {
    if (state.smartBillBusy) return;
    state.smartBillBusy = action; renderSmartBillConfigurator();
    try {
      if (action === 'sync') {
        const updated = await window.SHOP_API.syncSmartBillReferences();
        const keepDraft = smartBillSettingsDirty();
        state.smartBillSettings = updated;
        toast('Seriile și gestiunile au fost actualizate.');
        if (keepDraft) return;
      }
      state.smartBillDraft = { invoice_series: state.smartBillSettings.invoice_series || '', default_warehouse_id: state.smartBillSettings.default_warehouse_id || '', default_warehouse_name: state.smartBillSettings.default_warehouse_name || '', due_days: Number(state.smartBillSettings.due_days ?? 7), default_notes: state.smartBillSettings.default_notes || '', archive_pdf_enabled: state.smartBillSettings.archive_pdf_enabled !== false, issuing_enabled: Boolean(state.smartBillSettings.issuing_enabled) };
    } catch (error) { toast(error.message || 'SmartBill nu a confirmat operația.', 'error'); }
    finally { state.smartBillBusy = ''; renderSmartBillConfigurator(); }
  }

  async function loadInvoiceConfigurator(options = {}) {
    const content = $('shop-invoice-configurator-content');
    if (!content) return;
    const generation = shopViewLoadGeneration;
    const keepDraft = () => generation !== shopViewLoadGeneration || state.smartBillBusy || smartBillSettingsDirty();
    if (keepDraft()) return;
    if (!options.quiet || !content.childElementCount) {
      $('shop-smartbill-save').disabled = true;
      content.innerHTML = '<div class="shop-commerce-loading">Se încarcă SmartBill…</div>';
    }
    try {
      const updated = await window.SHOP_API.getSmartBillSettings();
      if (keepDraft()) return;
      state.smartBillSettings = updated;
      state.smartBillDraft = { invoice_series: state.smartBillSettings.invoice_series || '', default_warehouse_id: state.smartBillSettings.default_warehouse_id || '', default_warehouse_name: state.smartBillSettings.default_warehouse_name || '', due_days: Number(state.smartBillSettings.due_days ?? 7), default_notes: state.smartBillSettings.default_notes || '', archive_pdf_enabled: state.smartBillSettings.archive_pdf_enabled !== false, issuing_enabled: Boolean(state.smartBillSettings.issuing_enabled) };
      renderSmartBillConfigurator();
    } catch (error) {
      if (keepDraft()) return;
      $('shop-smartbill-save').disabled = true;
      failure('shop-invoice-configurator-content', error);
    }
  }
  async function saveInvoiceTheme() {
    if (state.smartBillBusy || !state.smartBillSettings || !state.smartBillDraft || !smartBillSettingsDirty()) return;
    const dueDays = Math.trunc(Number(state.smartBillDraft.due_days));
    if (!state.smartBillSettings.series?.some(item => item.name === state.smartBillDraft.invoice_series)) return toast('Alege o serie SmartBill.', 'error');
    if (state.smartBillDraft.due_days === '' || dueDays !== Number(state.smartBillDraft.due_days) || !Number.isFinite(dueDays) || dueDays < 0 || dueDays > 365) return toast('Introdu un număr întreg între 0 și 365 de zile.', 'error');
    state.smartBillBusy = 'save'; renderSmartBillConfigurator();
    try {
      state.smartBillSettings = await window.SHOP_API.updateSmartBillSettings({ invoice_series: state.smartBillDraft.invoice_series, due_days: dueDays, default_notes: String(state.smartBillDraft.default_notes || '').trim(), archive_pdf_enabled: state.smartBillDraft.archive_pdf_enabled, issuing_enabled: Boolean(state.smartBillDraft.issuing_enabled) });
      state.smartBillDraft = { invoice_series: state.smartBillSettings.invoice_series || '', default_warehouse_id: state.smartBillSettings.default_warehouse_id || '', default_warehouse_name: state.smartBillSettings.default_warehouse_name || '', due_days: Number(state.smartBillSettings.due_days ?? 7), default_notes: state.smartBillSettings.default_notes || '', archive_pdf_enabled: state.smartBillSettings.archive_pdf_enabled !== false, issuing_enabled: Boolean(state.smartBillSettings.issuing_enabled) };
      toast('Configurarea SmartBill a fost salvată. Numerotarea rămâne exclusiv în SmartBill.');
    } catch (error) { toast(error.message || 'Configurarea SmartBill nu a putut fi salvată.', 'error'); }
    finally { state.smartBillBusy = ''; renderSmartBillConfigurator(); }
  }

  async function loadCompanies() {
    loading('shop-company-content', 'Se încarcă datele firmei…');
    try {
      const companies = await window.SHOP_API.listCompanySettings();
      state.companies = Array.isArray(companies) ? companies : [];
      renderCompanies();
    } catch (error) { failure('shop-company-content', error); }
  }

  function renderCompanies() {
    const details = (label, value) => `<div><dt>${label}</dt><dd>${esc(value || 'Necompletat')}</dd></div>`;
    const cards = state.companies.map(company => {
      const id = esc(company.id);
      const name = company.trade_name || company.legal_name || 'Firmă fără nume';
      const address = [company.address, company.city, company.county !== company.city && company.county, company.postal_code, company.country].filter(Boolean).join(', ');
      const fields = Object.entries({ legal_name: 'denumire legală', cui: 'CUI', address: 'sediu', email: 'e-mail', phone: 'telefon', iban: 'IBAN' });
      const missing = fields.filter(([key]) => !String(company[key] || '').trim()).map(([,label]) => label);
      const completion = Math.round((1 - missing.length / fields.length) * 100);
      const group = (key, icon, title, content) => `<section>
        <div class="firm-group-title"><span>${editorIcon(icon)}</span><h3>${title}</h3>
          <button type="button" class="firm-icon" data-company-open="${id}" data-section="${key}" title="Editează · ${title}" aria-label="Editează · ${title}">${editorIcon('edit')}</button></div>
        <dl>${content}</dl>
      </section>`;
      return `<article class="firm-profile">
        <header><span class="firm-emblem">${editorIcon('building')}</span>
          <div class="firm-name"><div><h2>${esc(name)}</h2>${company.is_default ? '<span class="client-status active">Implicită</span>' : ''}</div>
            ${company.legal_name && company.legal_name !== name ? `<p>${esc(company.legal_name)}</p>` : ''}</div>
          <div class="firm-actions">
            <button type="button" class="firm-button primary" data-company-open="${id}">${editorIcon('edit')}Editează firma</button>
            ${state.companies.length > 1 ? `<button type="button" class="firm-icon danger" data-company-delete="${id}" aria-label="Șterge firma" title="Șterge firma">${editorIcon('trash')}</button>` : ''}
          </div>
        </header>
        <div class="firm-groups">
          ${group('identity', 'building', 'Date juridice',
            details('CUI / CIF', company.cui) + details('Registrul comerțului', company.registration_number) +
            details('Sediu social', company.address ? address : ''))}
          ${group('contact', 'call', 'Contact și site',
            details('Telefon', company.phone) + details('E-mail', company.email) + details('Website', company.website) +
            details('Adresă publică', company.physical_address) +
            `<div class="firm-wa-state ${company.whatsapp_enabled ? 'enabled' : ''}"><dt><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${window.cubisWhatsApp.logoPath}"/></svg> WhatsApp</dt><dd>${company.whatsapp_enabled ? 'Activ' : 'Inactiv'}</dd></div>`)}
          ${group('documents', 'receipt', 'Documente',
            details('Regim TVA', company.vat_payer ? `Plătitoare · ${Number(company.vat_rate).toLocaleString('ro-RO')}%` : 'Neplătitoare de TVA') +
            details('Bancă', company.bank_name) + details('IBAN', company.iban) + details('Capital social', company.share_capital) +
            `<div class="firm-stamp-state"><dt>Ștampilă</dt><dd>${company.stamp_url ? `<img src="${esc(company.stamp_url)}" alt="Ștampila firmei"/>` : 'Fără ștampilă'}</dd></div>`)}
        </div>
        <footer>${editorIcon(missing.length ? 'info' : 'check')}<span>${missing.length ? `De completat · ${missing.join(', ')}` : 'Toate datele esențiale sunt completate'}</span>
          <progress value="${completion}" max="100" aria-label="Profil completat"></progress><b>${completion}%</b></footer>
      </article>`;
    }).join('');
    const content = $('shop-company-content');
    content.innerHTML = `<div class="shop-company-list">${cards || `<div class="firm-empty">
      <span class="firm-emblem">${editorIcon('building')}</span><h2>Configurează prima firmă</h2>
      <p>Adaugă denumirea legală și datele de contact ale magazinului.</p>
      <button type="button" class="firm-button primary" data-company-open="">${editorIcon('plus')}Configurează firma</button>
    </div>`}</div>`;
    content.querySelectorAll('[data-company-open]').forEach(button => button.addEventListener('click', () => openCompany(button.dataset.companyOpen, button.dataset.section)));
    content.querySelectorAll('[data-company-delete]').forEach(button => button.addEventListener('click', () => deleteCompany(button.dataset.companyDelete)));
  }

  function showCompanyPanel(key) {
    const dialog = $('shop-company-modal');
    dialog.querySelectorAll('[data-firm-tab]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.firmTab === key)));
    dialog.querySelectorAll('[data-firm-panel]').forEach(panel => { panel.hidden = panel.dataset.firmPanel !== key; });
    dialog.querySelector('.firm-scroll').scrollTop = 0;
  }
  function companyError(message = '') {
    $('shop-company-error').textContent = message;
    $('shop-company-error').hidden = !message;
  }
  function bindCompanyDialogs() {
    for (const dialog of document.querySelectorAll('.firm-dialog')) {
      dialog.addEventListener('cancel', event => { if (dialog.hasAttribute('aria-busy')) event.preventDefault(); });
      dialog.querySelectorAll('[data-firm-close]').forEach(button => button.addEventListener('click', () => {
        if (!dialog.hasAttribute('aria-busy')) dialog.close();
      }));
    }
    $('shop-company-modal').querySelectorAll('[data-firm-tab]').forEach(button => {
      button.addEventListener('click', () => showCompanyPanel(button.dataset.firmTab));
    });
    const form = $('shop-company-form');
    form.addEventListener('input', () => companyError());
    form.addEventListener('invalid', () => {
      const firstInvalid = form.querySelector('input:invalid');
      if (firstInvalid) showCompanyPanel(firstInvalid.closest('[data-firm-panel]').dataset.firmPanel);
    }, true);
  }

  function companyValue(id, value = undefined) { const input = $(id); if (value === undefined) return input.value; input.value = value ?? ''; }
  function renderCompanyStamp(url = '') {
    $('shop-company-stamp-preview').innerHTML = url ? `<img src="${esc(url)}" alt="Ștampila firmei" />` : '<span>Fără ștampilă</span>';
    $('shop-company-stamp-pick').querySelector('span').textContent = url ? 'Schimbă ștampila' : 'Alege ștampila';
    $('shop-company-stamp-remove').hidden = !url;
  }
  function companyWhatsAppChecked() {
    return $('company-wa-switch').getAttribute('aria-checked') === 'true';
  }
  function syncCompanyWhatsApp(enabled = companyWhatsAppChecked()) {
    const button = $('company-wa-switch');
    const row = $('company-wa-row');
    button.disabled = !window.cubisWhatsApp.validPhone($('shop-company-phone').value);
    button.setAttribute('aria-checked', String(!button.disabled && enabled));
    row.tabIndex = button.disabled ? 0 : -1;
    row.classList.toggle('needs-phone', button.disabled);
    const info = $('company-wa-info');
    if (info) info.textContent = button.disabled ? 'Introdu un număr valid pentru activare.' :
      companyWhatsAppChecked() ? 'Activ · ' + $('shop-company-phone').value.trim() : 'Permite contactul direct pe site.';
    if (button.disabled) row.setAttribute('aria-describedby', 'company-wa-tip');
    else row.removeAttribute('aria-describedby');
  }
  function openCompany(id = '', section = 'identity') {
    const company = state.companies.find(item => String(item.id) === String(id)) || null;
    state.editingCompany = company;
    state.companyStampBase64 = null;
    state.companyStampRemove = false;
    companyError();
    $('shop-company-title').textContent = company ? 'Editează firma' : 'Configurează firma';
    companyValue('shop-company-legal-name', company?.legal_name || ''); companyValue('shop-company-trade-name', company?.trade_name ?? 'Cubis Shop');
    companyValue('shop-company-cui', company?.cui || ''); companyValue('shop-company-registration', company?.registration_number || '');
    companyValue('shop-company-address', company?.address || ''); companyValue('shop-company-city', company?.city || ''); companyValue('shop-company-county', company?.county || ''); companyValue('shop-company-postal', company?.postal_code || '');
    companyValue('shop-company-physical-address', company?.physical_address || 'București–Ilfov');
    companyValue('shop-company-country', company?.country ?? 'România'); companyValue('shop-company-email', company?.email || ''); companyValue('shop-company-phone', company?.phone || ''); companyValue('shop-company-website', company?.website ?? 'https://cubisshop.ro');
    companyValue('shop-company-bank', company?.bank_name || ''); companyValue('shop-company-iban', company?.iban || ''); companyValue('shop-company-capital', company?.share_capital || '');
    $('shop-company-default').checked = state.companies.length <= 1 || !!company?.is_default;
    $('shop-company-vat').checked = company?.vat_payer ?? false;
    companyValue('shop-company-vat-rate', company?.vat_rate ?? 19);
    updateCompanyVatVisibility();
    syncCompanyWhatsApp(!!company?.whatsapp_enabled);
    renderCompanyStamp(company?.stamp_url || '');
    $('shop-company-default').closest('.firm-toggle').hidden = state.companies.length <= 1;
    showCompanyPanel(section);
    $('shop-company-modal').showModal();
  }
  async function configureCompanyPhone() {
    const fromPhone = isShopViewActive('shop-phone');
    if (!window.AUTH?.isAdmin?.() || (!fromPhone && !isShopViewActive('shop-whatsapp'))) return;
    const generation = shopViewLoadGeneration;
    window.switchTab('shop-company');
    // Join the same request as the company tab, including on the very first visit.
    await loadShopView('shop-company', { force: true });
    if (generation !== shopViewLoadGeneration || !isShopViewActive('shop-company') ||
        !$('shop-company-content').querySelector('.shop-company-list')) return;
    const company = state.companies.find(item => item.is_default) || state.companies[0];
    openCompany(company?.id, 'contact');
    requestAnimationFrame(() => {
      const input = $('shop-company-phone');
      if (!$('shop-company-modal').open) return;
      input.classList.add(fromPhone ? 'phone-highlight' : 'wa-highlight');
      input.addEventListener('blur', () => input.classList.remove('wa-highlight', 'phone-highlight'), { once: true });
      input.focus({ preventScroll: true });
      input.select();
      input.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
  }
  function readCompanyStamp(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 6 * 1024 * 1024) {
      companyError('Alege o imagine JPG, PNG sau WebP de cel mult 6 MB.');
      return;
    }
    const reader = new FileReader();
    const dialog = $('shop-company-modal');
    $('shop-company-save').disabled = true;
    const abort = () => reader.abort();
    dialog.addEventListener('close', abort, { once: true });
    reader.onloadend = () => {
      dialog.removeEventListener('close', abort);
      $('shop-company-save').disabled = false;
      if (!dialog.open) return;
      if (!reader.result) return companyError('Imaginea nu a putut fi citită.');
      companyError();
      state.companyStampBase64 = String(reader.result);
      state.companyStampRemove = false;
      renderCompanyStamp(state.companyStampBase64);
    };
    reader.readAsDataURL(file);
  }
  function removeCompanyStamp() { state.companyStampBase64 = null; state.companyStampRemove = true; renderCompanyStamp(''); }
  function updateCompanyVatVisibility() {
    const inactive = !$('shop-company-vat').checked;
    $('shop-company-vat-rate-wrap').hidden = inactive;
    $('shop-company-vat-rate').disabled = inactive;
  }
  async function saveCompany(event) {
    event.preventDefault();
    const button = $('shop-company-save');
    const dialog = $('shop-company-modal');
    if (button.disabled) return;
    button.disabled = true;
    dialog.setAttribute('aria-busy', 'true');
    button.querySelector('span').textContent = 'Se salvează…';
    companyError();
    try {
      const value = key => companyValue('shop-company-' + key).trim();
      const vatPayer = $('shop-company-vat').checked;
      const payload = {
        legal_name: value('legal-name'), trade_name: value('trade-name'),
        cui: value('cui'), registration_number: value('registration'),
        address: value('address'), city: value('city'), county: value('county'),
        postal_code: value('postal'), country: value('country'),
        physical_address: value('physical-address') || 'București–Ilfov',
        email: value('email'), phone: value('phone'), website: value('website'),
        whatsapp_enabled: companyWhatsAppChecked(),
        bank_name: value('bank'), iban: value('iban').replace(/\s/g, '').toUpperCase(),
        share_capital: value('capital'), is_default: $('shop-company-default').checked,
        vat_payer: vatPayer, vat_rate: vatPayer ? Number(value('vat-rate')) : (state.editingCompany?.vat_rate ?? 19),
        ...(state.companyStampBase64 ? { stamp_base64: state.companyStampBase64 } : {}),
        ...(state.companyStampRemove ? { remove_stamp: true } : {}),
      };
      if (!payload.legal_name) {
        showCompanyPanel('identity');
        $('shop-company-legal-name').focus();
        throw new Error('Completează denumirea legală a firmei.');
      }
      if (state.editingCompany?.whatsapp_enabled === payload.whatsapp_enabled) delete payload.whatsapp_enabled;
      if (state.editingCompany) await window.SHOP_API.updateCompanySettings(state.editingCompany.id, payload);
      else await window.SHOP_API.createCompanySettings(payload);
      dialog.close();
      toast('Datele firmei au fost salvate.');
      await loadCompanies();
    } catch (error) { companyError(error.message || 'Firma nu a putut fi salvată.'); }
    finally {
      button.disabled = false;
      dialog.removeAttribute('aria-busy');
      button.querySelector('span').textContent = 'Salvează firma';
    }
  }
  function deleteCompany(id) {
    const company = state.companies.find(item => String(item.id) === String(id));
    if (!company || state.companies.length <= 1) return;
    const dialog = $('shop-company-confirm');
    const error = dialog.querySelector('.firm-error');
    const button = $('firm-delete-confirm');
    $('firm-delete-name').textContent = company.legal_name || company.trade_name;
    error.hidden = true;
    button.onclick = async () => {
      button.disabled = true;
      dialog.setAttribute('aria-busy', 'true');
      try {
        await window.SHOP_API.deleteCompanySettings(company.id);
        dialog.close();
        toast('Firma a fost ștearsă.');
        await loadCompanies();
      } catch (reason) {
        error.textContent = reason.message || 'Firma nu a putut fi ștearsă.';
        error.hidden = false;
      } finally {
        dialog.removeAttribute('aria-busy');
        button.disabled = false;
      }
    };
    dialog.showModal();
  }

  const nirToday = () => new Date().toISOString().slice(0, 10);
  const nirNowTime = () => new Date().toTimeString().slice(0, 5);
  const blankNirLine = () => ({ product_id: null, product_name: '', supplier_product_reference_id: null, supplier_product_code: '', supplier_product_name: '', supplier_ean: '', purchase_unit: 'buc', stock_unit: 'buc', invoiced_quantity: '1', received_quantity: '1', accepted_quantity: '1', rejected_quantity: '0', conversion_factor: '1', unit_price: '0', price_entry_mode: 'unit_net', discount_percent: '0', vat_rate: '21', line_net: '0', line_vat: '0', line_total: '0', difference_reason: null, difference_notes: '', mismatch_reason: '', is_stock_item: true });
  const nirLocalLineTotals = (line, exchangeRate = 1) => {
    const numeric = value => Number(String(value ?? 0).replace(',', '.')) || 0;
    const quantity = Math.max(0, numeric(line.accepted_quantity));
    const conversion = Math.max(0, numeric(line.conversion_factor || 1));
    let price = Math.max(0, numeric(line.unit_price));
    const discount = Math.min(100, Math.max(0, numeric(line.discount_percent)));
    const vatRate = Math.min(100, Math.max(0, numeric(line.vat_rate)));
    const rate = Math.max(0, numeric(exchangeRate || 1));
    const allocatedCost = Math.max(0, numeric(line.allocated_cost_ron));
    const mode = line.price_entry_mode || 'unit_net';
    let net = quantity * price * (1 - discount / 100);
    let vat = net * vatRate / 100;
    let total = net + vat;
    if (mode === 'line_net') {
      net = Math.max(0, numeric(line.line_net));
      vat = net * vatRate / 100;
      total = net + vat;
      const beforeDiscount = discount < 100 ? net / (1 - discount / 100) : 0;
      price = quantity > 0 ? beforeDiscount / quantity : 0;
    } else if (mode === 'line_vat') {
      net = Math.max(0, numeric(line.line_net));
      vat = Math.max(0, numeric(line.line_vat));
      total = net + vat;
      const beforeDiscount = discount < 100 ? net / (1 - discount / 100) : 0;
      price = quantity > 0 ? beforeDiscount / quantity : 0;
    } else if (mode === 'line_gross') {
      total = Math.max(0, numeric(line.line_total));
      net = total / (1 + vatRate / 100);
      vat = total - net;
      const beforeDiscount = discount < 100 ? net / (1 - discount / 100) : 0;
      price = quantity > 0 ? beforeDiscount / quantity : 0;
    }
    const netRon = net * rate;
    const vatRon = vat * rate;
    const stockQuantity = quantity * conversion;
    const inventoryTotalRon = netRon + allocatedCost;
    return { net, vat, total, unitPrice: price, netRon, vatRon, totalRon: total * rate, stockQuantity, inventoryTotalRon, inventoryUnitCostRon: stockQuantity > 0 ? inventoryTotalRon / stockQuantity : 0 };
  };
  const nirEditableDecimal = (value, decimals = 2) => Number.isFinite(Number(value))
    ? Number(value).toFixed(decimals).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1')
    : '0';
  const nirCurrencyCodes = (() => {
    try { return Intl.supportedValuesOf('currency'); }
    catch { return 'AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW ZWG'.split(' '); }
  })();
  const nirCurrencyNames = (() => { try { return new Intl.DisplayNames(['ro'], { type: 'currency' }); } catch { return null; } })();
  const nirCurrencyName = code => nirCurrencyNames?.of(code) || code;
  const nirCurrencyPicker = (value, editable) => {
    const code = String(value || 'RON').toUpperCase();
    const prioritized = [...nirCurrencyCodes].sort((a, b) => { const priority = ['RON', 'EUR', 'USD', 'GBP', 'CHF']; const ai = priority.indexOf(a); const bi = priority.indexOf(b); if (ai >= 0 || bi >= 0) return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi); return nirCurrencyName(a).localeCompare(nirCurrencyName(b), 'ro'); });
    return `<div class="shop-nir-currency-field"><span>MONEDA ISO *</span><button type="button" id="shop-nir-currency-toggle" ${editable ? '' : 'disabled'} aria-haspopup="listbox" aria-expanded="false"><i>${nirUiIcon('currency')}</i><span><b>${esc(code)}</b><small>${esc(nirCurrencyName(code))}</small></span><svg viewBox="0 0 24 24"><path d="m7 10 5 5 5-5"/></svg></button><div id="shop-nir-currency-panel" class="shop-nir-currency-panel" hidden><header><span>${nirUiIcon('currency')}</span><div><strong>Alege moneda facturii</strong><small>Coduri ISO · cauta dupa cod sau denumire</small></div><b>${prioritized.length} MONEDE</b></header><label>${nirUiIcon('search')}<input id="shop-nir-currency-search" autocomplete="off" placeholder="Scrie EUR, dolar, franc..." /></label><div role="listbox">${prioritized.map(currency => `<button type="button" role="option" data-nir-currency="${currency}" data-currency-search="${esc(`${currency} ${nirCurrencyName(currency)}`.toLowerCase())}" class="${currency === code ? 'active' : ''}"><b>${currency}</b><span>${esc(nirCurrencyName(currency))}</span>${currency === code ? nirUiIcon('check') : '<i>›</i>'}</button>`).join('')}</div><footer><span>Prețurile rămân în moneda facturii.</span><b>Totalurile se calculează în LEI</b></footer></div></div>`;
  };
  async function applyNirCurrency(currency) {
    const document = state.nirEditor;
    if (!document || currency === document.currency) return;
    const invoiceDate = document.supplier_invoice_date || document.nir_date || nirToday();
    document.currency = currency;
    document.exchange_rate_date = invoiceDate;
    if (currency === 'RON') {
      document.exchange_rate = '1';
      state.nirRateLoading = '';
      scheduleNirAutosave();
      renderNirEditor();
      return;
    }
    document.exchange_rate = '';
    state.nirRateLoading = currency;
    scheduleNirAutosave();
    renderNirEditor();
    try {
      const result = await window.SHOP_API.getBnrExchangeRate(currency, invoiceDate);
      if (!state.nirEditor || state.nirEditor.currency !== currency) return;
      state.nirEditor.exchange_rate = result.rate;
      state.nirEditor.exchange_rate_date = result.date;
      state.nirRateLoading = '';
      scheduleNirAutosave();
      renderNirEditor();
      toast(`Curs BNR ${currency}: ${result.rate} lei · ${result.date}`);
    } catch (error) {
      if (!state.nirEditor || state.nirEditor.currency !== currency) return;
      state.nirRateLoading = '';
      renderNirEditor();
      toast(error.message || 'Cursul BNR nu a putut fi preluat. Completeaza-l manual.', 'error');
    }
  }
  async function refreshNirBnrRate(date) {
    const document = state.nirEditor;
    if (!document || document.currency === 'RON' || !date) return;
    const currency = document.currency;
    state.nirRateLoading = currency;
    renderNirEditor();
    try {
      const result = await window.SHOP_API.getBnrExchangeRate(currency, date);
      if (!state.nirEditor || state.nirEditor.currency !== currency) return;
      state.nirEditor.exchange_rate = result.rate;
      state.nirEditor.exchange_rate_date = result.date;
      state.nirRateLoading = '';
      scheduleNirAutosave();
      renderNirEditor();
      toast(`Curs BNR ${currency}: ${result.rate} lei · ${result.date}`);
    } catch (error) {
      if (!state.nirEditor || state.nirEditor.currency !== currency) return;
      state.nirRateLoading = '';
      renderNirEditor();
      toast(error.message || 'Cursul BNR nu a putut fi preluat. Cursul ramane editabil.', 'error');
    }
  }
  const nirCan = permission => state.nirPermissions.includes(permission);
  const isNirReversalDocument = document => document?.document_kind === 'storno' || document?.source_type === 'reversal' || Boolean(document?.reversal_of_id);
  const isCustomerReturnDocument = document => document?.document_kind === 'customer_return' || document?.source_type === 'customer_return' || document?.operation_type === 'customer_return';
  const nirHasStornoHistory = document => ['partial', 'full'].includes(String(document?.storno_state || '').toLowerCase()) || Number(document?.storned_quantity || 0) > 0;
  const isNirCorrectionLocked = document => isNirReversalDocument(document) || isCustomerReturnDocument(document) || document?.status === 'reversed' || document?.fully_storned === true || document?.storno_complete === true || nirHasStornoHistory(document);
  const nirStornableLines = document => (document?.lines || []).filter(line => line.id && Number(line.stornable_quantity || 0) > 0);
  const canNirStorno = document => !isNirReversalDocument(document) && !isCustomerReturnDocument(document) && document?.status === 'confirmed' && [true, 1, '1'].includes(document?.can_storno) && nirStornableLines(document).length > 0;
  const nirStatus = document => {
    if (isCustomerReturnDocument(document)) return ['RETUR CLIENT', 'green'];
    if (isNirReversalDocument(document)) return ['RETUR FURNIZOR', 'red'];
    if (document?.status === 'draft') return ['CIORNA', 'amber'];
    if (document?.status === 'confirmed' || document?.status === 'reversed') return ['RECEPȚIE', 'green'];
    return [String(document?.status || '').toUpperCase(), 'gray'];
  };
  const nirUiIcon = kind => ({
    document: '<svg viewBox="0 0 24 24"><path d="M7 3h7l4 4v14H7z"/><path d="M14 3v5h5M10 12h5m-5 4h5"/></svg>',
    supplier: '<svg viewBox="0 0 24 24"><path d="M4 21V8l8-5 8 5v13M8 21v-8h8v8M8 9h.01M12 9h.01M16 9h.01"/></svg>',
    calendar: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18"/></svg>',
    currency: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M15 8.5c-.8-.7-1.7-1-3-1-1.7 0-3 1-3 2.3 0 3.5 6 1.7 6 5 0 1.4-1.3 2.4-3.1 2.4-1.4 0-2.5-.4-3.4-1.2M12 5.5v13"/></svg>',
    product: '<svg viewBox="0 0 24 24"><path d="m4 7 8-4 8 4-8 4zM4 7v10l8 4 8-4V7M12 11v10"/></svg>',
    check: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5m4-5v5"/></svg>',
    download: '<svg viewBox="0 0 24 24"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 20h14"/></svg>',
    reverse: '<svg viewBox="0 0 24 24"><path d="M4 9V4m0 0h5M4 4l4.2 4.2A7.5 7.5 0 1 1 6 15"/><path d="M9 12h6"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg>',
  }[kind] || '');
  const nirStepBadge = (number, kind) => `<b class="shop-nir-step-badge">${nirUiIcon(kind)}<i>${number}</i></b>`;

  async function loadNirs(page = state.pages.nirs || 1, options = {}) {
    const requestId = ++state.nirRegistryRequestId;
    const registryHost = $('shop-nir-registry');
    if (registryHost && !options.quiet) {
      registryHost.classList.add('is-loading');
      registryHost.setAttribute('aria-busy', 'true');
    } else if (!registryHost) {
      loading('shop-nirs-content', 'Se incarca registrul NIR...');
    }
    try {
      const bootstrap = state.nirBootstrapped
        ? Promise.resolve(null)
        : Promise.all([window.SHOP_API.getNirPermissions(), window.SHOP_API.listWarehouses(), window.SHOP_API.searchSuppliers('')]);
      const [registry, lookups] = await Promise.all([
        window.SHOP_API.listNirs({ page, page_size: state.pageSizes.nirs, search: state.nirSearch, status: state.nirStatus }),
        bootstrap,
      ]);
      if (requestId !== state.nirRegistryRequestId) return;
      state.nirs = Array.isArray(registry.items) ? registry.items : [];
      state.nirRegistry = registry;
      if (lookups) {
        const [permissions, warehouses, suppliers] = lookups;
        state.nirPermissions = (Array.isArray(permissions.permissions) ? permissions.permissions : []).filter(permission => !SMARTBILL_INVENTORY_AUTHORITY || !['NIR_CREATE', 'NIR_EDIT_DRAFT', 'NIR_CONFIRM', 'NIR_REVERSE', 'NIR_STORNO'].includes(permission));
        state.nirWarehouses = Array.isArray(warehouses) ? warehouses : [];
        state.suppliers = Array.isArray(suppliers) ? suppliers : [];
        state.nirBootstrapped = true;
      }
      state.pages.nirs = Number(registry.page || 1);
      renderNirs();
    } catch (error) {
      if (requestId !== state.nirRegistryRequestId) return;
      if ($('shop-nir-registry') && !options.quiet) $('shop-nir-registry').innerHTML = empty('Registrul NIR nu s-a putut încărca', error.message || 'Încearcă din nou.');
      else failure('shop-nirs-content', error);
    } finally {
      if (requestId === state.nirRegistryRequestId) {
        $('shop-nir-registry')?.classList.remove('is-loading');
        $('shop-nir-registry')?.removeAttribute('aria-busy');
      }
    }
  }

  function renderNirs() {
    const registry = state.nirRegistry || { page: 1, total_pages: 1, total: state.nirs.length };
    const cards = state.nirs.map((document, index) => {
      const [label, tone] = nirStatus(document);
      const number = document.nir_number || document.temporary_number;
      const counterparty = isCustomerReturnDocument(document) ? (document.customer_name || 'Client') : supplierDisplayName(document, 'Furnizor neselectat');
      const invoiceKind = isCustomerReturnDocument(document) ? 'Factura retur' : 'Factura';
      return `<article role="button" tabindex="0" aria-label="Deschide ${esc(number)}" class="shop-nir-registry-card ${tone}" data-nir-open="${esc(document.id)}" style="--nir-index:${index}"><span class="shop-nir-card-mark"></span><span class="shop-nir-card-icon"><i></i>${nirUiIcon('document')}</span><span class="shop-nir-card-copy"><small>${esc(number)}</small><strong>${esc(counterparty)}</strong><span class="shop-nir-card-meta"><em>${nirUiIcon('calendar')} ${esc(document.nir_date || document.reception_date)} · ${esc(String(document.nir_time || document.reception_time || '').slice(0, 5) || '—')}</em><em>${nirUiIcon('product')} ${Number(document.line_count || 0)} produse</em><em>${nirUiIcon('document')} ${invoiceKind} ${esc(document.supplier_invoice_series || '')} ${esc(document.supplier_invoice_number || '—')}</em></span></span><span class="shop-nir-card-right"><b class="shop-nir-state ${tone}">${esc(document.operation_label || label)}</b>${nirCan('NIR_VIEW_COSTS') ? `<strong>${money(document.grand_total_ron || 0)}</strong>` : ''}<small>${esc(document.currency || 'RON')}</small><span class="shop-nir-card-actions"><button type="button" class="shop-nir-bundle-download" data-nir-bundle-download="${esc(document.id)}" aria-label="Descarcă toate fișierele pentru ${esc(number)}" title="Descarcă PDF, Excel și documente"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="shop-nir-download-arrow" d="M12 3v11m0 0 4-4m-4 4-4-4"/><path d="M5 17v3h14v-3"/></svg></button><i aria-hidden="true">›</i></span></span></article>`;
    }).join('');
    const emptyRegistry = `<div class="shop-nir-empty-modern"><span class="shop-nir-empty-orb"><i></i>${nirUiIcon('document')}</span><div><small>REGISTRU NIR ISTORIC</small><strong>Niciun NIR pentru filtrul ales</strong><p>${state.nirSearch ? 'Nu am găsit un document care să corespundă căutării.' : 'NIR-urile noi se gestionează exclusiv în SmartBill.'}</p></div></div>`;
    const summary = `<div><span class="shop-nir-summary-icon">${nirUiIcon('document')}</span><small>TOTAL DOCUMENTE</small><strong>${Number(registry.total || 0)}</strong><span>in registrul central</span></div><div class="draft"><span class="shop-nir-summary-icon">${nirUiIcon('calendar')}</span><small>CIORNE IN PAGINA</small><strong>${state.nirs.filter(item => item.status === 'draft').length}</strong><span>fara impact in stoc</span></div><div class="confirmed"><span class="shop-nir-summary-icon">${nirUiIcon('check')}</span><small>CONFIRMATE IN PAGINA</small><strong>${state.nirs.filter(item => !isNirReversalDocument(item) && (item.status === 'confirmed' || item.status === 'reversed')).length}</strong><span>cu evaluare contabila</span></div>`;
    const filters = [['', 'Toate'], ['draft', 'Ciorne'], ['confirmed', 'Confirmate'], ['storno', 'Stornate']].map(([value, label]) => `<button type="button" data-nir-filter="${value}" class="${state.nirStatus === value ? 'active' : ''}">${label}</button>`).join('');
    const pagination = `<button type="button" data-nir-page="${Number(registry.page) - 1}" ${Number(registry.page) <= 1 ? 'disabled' : ''}>‹</button><span>Pagina <b>${Number(registry.page)}</b> din <b>${Number(registry.total_pages || 1)}</b></span><button type="button" data-nir-page="${Number(registry.page) + 1}" ${Number(registry.page) >= Number(registry.total_pages || 1) ? 'disabled' : ''}>›</button>`;
    const root = $('shop-nirs-content');
    const firstRender = !$('shop-nir-search');
    if (firstRender) {
      root.innerHTML = `<section class="shop-nir-onboarding smartbill-authority"><div><span>ARHIVĂ ISTORICĂ · DOAR CITIRE</span><strong>Gestiunea contabilă este exclusiv în SmartBill</strong><small>NIR-urile, FIFO și intrările/ieșirile noi nu mai sunt create sau modificate în Cubis.</small></div><ol><li><i>${nirUiIcon('document')}</i><b>1</b><span>Consultare</span></li><li><i>${nirUiIcon('search')}</i><b>2</b><span>Căutare</span></li><li><i>${nirUiIcon('download')}</i><b>3</b><span>Export</span></li></ol></section><section class="shop-nir-summary" id="shop-nir-summary">${summary}</section><div class="shop-nir-toolbar-row"><section class="shop-nir-toolbar"><label><span class="shop-nir-search-icon">${nirUiIcon('search')}</span><input id="shop-nir-search" type="search" value="${esc(state.nirSearch)}" placeholder="Caută după NIR, factură, furnizor sau CUI" autocomplete="off" /></label><div id="shop-nir-filters">${filters}</div></section><button type="button" class="shop-nir-registry-download-open" id="shop-nir-registry-download-open"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11m0 0 4-4m-4 4-4-4M5 17v3h14v-3"/></svg><span>Export</span></button></div><section class="shop-nir-registry" id="shop-nir-registry">${cards || emptyRegistry}</section><nav class="shop-nir-pagination" id="shop-nir-pagination">${pagination}</nav>`;
      const search = $('shop-nir-search');
      $('shop-nir-registry-download-open')?.addEventListener('click', openNirRegistryDownloadDialog);
      search?.addEventListener('input', event => {
        state.nirSearch = event.currentTarget.value;
        clearTimeout(state.nirSearchTimer);
        state.nirSearchTimer = setTimeout(() => { state.pages.nirs = 1; void loadNirs(1); }, 320);
      });
      search?.addEventListener('keydown', event => {
        if (event.key !== 'Enter') return;
        event.preventDefault(); clearTimeout(state.nirSearchTimer); state.pages.nirs = 1; void loadNirs(1);
      });
    } else {
      $('shop-nir-summary').innerHTML = summary;
      $('shop-nir-filters').innerHTML = filters;
      $('shop-nir-registry').innerHTML = cards || emptyRegistry;
      $('shop-nir-pagination').innerHTML = pagination;
    }
    root.querySelectorAll('[data-nir-filter]').forEach(button => button.addEventListener('click', () => { state.nirStatus = button.dataset.nirFilter || ''; state.pages.nirs = 1; void loadNirs(1); }));
    root.querySelectorAll('[data-nir-page]').forEach(button => button.addEventListener('click', () => void loadNirs(Number(button.dataset.nirPage || 1))));
    root.querySelectorAll('[data-nir-bundle-download]').forEach(button => button.addEventListener('click', event => {
      event.stopPropagation();
      void downloadNirBundle(button.dataset.nirBundleDownload, button);
    }));
    root.querySelectorAll('[data-nir-open]').forEach(card => {
      card.addEventListener('click', event => { if (!event.target.closest('[data-nir-bundle-download]')) void openNir(card.dataset.nirOpen); });
      card.addEventListener('keydown', event => { if (event.key !== 'Enter' && event.key !== ' ') return; event.preventDefault(); void openNir(card.dataset.nirOpen); });
    });
    root.querySelector('[data-nir-empty-create]')?.addEventListener('click', () => void createNir());
  }

  async function createNir() {
    if (SMARTBILL_INVENTORY_AUTHORITY) return toast('NIR-urile noi se gestionează exclusiv în SmartBill.', 'error');
    if (state.nirCreateInFlight || state.nirSaving) return;
    state.nirCreateInFlight = true;
    try {
      if (!state.nirWarehouses.length) state.nirWarehouses = await window.SHOP_API.listWarehouses();
      const warehouse = state.nirWarehouses.find(item => item.is_default) || state.nirWarehouses[0];
      const date = nirToday();
      const time = nirNowTime();
      state.nirEditor = {
        id: `local-nir-${Date.now()}`, temporary_number: 'NIR nesalvat', nir_number: null, status: 'draft',
        supplier_id: null, supplier_name: null, warehouse_id: warehouse?.id || '', reception_location_id: null, reception_location: null, supplier_invoice_series: null,
        supplier_invoice_number: null, supplier_invoice_date: date, nir_date: date, nir_time: time, reception_date: date, reception_time: time,
        currency: 'RON', exchange_rate: '1', exchange_rate_date: date, notes: null, source_type: 'manual',
        row_version: 0, confirmed_at: null, confirmed_by: null, reversed_at: null, reversed_by: null,
        lines: [blankNirLine()], attachments: [], permissions: state.nirPermissions,
      };
      state.nirPendingFiles = [];
      state.nirEditRevision = 0;
      state.nirCorrectionOriginal = null;
      renderNirEditor(); openModal('shop-nir-modal');
    } catch (error) { toast(error.message || 'Editorul NIR nu a putut fi deschis.', 'error'); }
    finally { setTimeout(() => { state.nirCreateInFlight = false; }, 350); }
  }

  async function openNir(id) {
    try {
      state.nirEditor = await window.SHOP_API.getNir(id);
      state.nirPendingFiles = [];
      state.nirEditRevision = 0;
      state.nirCorrectionOriginal = null;
      renderNirEditor(); openModal('shop-nir-modal');
      if (state.nirEditor.status !== 'draft') void loadNirAccountingDetails();
    } catch (error) { toast(error.message || 'NIR-ul nu a putut fi deschis.', 'error'); }
  }

  function nirInput(label, field, value, options = '') { return `<label>${label}<input data-nir-field="${field}" value="${esc(value ?? '')}" ${options} /></label>`; }
  function nirDateTimeInput(label, prefix, date, time, editable) { const value = date ? `${date}T${String(time || '00:00').slice(0, 5)}` : ''; return `<label class="shop-nir-datetime-field"><span>${label}</span><span class="shop-nir-datetime-control">${nirUiIcon('calendar')}<input data-nir-datetime="${prefix}" type="datetime-local" step="60" value="${esc(value)}" ${editable ? '' : 'disabled'} /></span><small>Alege data si ora din acelasi selector</small></label>`; }
  function updateNirLiveCalculations(lineIndex = null) {
    const document = state.nirEditor;
    const editor = $('shop-nir-editor');
    if (!document || !editor) return;
    const lineTotals = (document.lines || []).map(line => nirLocalLineTotals(line, document.exchange_rate));
    if (lineIndex !== null && document.lines?.[lineIndex]) {
      const line = document.lines[lineIndex];
      const totals = lineTotals[lineIndex];
      const row = editor.querySelectorAll('.shop-nir-line')[lineIndex];
      const summaryQuantity = row?.querySelector('.shop-nir-summary-facts>b');
      const summaryTotal = row?.querySelector('.shop-nir-summary-facts>strong');
      const lineTotal = row?.querySelector('.shop-nir-line-total span:first-child strong');
      const unitCost = row?.querySelector('.shop-nir-line-total span:last-child b');
      const unitPriceInput = row?.querySelector('[data-nir-line-field="unit_price"]');
      const netInput = row?.querySelector('[data-nir-line-field="line_net"]');
      const vatInput = row?.querySelector('[data-nir-line-field="line_vat"]');
      const grossInput = row?.querySelector('[data-nir-line-field="line_total"]');
      if (summaryQuantity) summaryQuantity.textContent = `${line.accepted_quantity || 0} ${line.stock_unit || 'buc'}`;
      if (summaryTotal) summaryTotal.textContent = money(totals.totalRon);
      if (lineTotal) lineTotal.textContent = money(totals.totalRon);
      if (unitCost) unitCost.textContent = `${money(totals.inventoryUnitCostRon)}/u`;
      if (unitPriceInput && window.document.activeElement !== unitPriceInput && line.price_entry_mode !== 'unit_net') unitPriceInput.value = nirEditableDecimal(totals.unitPrice, 6);
      if (netInput && window.document.activeElement !== netInput && !['line_net', 'line_vat'].includes(line.price_entry_mode)) netInput.value = nirEditableDecimal(totals.net);
      if (vatInput && window.document.activeElement !== vatInput && line.price_entry_mode !== 'line_vat') vatInput.value = nirEditableDecimal(totals.vat);
      if (grossInput && window.document.activeElement !== grossInput && line.price_entry_mode !== 'line_gross') grossInput.value = nirEditableDecimal(totals.total);
    }
    const quantities = (document.lines || []).reduce((summary, line, index) => ({
      invoiced: summary.invoiced + Number(line.invoiced_quantity || 0),
      received: summary.received + Number(line.received_quantity || 0),
      accepted: summary.accepted + Number(line.accepted_quantity || 0),
      stock: summary.stock + Number(lineTotals[index]?.stockQuantity || 0),
    }), { invoiced: 0, received: 0, accepted: 0, stock: 0 });
    const quantityValues = [quantities.invoiced, quantities.received, quantities.accepted, quantities.stock];
    editor.querySelectorAll('.shop-nir-editor-section.review .shop-nir-quantity-summary>span strong').forEach((element, index) => {
      element.textContent = Number(quantityValues[index] || 0).toLocaleString('ro-RO');
    });
    const documentTotals = lineTotals.reduce((total, line) => ({
      netRon: total.netRon + line.netRon,
      vatRon: total.vatRon + line.vatRon,
      totalRon: total.totalRon + line.totalRon,
    }), { netRon: 0, vatRon: 0, totalRon: 0 });
    const totalValues = [documentTotals.netRon, documentTotals.vatRon, documentTotals.totalRon];
    editor.querySelectorAll('.shop-nir-editor-section.review .shop-nir-totals>span strong').forEach((element, index) => {
      element.textContent = money(totalValues[index] || 0);
    });
  }
  function renderCustomerReturnSupplierOrigins(document) {
    const origins = Array.isArray(document?.supplier_return_origins) ? document.supplier_return_origins : [];
    if (document?.document_kind !== 'customer_return' || !origins.length) return '';
    const cards = origins.map((origin, originIndex) => {
      const lines = (origin.lines || []).map(line => `<article class="shop-nir-return-origin-line"><span>${nirUiIcon('product')}</span><div><strong>${esc(line.product_name || 'Produs')}</strong><small>${esc(line.product_sku || 'Fără SKU')} · revenite ${esc(quantity(line.returned_stock_quantity))} · deja trimise ${esc(quantity(line.supplier_returned_stock_quantity))}</small></div><b>${esc(quantity(line.available_quantity))} ${esc(line.purchase_unit || 'buc')}</b></article>`).join('');
      const invoice = [origin.original_invoice?.series, origin.original_invoice?.number].filter(Boolean).join(' / ') || '—';
      return `<section class="shop-nir-return-origin-card"><header><div><small>NIR ORIGINAL · ${esc(origin.original_nir_number || '—')}</small><strong>${esc(origin.supplier_display_name || 'Furnizor')}</strong><span>Factura ${esc(invoice)} · ${esc(origin.original_invoice?.date || 'fără dată')}</span></div><b>${esc(quantity(origin.available_stock_quantity))}<small>BUC. DISPONIBILE</small></b></header><div>${lines}</div><button type="button" data-nir-supplier-return="${originIndex}" ${!origin.can_start_supplier_return || !nirCan('NIR_REVERSE') ? 'disabled' : ''}>${nirUiIcon('reverse')}<span><strong>${origin.can_start_supplier_return ? 'Pregătește returul către furnizor' : 'Cantitățile au fost deja procesate'}</strong><small>Stornează NIR-ul original numai pentru produsele revenite</small></span><i>→</i></button></section>`;
    }).join('');
    return `<section class="shop-nir-return-lineage"><header><span>${nirUiIcon('reverse')}</span><div><small>TRASABILITATEA LOTULUI PĂSTRATĂ</small><strong>Retur către furnizor</strong><p>Fiecare cantitate revenită de la client este legată permanent de recepția și costul ei original.</p></div></header><div class="shop-nir-return-origin-list">${cards}</div></section>`;
  }

  async function openSupplierReturnFromCustomerReturn(originIndex) {
    const customerReturn = state.nirEditor;
    const origin = customerReturn?.supplier_return_origins?.[originIndex];
    if (!customerReturn || !origin?.can_start_supplier_return || state.nirReversing) return;
    try {
      const original = await window.SHOP_API.getNir(origin.original_nir_id);
      const availableByLine = new Map((origin.lines || []).map(line => [String(line.original_nir_line_id), String(line.available_quantity || '0')]));
      const constrained = { ...original, can_storno: true, lines: (original.lines || []).map(line => ({ ...line, stornable_quantity: availableByLine.get(String(line.id || '')) || '0' })) };
      openNirReverseDialog(constrained, { customerReturnNirId: customerReturn.id });
    } catch (error) {
      toast(error.message || 'Recepția originală nu a putut fi deschisă.', 'error');
    }
  }

  function renderNirEditor() {
    const activeInput = window.document.activeElement;
    const focusSnapshot = activeInput?.matches?.('[data-nir-line-field], [data-nir-field], [data-nir-datetime]') ? {
      line: activeInput.dataset.nirLine,
      lineField: activeInput.dataset.nirLineField,
      field: activeInput.dataset.nirField,
      datetime: activeInput.dataset.nirDatetime,
      start: activeInput.selectionStart,
      end: activeInput.selectionEnd,
    } : null;
    const document = state.nirEditor; if (!document) return;
    const correctionEditing = Boolean(state.nirCorrectionOriginal);
    const correctionActionsLocked = isNirCorrectionLocked(document);
    const editable = !SMARTBILL_INVENTORY_AUTHORITY && !correctionActionsLocked && (document.status === 'draft' || correctionEditing);
    const [statusLabel, statusTone] = nirStatus(document);
    $('shop-nir-title').textContent = document.nir_number || document.temporary_number;
    $('shop-nir-status').textContent = statusLabel; $('shop-nir-status').className = `shop-nir-status ${statusTone}`;
    const supplierOptions = `<option value="">Selecteaza furnizorul</option>${state.suppliers.map(supplier => `<option value="${esc(supplier.id)}" ${supplier.id === document.supplier_id ? 'selected' : ''}>${esc(supplierDisplayName(supplier))}${supplier.name !== supplierDisplayName(supplier) ? ` · ${esc(supplier.name)}` : ''}${supplier.cui ? ` · ${esc(supplier.cui)}` : ''}</option>`).join('')}`;
    const warehouseOptions = state.nirWarehouses.map(warehouse => `<option value="${esc(warehouse.id)}" ${warehouse.id === document.warehouse_id ? 'selected' : ''}>${esc(warehouse.name)}</option>`).join('');
    const lines = (document.lines || []).map((line, index) => renderNirLine(line, index, editable)).join('');
    const attachmentKind = (name, mime = '') => { const extension = String(name || '').split('.').pop().toUpperCase(); if (String(mime).startsWith('image/') || ['JPG', 'JPEG', 'PNG', 'WEBP'].includes(extension)) return `Imagine ${extension || ''}`.trim(); if (extension === 'PDF') return 'Factura PDF'; if (extension === 'XLSX') return 'Fisier Excel'; if (extension === 'XML') return 'Fisier XML'; return `Document ${extension || ''}`.trim(); };
    const attachments = (document.attachments || []).map(file => `<article class="shop-nir-attachment saved"><span>${nirUiIcon('document')}</span><div><strong>${esc(attachmentKind(file.original_name, file.mime_type))}</strong><small title="${esc(file.original_name)}">${esc(file.original_name)}</small><em>Salvat · ${esc(file.extraction_status)} · ${(Number(file.file_size || 0) / 1024).toFixed(0)} KB</em></div><button type="button" class="shop-nir-attachment-download" data-nir-attachment-download="${esc(file.id)}" aria-label="Descarca ${esc(file.original_name)}" title="Descarca documentul">${nirUiIcon('download')}</button></article>`).join('');
    const pendingAttachments = state.nirPendingFiles.map((file, index) => `<article class="shop-nir-attachment pending"><span>${nirUiIcon('document')}</span><div><strong>${esc(attachmentKind(file.name, file.type))}</strong><small title="${esc(file.name)}">${esc(file.name)}</small><em>In asteptarea salvarii · ${(Number(file.size || 0) / 1024).toFixed(0)} KB</em></div>${editable ? `<button type="button" data-nir-pending-remove="${index}" aria-label="Elimina documentul" title="Elimina documentul">${nirUiIcon('close')}</button>` : ''}</article>`).join('');
    const liveLineTotals = (document.lines || []).map(line => nirLocalLineTotals(line, document.exchange_rate));
    const liveDocumentTotals = liveLineTotals.reduce((total, line) => ({ netRon: total.netRon + line.netRon, vatRon: total.vatRon + line.vatRon, totalRon: total.totalRon + line.totalRon }), { netRon: 0, vatRon: 0, totalRon: 0 });
    const quantities = (document.lines || []).reduce((summary, line, index) => ({ invoiced: summary.invoiced + Number(line.invoiced_quantity || 0), received: summary.received + Number(line.received_quantity || 0), accepted: summary.accepted + Number(line.accepted_quantity || 0), stock: summary.stock + (editable ? liveLineTotals[index].stockQuantity : Number(line.stock_quantity || 0)) }), { invoiced: 0, received: 0, accepted: 0, stock: 0 });
    const displayedTotals = editable ? liveDocumentTotals : { netRon: Number(document.subtotal_ron || 0), vatRon: Number(document.vat_total_ron || 0), totalRon: Number(document.grand_total_ron || 0) };
    $('shop-nir-editor').innerHTML = `<section class="shop-nir-editor-flow"><div><small>GHID RAPID</small><strong>Completeaza NIR-ul in 5 pasi</strong><span>Urmeaza sageata: fiecare pas este desenat pe rand, apoi fluxul porneste din nou.</span></div><ol><i class="shop-nir-flow-trail" aria-hidden="true"><b></b></i><li style="--flow-index:0"><i>${nirUiIcon('supplier')}</i><b>1</b><span>Furnizor</span></li><li style="--flow-index:1"><i>${nirUiIcon('calendar')}</i><b>2</b><span>Receptie</span></li><li style="--flow-index:2"><i>${nirUiIcon('currency')}</i><b>3</b><span>Moneda</span></li><li style="--flow-index:3"><i>${nirUiIcon('product')}</i><b>4</b><span>Produse</span></li><li style="--flow-index:4"><i>${nirUiIcon('check')}</i><b>5</b><span>Verificare</span></li></ol></section>
      <div class="shop-nir-editor-grid">
        <section class="shop-nir-editor-section supplier"><header>${nirStepBadge('01', 'supplier')}<span><strong>Alege furnizorul</strong><small>Identifica firma si factura primita</small></span></header><p class="shop-nir-step-help"><b>1</b>Selecteaza furnizorul, apoi completeaza datele facturii.</p><div class="shop-nir-supplier-line"><label>Denumire furnizor *<select data-nir-field="supplier_id" ${editable ? '' : 'disabled'}>${supplierOptions}</select></label>${editable && nirCan('SUPPLIER_CREATE') ? '<button type="button" id="shop-nir-new-supplier">+ Furnizor nou</button>' : ''}</div><div class="shop-commerce-columns three">${nirInput('Serie factura', 'supplier_invoice_series', document.supplier_invoice_series, editable ? '' : 'disabled')}${nirInput('Numar factura *', 'supplier_invoice_number', document.supplier_invoice_number, editable ? 'required' : 'disabled')}${nirInput('Data facturii *', 'supplier_invoice_date', document.supplier_invoice_date, `type="date" ${editable ? '' : 'disabled'}`)}</div></section>
        <section class="shop-nir-editor-section reception"><header>${nirStepBadge('02', 'calendar')}<span><strong>Stabileste receptia</strong><small>Alege data, ora și gestiunea</small></span></header><p class="shop-nir-step-help"><b>2</b>Data, ora și gestiunea stabilesc exact intrarea mărfii.</p><div class="shop-nir-reception-fields">${nirDateTimeInput('Data si ora NIR *', 'nir', document.nir_date, document.nir_time, editable)}${nirDateTimeInput('Data si ora receptiei *', 'reception', document.reception_date, document.reception_time, editable)}<label>Gestiune *<select data-nir-field="warehouse_id" ${editable ? '' : 'disabled'}>${warehouseOptions}</select></label></div></section>
        <section class="shop-nir-editor-section currency"><header>${nirStepBadge('03', 'currency')}<span><strong>Seteaza moneda</strong><small>Cursul si etichetele de pret se adapteaza automat</small></span></header><p class="shop-nir-step-help"><b>3</b>Alege moneda din lista. Pentru valuta preluam automat cursul oficial BNR, dar il poti modifica.</p><div class="shop-commerce-columns three">${nirCurrencyPicker(document.currency, editable)}${nirInput(`Curs ${esc(document.currency || 'RON')}/RON *`, 'exchange_rate', document.exchange_rate, `type="number" min="0.00000001" step="0.00000001" placeholder="${state.nirRateLoading === document.currency ? 'Se preia de la BNR...' : 'Curs in lei'}" ${editable && document.currency !== 'RON' ? '' : 'disabled'}`)}${nirInput('Data cursului BNR', 'exchange_rate_date', document.exchange_rate_date, `type="date" ${editable && document.currency !== 'RON' ? '' : 'disabled'}`)}</div><p class="shop-nir-bnr-note">${document.currency === 'RON' ? `${nirUiIcon('check')} RON: curs fix 1, data cursului este data facturii.` : state.nirRateLoading === document.currency ? `${nirUiIcon('currency')} Se preia cursul oficial BNR...` : `${nirUiIcon('check')} Curs BNR din ${esc(document.exchange_rate_date || 'data facturii')} · totalurile si costul contabil sunt calculate in lei.`}</p></section>
      </div>
      <section class="shop-nir-editor-section documents ${editable ? '' : 'is-confirmed'}"><header><b class="shop-nir-step-badge optional">${nirUiIcon('document')}<i>+</i></b><span><strong>Documente furnizor</strong><small>${editable ? 'Le poti alege acum; sunt incarcate numai cand apesi Salveaza' : `${(document.attachments || []).length} documente salvate impreuna cu acest NIR`}</small></span>${editable ? '<button type="button" id="shop-nir-import">Alege documente</button>' : (document.attachments || []).length ? `<button type="button" id="shop-nir-download-all">${nirUiIcon('download')} Descarca toate</button>` : ''}</header><div class="shop-nir-attachments shop-nir-dropzone ${editable ? '' : 'is-confirmed'}" role="${editable ? 'button' : 'group'}" tabindex="${editable ? '0' : '-1'}" aria-label="${editable ? 'Adauga documentele furnizorului' : 'Documentele furnizorului'}">${editable ? `<div class="shop-nir-drop-hint"><span><i></i>${nirUiIcon('document')}</span><div><strong>Trage factura aici</strong><small>Documentele raman local pana apesi Salveaza ciorna</small><em>PDF · JPG · PNG · WEBP · XLSX · XML</em></div></div>` : ''}${attachments || pendingAttachments ? `<div class="shop-nir-attachment-list">${attachments}${pendingAttachments}</div>` : '<p>Nu exista documente atasate acestui NIR.</p>'}</div></section>
      <section class="shop-nir-editor-section lines"><header>${nirStepBadge('04', 'product')}<span><strong>Produsele din factura</strong><small>Fiecare rand reprezinta un produs primit de la furnizor.</small></span>${editable ? '<button type="button" id="shop-nir-add-line">+ Produs</button>' : ''}</header><div class="shop-nir-lines-intro"><strong>${nirUiIcon('product')}<span><small>ORDINEA COMPLETARII</small>Urmeaza traseul de la stanga la dreapta</span></strong><ol><li><i>1</i><span><b>Alege produsul</b><small>cauta sau asociaza articolul</small></span></li><em>→</em><li><i>2</i><span><b>Scrie cantitatea</b><small>cat ai primit efectiv</small></span></li><em>→</em><li><i>3</i><span><b>Completeaza pretul</b><small>costul din factura</small></span></li></ol></div><div id="shop-nir-lines" class="shop-nir-line-list">${lines || '<p class="shop-nir-no-lines">Adauga cel putin un produs.</p>'}</div></section>
      <section class="shop-nir-editor-section review"><header>${nirStepBadge('05', 'check')}<span><strong>Verifica documentul</strong><small>Ultimul control inainte ca marfa sa intre in gestiune</small></span><em class="shop-nir-review-ready">${nirUiIcon('check')} GATA DE VERIFICARE</em></header><p class="shop-nir-review-guide"><b>05</b><span><strong>Compara cantitatile, apoi verifica valoarea finala.</strong><small>Daca exista diferente, corecteaza pozitia produsului inainte de confirmare.</small></span></p><section class="shop-nir-quantity-summary"><span><i>${nirUiIcon('document')}</i><b><small>FACTURAT</small><strong>${quantities.invoiced.toLocaleString('ro-RO')}</strong><em>unitati pe factura</em></b></span><span><i>${nirUiIcon('calendar')}</i><b><small>RECEPTIONAT</small><strong>${quantities.received.toLocaleString('ro-RO')}</strong><em>unitati numarate</em></b></span><span class="accepted"><i>${nirUiIcon('check')}</i><b><small>ACCEPTAT</small><strong>${quantities.accepted.toLocaleString('ro-RO')}</strong><em>unitati conforme</em></b></span><span class="stock"><i>${nirUiIcon('product')}</i><b><small>INTRA EFECTIV IN STOC</small><strong>${quantities.stock.toLocaleString('ro-RO')}</strong><em>cantitatea finala</em></b></span></section>${nirCan('NIR_VIEW_COSTS') ? `<section class="shop-nir-totals"><span><i>${nirUiIcon('currency')}</i><b><small>VALOARE FARA TVA</small><strong>${money(displayedTotals.netRon)}</strong><em>Baza de calcul</em></b></span><span><i>${nirUiIcon('document')}</i><b><small>TVA</small><strong>${money(displayedTotals.vatRon)}</strong><em>Valoarea taxei</em></b></span><span class="grand"><i>${nirUiIcon('check')}</i><b><small>TOTAL CONTABIL RON</small><strong>${money(displayedTotals.totalRon)}</strong><em>Valoarea care va fi confirmata</em></b></span></section>` : ''}<label class="shop-nir-review-notes"><span><b>Observatii interne</b><small>Optional · noteaza diferente, explicatii sau detalii utile pentru contabilitate</small></span><textarea data-nir-field="notes" rows="3" placeholder="Exemplu: ambalaj deteriorat, diferenta explicata de furnizor..." ${editable ? '' : 'disabled'}>${esc(document.notes || '')}</textarea></label></section><section id="shop-nir-accounting-details" class="shop-nir-accounting-details" ${editable ? 'hidden' : ''}><div class="shop-commerce-loading">Se incarca miscarile de stoc...</div></section>`;
    if (!editable) {
      const accounting = $('shop-nir-accounting-details');
      accounting?.insertAdjacentHTML('beforebegin', renderCustomerReturnSupplierOrigins(document));
      $('shop-nir-editor').querySelectorAll('[data-nir-supplier-return]').forEach(button => button.addEventListener('click', () => void openSupplierReturnFromCustomerReturn(Number(button.dataset.nirSupplierReturn))));
    }
    $('shop-nir-save').hidden = !editable || correctionEditing; $('shop-nir-confirm').hidden = !editable || correctionEditing; $('shop-nir-confirm').disabled = !nirCan('NIR_CONFIRM');
    $('shop-nir-delete').hidden = !editable || correctionEditing || !nirCan('NIR_EDIT_DRAFT');
    $('shop-nir-reverse-trigger').hidden = !canNirStorno(document) || document.status !== 'confirmed' || correctionEditing || !nirCan('NIR_REVERSE');
    $('shop-nir-correct').hidden = correctionActionsLocked || !(document.status === 'confirmed' || correctionEditing) || !nirCan('NIR_EDIT_DRAFT') || !nirCan('NIR_CONFIRM');
    $('shop-nir-correct').classList.toggle('is-correction-save', correctionEditing);
    $('shop-nir-correct').querySelector('span').textContent = correctionEditing ? 'Corecteaza NIR' : 'Editeaza NIR';
    $('shop-nir-export-pdf').hidden = editable || !nirCan('NIR_EXPORT'); $('shop-nir-export-xlsx').hidden = editable || !nirCan('NIR_EXPORT');
    wireNirEditor(editable);
    wireNirSummaryImages();
    if (focusSnapshot) requestAnimationFrame(() => {
      const candidates = [...$('shop-nir-editor').querySelectorAll('[data-nir-line-field], [data-nir-field], [data-nir-datetime]')];
      const target = candidates.find(item => focusSnapshot.lineField
        ? item.dataset.nirLine === focusSnapshot.line && item.dataset.nirLineField === focusSnapshot.lineField
        : focusSnapshot.datetime ? item.dataset.nirDatetime === focusSnapshot.datetime : item.dataset.nirField === focusSnapshot.field);
      if (!target) return;
      target.focus({ preventScroll: true });
      if (typeof target.setSelectionRange === 'function' && focusSnapshot.start !== null) target.setSelectionRange(focusSnapshot.start, focusSnapshot.end);
    });
  }

  function wireNirSummaryImages() {
    document.querySelectorAll('[data-nir-product-image]').forEach(image => {
      const host = image.closest('.shop-nir-summary-image');
      if (!host) return;
      const showImage = () => {
        if (!image.naturalWidth || !image.naturalHeight) return;
        image.hidden = false;
        host.classList.add('has-image');
        host.setAttribute('aria-label', image.alt || 'Imagine produs');
      };
      const showFallback = () => {
        host.classList.remove('has-image');
        host.setAttribute('aria-label', 'Produs fara fotografie');
        image.hidden = true;
      };
      image.addEventListener('load', showImage, { once: true });
      image.addEventListener('error', showFallback, { once: true });
      if (image.complete) (image.naturalWidth && image.naturalHeight ? showImage : showFallback)();
    });
  }

  function renderNirLine(line, index, editable) {
    const matched = Boolean(line.product_id);
    const received = line.received_quantity ?? line.accepted_quantity;
    const differs = String(line.invoiced_quantity ?? '') !== String(received ?? '') || String(received ?? '') !== String(line.accepted_quantity ?? '');
    const input = (field, value, attrs = '') => `<input data-nir-line="${index}" data-nir-line-field="${field}" value="${esc(value ?? '')}" ${attrs} ${editable ? '' : 'disabled'} />`;
    const field = (label, name, value, attrs = '') => `<label><span>${label}</span>${input(name, value, attrs)}</label>`;
    const storedDifferenceReason = line.difference_reason || (line.mismatch_reason ? 'other' : '');
    const differenceReason = storedDifferenceReason === 'rejected' ? 'other' : storedDifferenceReason;
    const differenceLabels = { shortage: 'Lipsa cantitativa', surplus: 'Surplus', damaged: 'Produs deteriorat', wrong_product: 'Produs gresit', price_difference: 'Pret diferit', vat_difference: 'TVA diferit', other: 'Alt motiv' };
    const differenceFields = differs ? `<div class="shop-nir-difference-fields"><select data-nir-line="${index}" data-nir-line-field="difference_reason" ${editable ? '' : 'disabled'}><option value="">Motivul diferentei *</option>${Object.entries(differenceLabels).map(([value, label]) => `<option value="${value}" ${differenceReason === value ? 'selected' : ''}>${label}</option>`).join('')}</select>${differenceReason === 'other' || line.difference_notes ? input('difference_notes', line.difference_notes || '', 'class="shop-nir-difference-reason" placeholder="Explicatie pentru diferenta *"') : ''}</div>` : '';
    const isStockItem = line.is_stock_item !== false && Number(line.is_stock_item ?? 1) !== 0;
    const comparison = line.price_comparison;
    const priceComparison = comparison ? `<aside class="shop-nir-price-compare ${comparison.is_significant ? 'warning' : ''}"><small>ULTIMA ACHIZITIE · ACELASI FURNIZOR</small><strong>${comparison.last_supplier ? `${money(comparison.last_supplier.unit_net_price_ron)} / unitate` : 'Fara istoric la acest furnizor'}</strong><span>Minim recent: ${comparison.recent_minimum_unit_net_price_ron ? money(comparison.recent_minimum_unit_net_price_ron) : '—'}${comparison.variance_percent !== null ? `<b>${Number(comparison.variance_percent) > 0 ? '+' : ''}${esc(comparison.variance_percent)}%</b>` : ''}</span>${comparison.is_significant ? '<em>Pretul difera semnificativ. Verifica valoarea.</em>' : ''}</aside>` : '';
    const matchLabel = ['matching_code', 'matching_name'].includes(line.resolution_status) ? 'Se verifica asocierea…' : matched ? (line.resolution_status === 'matched_code' ? 'Recunoscut dupa cod' : line.resolution_status === 'matched_name' ? 'Recunoscut dupa denumire' : 'Produs asociat') : 'Necesita asociere';
    const supplierName = supplierDisplayName(state.suppliers.find(item => item.id === state.nirEditor?.supplier_id) || state.nirEditor, 'Furnizor neselectat');
    const localTotals = nirLocalLineTotals(line, state.nirEditor?.exchange_rate);
    const lineTotal = editable ? localTotals.totalRon : Number(line.line_total_ron || 0);
    const imageLabel = matched ? 'Produs fara fotografie' : 'Produs nerecunoscut';
    const linePicture = `<span class="shop-nir-summary-image shop-nir-product-placeholder ${matched ? 'matched' : 'unmatched'}" role="img" aria-label="${imageLabel}"><span class="shop-nir-summary-image-fallback" aria-hidden="true">${nirUiIcon('product')}</span>${matched && line.product_image_url ? `<img data-nir-product-image src="${esc(line.product_image_url)}" alt="${esc(line.product_name || line.supplier_product_name || 'Imagine produs')}" aria-hidden="true" width="56" height="56" loading="lazy" decoding="async" />` : ''}</span>`;
    return `<details class="shop-nir-line ${matched ? 'matched' : 'unmatched'}" ${line._expanded || !matched || index === 0 ? 'open' : ''}>
      <summary class="shop-nir-line-summary"><span class="shop-nir-line-index">${String(index + 1).padStart(2, '0')}</span>${linePicture}<span class="shop-nir-summary-copy"><small>PRODUS DIN FACTURA</small><strong>${esc(line.product_name || line.supplier_product_name || 'Produs fara denumire')}</strong><em>${esc(line.supplier_product_code || 'Asociere dupa denumirea facturii')}</em></span><span class="shop-nir-summary-facts"><b>${esc(line.accepted_quantity || 0)} ${esc(line.stock_unit || 'buc')}</b><strong>${money(lineTotal)}</strong></span><b class="shop-nir-match ${matched ? 'ok' : 'warn'}">● ${matchLabel}</b><i class="shop-nir-line-chevron" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m7 10 5 5 5-5"/></svg></i></summary>
      <div class="shop-nir-line-details"><div class="shop-nir-line-details-inner"><div class="shop-nir-line-panels">
        <section class="shop-nir-line-panel identity"><header><span class="shop-nir-panel-icon">${nirUiIcon('product')}<i>01</i></span><div><strong>Ce produs este?</strong><small>Îl caut automat după cod, EAN sau denumirea memorată pentru furnizor.</small></div></header><div class="shop-nir-supplier-context"><small>DENUMIRE FURNIZOR</small><strong>${esc(supplierName)}</strong></div><div class="shop-nir-field-grid">${field('COD FURNIZOR', 'supplier_product_code', line.supplier_product_code, 'placeholder="Optional · ex: COD-1025" autocomplete="off"')}${field('DENUMIRE PE FACTURA', 'supplier_product_name', line.supplier_product_name, 'placeholder="Denumirea exacta de pe factura"')}</div><div class="shop-nir-code-feedback ${matched ? 'ok' : ''}" data-nir-code-state="${index}">${nirUiIcon(matched ? 'check' : 'search')}<span><b>${matched ? 'Produs recunoscut' : 'Cautare automata dupa cod sau nume'}</b><small>${matched ? esc(line.product_name || '') : 'La prima achizitie alegi produsul intern; apoi aceasta denumire se recunoaste automat la acel furnizor.'}</small></span></div><div class="shop-nir-product-link"><div><small>PRODUS INTERN</small><strong>${esc(line.product_name || 'Niciun produs asociat')}</strong><span class="${matched ? 'ok' : 'warn'}">${matched ? (line.resolution_status === 'matched_name' ? 'Denumirea furnizorului este asociata produsului intern.' : 'Codul furnizorului este asociat produsului intern.') : 'Daca nu este gasit automat, alege produsul din catalog.'}</span></div>${editable && isStockItem ? `<span class="shop-nir-line-actions"><button type="button" class="primary" data-nir-product="${index}">${matched ? 'Schimba produsul' : 'Alege produsul'}</button></span>` : ''}</div><p class="shop-nir-panel-help">SKU-ul intern este independent. Același produs poate avea coduri și denumiri diferite la fiecare furnizor.</p></section>
        <section class="shop-nir-line-panel reception"><header><span class="shop-nir-panel-icon">${nirUiIcon('calendar')}<i>02</i></span><div><strong>Verifica marfa</strong><small>Compara factura cu ce ai primit si acceptat</small></div></header><div class="shop-nir-quantities">${field('FACTURAT', 'invoiced_quantity', line.invoiced_quantity, 'type="number" min="0" step="0.0001"')}${field('RECEPTIONAT', 'received_quantity', received, 'type="number" min="0" step="0.0001"')}${field('ACCEPTAT', 'accepted_quantity', line.accepted_quantity, 'type="number" min="0" step="0.0001"')}</div><div class="shop-nir-units">${field('UM ACHIZITIE', 'purchase_unit', line.purchase_unit || 'buc', 'placeholder="buc"')}<i>→</i>${field('UM STOC', 'stock_unit', line.stock_unit || 'buc', 'placeholder="buc"')}</div>${differenceFields}</section>
        <section class="shop-nir-line-panel pricing"><header><span class="shop-nir-panel-icon">${nirUiIcon('currency')}<i>03</i></span><div><strong>Completeaza costul</strong><small>Pretul, valorile fara/cu TVA si costul pozitiei</small></div></header><div class="shop-nir-price-fields">${field(`PRET UNITAR · ${esc(state.nirEditor?.currency || 'RON')}`, 'unit_price', editable && line.price_entry_mode !== 'unit_net' ? nirEditableDecimal(localTotals.unitPrice, 6) : line.unit_price, 'type="number" min="0" step="0.000001"')}${field('DISCOUNT %', 'discount_percent', line.discount_percent, 'type="number" min="0" max="100" step="0.01"')}${field('TVA %', 'vat_rate', line.vat_rate, 'type="number" min="0" max="100" step="0.01"')}${field('COST SUPLIMENTAR RON', 'allocated_cost_ron', line.allocated_cost_ron || '0', 'type="number" min="0" step="0.01"')}${field(`VALOARE FARA TVA · ${esc(state.nirEditor?.currency || 'RON')}`, 'line_net', editable && ['line_net', 'line_vat'].includes(line.price_entry_mode) ? line.line_net || '0' : nirEditableDecimal(localTotals.net), 'type="number" min="0" step="0.01"')}${field(`VALOARE TVA · ${esc(state.nirEditor?.currency || 'RON')}`, 'line_vat', editable && line.price_entry_mode === 'line_vat' ? line.line_vat || '0' : nirEditableDecimal(localTotals.vat), 'type="number" min="0" step="0.01"')}${field(`VALOARE CU TVA · ${esc(state.nirEditor?.currency || 'RON')}`, 'line_total', editable && line.price_entry_mode === 'line_gross' ? line.line_total || '0' : nirEditableDecimal(localTotals.total), 'type="number" min="0" step="0.01"')}</div><div class="shop-nir-line-total"><span><small>TOTAL POZITIE</small><strong>${money(editable ? localTotals.totalRon : line.line_total_ron || 0)}</strong></span><span><small>COST UNITAR CONTABIL</small><b>${money(editable ? localTotals.inventoryUnitCostRon : line.inventory_unit_cost_ron || 0)}/u</b></span></div>${priceComparison}</section>
      </div>${editable ? `<footer class="shop-nir-line-footer"><span>Asocierea si costul se memoreaza numai cand salvezi NIR-ul.</span><button type="button" class="danger" data-nir-remove="${index}" aria-label="Sterge produsul" title="Sterge produsul">${nirUiIcon('trash')}</button></footer>` : ''}</div></div>
    </details>`;
  }

  function toggleNirLineSmooth(details, index) {
    const line = state.nirEditor?.lines?.[index];
    const summary = details.querySelector(':scope > summary');
    const content = details.querySelector(':scope > .shop-nir-line-details');
    if (!line || !summary || !content) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const previousTarget = details._nirExpandedTarget ?? details.open;
    const isOpening = !previousTarget;
    const heightBeforeCancel = details.getBoundingClientRect().height;
    let visualProgress = details.open ? 1 : 0;
    if (details._nirAnimationMeta && details._nirAnimation) {
      const timing = details._nirAnimation.effect?.getComputedTiming?.();
      const timingProgress = Number.isFinite(timing?.progress) ? timing.progress : 0;
      const { from, to } = details._nirAnimationMeta;
      visualProgress = from + ((to - from) * timingProgress);
    }
    details._nirAnimation?.cancel?.();
    details._nirContentAnimation?.cancel?.();
    details._nirExpandedTarget = isOpening;
    line._expanded = isOpening;
    details.dataset.nirExpanded = isOpening ? 'true' : 'false';
    summary.setAttribute('aria-expanded', isOpening ? 'true' : 'false');
    if (reduceMotion || typeof details.animate !== 'function') {
      details.open = isOpening;
      details.style.height = '';
      details.style.overflow = '';
      details._nirAnimation = null;
      details._nirContentAnimation = null;
      return;
    }
    details.open = true;
    details.style.height = '';
    details.style.overflow = '';
    const collapsedHeight = summary.getBoundingClientRect().height;
    void content.offsetHeight;
    const expandedHeight = Math.max(details.scrollHeight, collapsedHeight + content.scrollHeight);
    const startHeight = `${Math.max(collapsedHeight, heightBeforeCancel)}px`;
    const endHeight = `${isOpening ? expandedHeight : collapsedHeight}px`;
    details.style.overflow = 'hidden';
    details.style.height = startHeight;
    const duration = Math.max(170, Math.round((isOpening ? 390 : 330) * Math.max(.45, Math.abs((isOpening ? 1 : 0) - visualProgress))));
    const transitionToken = Number(details._nirTransitionToken || 0) + 1;
    details._nirTransitionToken = transitionToken;
    const animation = details.animate(
      { height: [startHeight, endHeight] },
      { duration, easing: 'cubic-bezier(.22,1,.36,1)' },
    );
    const contentAnimation = content.animate({
      gridTemplateRows: [`${Math.max(.001, visualProgress)}fr`, `${isOpening ? 1 : .001}fr`],
      opacity: [visualProgress, isOpening ? 1 : 0],
      transform: [`translateY(${(-8 * (1 - visualProgress)).toFixed(2)}px) scale(${(.992 + (.008 * visualProgress)).toFixed(4)})`, isOpening ? 'translateY(0) scale(1)' : 'translateY(-8px) scale(.992)'],
    }, { duration, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' });
    details._nirAnimation = animation;
    details._nirContentAnimation = contentAnimation;
    details._nirAnimationMeta = { from: visualProgress, to: isOpening ? 1 : 0 };
    animation.onfinish = () => {
      if (details._nirTransitionToken !== transitionToken) return;
      if (!isOpening) details.open = false;
      details.style.height = '';
      details.style.overflow = '';
      contentAnimation.cancel();
      details._nirAnimation = null;
      details._nirContentAnimation = null;
      details._nirAnimationMeta = null;
    };
    animation.oncancel = () => {
      if (details._nirTransitionToken !== transitionToken) return;
      details.style.height = '';
      details.style.overflow = '';
    };
  }

  function wireKeyboardInputRecovery(control) {
    if (!control || control.disabled || control.readOnly || control.dataset.keyboardRecoveryBound) return;
    control.dataset.keyboardRecoveryBound = 'true';
    control.addEventListener('keydown', event => {
      if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return;
      const inputType = String(control.type || '').toLowerCase();
      if (['date', 'datetime-local', 'time', 'file', 'checkbox', 'radio'].includes(inputType)) return;
      const character = inputType === 'number' && event.key === ',' ? '.' : event.key;
      if (inputType === 'number' && !/[0-9.\-]/.test(character)) return;
      const valueBefore = control.value;
      const selectionStart = typeof control.selectionStart === 'number' ? control.selectionStart : valueBefore.length;
      const selectionEnd = typeof control.selectionEnd === 'number' ? control.selectionEnd : valueBefore.length;
      window.setTimeout(() => {
        if (document.activeElement !== control || control.value !== valueBefore) return;
        let inserted = false;
        try {
          inserted = Boolean(document.execCommand?.('insertText', false, character));
        } catch (_) {
          inserted = false;
        }
        if (inserted && control.value !== valueBefore) return;
        const nextValue = `${valueBefore.slice(0, selectionStart)}${character}${valueBefore.slice(selectionEnd)}`;
        if (inputType === 'number' && nextValue && !Number.isFinite(Number(nextValue))) return;
        control.value = nextValue;
        if (typeof control.setSelectionRange === 'function') {
          try { control.setSelectionRange(selectionStart + character.length, selectionStart + character.length); } catch (_) { /* number inputs do not expose a selection range */ }
        }
        control.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: character }));
      }, 0);
    });
  }

  function wireNirEditor(editable) {
    $('shop-nir-editor').querySelectorAll('[data-nir-attachment-download]').forEach(button => button.addEventListener('click', event => { event.stopPropagation(); void downloadNirAttachment(button.dataset.nirAttachmentDownload); }));
    $('shop-nir-download-all')?.addEventListener('click', () => void downloadAllNirAttachments());
    $('shop-nir-editor').querySelectorAll('.shop-nir-line').forEach((details, index) => {
      const summary = details.querySelector(':scope > summary');
      details._nirExpandedTarget = details.open;
      details.dataset.nirExpanded = details.open ? 'true' : 'false';
      summary?.setAttribute('aria-expanded', details.open ? 'true' : 'false');
      summary?.addEventListener('click', event => {
        event.preventDefault();
        toggleNirLineSmooth(details, index);
      });
    });
    if (!editable) return;
    $('shop-nir-editor').querySelectorAll('input:not(:disabled), textarea:not(:disabled)').forEach(wireKeyboardInputRecovery);
    const currencyToggle = $('shop-nir-currency-toggle');
    const currencyPanel = $('shop-nir-currency-panel');
    const currencySearch = $('shop-nir-currency-search');
    const currencyField = currencyToggle?.closest('.shop-nir-currency-field');
    const nirOverlay = $('shop-nir-modal');
    const nirModal = nirOverlay?.querySelector('.shop-nir-modal');
    const nirScroll = $('shop-nir-editor');
    const positionCurrencyPanel = () => {
      if (!currencyToggle || !currencyPanel || currencyPanel.hidden) return;
      const anchor = currencyToggle.getBoundingClientRect();
      const frame = nirModal?.getBoundingClientRect() || { left: 0, right: window.innerWidth, top: 0, bottom: window.innerHeight, width: window.innerWidth };
      const margin = window.innerWidth <= 720 ? 12 : 20;
      const frameLeft = Math.max(margin, frame.left + margin);
      const frameRight = Math.min(window.innerWidth - margin, frame.right - margin);
      const availableWidth = Math.max(280, frameRight - frameLeft);
      const panelWidth = Math.min(520, availableWidth);
      const left = Math.min(Math.max(anchor.left, frameLeft), frameRight - panelWidth);
      const maxPanelHeight = Math.max(320, Math.min(570, window.innerHeight - (margin * 2)));
      const preferredTop = anchor.bottom + 8;
      const top = Math.min(Math.max(frame.top + margin, preferredTop), window.innerHeight - margin - maxPanelHeight);
      currencyPanel.style.setProperty('--nir-currency-left', `${Math.round(left)}px`);
      currencyPanel.style.setProperty('--nir-currency-top', `${Math.round(Math.max(margin, top))}px`);
      currencyPanel.style.setProperty('--nir-currency-width', `${Math.round(panelWidth)}px`);
      currencyPanel.style.setProperty('--nir-currency-height', `${Math.round(maxPanelHeight)}px`);
    };
    const closeCurrencyPanel = () => {
      if (!currencyPanel) return;
      currencyPanel.hidden = true;
      currencyPanel.classList.remove('is-floating');
      currencyToggle?.setAttribute('aria-expanded', 'false');
      if (currencyField && currencyPanel.parentElement !== currencyField) currencyField.append(currencyPanel);
      window.removeEventListener('resize', positionCurrencyPanel);
      nirScroll?.removeEventListener('scroll', closeCurrencyPanel);
      document.removeEventListener('pointerdown', handleCurrencyOutside, true);
      document.removeEventListener('keydown', handleCurrencyEscape, true);
    };
    const handleCurrencyOutside = event => {
      if (currencyPanel?.hidden) return;
      if (!currencyPanel.contains(event.target) && !currencyToggle?.contains(event.target)) closeCurrencyPanel();
    };
    const handleCurrencyEscape = event => {
      if (event.key !== 'Escape' || currencyPanel?.hidden) return;
      event.preventDefault();
      closeCurrencyPanel();
      currencyToggle?.focus({ preventScroll: true });
    };
    currencyToggle?.addEventListener('click', () => {
      if (!currencyPanel || !nirOverlay) return;
      if (!currencyPanel.hidden) { closeCurrencyPanel(); return; }
      nirOverlay.append(currencyPanel);
      currencyPanel.classList.add('is-floating');
      currencyPanel.hidden = false;
      currencyToggle.setAttribute('aria-expanded', 'true');
      positionCurrencyPanel();
      window.addEventListener('resize', positionCurrencyPanel);
      nirScroll?.addEventListener('scroll', closeCurrencyPanel, { once: true });
      document.addEventListener('pointerdown', handleCurrencyOutside, true);
      document.addEventListener('keydown', handleCurrencyEscape, true);
      requestAnimationFrame(() => { positionCurrencyPanel(); currencySearch?.focus(); });
    });
    currencySearch?.addEventListener('input', () => {
      const query = currencySearch.value.trim().toLowerCase();
      currencyPanel.querySelectorAll('[data-nir-currency]').forEach(option => { option.hidden = Boolean(query) && !option.dataset.currencySearch.includes(query); });
    });
    currencyPanel?.querySelectorAll('[data-nir-currency]').forEach(option => option.addEventListener('click', () => {
      const currency = option.dataset.nirCurrency;
      if (!currency || currency === state.nirEditor.currency) { closeCurrencyPanel(); return; }
      closeCurrencyPanel();
      void applyNirCurrency(currency);
    }));
    $('shop-nir-editor').querySelectorAll('[data-nir-datetime]').forEach(input => input.addEventListener('input', () => {
      const prefix = input.dataset.nirDatetime;
      const [date, time = ''] = String(input.value || '').split('T');
      state.nirEditor[`${prefix}_date`] = date;
      state.nirEditor[`${prefix}_time`] = time.slice(0, 5);
      state.nirEditRevision += 1;
    }));
    $('shop-nir-editor').querySelectorAll('[data-nir-field]').forEach(input => input.addEventListener('input', () => {
      const field = input.dataset.nirField; state.nirEditor[field] = field === 'currency' ? input.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) : input.value;
      if (field === 'supplier_id') {
        const selectedSupplier = state.suppliers.find(item => item.id === input.value);
        state.nirEditor.supplier_name = selectedSupplier?.name || null;
        state.nirEditor.supplier_alias = selectedSupplier?.alias || null;
        scheduleNirAutosave(); renderNirEditor(); return;
      }
      if (field === 'currency') input.value = state.nirEditor.currency;
      if (field === 'currency' && state.nirEditor.currency === 'RON') { state.nirEditor.exchange_rate = '1'; state.nirEditor.exchange_rate_date = state.nirEditor.nir_date; renderNirEditor(); }
      if (field === 'supplier_invoice_date' && state.nirEditor.currency === 'RON') { state.nirEditor.exchange_rate_date = input.value; scheduleNirAutosave(); renderNirEditor(); return; }
      if (field === 'exchange_rate') { updateNirLiveCalculations(); scheduleNirAutosave(); return; }
      scheduleNirAutosave();
    }));
    $('shop-nir-editor').querySelector('[data-nir-field="exchange_rate_date"]')?.addEventListener('change', event => void refreshNirBnrRate(event.currentTarget.value));
    $('shop-nir-editor').querySelectorAll('[data-nir-line-field]').forEach(input => input.addEventListener('input', () => {
      const lineIndex = Number(input.dataset.nirLine);
      const line = state.nirEditor.lines[lineIndex]; if (!line) return;
      const lineField = input.dataset.nirLineField;
      const totalsBeforeInput = lineField === 'line_vat' ? nirLocalLineTotals(line, state.nirEditor.exchange_rate) : null;
      line[lineField] = lineField === 'is_stock_item' ? input.checked : input.value;
      if (lineField === 'unit_price') line.price_entry_mode = 'unit_net';
      if (lineField === 'line_net') line.price_entry_mode = 'line_net';
      if (lineField === 'line_vat') {
        if (line.price_entry_mode !== 'line_vat') line.line_net = nirEditableDecimal(totalsBeforeInput?.net || 0, 6);
        line.price_entry_mode = 'line_vat';
      }
      if (lineField === 'line_total') line.price_entry_mode = 'line_gross';
      if (lineField === 'invoiced_quantity') {
        line.received_quantity = input.value;
        line.accepted_quantity = input.value;
        const row = input.closest('.shop-nir-line');
        const receivedInput = row?.querySelector('[data-nir-line-field="received_quantity"]');
        const acceptedInput = row?.querySelector('[data-nir-line-field="accepted_quantity"]');
        if (receivedInput) receivedInput.value = input.value;
        if (acceptedInput) acceptedInput.value = input.value;
      }
      const calculatedFields = ['invoiced_quantity', 'received_quantity', 'accepted_quantity', 'conversion_factor', 'unit_price', 'line_net', 'line_vat', 'line_total', 'discount_percent', 'vat_rate', 'allocated_cost_ron'];
      if (calculatedFields.includes(lineField)) {
        line._expanded = true;
        scheduleNirAutosave();
        updateNirLiveCalculations(lineIndex);
        return;
      }
      if (lineField === 'is_stock_item') renderNirEditor();
      if (lineField === 'difference_reason') { line.mismatch_reason = input.value; renderNirEditor(); }
      if (lineField === 'difference_notes') line.mismatch_reason = input.value || line.difference_reason;
      if ((lineField === 'supplier_product_code' || lineField === 'supplier_product_name') && line.product_id) {
        clearTimeout(state.nirResolveTimers.get(lineIndex));
        line.supplier_product_reference_id = null;
        line.resolution_status = 'matched_manual';
        scheduleNirAutosave();
        return;
      }
      if (lineField === 'supplier_product_code') {
        const code = input.value.trim();
        const name = String(line.supplier_product_name || '').trim();
        line._expanded = true;
        line.product_id = null; line.product_name = ''; line.product_image_url = ''; line.supplier_product_reference_id = null;
        line.resolution_status = code ? 'matching_code' : name ? 'matching_name' : 'unmatched';
        clearTimeout(state.nirResolveTimers.get(lineIndex));
        const requestId = Number(state.nirResolveRequestIds.get(lineIndex) || 0) + 1;
        state.nirResolveRequestIds.set(lineIndex, requestId);
        const feedback = $('shop-nir-editor').querySelector(`[data-nir-code-state="${lineIndex}"]`);
        if (feedback) {
          feedback.className = 'shop-nir-code-feedback matching';
          feedback.innerHTML = `${nirUiIcon('search')}<span><b>${code || name ? 'Se cauta automat…' : 'Cautare automata dupa cod sau nume'}</b><small>${code ? `Verificam codul ${esc(code)} la furnizorul selectat.` : name ? 'Nu exista cod; verificam denumirile memorate pentru acest furnizor.' : 'Completeaza codul sau denumirea de pe factura.'}</small></span>`;
        }
        if ((code || name) && state.nirEditor.supplier_id) state.nirResolveTimers.set(lineIndex, setTimeout(() => void resolveNirLine(lineIndex, { silent: true, expectedCode: code, expectedName: name, requestId }), 380));
      } else if (lineField === 'supplier_product_name' && !String(line.supplier_product_code || '').trim()) {
        const name = input.value.trim();
        line._expanded = true;
        line.product_id = null; line.product_name = ''; line.product_image_url = ''; line.supplier_product_reference_id = null;
        line.resolution_status = name ? 'matching_name' : 'unmatched';
        clearTimeout(state.nirResolveTimers.get(lineIndex));
        const requestId = Number(state.nirResolveRequestIds.get(lineIndex) || 0) + 1;
        state.nirResolveRequestIds.set(lineIndex, requestId);
        if (name && state.nirEditor.supplier_id) state.nirResolveTimers.set(lineIndex, setTimeout(() => void resolveNirLine(lineIndex, { silent: true, expectedCode: '', expectedName: name, requestId }), 380));
      }
      scheduleNirAutosave();
    }));
    $('shop-nir-editor').querySelectorAll('[data-nir-resolve]').forEach(button => button.addEventListener('click', () => void resolveNirLine(Number(button.dataset.nirResolve))));
    $('shop-nir-editor').querySelectorAll('[data-nir-product]').forEach(button => button.addEventListener('click', () => openNirProductPicker(Number(button.dataset.nirProduct))));
    $('shop-nir-editor').querySelectorAll('[data-nir-remove]').forEach(button => button.addEventListener('click', () => { state.nirEditor.lines.splice(Number(button.dataset.nirRemove), 1); renderNirEditor(); scheduleNirAutosave(); }));
    $('shop-nir-add-line')?.addEventListener('click', () => { state.nirEditor.lines.push(blankNirLine()); renderNirEditor(); scheduleNirAutosave(); });
    $('shop-nir-new-supplier')?.addEventListener('click', () => { state.nirPendingSupplierCreate = true; openSupplier(); });
    $('shop-nir-import')?.addEventListener('click', () => {
      $('shop-nir-files').click();
    });
    $('shop-nir-editor').querySelectorAll('[data-nir-pending-remove]').forEach(button => button.addEventListener('click', event => { event.stopPropagation(); state.nirPendingFiles.splice(Number(button.dataset.nirPendingRemove), 1); renderNirEditor(); }));
    const dropzone = $('shop-nir-editor').querySelector('.shop-nir-attachments');
    dropzone?.addEventListener('dragover', event => { event.preventDefault(); dropzone.classList.add('dragging'); });
    dropzone?.addEventListener('dragleave', event => { if (!dropzone.contains(event.relatedTarget)) dropzone.classList.remove('dragging'); });
    dropzone?.addEventListener('drop', event => { event.preventDefault(); dropzone.classList.remove('dragging'); void importNirFiles({ target: { files: event.dataTransfer?.files || [], value: '' } }); });
    const openDocumentPicker = event => {
      if (!editable) return;
      if (event?.target?.closest?.('.shop-nir-attachment')) return;
      $('shop-nir-files').click();
    };
    dropzone?.addEventListener('click', openDocumentPicker);
    dropzone?.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openDocumentPicker(event); } });
  }

  function scheduleNirAutosave() {
    if (!state.nirEditor || (state.nirEditor.status !== 'draft' && !state.nirCorrectionOriginal)) return;
    state.nirEditRevision += 1;
  }

  function openNirDeleteDialog() {
    const document = state.nirEditor;
    if (!document || document.status !== 'draft' || !nirCan('NIR_EDIT_DRAFT')) return;
    if (state.nirSaving || state.nirSavePromise) return toast('Asteapta finalizarea salvarii, apoi sterge NIR-ul.', 'error');
    $('shop-nir-delete-number').textContent = document.nir_number || document.temporary_number || 'NIR nesalvat';
    $('shop-nir-delete-supplier').textContent = supplierDisplayName(document, 'Furnizor necompletat');
    openModal('shop-nir-delete-dialog');
    requestAnimationFrame(() => $('shop-nir-delete-cancel')?.focus());
  }

  function closeNirDeleteDialog() {
    closeModal('shop-nir-delete-dialog');
    requestAnimationFrame(() => $('shop-nir-delete')?.focus());
  }

  async function deleteNir() {
    const document = state.nirEditor;
    if (!document || document.status !== 'draft' || !nirCan('NIR_EDIT_DRAFT')) return closeNirDeleteDialog();
    const button = $('shop-nir-delete-confirm');
    const original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = '<span>Se sterge complet...</span>';
    try {
      const localDraft = String(document.id || '').startsWith('local-nir-');
      if (!localDraft) {
        const result = await window.SHOP_API.deleteNir(document.id);
        if (!result?.deleted) throw new Error('Ciorna nu mai exista sau nu mai poate fi stearsa.');
      }
      state.nirEditor = null;
      state.nirPendingFiles = [];
      state.nirEditRevision = 0;
      state.nirProductLineIndex = -1;
      closeModal('shop-nir-delete-dialog');
      closeModal('shop-nir-modal');
      await loadNirs(1);
      toast(localDraft ? 'NIR-ul nesalvat a fost eliminat.' : 'NIR-ul si toate datele sale au fost sterse.');
    } catch (error) {
      toast(error.message || 'NIR-ul nu a putut fi sters.', 'error');
    } finally {
      button.disabled = false;
      button.innerHTML = original;
    }
  }

  async function uploadPendingNirFiles(documentId) {
    for (const file of [...state.nirPendingFiles]) {
      const base64 = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || '').split(',').pop()); reader.onerror = reject; reader.readAsDataURL(file); });
      const attachment = await window.SHOP_API.uploadNirAttachment(documentId, { file_name: file.name, mime_type: file.type || 'application/octet-stream', content_base64: base64 });
      await window.SHOP_API.extractNirAttachment(documentId, attachment.id);
      state.nirPendingFiles = state.nirPendingFiles.filter(item => item !== file);
    }
    return window.SHOP_API.getNir(documentId);
  }

  function nirUpdatePayload(document, rowVersion = document.row_version) {
    const lines = (document.lines || []).map(line => ({ ...line, rejected_quantity: '0' }));
    return { row_version: rowVersion, supplier_id: document.supplier_id || null, warehouse_id: document.warehouse_id, reception_location_id: document.reception_location_id || null, reception_location: document.reception_location || null, supplier_invoice_series: document.supplier_invoice_series || null, supplier_invoice_number: document.supplier_invoice_number || null, supplier_invoice_date: document.supplier_invoice_date || null, nir_date: document.nir_date, nir_time: document.nir_time || null, reception_date: document.reception_date, reception_time: document.reception_time || null, currency: document.currency, exchange_rate: document.exchange_rate, exchange_rate_date: document.exchange_rate_date || null, notes: document.notes || null, lines };
  }

  async function saveNir(silent = false, includeAttachments = true) {
    if (state.nirSavePromise) {
      await state.nirSavePromise;
      return saveNir(silent, includeAttachments);
    }
    const document = state.nirEditor; if (!document || document.status !== 'draft') return document;
    const snapshot = JSON.parse(JSON.stringify(document));
    const revision = state.nirEditRevision;
    const localDraft = String(snapshot.id || '').startsWith('local-nir-');
    state.nirSaving = true;
    const button = $('shop-nir-save'); if (button) button.disabled = true;
    try {
      const payload = nirUpdatePayload(snapshot);
      state.nirSavePromise = localDraft ? window.SHOP_API.createNir(payload) : window.SHOP_API.updateNir(snapshot.id, payload);
      let saved = await state.nirSavePromise;
      if (includeAttachments && state.nirPendingFiles.length) saved = await uploadPendingNirFiles(saved.id);
      if (state.nirEditor?.id === snapshot.id) {
        if (state.nirEditRevision === revision) {
          state.nirEditor = saved;
          state.nirEditRevision = 0;
        } else if (localDraft) {
          state.nirEditor = { ...saved, ...state.nirEditor, id: saved.id, temporary_number: saved.temporary_number, row_version: saved.row_version, attachments: saved.attachments || [] };
        } else {
          state.nirEditor.row_version = saved.row_version;
        }
      }
      if (state.nirEditRevision !== revision && state.nirEditor?.status === 'draft') {
        state.nirSavePromise = null;
        state.nirSaving = false;
        return await saveNir(silent, includeAttachments);
      }
      if (!silent) { renderNirEditor(); toast('Ciorna NIR a fost sincronizata.'); await loadNirs(state.pages.nirs); }
      return state.nirEditor;
    } catch (error) { if (!silent) toast(error.message || 'Ciorna nu a putut fi salvata.', 'error'); return null; }
    finally { state.nirSavePromise = null; state.nirSaving = false; if (button) button.disabled = false; }
  }

  async function resolveNirLine(index, options = {}) {
    const document = state.nirEditor; const line = document?.lines?.[index];
    if (!document?.supplier_id) { if (!options.silent) toast('Selecteaza furnizorul inainte de recunoasterea codului.', 'error'); return; }
    if (!line?.supplier_product_code && !line?.supplier_ean && !line?.supplier_product_name) { if (!options.silent) toast('Completeaza codul sau denumirea de pe factura.', 'error'); return; }
    const searchedCode = options.expectedCode ?? line.supplier_product_code;
    const searchedName = options.expectedName ?? line.supplier_product_name;
    try {
      const result = await window.SHOP_API.resolveSupplierProductReference(document.supplier_id, searchedCode, line.supplier_ean || '', searchedName || '');
      if (options.requestId && state.nirResolveRequestIds.get(index) !== options.requestId) return;
      if (String(line.supplier_product_code || '').trim() !== String(searchedCode || '').trim()) return;
      if (!searchedCode && String(line.supplier_product_name || '').trim() !== String(searchedName || '').trim()) return;
      if (!result.reference) { line.product_id = null; line.product_name = ''; line.product_image_url = ''; line.supplier_product_reference_id = null; line.resolution_status = 'unmatched'; if (!options.silent) toast('Nu exista o potrivire exacta. Alege produsul intern.', 'error'); }
      else Object.assign(line, { product_id: result.reference.product_id, product_name: result.reference.product_name, product_image_url: result.reference.product_image_url || '', supplier_product_reference_id: result.reference.id || null, supplier_product_name: line.supplier_product_name || result.reference.supplier_product_name || result.reference.product_name, conversion_factor: result.reference.conversion_factor, purchase_unit: result.reference.purchase_unit, stock_unit: result.reference.stock_unit, resolution_status: result.match_method === 'name_exact' ? 'matched_name' : 'matched_code' });
      renderNirEditor(); scheduleNirAutosave();
    } catch (error) { if (!options.silent) toast(error.message, 'error'); else { line.resolution_status = 'unmatched'; renderNirEditor(); } }
  }

  function openNirProductPicker(index) {
    state.nirProductLineIndex = index; $('shop-nir-product-search').value = state.nirEditor?.lines?.[index]?.supplier_product_name || '';
    $('shop-nir-product-results').innerHTML = '<p>Se cauta produsele...</p>'; openModal('shop-nir-product-picker'); void searchNirProducts($('shop-nir-product-search').value);
  }
  async function searchNirProducts(query) {
    try {
      const products = await window.SHOP_API.listProductOptions({ q: String(query || '').trim(), supplier_id: state.nirEditor?.supplier_id || '', limit: 50 });
      $('shop-nir-product-results').innerHTML = products.map(product => { const reference = product.supplier_reference; const supplierAlias = reference ? reference.supplier_product_code_original || reference.supplier_product_name : ''; return `<button type="button" data-nir-product-select="${esc(product.id)}">${productPicture(product.images?.[0], 'shop-nir-product-image')}<span><b>${esc(product.name)}</b><small>${esc(product.sku || 'Fara SKU')} · ${supplierAlias ? `asociat: ${esc(supplierAlias)}` : 'fara alias la acest furnizor'}</small></span><i>Asociaza ›</i></button>`; }).join('') || '<p>Niciun produs gasit.</p>';
      $('shop-nir-product-results').querySelectorAll('[data-nir-product-select]').forEach(button => button.addEventListener('click', () => void selectNirProduct(products.find(item => item.id === button.dataset.nirProductSelect))));
    } catch (error) { $('shop-nir-product-results').innerHTML = `<p>${esc(error.message)}</p>`; }
  }
  async function selectNirProduct(product) {
    const document = state.nirEditor; const line = document?.lines?.[state.nirProductLineIndex]; if (!product || !line) return;
    const reference = product.supplier_reference || null;
    const existingReferenceId = line.supplier_product_reference_id || null;
    const currentCode = String(line.supplier_product_code || '').trim();
    const currentName = String(line.supplier_product_name || '').trim();
    const currentEan = String(line.supplier_ean || '').trim();
    const canReuseReference = Boolean(reference && !currentCode && !currentName && !currentEan);
    Object.assign(line, {
      product_id: product.id,
      product_name: product.name,
      product_image_url: product.images?.[0]?.url || product.images?.[0]?.preview || '',
      supplier_product_reference_id: canReuseReference ? reference.id : existingReferenceId,
      supplier_product_code: currentCode || (canReuseReference ? reference.supplier_product_code_original || '' : ''),
      supplier_product_name: currentName || (canReuseReference ? reference.supplier_product_name || product.name : product.name),
      supplier_ean: currentEan || (canReuseReference ? reference.supplier_ean || '' : ''),
      purchase_unit: canReuseReference ? reference.purchase_unit || line.purchase_unit || 'buc' : line.purchase_unit,
      stock_unit: canReuseReference ? reference.stock_unit || line.stock_unit || 'buc' : line.stock_unit,
      conversion_factor: canReuseReference ? reference.conversion_factor || line.conversion_factor || '1' : line.conversion_factor,
      resolution_status: canReuseReference ? (reference.supplier_product_code_original ? 'matched_code' : 'matched_name') : 'matched_manual',
    });
    closeModal('shop-nir-product-picker'); renderNirEditor(); scheduleNirAutosave();
    toast(canReuseReference ? 'Codul și denumirea cunoscute au fost completate. Le poți modifica pentru un alias nou.' : 'Produsul a fost selectat. Denumirea rămâne editabilă și asocierea se memorează la salvare.');
  }

  async function confirmNir() {
    const correcting = Boolean(state.nirEditor?.nir_number);
    const saved = await saveNir(false); if (!saved) return;
    try {
      const validation = await window.SHOP_API.validateNir(saved.id);
      if (!validation.valid) return toast(validation.errors.join(' · '), 'error');
      if (validation.warnings?.length && !confirm(`${validation.warnings.join('\n')}\n\nContinui confirmarea?`)) return;
      const key = `${saved.id}-${saved.row_version}-${Date.now()}`;
      state.nirEditor = await window.SHOP_API.confirmNir(saved.id, saved.row_version, key);
      state.nirEditRevision = 0;
      renderNirEditor(); void loadNirAccountingDetails(); await loadNirs(state.pages.nirs); toast(correcting ? `NIR ${state.nirEditor.nir_number} corectat. Stocul Conta a fost recalculat.` : `NIR ${state.nirEditor.nir_number} confirmat. Stocul Conta a fost actualizat.`);
    } catch (error) { toast(error.message || 'Confirmarea a esuat. Nu s-a pastrat nicio modificare partiala.', 'error'); }
  }

  function keepLocalCorrectionAfterRestore(modified, restored) {
    state.nirCorrectionOriginal = JSON.parse(JSON.stringify(restored));
    state.nirEditor = {
      ...modified,
      status: 'confirmed',
      row_version: restored.row_version,
      confirmed_at: restored.confirmed_at,
      confirmed_by: restored.confirmed_by,
      subtotal_ron: restored.subtotal_ron,
      vat_total_ron: restored.vat_total_ron,
      grand_total_ron: restored.grand_total_ron,
      attachments: restored.attachments || modified.attachments || [],
    };
    state.nirEditRevision = 1;
    renderNirEditor();
  }

  async function restoreConfirmedNir(original) {
    let current = await window.SHOP_API.getNir(original.id);
    if (current.status === 'confirmed') return current;
    if (current.status !== 'draft') throw new Error('NIR-ul nu mai poate fi readus automat la versiunea confirmată.');
    current = await window.SHOP_API.updateNir(original.id, nirUpdatePayload(original, current.row_version));
    const restoreKey = `${original.id}-restore-${current.row_version}-${Date.now()}`;
    return window.SHOP_API.confirmNir(original.id, current.row_version, restoreKey);
  }

  async function reopenNirForCorrection() {
    const document = state.nirEditor;
    if (!document || document.status !== 'confirmed' || isNirCorrectionLocked(document)) return;
    state.nirCorrectionOriginal = JSON.parse(JSON.stringify(document));
    state.nirEditor = JSON.parse(JSON.stringify(document));
    state.nirPendingFiles = [];
    state.nirEditRevision = 0;
    renderNirEditor();
    requestAnimationFrame(() => {
      const firstField = $('shop-nir-editor')?.querySelector('[data-nir-field="supplier_invoice_series"]');
      firstField?.focus({ preventScroll: true });
      if (typeof firstField?.setSelectionRange === 'function') {
        const end = firstField.value.length;
        firstField.setSelectionRange(end, end);
      }
    });
    toast('Editarea este activă. NIR-ul rămâne confirmat până la aplicarea corectării.');
  }

  async function commitNirCorrection() {
    const original = state.nirCorrectionOriginal;
    const modified = state.nirEditor;
    if (!original || !modified || state.nirSaving || state.nirSavePromise) return;
    const button = $('shop-nir-correct');
    if (button) button.disabled = true;
    state.nirSaving = true;
    let serverReopened = false;
    try {
      const reopened = await window.SHOP_API.reopenNir(original.id, original.row_version);
      serverReopened = true;
      state.nirEditor = {
        ...JSON.parse(JSON.stringify(modified)),
        status: 'draft',
        row_version: reopened.row_version,
        confirmed_at: null,
        confirmed_by: null,
      };
      state.nirEditRevision = 0;
      state.nirSaving = false;
      let saved = await saveNir(true, false);
      state.nirSaving = true;
      if (!saved) throw new Error('Modificările nu au putut fi validate.');
      const validation = await window.SHOP_API.validateNir(saved.id);
      if (!validation.valid) {
        const restored = await restoreConfirmedNir(original);
        keepLocalCorrectionAfterRestore(modified, restored);
        toast(validation.errors.join(' · '), 'error');
        return;
      }
      if (validation.warnings?.length && !confirm(`${validation.warnings.join('\n')}\n\nAplici totuși corectarea?`)) {
        const restored = await restoreConfirmedNir(original);
        keepLocalCorrectionAfterRestore(modified, restored);
        return;
      }
      if (state.nirPendingFiles.length) saved = await uploadPendingNirFiles(saved.id);
      const key = `${saved.id}-correction-${saved.row_version}-${Date.now()}`;
      const confirmed = await window.SHOP_API.confirmNir(saved.id, saved.row_version, key);
      state.nirEditor = confirmed;
      state.nirCorrectionOriginal = null;
      state.nirPendingFiles = [];
      state.nirEditRevision = 0;
      renderNirEditor();
      void loadNirAccountingDetails();
      await loadNirs(state.pages.nirs);
      toast(`NIR ${confirmed.nir_number} corectat. Stocul Conta a fost recalculat.`);
    } catch (error) {
      if (serverReopened) {
        try {
          const restored = await restoreConfirmedNir(original);
          keepLocalCorrectionAfterRestore(modified, restored);
        } catch (restoreError) {
          toast(`Corectarea a eșuat și versiunea confirmată trebuie reîncărcată: ${restoreError.message || 'eroare necunoscută'}`, 'error');
          return;
        }
      }
      toast(error.message || 'Corectarea a eșuat. NIR-ul a rămas în versiunea confirmată inițială.', 'error');
    } finally {
      state.nirSaving = false;
      state.nirSavePromise = null;
      if (button) button.disabled = false;
    }
  }

  async function handleNirCorrectionAction() {
    if (state.nirCorrectionOriginal) {
      await commitNirCorrection();
      return;
    }
    if (state.nirEditor?.status === 'confirmed') {
      await reopenNirForCorrection();
      return;
    }
  }

  async function importNirFiles(event) {
    const files = [...(event.target.files || [])]; event.target.value = ''; if (!files.length || !state.nirEditor) return;
    for (const file of files) {
      if (file.size > 15 * 1024 * 1024) { toast(`${file.name}: fisierul depaseste limita de 15 MB.`, 'error'); continue; }
      const duplicate = state.nirPendingFiles.some(item => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified);
      if (!duplicate) state.nirPendingFiles.push(file);
    }
    renderNirEditor();
    toast(`${files.length === 1 ? 'Document pregatit' : 'Documente pregatite'} local. Se incarca numai cand apesi Salveaza ciorna.`);
  }

  async function loadNirAccountingDetails() {
    if (!state.nirEditor) return;
    try {
      const movements = await window.SHOP_API.getNirMovements(state.nirEditor.id);
      const movementQuantity = value => new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 0, maximumFractionDigits: 4 }).format(Number(value || 0));
      const movementDate = value => {
        const parsed = new Date(String(value || '').replace(' ', 'T'));
        return Number.isNaN(parsed.getTime()) ? String(value || '—') : parsed.toLocaleString('ro-RO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      };
      const movementType = value => ({ NIR_IN: 'INTRARE NIR', NIR_REVERSAL: 'RETUR FURNIZOR', RETURN_IN: 'RETUR CLIENT', SALE_OUT: 'IESIRE VANZARE', MANUAL_ADJUSTMENT: 'AJUSTARE MANUALA' }[String(value || '').toUpperCase()] || String(value || 'MISCARE STOC').replaceAll('_', ' '));
      const summary = movements.reduce((totals, movement) => {
        const delta = Number(movement.accounting_quantity_delta ?? movement.quantity_delta ?? 0);
        totals.entries += delta > 0 ? delta : 0;
        totals.exits += delta < 0 ? Math.abs(delta) : 0;
        totals.net += delta;
        return totals;
      }, { entries: 0, exits: 0, net: 0 });
      const movementCards = movements.map((movement, index) => {
        const delta = Number(movement.accounting_quantity_delta ?? movement.quantity_delta ?? 0);
        const incoming = delta >= 0;
        const documentNumber = String(movement.movement_document_number || movement.note || 'Document de stoc').replace(/FIFO/gi, 'lot');
        return `<article class="shop-nir-movement-card ${incoming ? 'incoming' : 'outgoing'}"><span class="shop-nir-movement-direction" aria-hidden="true">${incoming ? '<svg viewBox="0 0 24 24"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 20h14"/></svg>' : nirUiIcon('reverse')}</span><div class="shop-nir-movement-main"><header><b>${esc(movementType(movement.movement_type))}</b><time>${esc(movementDate(movement.created_at))}</time></header><strong>${esc(movement.product_name || `Miscare ${index + 1}`)}</strong><p><span>${esc(movement.product_sku || 'Fara SKU')}</span><i>·</i><em>${esc(documentNumber)}</em></p><footer><span><small>CANTITATE</small><b>${delta > 0 ? '+' : '−'}${movementQuantity(Math.abs(delta))} buc</b></span><span><small>STOC DUPA</small><b>${movementQuantity(movement.accounting_quantity_after ?? movement.quantity_after)} buc</b></span><span><small>OPERATOR</small><b>${esc(movement.created_by || 'Sistem')}</b></span></footer></div></article>`;
      }).join('');
      const emptyState = '<div class="shop-nir-movement-empty"><span>' + nirUiIcon('product') + '</span><strong>Nu exista miscari de stoc</strong><p>Acest document nu a produs inca o intrare sau iesire contabila.</p></div>';
      $('shop-nir-accounting-details').innerHTML = `<section class="shop-nir-movement-board"><header class="shop-nir-movement-head"><span>${nirUiIcon('product')}</span><div><small>JURNAL CONTABIL</small><strong>Traseul stocului</strong><p>${isNirReversalDocument(state.nirEditor) ? 'Pozițiile anulate prin acest document de stornare, în ordine cronologică.' : 'Fiecare miscare produsa de acest NIR, explicata clar.'}</p></div><b>${movements.length}<small>MISCARI</small></b>${state.nirEditor.status === 'confirmed' && canNirStorno(state.nirEditor) && nirCan('NIR_REVERSE') ? '<button type="button" class="danger" id="shop-nir-reverse">' + nirUiIcon('reverse') + '<span>Stornare factură</span></button>' : ''}</header><div class="shop-nir-movement-summary"><span><small>INTRARI</small><strong class="positive">+${movementQuantity(summary.entries)}</strong></span><span><small>IESIRI</small><strong class="negative">−${movementQuantity(summary.exits)}</strong></span><span><small>EFECT NET</small><strong>${summary.net > 0 ? '+' : ''}${movementQuantity(summary.net)}</strong></span></div><div class="shop-nir-movement-list">${movementCards || emptyState}</div></section>`;
      $('shop-nir-reverse')?.addEventListener('click', () => openNirReverseDialog());
    } catch (error) { $('shop-nir-accounting-details').innerHTML = `<p>${esc(error.message)}</p>`; }
  }

  function nextSupplierInvoiceNumber(value) {
    const current = String(value || '').trim();
    const match = current.match(/^(.*?)(\d+)$/);
    if (!match) return '';
    const next = String(Number(match[2]) + 1).padStart(match[2].length, '0');
    return `${match[1]}${next}`;
  }

  function openNirReverseDialog(documentOverride = null, context = null) {
    const document = documentOverride || state.nirEditor;
    if (!document || document.status !== 'confirmed' || !canNirStorno(document) || !nirCan('NIR_REVERSE') || state.nirReversing) return;
    state.nirStornoDocument = document;
    state.nirSupplierReturnContext = context;
    const dialogEyebrow = window.document.querySelector('#shop-nir-reverse-dialog > section > small');
    if (dialogEyebrow) dialogEyebrow.textContent = context ? 'RETUR FURNIZOR · TRASABILITATE LOT' : 'STORNARE CONTABILĂ';
    $('shop-nir-reverse-message').textContent = context ? 'Sunt disponibile exclusiv cantitățile revenite de la client și legate de această recepție originală.' : 'Alege produsele și completează separat cantitatea stornată pentru fiecare poziție.';
    $('shop-nir-reverse-number').textContent = document.nir_number || document.temporary_number || 'NIR';
    $('shop-nir-reverse-supplier').textContent = supplierDisplayName(document, 'Furnizor necompletat');
    const originalSeries = String(document.supplier_invoice_series || '').trim();
    const originalNumber = String(document.supplier_invoice_number || '').trim();
    const originalInvoice = [originalSeries, originalNumber].filter(Boolean).join('/') || 'Număr necompletat';
    $('shop-nir-storno-original-invoice').textContent = originalInvoice;
    $('shop-nir-storno-original-date').textContent = `Data ${document.supplier_invoice_date || '—'}`;
    $('shop-nir-storno-original-value').textContent = `Valoare ${money(document.grand_total_ron || 0)}`;
    const seriesField = $('shop-nir-storno-invoice-series');
    seriesField.value = originalSeries;
    seriesField.required = false;
    seriesField.dataset.required = 'false';
    $('shop-nir-storno-invoice-series-label').textContent = 'Serie factură storno (opțional)';
    $('shop-nir-storno-invoice-number').value = nextSupplierInvoiceNumber(originalNumber);
    $('shop-nir-storno-invoice-date').value = nirToday();
    state.nirStornoPendingFiles = [];
    renderNirStornoFiles();
    ['shop-nir-storno-invoice-series', 'shop-nir-storno-invoice-number', 'shop-nir-storno-invoice-date'].forEach(fieldId => $(fieldId).classList.remove('invalid'));
    $('shop-nir-storno-invoice-error').hidden = true;
    const availableLines = nirStornableLines(document);
    $('shop-nir-storno-lines').innerHTML = availableLines.map((line, index) => {
      const maximum = String(line.stornable_quantity || '0');
      const unit = String(line.stock_unit || line.purchase_unit || 'buc');
      const name = String(line.product_name || line.product_snapshot_name || line.supplier_product_name || `Produs ${index + 1}`);
      const imageUrl = String(line.product_image_url || line.product_snapshot_image_url || line.image_url || '');
      const productImage = `<span class="shop-nir-summary-image shop-nir-storno-product-image" role="img" aria-label="${esc(imageUrl ? name : 'Produs fără fotografie')}"><span class="shop-nir-summary-image-fallback" aria-hidden="true">${nirUiIcon('product')}</span>${imageUrl ? `<img data-nir-product-image src="${esc(imageUrl)}" alt="${esc(name)}" width="58" height="58" loading="lazy" decoding="async" />` : ''}</span>`;
      return `<label class="active"><input type="checkbox" data-nir-storno-line="${esc(line.id)}" checked /><i>${String(index + 1).padStart(2, '0')}</i>${productImage}<span class="shop-nir-storno-product-copy"><strong title="${esc(name)}">${esc(name)}</strong><small>${esc(line.supplier_product_code || line.sku_snapshot || 'Fără cod furnizor')} · maxim ${esc(quantity(maximum))} ${esc(unit)}</small></span><span class="shop-nir-storno-quantity"><small>CANTITATE STORNATĂ</small><span><input type="number" data-nir-storno-quantity-input min="0.0001" max="${esc(maximum)}" step="0.0001" value="${esc(String(Number(maximum)))}" inputmode="decimal" /><b>${esc(unit)}</b></span></span></label>`;
    }).join('') || '<p>Acest NIR nu mai are poziții disponibile pentru stornare.</p>';
    wireNirSummaryImages();
    $('shop-nir-storno-lines').querySelectorAll('[data-nir-storno-line]').forEach(input => input.addEventListener('change', updateNirStornoSelection));
    $('shop-nir-storno-lines').querySelectorAll('[data-nir-storno-quantity-input]').forEach(input => {
      input.addEventListener('click', event => event.stopPropagation());
      input.addEventListener('input', () => { input.classList.remove('invalid'); $('shop-nir-storno-selection-error').hidden = true; });
    });
    $('shop-nir-storno-selection-error').hidden = true;
    updateNirStornoSelection();
    $('shop-nir-reverse-reason').value = '';
    $('shop-nir-reverse-reason').classList.remove('invalid');
    $('shop-nir-reverse-error').hidden = true;
    openModal('shop-nir-reverse-dialog');
    requestAnimationFrame(() => {
      const dialog = window.document.querySelector('#shop-nir-reverse-dialog .shop-nir-reverse-dialog');
      if (dialog) dialog.scrollTop = 0;
      $('shop-nir-storno-invoice-number')?.focus({ preventScroll: true });
    });
  }

  function updateNirStornoSelection() {
    const inputs = [...($('shop-nir-storno-lines')?.querySelectorAll('[data-nir-storno-line]') || [])];
    const selected = inputs.filter(input => input.checked);
    inputs.forEach(input => {
      const line = input.closest('label');
      const quantityField = line?.querySelector('[data-nir-storno-quantity-input]');
      line?.classList.toggle('active', input.checked);
      line?.classList.toggle('inactive', !input.checked);
      if (quantityField) {
        quantityField.disabled = !input.checked || state.nirReversing;
        quantityField.setAttribute('aria-disabled', quantityField.disabled ? 'true' : 'false');
        if (quantityField.disabled) quantityField.classList.remove('invalid');
      }
    });
    const allButton = $('shop-nir-storno-all');
    const allSelected = inputs.length > 0 && selected.length === inputs.length;
    if (allButton) {
      allButton.disabled = inputs.length === 0;
      allButton.classList.toggle('active', allSelected);
      allButton.textContent = allSelected ? 'Deselectează toate' : 'Selectează toate';
    }
    const title = $('shop-nir-storno-selection-title');
    if (title) title.textContent = inputs.length ? `${selected.length} din ${inputs.length} produse selectate` : 'Nicio poziție disponibilă';
    if (selected.length && $('shop-nir-storno-selection-error')) $('shop-nir-storno-selection-error').hidden = true;
  }

  function toggleAllNirStornoLines() {
    const inputs = [...($('shop-nir-storno-lines')?.querySelectorAll('[data-nir-storno-line]') || [])];
    const shouldSelect = !inputs.length || inputs.some(input => !input.checked);
    inputs.forEach(input => { input.checked = shouldSelect; });
    updateNirStornoSelection();
  }

  function renderNirStornoFiles() {
    const list = $('shop-nir-storno-file-list');
    if (!list) return;
    list.innerHTML = state.nirStornoPendingFiles.length
      ? state.nirStornoPendingFiles.map((file, index) => `<article><span>${nirUiIcon('document')}</span><div><strong>${esc(file.name)}</strong><small>${(Number(file.size || 0) / 1024).toFixed(0)} KB · pregătit pentru încărcare</small></div><button type="button" data-nir-storno-file-remove="${index}" aria-label="Elimină documentul">${nirUiIcon('close')}</button></article>`).join('')
      : '<p>Trage sau alege factura: PDF · JPG · PNG · WEBP · XLSX · XML</p>';
    list.querySelectorAll('[data-nir-storno-file-remove]').forEach(button => button.addEventListener('click', () => {
      state.nirStornoPendingFiles.splice(Number(button.dataset.nirStornoFileRemove), 1);
      renderNirStornoFiles();
    }));
  }

  function importNirStornoFiles(event) {
    const files = [...(event.target.files || [])]; event.target.value = '';
    for (const file of files) {
      if (file.size > 15 * 1024 * 1024) { toast(`${file.name}: fișierul depășește limita de 15 MB.`, 'error'); continue; }
      const duplicate = state.nirStornoPendingFiles.some(item => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified);
      if (!duplicate) state.nirStornoPendingFiles.push(file);
    }
    renderNirStornoFiles();
  }

  async function uploadNirStornoFiles(documentId) {
    for (const file of [...state.nirStornoPendingFiles]) {
      const base64 = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || '').split(',').pop()); reader.onerror = reject; reader.readAsDataURL(file); });
      const attachment = await window.SHOP_API.uploadNirAttachment(documentId, { file_name: file.name, mime_type: file.type || 'application/octet-stream', content_base64: base64 });
      await window.SHOP_API.extractNirAttachment(documentId, attachment.id);
      state.nirStornoPendingFiles = state.nirStornoPendingFiles.filter(item => item !== file);
    }
  }

  async function reverseNir() {
    const document = state.nirStornoDocument || state.nirEditor;
    const supplierReturnContext = state.nirSupplierReturnContext;
    const reasonField = $('shop-nir-reverse-reason');
    const reason = String(reasonField?.value || '').trim();
    if (!document || document.status !== 'confirmed' || !canNirStorno(document) || !nirCan('NIR_REVERSE') || state.nirReversing) return;
    const seriesField = $('shop-nir-storno-invoice-series');
    const numberField = $('shop-nir-storno-invoice-number');
    const dateField = $('shop-nir-storno-invoice-date');
    const invoiceDetails = {
      supplier_invoice_series: String(seriesField?.value || '').trim() || null,
      supplier_invoice_number: String(numberField?.value || '').trim(),
      supplier_invoice_date: String(dateField?.value || '').trim(),
      customer_return_nir_id: supplierReturnContext?.customerReturnNirId,
    };
    const selectedInputs = [...($('shop-nir-storno-lines')?.querySelectorAll('[data-nir-storno-line]:checked') || [])];
    const selectedLines = selectedInputs.map(input => ({ line_id: input.dataset.nirStornoLine, quantity: input.closest('label')?.querySelector('[data-nir-storno-quantity-input]')?.value || '' }));
    let firstInvalid = null;
    const invalidInvoiceFields = [
      ...(!invoiceDetails.supplier_invoice_number ? [numberField] : []),
      ...(!invoiceDetails.supplier_invoice_date ? [dateField] : []),
    ].filter(Boolean);
    invalidInvoiceFields.forEach(field => field.classList.add('invalid'));
    if (invalidInvoiceFields.length) {
      $('shop-nir-storno-invoice-error').hidden = false;
      firstInvalid = invalidInvoiceFields[0];
    }
    if (!selectedLines.length) {
      $('shop-nir-storno-selection-error').hidden = false;
      firstInvalid ||= $('shop-nir-storno-lines').querySelector('input');
    }
    selectedInputs.forEach(input => {
      const field = input.closest('label')?.querySelector('[data-nir-storno-quantity-input]');
      const numeric = Number(field?.value || 0); const maximum = Number(field?.max || 0);
      if (!field || !Number.isFinite(numeric) || numeric <= 0 || numeric > maximum) {
        field?.classList.add('invalid');
        $('shop-nir-storno-selection-error').hidden = false;
        firstInvalid ||= field || input;
      }
    });
    if (!reason) {
      reasonField?.classList.add('invalid');
      $('shop-nir-reverse-error').hidden = false;
      firstInvalid ||= reasonField;
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }
    const button = $('shop-nir-reverse-confirm');
    const label = button?.querySelector('span');
    state.nirReversing = true;
    if (button) button.disabled = true;
    if (label) label.textContent = 'Se stornează...';
    try {
      const result = await window.SHOP_API.reverseNir(document.id, document.row_version, reason, selectedLines, invoiceDetails);
      const stornoDocument = result?.reversal || result?.storno?.document || (result?.storno && typeof result.storno === 'object' ? result.storno : null);
      let attachmentWarning = '';
      if (state.nirStornoPendingFiles.length && stornoDocument?.id) {
        try { await uploadNirStornoFiles(stornoDocument.id); }
        catch (uploadError) { attachmentWarning = ` Stornarea a fost creată, dar documentele nu s-au putut încărca: ${uploadError.message || 'eroare necunoscută'}`; }
      }
      const updatedOriginal = result?.original || result?.document || result?.storno?.original || await window.SHOP_API.getNir(document.id);
      const fullyStorned = Boolean(result?.fully_storned || updatedOriginal?.fully_storned || updatedOriginal?.status === 'reversed');
      state.nirEditor = supplierReturnContext
        ? await window.SHOP_API.getNir(supplierReturnContext.customerReturnNirId)
        : { ...updatedOriginal, ...(fullyStorned ? { fully_storned: true, can_storno: false } : {}) };
      state.nirReversing = false;
      closeModal('shop-nir-reverse-dialog');
      renderNirEditor();
      void loadNirAccountingDetails();
      await loadNirs(state.pages.nirs);
      toast(`${fullyStorned ? 'Factura a fost stornată integral.' : `${selectedLines.length} ${selectedLines.length === 1 ? 'poziție a fost stornată' : 'poziții au fost stornate'}.`} Document creat: ${stornoDocument?.nir_number || 'document de stornare'}.${attachmentWarning}`, attachmentWarning ? 'error' : 'success');
    } catch (error) {
      toast(error.message || 'Factura nu poate fi stornată.', 'error');
    } finally {
      state.nirReversing = false;
      if (button) button.disabled = false;
      if (label) label.textContent = 'Stornare factură';
    }
  }

  function nirRegistryIsoDate(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function nirRegistryPeriodRange(period = state.nirRegistryDownloadPeriod) {
    const today = new Date();
    const end = nirRegistryIsoDate(today);
    if (period === 'all') return { from: '', to: '', label: 'toată perioada' };
    if (period === 'year') return { from: `${today.getFullYear()}-01-01`, to: end, label: `anul ${today.getFullYear()}` };
    if (period === 'six_months' || period === 'three_months') {
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      start.setMonth(start.getMonth() - (period === 'six_months' ? 6 : 3));
      return { from: nirRegistryIsoDate(start), to: end, label: period === 'six_months' ? 'ultimele 6 luni' : 'ultimele 3 luni' };
    }
    if (period === 'last_month') {
      return { from: nirRegistryIsoDate(new Date(today.getFullYear(), today.getMonth() - 1, 1)), to: nirRegistryIsoDate(new Date(today.getFullYear(), today.getMonth(), 0)), label: 'luna trecută' };
    }
    if (period === 'custom') return { from: $('shop-nir-registry-from')?.value || '', to: $('shop-nir-registry-to')?.value || '', label: 'perioada aleasă' };
    return { from: nirRegistryIsoDate(new Date(today.getFullYear(), today.getMonth(), 1)), to: end, label: 'luna curentă' };
  }

  function updateNirRegistryDownloadDialog() {
    document.querySelectorAll('[data-nir-registry-content]').forEach(button => button.classList.toggle('active', button.dataset.nirRegistryContent === state.nirRegistryDownloadContent));
    document.querySelectorAll('[data-nir-registry-period]').forEach(button => button.classList.toggle('active', button.dataset.nirRegistryPeriod === state.nirRegistryDownloadPeriod));
    const custom = state.nirRegistryDownloadPeriod === 'custom';
    if ($('shop-nir-registry-custom')) $('shop-nir-registry-custom').hidden = !custom;
    const range = nirRegistryPeriodRange();
    const full = state.nirRegistryDownloadContent === 'complete';
    showExcelAction($('shop-nir-registry-download-dialog'), !full);
    if ($('shop-nir-registry-download-summary')) $('shop-nir-registry-download-summary').textContent = `${full ? 'Arhivă completă' : 'Registru Excel'} pentru ${range.label}`;
    if ($('shop-nir-registry-download-range')) $('shop-nir-registry-download-range').textContent = range.from && range.to ? `${range.from.split('-').reverse().join('.')} — ${range.to.split('-').reverse().join('.')}` : custom ? 'Completează ambele date.' : 'Toate NIR-urile din registru.';
  }

  function openNirRegistryDownloadDialog() {
    const range = nirRegistryPeriodRange('current_month');
    const fromField = $('shop-nir-registry-from');
    const toField = $('shop-nir-registry-to');
    if (fromField && !fromField.value) fromField.value = range.from;
    if (toField && !toField.value) toField.value = range.to;
    updateNirRegistryDownloadDialog();
    openModal('shop-nir-registry-download-dialog');
  }

  function formatNirExportDuration(seconds) {
    const value = Math.max(0, Math.ceil(Number(seconds) || 0));
    if (value < 60) return `${value} sec`;
    const minutes = Math.floor(value / 60);
    const remainder = value % 60;
    return remainder ? `${minutes} min ${remainder} sec` : `${minutes} min`;
  }

  function startNirExportProgress(estimate = {}, title = 'Pregătim exportul') {
    if (state.nirExportProgressTimer) clearInterval(state.nirExportProgressTimer);
    const startedAt = Date.now();
    const estimatedSeconds = Math.max(1, Number(estimate.estimated_seconds) || 3);
    const titleElement = $('shop-nir-export-progress-title');
    const detailElement = $('shop-nir-export-progress-detail');
    if (titleElement) titleElement.textContent = title;
    if (detailElement) detailElement.textContent = estimate.bundle_type === 'registry' ? 'Construim registrul Excel optimizat…' : 'Generăm documentele și împachetăm arhiva ZIP…';
    if ($('shop-nir-export-progress-docs')) $('shop-nir-export-progress-docs').textContent = Number(estimate.document_count || 0).toLocaleString('ro-RO');
    if ($('shop-nir-export-progress-lines')) $('shop-nir-export-progress-lines').textContent = Number(estimate.line_count || 0).toLocaleString('ro-RO');
    if ($('shop-nir-export-progress-files')) $('shop-nir-export-progress-files').textContent = Number(estimate.attachment_count || 0).toLocaleString('ro-RO');
    openModal('shop-nir-export-progress-dialog');
    const render = () => {
      const elapsed = (Date.now() - startedAt) / 1000;
      const adaptiveTotal = Math.max(estimatedSeconds, elapsed / 0.9);
      const percent = Math.min(94, Math.max(2, Math.round(2 + (elapsed / adaptiveTotal) * 92)));
      const remaining = Math.max(1, adaptiveTotal - elapsed);
      if ($('shop-nir-export-progress-percent')) $('shop-nir-export-progress-percent').textContent = `${percent}%`;
      if ($('shop-nir-export-progress-eta')) $('shop-nir-export-progress-eta').textContent = `Timp estimat rămas: ${formatNirExportDuration(remaining)}`;
      if ($('shop-nir-export-progress-fill')) $('shop-nir-export-progress-fill').style.width = `${percent}%`;
    };
    render();
    state.nirExportProgressTimer = setInterval(render, 250);
  }

  async function finishNirExportProgress(success = true) {
    if (state.nirExportProgressTimer) clearInterval(state.nirExportProgressTimer);
    state.nirExportProgressTimer = null;
    if (!success) {
      closeModal('shop-nir-export-progress-dialog');
      return;
    }
    if ($('shop-nir-export-progress-percent')) $('shop-nir-export-progress-percent').textContent = '100%';
    if ($('shop-nir-export-progress-eta')) $('shop-nir-export-progress-eta').textContent = 'Fișierul este pregătit';
    if ($('shop-nir-export-progress-fill')) $('shop-nir-export-progress-fill').style.width = '100%';
    if ($('shop-nir-export-progress-detail')) $('shop-nir-export-progress-detail').textContent = 'Export finalizat. Descărcarea pornește acum.';
    await new Promise(resolve => setTimeout(resolve, 320));
    closeModal('shop-nir-export-progress-dialog');
  }

  async function downloadNirRegistry() {
    if (state.nirRegistryDownloading) return;
    const range = nirRegistryPeriodRange();
    if (state.nirRegistryDownloadPeriod === 'custom' && (!range.from || !range.to || range.from > range.to)) {
      toast('Alege o perioadă personalizată validă.', 'error');
      return;
    }
    state.nirRegistryDownloading = true;
    const button = $('shop-nir-registry-download-confirm');
    button?.classList.add('is-loading');
    if (button) button.disabled = true;
    try {
      const complete = state.nirRegistryDownloadContent === 'complete';
      closeModal('shop-nir-registry-download-dialog');
      startNirExportProgress({ estimated_seconds: complete ? 12 : 2, bundle_type: complete ? 'complete' : 'registry' }, complete ? 'Pregătim arhiva completă' : 'Pregătim registrul Excel');
      try {
        const estimate = await window.SHOP_API.getNirExportEstimate(range.from, range.to, complete);
        startNirExportProgress(estimate, complete ? 'Pregătim arhiva completă' : 'Pregătim registrul Excel');
      } catch (_) {
        // Exportul continuă și pe serverele API mai vechi; estimarea de rezervă rămâne vizibilă.
      }
      const file = await window.SHOP_API.downloadNirRegistryBundle(range.from, range.to, complete);
      await finishNirExportProgress(true);
      saveNirDownload(file);
      toast(complete ? 'Arhiva completă a registrului NIR a fost descărcată.' : 'Registrul NIR în Excel a fost descărcat.');
    } catch (error) {
      await finishNirExportProgress(false);
      toast(error.message || 'Registrul NIR nu a putut fi descărcat.', 'error');
    } finally {
      state.nirRegistryDownloading = false;
      button?.classList.remove('is-loading');
      if (button) button.disabled = false;
    }
  }

  async function downloadNirBundle(id, button) {
    if (!id || state.nirBundleDownloading) return;
    state.nirBundleDownloading = id;
    button?.classList.add('is-loading');
    if (button) button.disabled = true;
    try {
      const document = state.nirs?.find(item => item.id === id);
      startNirExportProgress({ document_count: 1, line_count: Number(document?.line_count || 0), attachment_count: Number(document?.attachment_count || 0), estimated_seconds: Math.max(2, 1.5 + Number(document?.line_count || 0) * 0.1), bundle_type: 'complete' }, `Pregătim ${document?.nir_number || 'NIR-ul'}`);
      const file = await window.SHOP_API.downloadNirBundle(id);
      await finishNirExportProgress(true);
      saveNirDownload(file);
      toast('NIR-ul, Excelul și toate documentele au fost descărcate într-o arhivă ZIP.');
    } catch (error) {
      await finishNirExportProgress(false);
      toast(error.message || 'Arhiva NIR nu a putut fi descărcată.', 'error');
    } finally {
      state.nirBundleDownloading = '';
      button?.classList.remove('is-loading');
      if (button) button.disabled = false;
    }
  }

  function saveNirDownload(file) {
    const bytes = Uint8Array.from(atob(file.content_base64), char => char.charCodeAt(0));
    const blob = new Blob([bytes], { type: file.mime_type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = file.file_name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function isUnknownShopAction(error) {
    return /actiune\s+shop\s+necunoscuta/i.test(String(error?.message || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  }

  function legacyNirAttachmentFile(attachment) {
    const date = String(attachment?.created_at || '').match(/^(\d{4})-(\d{2})/);
    const id = String(attachment?.id || '').replace(/-/g, '').toLowerCase();
    const extension = String(attachment?.extension || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!date || !/^[a-f0-9]{32}$/.test(id) || !extension) return null;
    const apiBase = String(window.SHOP_API_URL || 'https://cubisshop.ro/shop-api').replace(/\/$/, '');
    return { url: `${apiBase}/uploads/nir/${date[1]}/${date[2]}/${id}.${extension}`, fileName: attachment.original_name || `document.${extension}` };
  }

  async function saveLegacyNirAttachments(attachments) {
    const files = attachments.map(legacyNirAttachmentFile).filter(Boolean);
    if (!files.length || typeof window.saveRemoteFiles !== 'function') throw new Error('Documentele salvate nu pot fi descărcate cu această versiune.');
    const result = await window.saveRemoteFiles(files);
    if (!result?.success && !result?.canceled) throw new Error(result?.error || 'Documentele nu au putut fi salvate.');
    return result;
  }

  async function downloadNirAttachment(attachmentId) {
    if (!state.nirEditor?.id || !attachmentId) return;
    try {
      saveNirDownload(await window.SHOP_API.downloadNirAttachment(state.nirEditor.id, attachmentId));
      toast('Documentul furnizorului a fost descarcat.');
    } catch (error) {
      const attachment = state.nirEditor.attachments?.find(item => item.id === attachmentId);
      if (attachment && isUnknownShopAction(error)) {
        try { const result = await saveLegacyNirAttachments([attachment]); if (result?.success) toast('Documentul furnizorului a fost descarcat.'); }
        catch (legacyError) { toast(legacyError.message || 'Documentul nu a putut fi descarcat.', 'error'); }
      } else toast(error.message || 'Documentul nu a putut fi descarcat.', 'error');
    }
  }

  async function downloadAllNirAttachments() {
    if (!state.nirEditor?.id || !state.nirEditor.attachments?.length) return;
    try {
      saveNirDownload(await window.SHOP_API.downloadAllNirAttachments(state.nirEditor.id));
      toast('Arhiva cu toate documentele a fost descarcata.');
    } catch (error) {
      if (isUnknownShopAction(error)) {
        try { const result = await saveLegacyNirAttachments(state.nirEditor.attachments); if (result?.success) toast(`${result.count || state.nirEditor.attachments.length} documente au fost descarcate.`); }
        catch (legacyError) { toast(legacyError.message || 'Documentele nu au putut fi descarcate.', 'error'); }
      } else toast(error.message || 'Documentele nu au putut fi descarcate.', 'error');
    }
  }

  async function exportNir(format) {
    if (!state.nirEditor) return;
    try {
      saveNirDownload(await window.SHOP_API.exportNir(state.nirEditor.id, format));
    } catch (error) { toast(error.message || 'Exportul a esuat.', 'error'); }
  }

  function empty(title, text) { return `<div class="shop-commerce-empty"><b>◇</b><strong>${esc(title)}</strong><p>${esc(text)}</p></div>`; }
  for (const [id, kind] of [['shop-category-add', 'categories'], ['shop-brand-add', 'brands'], ['shop-manufacturer-add', 'manufacturers']]) {
    const add = $(id); if (!add) continue;
    const group = document.createElement('div'); group.className = 'shop-catalog-export-actions'; add.parentNode.insertBefore(group, add); group.appendChild(add);
    const button = document.createElement('button'); button.type = 'button'; button.className = 'shop-product-export-trigger';
    button.setAttribute('aria-label', 'Exportă în XLSX'); button.innerHTML = `${productExportIcon()}<span>Exportă XLSX</span>`;
    button.onclick = () => openRegistryExport(kind, button); group.appendChild(button);
  }
  mount();
})();
