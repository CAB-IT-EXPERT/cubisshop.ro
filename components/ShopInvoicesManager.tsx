import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useAndroidSearchBack from '@/hooks/useAndroidSearchBack';
import { ActivityIndicator, Alert, Image, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ArrowLeft, Building2, ChevronRight, Clock3, Download, FileText, Link2, Mail, MailCheck, MapPin, Package, RefreshCw, RotateCcw, Search, Send, ShoppingBag, Trash2, Truck, WalletCards, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Theme } from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { shopApi, ShopInvoiceItem, ShopInvoiceParty, ShopIssuedInvoice, ShopProduct } from '@/services/shopApi';
import ShopPagination from '@/components/ShopPagination';
import SwipeDownSheet, { type SwipeDownSheetHandle } from '@/components/SwipeDownSheet';

const smartBillLogo = require('../assets/images/smartbill-logo.png');
const blue = '#0965cf';
const ink = '#14324e';
const muted = '#58708a';
const border = '#d7e4f0';
const filters = { all: 'Toate', paid: 'Plătite', unpaid: 'Neplătite', return: 'Retururi' };
type Filter = keyof typeof filters;
const states = {
  paid: { title: 'Plătită', color: '#087650', bg: '#e8f8f0' },
  unpaid: { title: 'Neplătită', color: '#995506', bg: '#fff4dc' },
  return: { title: 'Retur', color: '#ab3861', bg: '#ffedf4' },
};

function InvoiceStatus({ status }: { status: ShopIssuedInvoice['status'] }) {
  const { title, color, bg } = states[status] || states.unpaid;
  return <View style={[styles.status, { backgroundColor: bg }]}>
    <View style={[styles.dot, { backgroundColor: color }]} />
    <Text style={[styles.statusLabel, { color }]}>{title}</Text>
  </View>;
}

function InvoiceSource({ provider }: { provider: ShopIssuedInvoice['provider'] }) {
  return <View style={styles.source}>
    {provider === 'smartbill' ? <Image source={smartBillLogo} style={styles.sourceIcon} resizeMode="contain" /> : <Clock3 size={15} color={muted} />}
    <Text style={styles.sourceText}>{provider === 'smartbill' ? 'SmartBill' : 'Istoric'}</Text>
  </View>;
}

function Party({ buyer = false, party }: { buyer?: boolean; party: ShopInvoiceParty }) {
  const Icon = buyer ? MapPin : Building2;
  const address = [party.address, party.city, party.county, party.postal_code].filter(Boolean).join(', ');
  const contact = [party.email, party.phone].filter(Boolean).join(' · ');
  return <View style={styles.party}>
    <View style={[styles.partyIcon, buyer && styles.buyerIcon]}><Icon size={18} color={buyer ? '#087c91' : blue} /></View>
    <View style={styles.grow}>
      <Text style={styles.caption}>{buyer ? 'Client' : 'Furnizor'}</Text>
      <Text style={styles.name}>{party.name || '—'}</Text>
      <Text style={styles.caption}>{party.cui ? `CUI ${party.cui}` : buyer ? 'Persoană fizică' : 'CUI —'}
        {party.registration_number ? ` · ${party.registration_number}` : ''}</Text>
      <Text style={styles.caption}>{address || 'Adresă necompletată'}</Text>
      {!!contact && <Text style={styles.caption}>{contact}</Text>}
    </View>
  </View>;
}

function Metric({ Icon, label, value, color }: { Icon: typeof FileText; label: string; value: string; color: string }) {
  return <View style={styles.metric}>
    <View style={styles.metricHeading}><Icon size={15} color={color} /><Text style={styles.caption}>{label}</Text></View>
    <Text style={styles.metricValue}>{value}</Text>
  </View>;
}

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function totalFor(invoices: ShopIssuedInvoice[], status: ShopIssuedInvoice['status']) {
  const sums = new Map<string, number>();
  for (const invoice of invoices) {
    if (invoice.status !== status) continue;
    const currency = invoice.currency || 'RON';
    sums.set(currency, (sums.get(currency) || 0) + Number(invoice.total || 0));
  }
  return Array.from(sums, ([currency, sum]) => money(sum, currency)).join('\n') || money(0, 'RON');
}

const shopApiBase = (process.env.EXPO_PUBLIC_SHOP_API_URL || 'https://cubisshop.ro/shop-api').replace(/\/$/, '');

function money(value: number, currency: string) {
  return `${new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} ${currency}`;
}

function dateLabel(value: string) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value;
}

function assetUrl(path?: string) {
  const value = String(path || '').trim();
  if (!value) return '';
  return /^https?:\/\//i.test(value) ? value : `${shopApiBase}/${value.replace(/^\/+/, '')}`;
}

function invoiceLine(item: ShopInvoiceItem) {
  const discount = Math.max(0, Math.min(100, Number(item.discount_percent || 0)));
  const baseNet = Number(item.quantity || 0) * Number(item.unit_price || 0);
  const discountNet = Math.max(0, Number(item.discount_amount ?? (baseNet * discount / 100)));
  const net = Math.max(0, baseNet - discountNet);
  const vat = net * Math.max(0, Number(item.vat_rate || 0)) / 100;
  const discountGross = Math.max(0, Number(item.discount_amount_gross ?? (discountNet * (1 + Math.max(0, Number(item.vat_rate || 0)) / 100))));
  return { baseNet, discountNet, discountGross, net, vat, gross: net + vat };
}

export default function ShopInvoicesManager({ initialInvoiceId = null, onInitialInvoiceHandled }: { initialInvoiceId?: string | null; onInitialInvoiceHandled?: () => void }) {
  const { token } = useAuth();
  const insets = useSafeAreaInsets();
  const [invoices, setInvoices] = useState<ShopIssuedInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Filter>('all');
  const [focused, setFocused] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const toolbarY = useRef(0);
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedInvoice, setSelectedInvoice] = useState<ShopIssuedInvoice | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<ShopProduct | null>(null);
  const [productLoading, setProductLoading] = useState(false);
  const [productError, setProductError] = useState('');
  const detailRequest = useRef(0);
  const initialOpenedInvoiceId = useRef<string | null>(null);
  const invoiceSheetRef = useRef<SwipeDownSheetHandle>(null);
  const search = useCallback((value: string) => { setQuery(value); setPage(1); }, []);
  useAndroidSearchBack(query, useCallback(() => search(''), [search]));
  const showResults = () => scroll.current?.scrollTo({ y: Math.max(0, toolbarY.current - 10), animated: true });

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try { setInvoices(await shopApi.listInvoices(token)); }
    catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Facturile nu au putut fi încărcate.'); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  const totalsByStatus = useMemo(() => ({
    paid: totalFor(invoices, 'paid'), unpaid: totalFor(invoices, 'unpaid'), return: totalFor(invoices, 'return'),
  }), [invoices]);
  const matching = useMemo(() => {
    const term = normalize(query);
    if (!term) return invoices;
    return invoices.filter(invoice => normalize([
      invoice.display_number, invoice.order_number, invoice.buyer_name, invoice.buyer_cui, invoice.customer_email,
      invoice.total, invoice.currency, dateLabel(invoice.issue_date), invoice.provider === 'smartbill' ? 'SmartBill' : 'Istoric',
    ].join(' ')).includes(term));
  }, [invoices, query]);
  const filtered = status === 'all' ? matching : matching.filter(invoice => invoice.status === status);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const download = async (invoice: ShopIssuedInvoice) => {
    if (!token || busy) return;
    setBusy(invoice.id);
    try {
      const file = await shopApi.getInvoicePublicLink(token, invoice.id, 'pdf');
      const uri = `${FileSystem.cacheDirectory}${String(file.file_name || 'factura.pdf').replace(/[\\/:*?"<>|]/g, '-')}`;
      await FileSystem.downloadAsync(file.url, uri);
      await Sharing.shareAsync(uri, { mimeType: file.mime_type, dialogTitle: `Descarcă ${invoice.display_number}` });
    } catch (downloadError) { Alert.alert('Descărcare nereușită', downloadError instanceof Error ? downloadError.message : 'Încearcă din nou.'); }
    finally { setBusy(null); }
  };

  const deleteInvoice = async (invoice: ShopIssuedInvoice) => {
    if (!token || busy) return;
    setBusy(invoice.id);
    let verifiedInvoice: ShopIssuedInvoice;
    try {
      verifiedInvoice = await shopApi.getInvoice(token, invoice.id);
      setSelectedInvoice((current) => current?.id === verifiedInvoice.id ? verifiedInvoice : current);
      setInvoices((current) => current.map((item) => item.id === verifiedInvoice.id
        ? { ...item, can_delete: Boolean(verifiedInvoice.can_delete), spv_status: verifiedInvoice.spv_status }
        : item));
    } catch (verifyError) {
      Alert.alert('Verificare nereușită', verifyError instanceof Error ? verifyError.message : 'Permisiunea de ștergere nu a putut fi verificată.');
      setBusy(null);
      return;
    }
    setBusy(null);
    if (!verifiedInvoice.can_delete) return;
    Alert.alert(
      'Ștergi ultima factură?',
      `${verifiedInvoice.display_number} este un document istoric local eligibil pentru ștergere. Stocul și mișcările vor fi refăcute. Facturile SmartBill nu pot fi șterse din Cubis.`,
      [
        { text: 'Renunță', style: 'cancel' },
        { text: 'Șterge factura', style: 'destructive', onPress: async () => {
          setBusy(verifiedInvoice.id);
          try {
            await shopApi.deleteInvoice(token, verifiedInvoice.id);
            setSelectedInvoice(null);
            setInvoices((current) => current.filter((item) => item.id !== verifiedInvoice.id));
            Alert.alert('Factura a fost ștearsă', `Numărul ${verifiedInvoice.display_number} este disponibil pentru următoarea factură.`);
            void load();
          } catch (deleteError) {
            Alert.alert('Factura nu a fost ștearsă', deleteError instanceof Error ? deleteError.message : 'Încearcă din nou.');
          } finally { setBusy(null); }
        } },
      ],
    );
  };

  const sendEmail = async (invoice: ShopIssuedInvoice) => {
    if (!token || busy) return;
    if (!invoice.customer_email) return Alert.alert('Adresă lipsă', 'Comanda nu are o adresă de e-mail validă.');
    Alert.alert('Trimite factura', `Trimiți ${invoice.display_number} la ${invoice.customer_email}?`, [
      { text: 'Renunță', style: 'cancel' },
      { text: 'Trimite', onPress: async () => {
        setBusy(invoice.id);
        try {
          const result = await shopApi.sendInvoiceEmail(token, invoice.id);
          if (!result.sent) throw new Error(result.error || 'E-mailul nu a putut fi trimis.');
          const sent = { email_sent_at: new Date().toISOString(), email_last_error: null };
          setInvoices((current) => current.map((item) => item.id === invoice.id ? { ...item, ...sent } : item));
          setSelectedInvoice(current => current?.id === invoice.id ? { ...current, ...sent } : current);
          Alert.alert('Factura a fost trimisă', `Clientul a primit PDF-ul la ${result.recipient}.`);
        } catch (emailError) { Alert.alert('E-mail netrimis', emailError instanceof Error ? emailError.message : 'Încearcă din nou.'); }
        finally { setBusy(null); }
      } },
    ]);
  };

  const copyPublicLink = async (invoice: ShopIssuedInvoice) => {
    if (!token || busy) return;
    setBusy(invoice.id);
    try {
      const result = await shopApi.getInvoicePublicLink(token, invoice.id, 'pdf');
      await Clipboard.setStringAsync(result.url);
      Alert.alert('Link copiat', `Linkul securizat pentru ${invoice.display_number} a fost copiat.`);
    } catch (linkError) { Alert.alert('Link indisponibil', linkError instanceof Error ? linkError.message : 'Încearcă din nou.'); }
    finally { setBusy(null); }
  };

  const openInvoice = useCallback(async (invoice: ShopIssuedInvoice) => {
    if (!token) return;
    const request = ++detailRequest.current;
    setSelectedInvoice({ ...invoice, can_delete: false });
    setSelectedProduct(null);
    setDetailError('');
    setDetailLoading(true);
    try {
      const detail = await shopApi.getInvoice(token, invoice.id);
      if (request !== detailRequest.current) return;
      if (!detail?.payload) throw new Error('Serverul nu a trimis datele complete ale facturii. Reîncearcă după actualizare.');
      setSelectedInvoice(detail);
    }
    catch (openError) {
      if (request === detailRequest.current) setDetailError(openError instanceof Error ? openError.message : 'Fișa facturii nu a putut fi încărcată.');
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!initialInvoiceId) {
      initialOpenedInvoiceId.current = null;
      return;
    }
    if (loading || initialOpenedInvoiceId.current === initialInvoiceId) return;
    const invoice = invoices.find((item) => item.id === initialInvoiceId);
    if (!invoice) return;
    initialOpenedInvoiceId.current = initialInvoiceId;
    onInitialInvoiceHandled?.();
    void openInvoice(invoice);
  }, [initialInvoiceId, invoices, loading, onInitialInvoiceHandled, openInvoice]);

  const openProduct = async (productId?: string | null) => {
    if (!token || !productId) return;
    setSelectedProduct(null);
    setProductError('');
    setProductLoading(true);
    try { setSelectedProduct(await shopApi.getProduct(token, productId)); }
    catch (openError) { setProductError(openError instanceof Error ? openError.message : 'Fișa produsului nu a putut fi încărcată.'); }
    finally { setProductLoading(false); }
  };

  const closeInvoice = () => {
    ++detailRequest.current;
    setDetailLoading(false);
    setSelectedInvoice(null);
    setSelectedProduct(null);
    setDetailError('');
    setProductError('');
  };

  const dismissInvoice = () => {
    if (invoiceSheetRef.current) invoiceSheetRef.current.dismiss();
    else closeInvoice();
  };

  const payload = selectedInvoice?.payload;
  const invoiceItems = payload?.items || [];
  const totals = invoiceItems.reduce((sum, item) => {
    const line = invoiceLine(item);
    return { net: sum.net + line.net, vat: sum.vat + line.vat, gross: sum.gross + line.gross };
  }, { net: 0, vat: 0, gross: 0 });
  const calculatedDiscount = invoiceItems.reduce((sum, item) => sum + invoiceLine(item).discountGross, 0);
  const discountTotal = Math.max(0, Number(payload?.discount_total || calculatedDiscount));
  const discountCode = String(payload?.discount_code || '').trim();
  const productImage = selectedProduct?.images?.[0]?.url || '';
  const showingProduct = Boolean(productLoading || productError || selectedProduct);
  const sheetHeader = <View style={styles.detailHeader}>
    {showingProduct
      ? <TouchableOpacity style={styles.detailHeaderButton} accessibilityRole="button" accessibilityLabel="Înapoi la factură"
          onPress={() => { setSelectedProduct(null); setProductError(''); setProductLoading(false); }}>
          <ArrowLeft size={20} color={ink} />
        </TouchableOpacity>
      : <View style={styles.detailHeaderIcon}><FileText size={22} color="white" /></View>}
    <View style={styles.detailHeaderCopy}>
      <Text style={styles.detailEyebrow}>{showingProduct ? 'Fișă produs' : 'Fișă factură'}</Text>
      <Text style={styles.detailTitle} numberOfLines={1}>
        {showingProduct ? selectedProduct?.name || 'Se încarcă produsul…' : selectedInvoice?.display_number || 'Factură'}
      </Text>
    </View>
    <TouchableOpacity style={styles.detailHeaderButton} onPress={dismissInvoice} accessibilityRole="button" accessibilityLabel="Închide fișa">
      <X size={19} color={ink} />
    </TouchableOpacity>
  </View>;

  return <><ScrollView ref={scroll} style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: 105 + insets.bottom }]}
    keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
    {loading ? <View style={styles.state}><ActivityIndicator color={blue} /><Text style={styles.stateText}>Se încarcă facturile emise…</Text></View>
      : error ? <View style={styles.state}><Text style={styles.error}>{error}</Text>
          <TouchableOpacity style={styles.retry} onPress={() => void load()}><Text style={styles.retryText}>Încearcă din nou</Text></TouchableOpacity>
        </View> : <>
      <View style={[styles.metrics, width >= 720 && styles.wide]}>
        <View style={styles.metricRow}>
          <Metric Icon={FileText} label="Facturi emise" value={String(invoices.length)} color={blue} />
          <Metric Icon={WalletCards} label="Încasat" value={totalsByStatus.paid} color={states.paid.color} />
        </View>
        <View style={styles.metricRow}>
          <Metric Icon={Clock3} label="De încasat" value={totalsByStatus.unpaid} color={states.unpaid.color} />
          <Metric Icon={RotateCcw} label="Retururi" value={totalsByStatus.return} color={states.return.color} />
        </View>
      </View>
      <View style={styles.toolbar} onLayout={e => { toolbarY.current = e.nativeEvent.layout.y; }}>
        <View style={styles.searchRow}>
          <View style={[styles.search, focused && styles.focused]}>
            <Search size={17} color={blue} />
            <TextInput value={query} onChangeText={search} onFocus={() => { setFocused(true); showResults(); }}
              onBlur={() => setFocused(false)} autoCapitalize="none" autoCorrect={false} returnKeyType="search"
              placeholder={width < 360 ? 'Factură, client, CUI…' : 'Factură, comandă, client, CUI…'} placeholderTextColor={muted} style={styles.input}
              accessibilityLabel="Caută în facturile emise" />
            {!!query && <TouchableOpacity style={styles.clear} accessibilityRole="button"
              accessibilityLabel="Șterge căutarea" onPress={() => search('')}><X size={17} color={muted} /></TouchableOpacity>}
          </View>
          <TouchableOpacity style={styles.refresh} accessibilityRole="button"
            accessibilityLabel="Actualizează facturile" onPress={() => void load()}><RefreshCw size={18} color={blue} /></TouchableOpacity>
        </View>
        <View style={styles.filters}>
          {(Object.keys(filters) as Filter[]).map(key => {
            const count = key === 'all' ? matching.length : matching.filter(item => item.status === key).length;
            return <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{ selected: status === key }}
              accessibilityLabel={`${filters[key]}, ${count}`} style={[styles.filter, status === key && styles.chosen]}
              onPress={() => { setStatus(key); setPage(1); }}>
              <Text style={[styles.filterLabel, status === key && styles.blue]}>{filters[key]}</Text>
              {width >= 420 && <Text style={[styles.caption, status === key && styles.blue]}>{count}</Text>}
            </TouchableOpacity>;
          })}
        </View>
      </View>
      {paged.length ? <>
        <View style={styles.results}>
          <Text style={styles.heading}>{filtered.length === 1 ? '1 factură' : `${filtered.length} facturi`}</Text>
          <Text style={styles.caption}>Pagina {safePage} din {pageCount}</Text>
        </View>
        {paged.map(invoice => {
          const EmailIcon = invoice.email_sent_at ? MailCheck : Mail;
          return <TouchableOpacity key={invoice.id} activeOpacity={0.78} style={styles.card} accessibilityRole="button"
            accessibilityLabel={`Factura ${invoice.display_number}, ${invoice.buyer_name}, ${states[invoice.status]?.title}, ${money(invoice.total, invoice.currency)}`}
            onPress={() => void openInvoice(invoice)}>
            <View style={styles.row}>
              <View style={styles.cardIcon}><FileText size={20} color={blue} /></View>
              <View style={styles.grow}>
                <Text style={styles.heading} numberOfLines={1}>{invoice.display_number}</Text>
                <Text style={styles.caption}>{dateLabel(invoice.issue_date)}</Text>
              </View>
              <InvoiceStatus status={invoice.status} />
            </View>
            <View style={styles.contact}>
              <Text style={styles.name} numberOfLines={2}>{invoice.buyer_name || '—'}</Text>
              <View style={styles.source}>
                <EmailIcon size={14} color={invoice.email_sent_at ? states.paid.color : muted} />
                <Text style={[styles.caption, styles.grow]} numberOfLines={1}>{invoice.customer_email || 'Fără e-mail'}</Text>
              </View>
            </View>
            <View style={[styles.row, styles.cardBottom]}>
              <View style={styles.grow}>
                <Text style={styles.order} numberOfLines={1}>{invoice.order_number}</Text>
                <InvoiceSource provider={invoice.provider} />
              </View>
              <Text style={styles.amount}>{money(invoice.total, invoice.currency)}</Text>
              <View style={styles.open}><ChevronRight size={17} color={blue} /></View>
            </View>
          </TouchableOpacity>;
        })}
        <ShopPagination numbered page={safePage} pageSize={pageSize} total={filtered.length}
          onPageChange={value => { setPage(value); showResults(); }}
          onPageSizeChange={value => { setPageSize(value); setPage(1); showResults(); }} />
      </> : <View style={styles.state}>
        <FileText size={28} color={blue} />
        <Text style={styles.heading}>{invoices.length ? 'Nu am găsit facturi' : 'Nu există facturi emise'}</Text>
        <Text style={styles.stateText}>{invoices.length ? 'Încearcă alt număr de factură sau schimbă filtrul.' : 'Prima factură va apărea aici după emiterea dintr-o comandă.'}</Text>
        {invoices.length > 0 && <TouchableOpacity style={styles.retry} accessibilityRole="button" onPress={() => { search(''); setStatus('all'); }}>
          <Text style={styles.retryText}>Resetează filtrele</Text>
        </TouchableOpacity>}
      </View>}
    </>}
  </ScrollView><Modal visible={Boolean(selectedInvoice)} transparent animationType="fade" statusBarTranslucent onRequestClose={dismissInvoice}><GestureHandlerRootView style={styles.modalGestureRoot}><View style={styles.modalBackdrop}><SwipeDownSheet ref={invoiceSheetRef} visible={Boolean(selectedInvoice)} onClose={closeInvoice} disabled={Boolean(busy)} header={sheetHeader} style={[styles.detailSheet, { paddingTop: Math.max(insets.top, 12), paddingBottom: Math.max(insets.bottom, 12) }]}>
    {showingProduct ? <>
      {productLoading ? <View style={styles.detailLoading}><ActivityIndicator color={Colors.orange} /><Text style={styles.stateText}>Se pregătește fișa produsului...</Text></View> : productError ? <View style={styles.detailLoading}><Text style={styles.error}>{productError}</Text><TouchableOpacity style={styles.retry} onPress={() => setProductError('')}><Text style={styles.retryText}>Înapoi la factură</Text></TouchableOpacity></View> : selectedProduct ? <ScrollView contentContainerStyle={styles.detailScroll} showsVerticalScrollIndicator={false}>
        <View style={styles.productHero}>{productImage ? <Image source={{ uri: productImage }} style={styles.productImage} resizeMode="contain" /> : <View style={styles.productImageEmpty}><Package size={42} color="#087FF5" /></View>}<View style={styles.productHeroCopy}><Text style={styles.productName}>{selectedProduct.name}</Text><View style={styles.productCodeBadge}><Text style={styles.productCodeLabel}>COD PRODUS</Text><Text selectable style={styles.productCodeValue}>{selectedProduct.sku || selectedProduct.supplier_product_code || 'FĂRĂ COD'}</Text></View>{selectedProduct.ean ? <Text selectable style={styles.productSku}>EAN {selectedProduct.ean}</Text> : null}<View style={[styles.productStock, { backgroundColor: selectedProduct.stock_available ? '#34D39918' : '#FB718518' }]}><Text style={{ color: selectedProduct.stock_available ? '#168457' : '#C43650', fontFamily: 'Inter-Bold', fontSize: 9 }}>{selectedProduct.stock_mode === 'unlimited' ? 'STOC NELIMITAT' : `${selectedProduct.stock_quantity} BUCĂȚI ÎN STOC`}</Text></View></View></View>
        <View style={styles.productMetrics}><View style={styles.productMetric}><Text style={styles.detailLabel}>PREȚ VÂNZARE</Text><Text style={styles.productPrice}>{money(selectedProduct.promotion_price ?? selectedProduct.sale_price ?? selectedProduct.price, selectedProduct.currency)}</Text></View><View style={styles.productMetric}><Text style={styles.detailLabel}>CATEGORIE</Text><Text style={styles.detailValue}>{selectedProduct.category_name || 'Necategorizat'}</Text></View></View>
        <View style={styles.detailBlock}><Text style={styles.detailBlockTitle}>Despre produs</Text><Text style={styles.detailParagraph}>{selectedProduct.short_description || selectedProduct.description_title || 'Produsul nu are încă o descriere scurtă.'}</Text></View>
        {selectedProduct.specifications?.length ? <View style={styles.detailBlock}><Text style={styles.detailBlockTitle}>Specificații</Text>{selectedProduct.specifications.map((specification, index) => <View key={`${specification.group}-${specification.label}-${index}`} style={styles.specRow}><View><Text style={styles.specGroup}>{specification.group}</Text><Text style={styles.specLabel}>{specification.label}</Text></View><Text style={styles.specValue}>{specification.value}</Text></View>)}</View> : null}
      </ScrollView> : null}
    </> : <>
      {detailLoading ? <View style={styles.detailLoading}><View style={[styles.detailLoadingIcon, { backgroundColor: `${blue}18` }]}><ActivityIndicator size="large" color={blue} /></View><Text style={styles.detailLoadingTitle}>Încărcăm fișa facturii</Text><Text style={styles.stateText}>Produsele, clientul și documentele vor apărea imediat.</Text></View> : detailError ? <View style={styles.detailLoading}><Text style={styles.error}>{detailError}</Text><TouchableOpacity style={styles.retry} onPress={() => selectedInvoice && void openInvoice(selectedInvoice)}><Text style={styles.retryText}>Reîncearcă</Text></TouchableOpacity></View> : selectedInvoice && payload ? <>
        <ScrollView contentContainerStyle={styles.detailScroll} showsVerticalScrollIndicator={false}>
          <View style={styles.detailBlock}>
            <View style={styles.blockHeader}>
              <InvoiceSource provider={selectedInvoice.provider} /><InvoiceStatus status={selectedInvoice.status} />
            </View>
            <Text style={styles.name}>Comanda {selectedInvoice.order_number}</Text>
            <Text style={styles.caption}>{selectedInvoice.status === 'return' ? 'Factură de retur' : 'Factură fiscală'} emisă pe {dateLabel(payload.issue_date)}</Text>
            {selectedInvoice.status === 'return' && <Text style={styles.returnRef}>
              Retur pentru factura fiscală emisă {[payload.related_invoice?.series, payload.related_invoice?.number].filter(Boolean).join(' ')} · comanda {payload.order_reference || selectedInvoice.order_number}
            </Text>}
          </View>
          <View style={[styles.partyGrid, width >= 600 && styles.wide]}>
            <Party party={payload.seller} />
            <Party buyer party={payload.buyer} />
          </View>
          <View style={styles.detailBlock}>
            <View style={styles.blockHeader}>
              <Text style={styles.detailBlockTitle}>Poziții facturate ({invoiceItems.length})</Text>
              <ShoppingBag size={18} color={blue} />
            </View>
            {invoiceItems.map((item, index) => {
            const line = invoiceLine(item);
            const image = assetUrl(item.image_path);
            const isDelivery = String(item.sku || '').trim().toUpperCase() === 'TRANSPORT';
            const hasDiscount = Number(item.discount_percent || 0) > 0 || line.discountGross > 0;
            const content = <>
              <View style={styles.invoiceProductImage}>
                {image && !isDelivery ? <Image source={{ uri: image }} style={styles.invoiceProductPhoto} resizeMode="contain" />
                  : isDelivery ? <Truck size={20} color={blue} /> : <Package size={20} color={blue} />}
              </View>
              <View style={styles.grow}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.caption}>{item.sku || 'Fără cod'} · {item.quantity} {item.unit} × {money(line.gross / Math.max(1, item.quantity), payload.currency)}</Text>
                <Text style={styles.caption}>TVA {Number(item.vat_rate || 0).toLocaleString('ro-RO')}%</Text>
                {hasDiscount && <Text style={styles.discountLabel}>
                  Reducere {Number(item.discount_percent || 0).toLocaleString('ro-RO', { maximumFractionDigits: 2 })}% · {money(line.discountGross, payload.currency)}
                </Text>}
                <Text style={styles.name}>{money(line.gross, payload.currency)}</Text>
              </View>
              {!!item.product_id && <View style={styles.open}><ChevronRight size={17} color={blue} /></View>}
            </>;
            return item.product_id ? <TouchableOpacity key={`${item.sku}-${index}`} style={styles.invoiceProduct} activeOpacity={0.76} onPress={() => void openProduct(item.product_id)}>{content}</TouchableOpacity> : <View key={`${item.sku}-${index}`} style={styles.invoiceProduct}>{content}</View>;
          })}</View>
          <View style={styles.detailBlock}>
            {discountTotal > 0 && <View style={[styles.blockHeader, styles.discount]}>
              <View style={styles.grow}>
                <Text style={styles.discountLabel}>Reducere{discountCode ? ` · ${discountCode}` : ''}</Text>
                <Text style={styles.caption}>Inclusă în subtotal</Text>
              </View>
              <Text style={styles.discountLabel}>−{money(discountTotal, payload.currency)}</Text>
            </View>}
            <View style={styles.blockHeader}><Text style={styles.caption}>Subtotal fără TVA</Text>
              <Text style={styles.name}>{money(totals.net, payload.currency)}</Text></View>
            <View style={styles.blockHeader}><Text style={styles.caption}>TVA</Text>
              <Text style={styles.name}>{money(totals.vat, payload.currency)}</Text></View>
            <View style={[styles.blockHeader, styles.cardBottom]}>
              <Text style={styles.heading}>Total factură</Text>
              <Text style={[styles.heading, styles.blue]}>{money(selectedInvoice.total, payload.currency)}</Text>
            </View>
          </View>
          <View style={styles.detailBlock}>
            <Text style={styles.detailBlockTitle}>Plată și emitere</Text>
            <Text style={styles.detailParagraph}>{payload.payment?.method || 'Metodă neprecizată'} · scadență {dateLabel(payload.due_date || payload.issue_date)}</Text>
            <Text style={styles.detailParagraph}>Emisă de {selectedInvoice.issued_by || 'Administrator'}</Text>
            <Text style={styles.detailParagraph}>{selectedInvoice.email_sent_at ? 'Trimisă la' : 'E-mail client'} · {selectedInvoice.customer_email || 'Adresă indisponibilă'}</Text>
            {!!payload.notes && <Text style={styles.detailParagraph}>{payload.notes}</Text>}
          </View>
        </ScrollView>
        <View style={styles.detailActions}>
          <TouchableOpacity style={[styles.action, !selectedInvoice.customer_email && styles.disabled]} accessibilityRole="button"
            disabled={Boolean(busy) || !selectedInvoice.customer_email} onPress={() => void sendEmail(selectedInvoice)}>
            <Send size={17} color={blue} /><Text style={styles.actionLabel}>E-mail</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.action} accessibilityRole="button" disabled={Boolean(busy)} onPress={() => void copyPublicLink(selectedInvoice)}>
            <Link2 size={17} color={blue} /><Text style={styles.actionLabel}>Obține link</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.action, styles.primary]} accessibilityRole="button" accessibilityLabel="Descarcă PDF"
            disabled={Boolean(busy)} onPress={() => void download(selectedInvoice)}>
            <Download size={17} color="white" /><Text style={[styles.actionLabel, styles.white]}>PDF</Text>
          </TouchableOpacity>
          {selectedInvoice.can_delete && <TouchableOpacity style={[styles.action, styles.remove]} accessibilityRole="button"
            accessibilityLabel="Șterge factura" disabled={Boolean(busy)} onPress={() => void deleteInvoice(selectedInvoice)}>
            <Trash2 size={17} color="#b63651" /><Text style={styles.deleteLabel}>Șterge</Text>
          </TouchableOpacity>}
        </View>
      </> : null}
    </>}
  </SwipeDownSheet></View></GestureHandlerRootView></Modal></>;
}

const panel = { backgroundColor: '#fff', borderColor: border, borderWidth: 1, borderRadius: 16 } as const;
const centered = { alignItems: 'center', justifyContent: 'center' } as const;
const caption = { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17, color: muted } as const;
const heading = { fontFamily: 'Inter-SemiBold', fontSize: 15, lineHeight: 20, color: ink } as const;
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f5f9fd' },
  content: { width: '100%', maxWidth: 920, alignSelf: 'center', padding: 12, gap: 10 },
  metrics: { ...panel, gap: 10, paddingVertical: 11 },
  wide: { flexDirection: 'row' },
  metricRow: { flexDirection: 'row', flexGrow: 1, gap: 4, paddingHorizontal: 10 },
  metric: { flex: 1, gap: 3, alignItems: 'center' },
  metricHeading: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metricValue: { ...heading, textAlign: 'center', fontVariant: ['tabular-nums'] },
  caption, heading,
  blue: { color: blue },
  white: { color: 'white' },
  toolbar: { ...panel, gap: 8, padding: 9 },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  search: { ...panel, flexDirection: 'row', flex: 1, alignItems: 'center', gap: 7, minHeight: 46, borderRadius: 12, backgroundColor: '#f7fafd', paddingHorizontal: 10 },
  focused: { borderColor: '#2581e6', backgroundColor: 'white' },
  input: { flex: 1, minWidth: 0, color: ink, fontFamily: 'Inter-Regular', fontSize: 13, paddingVertical: 9, paddingHorizontal: 0 },
  clear: { ...centered, width: 30, height: 40, marginRight: -6 },
  refresh: { ...centered, width: 44, height: 44, borderRadius: 12, backgroundColor: '#edf5ff' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', padding: 3, gap: 2, backgroundColor: '#f2f6fb', borderRadius: 12 },
  filter: { ...centered, flexDirection: 'row', flexGrow: 1, minHeight: 38, gap: 4, paddingHorizontal: 3, borderRadius: 9, borderWidth: 1, borderColor: 'transparent' },
  filterLabel: { ...caption, fontFamily: 'Inter-SemiBold', color: '#49627c' },
  chosen: { borderColor: '#c4daf3', backgroundColor: 'white' },
  results: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 3, marginTop: 2 },
  card: { ...panel, paddingVertical: 10, paddingHorizontal: 12, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  cardIcon: { ...centered, backgroundColor: '#edf5ff', width: 39, height: 40, borderRadius: 12 },
  grow: { flex: 1, minWidth: 0, gap: 2 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 9 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  statusLabel: { ...caption, fontFamily: 'Inter-SemiBold', fontSize: 11 },
  contact: { gap: 3 },
  name: { ...heading, fontSize: 14, lineHeight: 19 },
  source: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  sourceIcon: { width: 17, height: 17 },
  sourceText: { ...caption, fontFamily: 'Inter-Medium' },
  order: { ...caption, color: ink, fontFamily: 'Inter-Medium' },
  cardBottom: { paddingTop: 8, borderTopColor: '#e6edf5', borderTopWidth: 1 },
  amount: { ...heading, maxWidth: '46%', textAlign: 'right', fontVariant: ['tabular-nums'] },
  open: { ...centered, width: 34, height: 36, borderRadius: 10, backgroundColor: '#edf5ff' },
  state: { ...panel, ...centered, minHeight: 180, padding: 20, gap: 10 },
  stateText: { ...caption, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  error: { ...caption, color: '#ae273e', textAlign: 'center' },
  retry: { ...centered, minHeight: 42, borderRadius: 11, backgroundColor: '#edf5ff', paddingHorizontal: 16 },
  retryText: { ...heading, fontSize: 13, color: blue },

  modalGestureRoot: { flex: 1 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: Theme.colors.overlay.scrim },
  detailSheet: { width: '100%', maxWidth: 820, maxHeight: '96%', alignSelf: 'center', overflow: 'hidden', borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#f5f9fd' },
  detailHeader: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: 1, borderBottomColor: border, paddingHorizontal: 15, paddingBottom: 10 },
  detailHeaderIcon: { ...centered, width: 42, height: 42, borderRadius: 13, backgroundColor: blue },
  detailHeaderButton: { ...panel, ...centered, width: 41, height: 41, borderRadius: 12 },
  detailHeaderCopy: { flex: 1, minWidth: 0 },
  detailEyebrow: { ...caption, fontFamily: 'Inter-Medium', color: blue, fontSize: 13 },
  detailTitle: { ...heading, fontSize: 18, lineHeight: 23, marginTop: 2 },
  detailLoading: { ...centered, minHeight: 270, gap: 11, padding: 22 },
  detailLoadingIcon: { ...centered, width: 58, height: 58, borderRadius: 17 },
  detailLoadingTitle: heading,
  detailScroll: { gap: 10, padding: 12, paddingBottom: 18 },
  detailBlock: { ...panel, padding: 12, gap: 6 },
  blockHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  detailBlockTitle: heading,
  detailParagraph: { ...caption, fontSize: 13, lineHeight: 19 },
  detailLabel: caption,
  returnRef: { ...caption, color: states.return.color, backgroundColor: states.return.bg, borderRadius: 9, padding: 8 },
  partyGrid: { ...panel, padding: 12, gap: 12 },
  party: { flexDirection: 'row', gap: 10, flexGrow: 1, flexShrink: 1 },
  partyIcon: { ...centered, width: 36, height: 36, borderRadius: 10, backgroundColor: '#edf5ff' },
  buyerIcon: { backgroundColor: '#e7f8fb' },
  invoiceProduct: { flexDirection: 'row', alignItems: 'center', gap: 9, borderTopWidth: 1, borderColor: '#e6edf5', paddingTop: 9, marginTop: 3 },
  invoiceProductImage: { ...centered, width: 40, height: 42, overflow: 'hidden', borderWidth: 1, borderColor: border, borderRadius: 10, backgroundColor: '#f7fafd' },
  invoiceProductPhoto: { width: '100%', height: '100%' },
  discountLabel: { ...caption, fontFamily: 'Inter-Medium', color: '#087650' },
  discount: { backgroundColor: '#f0faf6', padding: 8, borderRadius: 10 },
  detailActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, padding: 10, backgroundColor: 'white', borderTopWidth: 1, borderColor: border },
  action: { ...centered, minWidth: 62, minHeight: 52, flexGrow: 1, borderRadius: 11, gap: 3, backgroundColor: '#edf5ff' },
  primary: { backgroundColor: blue },
  remove: { backgroundColor: '#fff0f2' },
  actionLabel: { ...caption, fontFamily: 'Inter-SemiBold', color: blue },
  deleteLabel: { ...caption, fontFamily: 'Inter-SemiBold', color: '#b63651' },
  disabled: { opacity: 0.45 },
  productHero: { flexDirection: 'row', gap: 13, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 23, padding: 14, backgroundColor: Theme.colors.surface.base }, productImage: { width: 114, height: 114, flexShrink: 0, borderRadius: 18, backgroundColor: Theme.colors.surface.base }, productImageEmpty: { width: 114, height: 114, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: Theme.colors.surface.brandSoft }, productHeroCopy: { flex: 1, justifyContent: 'center', minWidth: 0 }, productName: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 16, lineHeight: 21 }, productSku: { color: Colors.textSecondary, fontFamily: 'Inter-Medium', fontSize: 9, marginTop: 7 }, productStock: { alignSelf: 'flex-start', borderRadius: 99, paddingHorizontal: 9, paddingVertical: 6, marginTop: 10 }, productMetrics: { flexDirection: 'row', gap: 9 }, productMetric: { flex: 1, gap: 6, borderWidth: 1, borderColor: Theme.colors.border.subtle, borderRadius: 19, padding: 14, backgroundColor: Theme.colors.surface.base }, productPrice: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 15 }, detailValue: { color: Colors.textPrimary, fontFamily: 'Inter-SemiBold', fontSize: 11 }, specRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, borderTopColor: '#DEE8F0', paddingVertical: 8 }, specGroup: { color: Colors.textMuted, fontFamily: 'Inter-Bold', fontSize: 7 }, specLabel: { color: Colors.textSecondary, fontFamily: 'Inter-Medium', fontSize: 9, marginTop: 3 }, specValue: { maxWidth: '48%', color: Colors.textPrimary, fontFamily: 'Inter-SemiBold', fontSize: 10, textAlign: 'right' },
  spvScheduledBadge: { minHeight: 26, flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: '#3B82F680', borderRadius: 99, paddingHorizontal: 8, backgroundColor: '#2563EB24' },
  spvScheduledText: { color: Theme.colors.state.info, fontFamily: 'Inter-Bold', fontSize: 7.5, letterSpacing: 0.4 },
  spvReferenceBadge: { minHeight: 26, justifyContent: 'center', borderWidth: 1, borderColor: '#087FF580', borderRadius: 99, paddingHorizontal: 9, backgroundColor: Theme.colors.surface.brandSoft },
  spvReferenceText: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 7.5, letterSpacing: 0.4 },
  productCodeBadge: { alignSelf: 'flex-start', borderWidth: 1, borderColor: Theme.colors.border.brandSoft, borderRadius: 11, paddingHorizontal: 9, paddingVertical: 6, backgroundColor: Theme.colors.surface.brandSoft, marginTop: 8 },
  productCodeLabel: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 6.5, letterSpacing: 0.7 },
  productCodeValue: { color: Theme.colors.state.info, fontFamily: 'Inter-Bold', fontSize: 10, marginTop: 2 },
  invoiceSpvButtonSent: { borderColor: '#34D39966', backgroundColor: Theme.colors.surface.cyanSoft },
  invoiceSpvButtonProcessing: { opacity: 0.82, borderColor: Theme.colors.border.brandSoft, backgroundColor: Theme.colors.surface.brandSoft },
  invoiceSpvButtonIconSent: { backgroundColor: '#34D3991C' },
});
