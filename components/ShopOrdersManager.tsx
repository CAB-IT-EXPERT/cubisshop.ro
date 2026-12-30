import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useAndroidSearchBack from '@/hooks/useAndroidSearchBack';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  Switch,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapPin, Building2, UserRound, NotebookPen, ClipboardList, LockKeyhole, ArrowLeft, BadgeCheck, Ban, BellRing, Check, ChevronRight, CircleCheckBig, Clock3, CreditCard, Eye, FileCheck2, HandCoins, Mail, PackageCheck, PackageOpen, Pencil, Phone, Plus, RefreshCw, RotateCcw, Save, Search, Send, ShoppingCart, SlidersHorizontal, Star, Trash2, TrendingUp, Truck, WalletCards, Warehouse, X } from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import { Colors, Theme } from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { shopApi, shopOrderCustomerDisplayName, ShopOrder, ShopOrderPage, ShopProduct, ShopProductStats } from '@/services/shopApi';
import ShopPagination from '@/components/ShopPagination';
import { runWhenIdle } from '@/utils/runWhenIdle';

const orderStatuses = [
  { value: 'new', label: 'În procesare (Nouă)', shortLabel: 'Nouă', description: 'Comanda a fost primită și a intrat în procesare.', color: Theme.colors.brand.primaryText, icon: Clock3 },
  { value: 'confirmed', label: 'Confirmată', description: 'Comanda și plata au fost confirmate.', color: Theme.colors.state.successBright, icon: BadgeCheck },
  { value: 'processing', label: 'În pregătire', description: 'Produsele sunt pregătite pentru expediere.', color: Theme.colors.brand.secondary, icon: PackageOpen },
  { value: 'shipped', label: 'Predată curierului', description: 'Pachetul a plecat către client.', color: Theme.colors.brand.primaryText, icon: Truck },
  { value: 'completed', label: 'Livrată', description: 'Comanda a ajuns la destinație.', color: Theme.colors.state.successBright, icon: CircleCheckBig },
  { value: 'return_requested', label: 'Retur solicitat', description: 'Cererea de retur a fost înregistrată intern și așteaptă verificarea.', color: Theme.colors.data.returns, icon: RotateCcw },
  { value: 'return_refused', label: 'Retur refuzat', description: 'Solicitarea a fost verificată și refuzată. Acest pas poate fi sărit.', color: Theme.colors.state.error, icon: Ban },
  { value: 'return_confirmed', label: 'Retur confirmat', description: 'Returul a fost aprobat intern și poate continua către rambursare.', color: Theme.colors.brand.cyanStrong, icon: PackageCheck },
  { value: 'refunded', label: 'Rambursată', description: 'Comanda a fost returnată și rambursată.', color: Theme.colors.state.warningBright, icon: RotateCcw },
  { value: 'cancelled', label: 'Comandă anulată', description: 'Comanda nu mai este procesată.', color: Theme.colors.state.error, icon: Ban },
] satisfies { value: ShopOrder['status']; label: string; shortLabel?: string; description: string; color: string; icon: typeof Clock3 }[];

const orderSections = [
  { id: 'customer', label: 'Client', longLabel: 'Client și livrare', Icon: UserRound },
  { id: 'items', label: 'Produse', longLabel: 'Produse și facturi', Icon: PackageOpen },
  { id: 'status', label: 'Status', longLabel: 'Status și plată', Icon: SlidersHorizontal },
  { id: 'history', label: 'Istoric', longLabel: 'Istoric și notițe', Icon: Clock3 },
] as const;
type OrderSection = typeof orderSections[number]['id'];

const paymentStatuses: { value: ShopOrder['payment_status']; label: string }[] = [
  { value: 'pending', label: 'În așteptare' },
  { value: 'paid', label: 'Plătită' },
  { value: 'failed', label: 'Eșuată' },
  { value: 'refunded', label: 'Rambursată' },
];

function money(value: number) {
  return new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2 }).format(value) + ' lei';
}

function parseShopDate(value: string) {
  const raw = String(value || '').trim();
  const mysqlDate = raw.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (mysqlDate) {
    return new Date(
      Number(mysqlDate[1]),
      Number(mysqlDate[2]) - 1,
      Number(mysqlDate[3]),
      Number(mysqlDate[4]),
      Number(mysqlDate[5]),
      Number(mysqlDate[6] || 0),
    );
  }
  return new Date(raw);
}

function dateTime(value: string) {
  const date = parseShopDate(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = date.toLocaleDateString('ro-RO', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const time = date.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${day} · ${time}`;
}

function isCompanyOrder(order: ShopOrder) {
  return order.customer_type === 'company' || Boolean(String(order.company_name || order.company_cui || order.company_registration_number || '').trim());
}

const mainOrderFlow: ShopOrder['status'][] = ['new', 'confirmed', 'processing', 'shipped', 'completed', 'return_requested', 'return_refused', 'return_confirmed'];
const terminalOrderStatuses: ShopOrder['status'][] = ['refunded', 'cancelled'];

function canChangeOrderStatus(currentStatus: ShopOrder['status'], targetStatus: ShopOrder['status']) {
  if (currentStatus === targetStatus) return true;
  if (terminalOrderStatuses.includes(currentStatus)) return false;
  if (targetStatus === 'cancelled') return true;

  const flow: ShopOrder['status'][] = [...mainOrderFlow, 'refunded'];
  const currentIndex = flow.indexOf(currentStatus);
  const targetIndex = flow.indexOf(targetStatus);
  if (currentIndex < 0 || targetIndex < 0) return false;
  if (targetIndex > currentIndex) return true;

  const editableReturnStatuses: ShopOrder['status'][] = ['return_requested', 'return_refused'];
  return editableReturnStatuses.includes(currentStatus) && editableReturnStatuses.includes(targetStatus);
}

type OrderStatusFilter = 'all' | 'returned' | ShopOrder['status'];
type ReturnDecision = { order_item_id: string; product_name: string; product_sku?: string | null; requested_quantity: number; decision_status: 'pending' | 'accepted' | 'partial' | 'refused'; accepted_quantity: number; decision_reason: string };
type OrderItemDraft = { order_item_id: string; product_id: string; product_name: string; product_sku: string; image_url: string; unit_of_measure: string; quantity: number; unit_price: string; is_new?: boolean };
type OrderProductDraft = { mode: 'replace' | 'add'; order_item_id: string; product: ShopProduct; unit_price: string; quantity: string };
const ADD_ITEM_PICKER_TARGET = '__add_order_item__';

function returnDecisionWithAccepted(item: ReturnDecision, acceptedQuantity: number): ReturnDecision {
  const accepted = Math.max(0, Math.min(item.requested_quantity, acceptedQuantity));
  const refused = Math.max(0, item.requested_quantity - accepted);
  return {
    ...item,
    accepted_quantity: accepted,
    decision_status: accepted <= 0 ? 'refused' : refused <= 0 ? 'accepted' : 'partial',
    decision_reason: refused <= 0 ? '' : item.decision_reason,
  };
}
const emptyOrderSummary = {
  orders_count: 0,
  new_count: 0,
  processing_count: 0,
  returns_count: 0,
  returns_total: 0,
  collected: 0,
  pending_cash: 0,
  financial_total: 0,
};

type OrdersListRequest = {
  page: number;
  page_size: number;
  q?: string;
  status?: string;
  payment_method?: string;
  payment_status?: string;
};
type OrdersSnapshot = { result: ShopOrderPage; cachedAt: number };
const ORDERS_SNAPSHOT_TTL_MS = 20_000;
const ORDERS_SNAPSHOT_TOKEN_LIMIT = 2;
const ORDERS_SNAPSHOT_QUERY_LIMIT = 4;
const ordersSnapshots = new Map<string, Map<string, OrdersSnapshot>>();

function ordersSnapshotKey(request: OrdersListRequest) {
  return JSON.stringify([
    request.page,
    request.page_size,
    request.q || '',
    request.status || '',
    request.payment_method || '',
    request.payment_status || '',
  ]);
}

function readOrdersSnapshot(token: string, request: OrdersListRequest) {
  if (!token) return undefined;
  const tokenCache = ordersSnapshots.get(token);
  const key = ordersSnapshotKey(request);
  const snapshot = tokenCache?.get(key);
  if (!tokenCache || !snapshot) return undefined;
  tokenCache.delete(key);
  tokenCache.set(key, snapshot);
  ordersSnapshots.delete(token);
  ordersSnapshots.set(token, tokenCache);
  return snapshot;
}

function rememberOrdersSnapshot(token: string, request: OrdersListRequest, result: ShopOrderPage) {
  if (!token) return;
  let tokenCache = ordersSnapshots.get(token);
  if (!tokenCache) tokenCache = new Map();
  const key = ordersSnapshotKey(request);
  tokenCache.delete(key);
  while (tokenCache.size >= ORDERS_SNAPSHOT_QUERY_LIMIT) {
    const oldest = tokenCache.keys().next().value;
    if (!oldest) break;
    tokenCache.delete(oldest);
  }
  tokenCache.set(key, { result, cachedAt: Date.now() });
  ordersSnapshots.delete(token);
  while (ordersSnapshots.size >= ORDERS_SNAPSHOT_TOKEN_LIMIT) {
    const oldestToken = ordersSnapshots.keys().next().value;
    if (!oldestToken) break;
    ordersSnapshots.delete(oldestToken);
  }
  ordersSnapshots.set(token, tokenCache);
}

function clearOrdersSnapshots(token: string) {
  if (token) ordersSnapshots.delete(token);
}

function whatsappPhone(value: string) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0') && digits.length === 10) digits = `40${digits.slice(1)}`;
  if (digits.length === 9) digits = `40${digits}`;
  return digits;
}

async function callCustomer(phone: string) {
  const target = String(phone || '').replace(/[^\d+]/g, '');
  if (!target) return Alert.alert('Apelare', 'Comanda nu are un număr de telefon valid.');
  try { await Linking.openURL(`tel:${target}`); }
  catch { Alert.alert('Apelare', 'Apelul nu a putut fi inițiat pe acest dispozitiv.'); }
}

async function openCustomerWhatsApp(phone: string) {
  const target = whatsappPhone(phone);
  if (!target) return Alert.alert('WhatsApp', 'Comanda nu are un număr de telefon valid.');
  const appUrl = `whatsapp://send?phone=${target}`;
  const webUrl = `https://wa.me/${target}`;
  try { await Linking.openURL((await Linking.canOpenURL(appUrl)) ? appUrl : webUrl); }
  catch { Alert.alert('WhatsApp', 'Conversația nu a putut fi deschisă.'); }
}

function WhatsAppLogo({ size = 17, color = '#51D88A' }: { size?: number; color?: string }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden><Path fill={color} d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.981.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.895 6.99c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.14 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" /></Svg>;
}

export default function ShopOrdersManager({ initialStatusFilter = 'all', initialOrderId = null, onInitialOrderHandled, onOpenInvoice }: { initialStatusFilter?: 'all' | ShopOrder['status']; initialOrderId?: string | null; onInitialOrderHandled?: () => void; onOpenInvoice?: (invoiceId: string) => void }) {
  const { token } = useAuth();
  const insets = useSafeAreaInsets();
  const initialRequest = useMemo<OrdersListRequest>(() => ({
    page: 1,
    page_size: 10,
    status: initialStatusFilter === 'all' ? undefined : initialStatusFilter,
  }), [initialStatusFilter]);
  const initialSnapshot = useMemo(() => readOrdersSnapshot(token || '', initialRequest), [initialRequest, token]);
  const [orders, setOrders] = useState<ShopOrder[]>(() => initialSnapshot?.result.orders || []);
  const [ordersTotal, setOrdersTotal] = useState(() => initialSnapshot?.result.total || 0);
  const [orderSummary, setOrderSummary] = useState(() => initialSnapshot?.result.summary || emptyOrderSummary);
  const [query, setQuery] = useState('');
  useAndroidSearchBack(query, useCallback(() => setQuery(''), []));
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>(initialStatusFilter);
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<'all' | 'card' | 'cash'>('all');
  const [paymentStateFilter, setPaymentStateFilter] = useState<'all' | ShopOrder['payment_status']>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(() => !initialSnapshot);
  const [loadedOnce, setLoadedOnce] = useState(() => Boolean(initialSnapshot));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [orderSection, setOrderSection] = useState<OrderSection>('customer');
  const [selected, setSelected] = useState<ShopOrder | null>(null);
  const [status, setStatus] = useState<ShopOrder['status']>('new');
  const [paymentStatus, setPaymentStatus] = useState<ShopOrder['payment_status']>('pending');
  const [adminNotes, setAdminNotes] = useState('');
  const [cancellationReason, setCancellationReason] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [returnBankIban, setReturnBankIban] = useState('');
  const [returnAccountHolder, setReturnAccountHolder] = useState('');
  const [returnDecisions, setReturnDecisions] = useState<ReturnDecision[]>([]);
  const [notifyCustomer, setNotifyCustomer] = useState(false);
  const [statusEmailBusy, setStatusEmailBusy] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailErrorMessage, setDetailErrorMessage] = useState('');
  const [invoiceBusy, setInvoiceBusy] = useState<string | null>(null);
  const [invoicePromptOrder, setInvoicePromptOrder] = useState<ShopOrder | null>(null);
  const [invoiceSendEmail, setInvoiceSendEmail] = useState(false);
  const [invoiceSendReturnEmail, setInvoiceSendReturnEmail] = useState(false);
  const [customerEditing, setCustomerEditing] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [deliveryEditing, setDeliveryEditing] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryCity, setDeliveryCity] = useState('');
  const [deliveryCounty, setDeliveryCounty] = useState('');
  const [deliveryPostalCode, setDeliveryPostalCode] = useState('');
  const [shippingCostDraft, setShippingCostDraft] = useState('0.00');
  const [returnShippingPayer, setReturnShippingPayer] = useState<'customer' | 'company' | null>(null);
  const [returnShippingCostDraft, setReturnShippingCostDraft] = useState('0.00');
  const [orderItemDrafts, setOrderItemDrafts] = useState<OrderItemDraft[]>([]);
  const [itemPickerTarget, setItemPickerTarget] = useState<string | null>(null);
  const [itemProductSearch, setItemProductSearch] = useState('');
  const [itemProductOptions, setItemProductOptions] = useState<ShopProduct[]>([]);
  const [itemProductLoading, setItemProductLoading] = useState(false);
  const [replacementPriceDraft, setReplacementPriceDraft] = useState<OrderProductDraft | null>(null);
  const [replacementTransportPrompt, setReplacementTransportPrompt] = useState(false);
  const [replacementTransportConfirmed, setReplacementTransportConfirmed] = useState(false);
  const [productPanelId, setProductPanelId] = useState<string | null>(null);
  const [productPanel, setProductPanel] = useState<ShopProductStats | null>(null);
  const [productPanelLoading, setProductPanelLoading] = useState(false);
  const [productPanelError, setProductPanelError] = useState('');
  const [productPanelProgress] = useState(() => new Animated.Value(0));
  const productRequestId = useRef(0);
  const ordersRequestId = useRef(0);
  const detailRequestId = useRef(0);
  const initialOpenedOrderId = useRef<string | null>(null);
  const initialLoadEffect = useRef(true);
  const itemProductRequestId = useRef(0);

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedQuery(query.trim()), 240);
    return () => clearTimeout(timeout);
  }, [query]);

  useEffect(() => {
    if (!token || !itemPickerTarget) return;
    const requestId = ++itemProductRequestId.current;
    const timeout = setTimeout(async () => {
      setItemProductLoading(true);
      try {
        const result = await shopApi.listProductOptions(token, { q: itemProductSearch.trim(), limit: 50 });
        if (requestId === itemProductRequestId.current) setItemProductOptions(result);
      } catch {
        if (requestId === itemProductRequestId.current) setItemProductOptions([]);
      } finally {
        if (requestId === itemProductRequestId.current) setItemProductLoading(false);
      }
    }, itemProductSearch.trim() ? 220 : 0);
    return () => clearTimeout(timeout);
  }, [itemPickerTarget, itemProductSearch, token]);

  const load = useCallback(async (options: { showLoading?: boolean; silent?: boolean } = {}) => {
    if (!token) return;
    const requestId = ++ordersRequestId.current;
    const showLoading = options.showLoading ?? true;
    if (showLoading) setLoading(true);
    if (!options.silent) setError('');
    try {
      const request: OrdersListRequest = {
        page,
        page_size: pageSize,
        q: debouncedQuery || undefined,
        status: statusFilter === 'all' ? undefined : statusFilter,
        payment_method: paymentMethodFilter === 'all' ? undefined : paymentMethodFilter,
        payment_status: paymentStateFilter === 'all' ? undefined : paymentStateFilter,
      };
      const result = await shopApi.listOrders(token, request);
      if (requestId !== ordersRequestId.current) return;
      rememberOrdersSnapshot(token, request, result);
      setOrders(Array.isArray(result.orders) ? result.orders : []);
      setOrdersTotal(Number(result.total || 0));
      setOrderSummary(result.summary || emptyOrderSummary);
      setError('');
      if (Number(result.page || 1) !== page) setPage(Number(result.page || 1));
    }
    catch (loadError) {
      if (requestId === ordersRequestId.current && !options.silent) setError(loadError instanceof Error ? loadError.message : 'Comenzile nu au putut fi incarcate.');
    }
    finally {
      if (requestId === ordersRequestId.current) {
        setLoading(false);
        setLoadedOnce(true);
      }
    }
  }, [debouncedQuery, page, pageSize, paymentMethodFilter, paymentStateFilter, statusFilter, token]);


  useEffect(() => {
    const firstRun = initialLoadEffect.current;
    initialLoadEffect.current = false;
    if (!firstRun || !initialSnapshot) {
      void load();
      return;
    }
    if (Date.now() - initialSnapshot.cachedAt <= ORDERS_SNAPSHOT_TTL_MS) return;
    let interactionTask: ReturnType<typeof runWhenIdle> | null = null;
    const frame = requestAnimationFrame(() => {
      interactionTask = runWhenIdle(() => {
        void load({ showLoading: false, silent: true });
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      interactionTask?.cancel();
    };
  }, [initialSnapshot, load]);

  const activeFilterCount = Number(statusFilter !== 'all') + Number(paymentMethodFilter !== 'all') + Number(paymentStateFilter !== 'all');
  const hasActiveSearch = Boolean(query.trim()) || activeFilterCount > 0;
  const resetFilters = () => {
    setQuery('');
    setStatusFilter('all');
    setPaymentMethodFilter('all');
    setPaymentStateFilter('all');
    setPage(1);
  };
  const pagedOrders = orders;

  const applyOrderToEditor = useCallback((order: ShopOrder) => {
    setSelected(order);
    setStatus(order.status);
    setPaymentStatus(order.payment_status);
    setAdminNotes(order.admin_notes || '');
    setCancellationReason(order.customer_cancellation_reason || '');
    setReturnReason(order.return_reason || '');
    setReturnBankIban(order.return_bank_iban || '');
    setReturnAccountHolder(order.return_bank_account_holder || '');
    setReturnDecisions((order.return_items?.length ? order.return_items.map((item) => ({ order_item_id: item.order_item_id, product_name: item.product_name, product_sku: item.product_sku, requested_quantity: Number(item.requested_quantity), decision_status: item.decision_status, accepted_quantity: Number(item.accepted_quantity ?? item.requested_quantity), decision_reason: item.decision_reason || '' })) : order.items.map((item) => ({ order_item_id: item.id, product_name: item.product_name, product_sku: item.product_sku, requested_quantity: Number(item.quantity), decision_status: 'pending' as const, accepted_quantity: Number(item.quantity), decision_reason: '' }))));
    setNotifyCustomer(false);
    setCustomerEditing(false);
    setCustomerName(String(order.customer_name || '').toLocaleUpperCase('ro-RO'));
    setCustomerPhone(order.customer_phone || '');
    setCustomerEmail(order.customer_email || '');
    setDeliveryEditing(false);
    setDeliveryAddress(order.address || '');
    setDeliveryCity(order.city || '');
    setDeliveryCounty(order.county || '');
    setDeliveryPostalCode(order.postal_code || '');
    setShippingCostDraft(Number(order.shipping_cost || 0).toFixed(2));
    setReturnShippingPayer(order.return_shipping_payer || null);
    setReturnShippingCostDraft(Number(order.return_shipping_cost ?? order.configured_return_shipping_cost ?? order.shipping_cost ?? 0).toFixed(2));
    setReplacementPriceDraft(null);
    setReplacementTransportPrompt(false);
    setReplacementTransportConfirmed(false);
    setOrderItemDrafts((order.items || []).map((item) => ({
      order_item_id: item.id,
      product_id: item.product_id || '',
      product_name: item.product_name,
      product_sku: item.product_sku || '',
      image_url: item.image_url || '',
      unit_of_measure: item.unit_of_measure || 'buc',
      quantity: Number(item.quantity || 0),
      unit_price: String(Number(item.discount_total || 0) > 0 ? Number(item.discounted_unit_price ?? item.unit_price) : Number(item.unit_price)),
    })));
  }, []);

  const openOrder = useCallback(async (orderId: string, preview?: ShopOrder) => {
    const requestId = ++detailRequestId.current;
    setOrderSection('customer');
    if (preview) applyOrderToEditor(preview);
    if (!token) return;
    setDetailErrorMessage('');
    setDetailLoading(true);
    try {
      const detailed = await shopApi.getOrder(token, orderId);
      if (requestId !== detailRequestId.current) return;
      applyOrderToEditor(detailed);
    } catch (detailError) {
      if (requestId !== detailRequestId.current) return;
      const message = detailError instanceof Error ? detailError.message : 'Încearcă din nou.';
      setDetailErrorMessage(message);
      if (!preview) Alert.alert('Detaliile nu s-au putut actualiza', message);
    } finally {
      if (requestId === detailRequestId.current) setDetailLoading(false);
    }
  }, [applyOrderToEditor, token]);

  const open = useCallback((order: ShopOrder) => {
    void openOrder(order.id, order);
  }, [openOrder]);

  const closeOrder = useCallback(() => {
    detailRequestId.current += 1;
    setDetailLoading(false);
    setDetailErrorMessage('');
    setSelected(null);
    setAdminNotes('');
    setCancellationReason('');
    setReturnReason('');
    setReturnBankIban('');
    setReturnAccountHolder('');
    setReturnDecisions([]);
    setCustomerEditing(false);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerEmail('');
    setDeliveryAddress('');
    setDeliveryCity('');
    setDeliveryCounty('');
    setDeliveryPostalCode('');
    setShippingCostDraft('0.00');
    setOrderItemDrafts([]);
    setItemPickerTarget(null);
    setItemProductSearch('');
    setItemProductOptions([]);
    setReplacementPriceDraft(null);
    setReplacementTransportPrompt(false);
    setReplacementTransportConfirmed(false);
  }, []);

  const openItemProductPicker = useCallback((orderItemId: string) => {
    setItemProductSearch('');
    setItemProductOptions([]);
    setItemPickerTarget(orderItemId);
  }, []);

  const openAddProductPicker = useCallback(() => {
    setItemProductSearch('');
    setItemProductOptions([]);
    setItemPickerTarget(ADD_ITEM_PICKER_TARGET);
  }, []);

  const selectOrderItemProduct = useCallback((product: ShopProduct) => {
    if (!itemPickerTarget) return;
    const sitePrice = Number(product.sale_price && product.sale_price > 0 ? product.sale_price : product.price);
    setReplacementPriceDraft({ mode: itemPickerTarget === ADD_ITEM_PICKER_TARGET ? 'add' : 'replace', order_item_id: itemPickerTarget, product, unit_price: sitePrice > 0 ? sitePrice.toFixed(2) : '0.00', quantity: '1' });
    setItemPickerTarget(null);
    setItemProductSearch('');
  }, [itemPickerTarget]);

  const confirmReplacementPrice = useCallback(() => {
    if (!replacementPriceDraft) return;
    const quantity = Number(replacementPriceDraft.quantity.replace(',', '.'));
    if (replacementPriceDraft.mode === 'add' && (!Number.isInteger(quantity) || quantity < 1 || quantity > 99)) {
      Alert.alert('Cantitate invalidă', 'Introdu o cantitate între 1 și 99.');
      return;
    }
    if (replacementPriceDraft.mode === 'add' && orderItemDrafts.some((item) => item.product_id === replacementPriceDraft.product.id)) {
      Alert.alert('Produs deja existent', 'Produsul selectat există deja în comandă. Alege un alt produs.');
      return;
    }
    const original = selected?.items.find((item) => item.id === replacementPriceDraft.order_item_id);
    if (original && replacementPriceDraft.product.id === String(original.product_id || '')) {
      Alert.alert('Alege alt produs', 'Înlocuirea trebuie făcută cu un produs diferit de cel existent în comandă.');
      return;
    }
    const salePrice = Number(replacementPriceDraft.unit_price.replace(',', '.'));
    if (!Number.isFinite(salePrice) || salePrice <= 0) {
      Alert.alert('Preț invalid', 'Introdu un preț de vânzare mai mare decât zero.');
      return;
    }
    if (replacementPriceDraft.mode === 'add') {
      setOrderItemDrafts((current) => [...current, {
        order_item_id: `new-${replacementPriceDraft.product.id}-${Date.now()}`,
        product_id: replacementPriceDraft.product.id,
        product_name: replacementPriceDraft.product.name,
        product_sku: replacementPriceDraft.product.sku || replacementPriceDraft.product.supplier_product_code || '',
        image_url: replacementPriceDraft.product.images?.[0]?.url || '',
        unit_of_measure: replacementPriceDraft.product.unit_of_measure || 'buc',
        quantity,
        unit_price: salePrice.toFixed(2),
        is_new: true,
      }]);
      setReplacementPriceDraft(null);
      return;
    }
    setOrderItemDrafts((current) => {
      const next = current.map((item) => item.order_item_id === replacementPriceDraft.order_item_id ? {
        ...item,
        product_id: replacementPriceDraft.product.id,
        product_name: replacementPriceDraft.product.name,
        product_sku: replacementPriceDraft.product.sku || replacementPriceDraft.product.supplier_product_code || '',
        image_url: replacementPriceDraft.product.images?.[0]?.url || '',
        unit_of_measure: replacementPriceDraft.product.unit_of_measure || 'buc',
        unit_price: salePrice.toFixed(2),
      } : item);
      const stillReplacing = Boolean(selected && next.some((draft) => draft.product_id !== String(selected.items.find((item) => item.id === draft.order_item_id)?.product_id || '')));
      if (!stillReplacing && selected) setShippingCostDraft(Number(selected.shipping_cost || 0).toFixed(2));
      return next;
    });
    setReplacementPriceDraft(null);
    if (selected?.status === 'completed' && selected.invoice) {
      setShippingCostDraft(Number(selected.shipping_cost || 0).toFixed(2));
      setReturnShippingPayer(null);
      setReturnShippingCostDraft(Number(selected.return_shipping_cost ?? selected.configured_return_shipping_cost ?? selected.shipping_cost ?? 0).toFixed(2));
      setReplacementTransportConfirmed(false);
      setReplacementTransportPrompt(true);
    }
  }, [orderItemDrafts, replacementPriceDraft, selected]);

  const confirmReplacementTransport = useCallback(() => {
    const invoiceShipping = Number(shippingCostDraft.replace(',', '.'));
    const returnShipping = Number(returnShippingCostDraft.replace(',', '.'));
    if (!Number.isFinite(invoiceShipping) || invoiceShipping < 0) {
      Alert.alert('Transport invalid', 'Introdu costul transportului pentru factura nouă.');
      return;
    }
    if (!returnShippingPayer) {
      Alert.alert('Alege cine suportă returul', 'Selectează Clientul sau Firma.');
      return;
    }
    if (returnShippingPayer === 'customer' && (!Number.isFinite(returnShipping) || returnShipping < 0)) {
      Alert.alert('Cost retur invalid', 'Introdu valoarea transportului de retur suportat de client.');
      return;
    }
    setReplacementTransportConfirmed(true);
    setReplacementTransportPrompt(false);
  }, [returnShippingCostDraft, returnShippingPayer, shippingCostDraft]);

  const openProductPanel = useCallback(async (productId: string) => {
    if (!token || !productId) return;
    const requestId = ++productRequestId.current;
    setProductPanelId(productId);
    setProductPanel(null);
    setProductPanelError('');
    setProductPanelLoading(true);
    productPanelProgress.setValue(0);
    Animated.timing(productPanelProgress, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    try {
      const nextProduct = await shopApi.getProductStats(token, productId);
      if (requestId === productRequestId.current) setProductPanel(nextProduct);
    } catch (productError) {
      if (requestId === productRequestId.current) setProductPanelError(productError instanceof Error ? productError.message : 'Fișa produsului nu a putut fi încărcată.');
    } finally {
      if (requestId === productRequestId.current) setProductPanelLoading(false);
    }
  }, [productPanelProgress, token]);

  const closeProductPanel = useCallback(() => {
    productRequestId.current += 1;
    Animated.timing(productPanelProgress, { toValue: 0, duration: 230, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
      if (!finished) return;
      setProductPanelId(null);
      setProductPanel(null);
      setProductPanelError('');
      setProductPanelLoading(false);
    });
  }, [productPanelProgress]);

  useEffect(() => {
    if (!initialOrderId || loading || initialOpenedOrderId.current === initialOrderId) return;
    const order = orders.find((item) => item.id === initialOrderId);
    initialOpenedOrderId.current = initialOrderId;
    onInitialOrderHandled?.();
    void openOrder(initialOrderId, order);
  }, [initialOrderId, loading, onInitialOrderHandled, openOrder, orders]);

  const save = async () => {
    if (!token || !selected || saving) return;
    const normalizedReturnIban = returnBankIban.trim().toUpperCase().replace(/\s+/g, '');
    const normalizedSavedReturnIban = String(selected.return_bank_iban || '').trim().toUpperCase().replace(/\s+/g, '');
    const changedOrderItems = orderItemDrafts.filter((draft) => {
      if (draft.is_new) return false;
      const original = selected.items.find((item) => item.id === draft.order_item_id);
      if (!original) return false;
      return draft.product_id !== String(original.product_id || '');
    });
    const addedOrderItems = orderItemDrafts.filter((draft) => draft.is_new);
    const removedOrderItemIds = selected.items
      .filter((item) => !orderItemDrafts.some((draft) => !draft.is_new && draft.order_item_id === item.id))
      .map((item) => item.id);
    const parsedShippingCost = Number(shippingCostDraft.replace(',', '.'));
    const parsedReturnShippingCost = Number(returnShippingCostDraft.replace(',', '.'));
    const itemsChanged = changedOrderItems.length > 0 || addedOrderItems.length > 0 || removedOrderItemIds.length > 0;
    const canEditOrderIdentity = !selected.invoice;
    const canEditCustomer = canEditOrderIdentity;
    const isDeliveredReplacement = selected.status === 'completed' && Boolean(selected.invoice) && changedOrderItems.length > 0;
    const needsReturnShippingChoice = (status === 'return_confirmed' || status === 'refunded') && !(['return_confirmed', 'refunded'] as ShopOrder['status'][]).includes(selected.status);
    const hasChanges = status !== selected.status
      || paymentStatus !== selected.payment_status
      || adminNotes.trim() !== String(selected.admin_notes || '').trim()
      || (canEditCustomer && customerName.trim().toLocaleUpperCase('ro-RO') !== String(selected.customer_name || '').trim())
      || (canEditCustomer && customerPhone.trim() !== String(selected.customer_phone || '').trim())
      || (canEditCustomer && customerEmail.trim().toLocaleLowerCase('ro-RO') !== String(selected.customer_email || '').trim().toLocaleLowerCase('ro-RO'))
      || (canEditOrderIdentity && deliveryAddress.trim() !== String(selected.address || '').trim())
      || (canEditOrderIdentity && deliveryCity.trim() !== String(selected.city || '').trim())
      || (canEditOrderIdentity && deliveryCounty.trim() !== String(selected.county || '').trim())
      || (canEditOrderIdentity && deliveryPostalCode.trim() !== String(selected.postal_code || '').trim())
      || returnReason.trim() !== String(selected.return_reason || '').trim()
      || returnAccountHolder.trim() !== String(selected.return_bank_account_holder || '').trim()
      || normalizedReturnIban !== normalizedSavedReturnIban
      || itemsChanged
      || ((isDeliveredReplacement || needsReturnShippingChoice) && returnShippingPayer !== selected.return_shipping_payer)
      || ((['return_requested', 'return_refused', 'return_confirmed', 'refunded'] as ShopOrder['status'][]).includes(status) && JSON.stringify(returnDecisions) !== JSON.stringify((selected.return_items || []).map((item) => ({ order_item_id: item.order_item_id, product_name: item.product_name, product_sku: item.product_sku, requested_quantity: Number(item.requested_quantity), decision_status: item.decision_status, accepted_quantity: Number(item.accepted_quantity ?? item.requested_quantity), decision_reason: item.decision_reason || '' }))));
    if (!hasChanges) {
      Alert.alert('Nicio modificare', 'Comanda este deja salvată. Nu a fost trimis niciun e-mail.');
      return;
    }
    if (!deliveryAddress.trim() || !deliveryCity.trim() || !deliveryCounty.trim()) {
      setOrderSection('customer');
      Alert.alert('Date de livrare incomplete', 'Adresa, localitatea și județul sunt obligatorii.');
      return;
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      setOrderSection('customer');
      Alert.alert('Date client incomplete', 'Numele și numărul de telefon sunt obligatorii.');
      return;
    }
    if (customerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      setOrderSection('customer');
      Alert.alert('E-mail invalid', 'Introdu o adresă de e-mail validă sau lasă câmpul gol.');
      return;
    }
    if (!Number.isFinite(parsedShippingCost) || parsedShippingCost < 0) {
      Alert.alert('Cost transport invalid', 'Introdu un cost de transport egal sau mai mare decât zero.');
      return;
    }
    if (isDeliveredReplacement && !replacementTransportConfirmed) {
      Alert.alert('Completează transportul', 'Confirmă separat transportul facturii noi și transportul de retur.');
      setReplacementTransportPrompt(true);
      return;
    }
    if ((isDeliveredReplacement || needsReturnShippingChoice) && !returnShippingPayer) {
      setOrderSection('status');
      Alert.alert('Alege cine suportă transportul', 'Selectează Clientul sau Firma înainte de salvare.');
      return;
    }
    if ((isDeliveredReplacement || needsReturnShippingChoice) && returnShippingPayer === 'customer' && (!Number.isFinite(parsedReturnShippingCost) || parsedReturnShippingCost < 0)) {
      Alert.alert('Cost retur invalid', 'Introdu valoarea transportului de retur suportat de client.');
      return;
    }
    if (changedOrderItems.some((item) => !item.product_id || !Number.isFinite(Number(item.unit_price.replace(',', '.'))) || Number(item.unit_price.replace(',', '.')) <= 0)) {
      setOrderSection('items');
      Alert.alert('Produs sau preț invalid', 'Alege produsul și introdu prețul final de vânzare pentru fiecare poziție modificată.');
      return;
    }
    if (addedOrderItems.some((item) => !item.product_id || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99 || !Number.isFinite(Number(item.unit_price.replace(',', '.'))) || Number(item.unit_price.replace(',', '.')) <= 0)) {
      setOrderSection('items');
      Alert.alert('Produs, cantitate sau preț invalid', 'Verifică produsele adăugate. Cantitatea trebuie să fie între 1 și 99, iar prețul unitar mai mare decât zero.');
      return;
    }
    if (status === 'cancelled' && selected.status !== 'cancelled') {
      if (cancellationReason.trim().length < 3) {
        setOrderSection('status');
        Alert.alert('Motiv obligatoriu', 'Scrie motivul anulării, de cel puțin 3 caractere.');
        return;
      }
      const proceed = await new Promise<boolean>((resolve) => Alert.alert('Anulezi comanda?', 'Anularea se salvează imediat, clientul este notificat automat, iar factura și stocul sunt corectate după regulile fiscale.', [{ text: 'Renunță', style: 'cancel', onPress: () => resolve(false) }, { text: 'Anulează comanda', style: 'destructive', onPress: () => resolve(true) }]));
      if (!proceed) return;
    }
    const isNewReturnFlow = (['return_requested', 'return_refused', 'return_confirmed', 'refunded'] as ShopOrder['status'][]).includes(status)
      && !selected.return_reason;
    if (isNewReturnFlow) {
      if (returnReason.trim().length < 3 || returnAccountHolder.trim().length < 3 || !returnBankIban.trim()) {
        Alert.alert('Date de retur incomplete', 'Completează motivul, titularul contului și IBAN-ul pentru rambursare.');
        return;
      }
    }
    if (status === 'return_confirmed' || status === 'refunded') {
      if (!returnDecisions.length || returnDecisions.some((item) => item.decision_status === 'pending')) {
        Alert.alert('Evaluează toate produsele', 'Acceptă sau refuză fiecare produs înainte de confirmarea returului.');
        return;
      }
      if (!returnDecisions.some((item) => item.accepted_quantity > 0)) {
        Alert.alert('Niciun produs acceptat', 'Pentru a confirma returul trebuie acceptat cel puțin un produs. Altfel folosește Retur refuzat.');
        return;
      }
      if (returnDecisions.some((item) => item.requested_quantity - item.accepted_quantity > 0 && item.decision_reason.trim().length < 3)) {
        Alert.alert('Motivează cantitatea refuzată', 'Pentru fiecare produs refuzat integral sau parțial, scrie motivul care va fi explicat clientului în e-mail.');
        return;
      }
    }
    if (status === 'return_refused' && (returnDecisions.some((item) => item.accepted_quantity > 0) || returnDecisions.some((item) => item.decision_reason.trim().length < 3))) {
      Alert.alert('Completează refuzul', 'Pentru Retur refuzat, marchează Refuză și scrie motivul pentru fiecare produs. Dacă accepți un produs, folosește Retur confirmat.');
      return;
    }
    setSaving(true);
    ordersRequestId.current += 1;
    try {
      const returnTarget = (['return_requested', 'return_refused', 'return_confirmed', 'refunded'] as ShopOrder['status'][]).includes(status);
      const shippingChoiceRequired = isDeliveredReplacement || needsReturnShippingChoice;
      const updated = await shopApi.updateOrder(token, selected.id, { status, payment_status: paymentStatus, admin_notes: adminNotes.trim(), notify_customer: status !== selected.status && (status === 'cancelled' ? true : notifyCustomer), cancellation_reason: status === 'cancelled' ? cancellationReason.trim() : undefined, return_reason: returnTarget ? returnReason.trim() : undefined, return_bank_iban: returnTarget ? normalizedReturnIban : undefined, return_bank_account_holder: returnTarget ? returnAccountHolder.trim() : undefined, return_shipping_payer: shippingChoiceRequired ? returnShippingPayer! : undefined, return_shipping_cost: shippingChoiceRequired ? (returnShippingPayer === 'customer' ? parsedReturnShippingCost : 0) : undefined, return_items: returnTarget ? returnDecisions.map((item) => ({ order_item_id: item.order_item_id, quantity: item.requested_quantity, decision_status: item.decision_status === 'pending' ? undefined : item.decision_status, accepted_quantity: item.decision_status === 'pending' ? 0 : item.accepted_quantity, refused_quantity: item.decision_status === 'pending' ? 0 : Math.max(0, item.requested_quantity - item.accepted_quantity), decision_reason: item.decision_reason })) : undefined, items: changedOrderItems.length ? changedOrderItems.map((item) => ({ order_item_id: item.order_item_id, product_id: item.product_id, unit_price: Number(item.unit_price.replace(',', '.')) })) : undefined, added_items: addedOrderItems.length ? addedOrderItems.map((item) => ({ product_id: item.product_id, quantity: item.quantity, unit_price: Number(item.unit_price.replace(',', '.')) })) : undefined, removed_item_ids: removedOrderItemIds.length ? removedOrderItemIds : undefined, shipping_cost: isDeliveredReplacement ? parsedShippingCost : undefined, charge_replacement_shipping: isDeliveredReplacement || undefined, customer_name: canEditCustomer ? customerName.trim().toLocaleUpperCase('ro-RO') : undefined, customer_phone: canEditCustomer ? customerPhone.trim() : undefined, customer_email: canEditCustomer ? customerEmail.trim().toLocaleLowerCase('ro-RO') : undefined, address: canEditOrderIdentity ? deliveryAddress.trim() : undefined, city: canEditOrderIdentity ? deliveryCity.trim() : undefined, county: canEditOrderIdentity ? deliveryCounty.trim() : undefined, postal_code: canEditOrderIdentity ? deliveryPostalCode.trim() : undefined });
      applyOrderToEditor(updated);
      setCustomerEditing(false);
      setCustomerName(String(updated.customer_name || '').toLocaleUpperCase('ro-RO'));
      setCustomerPhone(updated.customer_phone || '');
      setCustomerEmail(updated.customer_email || '');
      setDeliveryEditing(false);
      setDeliveryAddress(updated.address || '');
      setDeliveryCity(updated.city || '');
      setDeliveryCounty(updated.county || '');
      setDeliveryPostalCode(updated.postal_code || '');
      setCancellationReason(updated.customer_cancellation_reason || '');
      setReturnReason(updated.return_reason || '');
      setReturnBankIban(updated.return_bank_iban || '');
      setReturnAccountHolder(updated.return_bank_account_holder || '');
      setReturnDecisions((updated.return_items || []).map((item) => ({ order_item_id: item.order_item_id, product_name: item.product_name, product_sku: item.product_sku, requested_quantity: Number(item.requested_quantity), decision_status: item.decision_status, accepted_quantity: Number(item.accepted_quantity ?? item.requested_quantity), decision_reason: item.decision_reason || '' })));
      setNotifyCustomer(false);
      await load();
      const email = updated.email_notification;
      const modificationEmail = updated.order_modification_email;
      const automation = updated.invoice_automation;
      const orderMessage = email?.requested
        ? (email.sent ? `Statusul a fost salvat, iar clientul a primit e-mailul comenzii la ${email.recipient || selected.customer_email}.` : `Statusul a fost salvat, dar e-mailul comenzii nu a putut fi trimis: ${email.error || 'verifică setările SMTP.'}`)
        : `Statusul comenzii ${updated.order_number} a fost salvat.`;
      const automationMessage = automation?.processed
        ? automation.status === 'completed'
          ? automation.email_sent
            ? `\n\n${updated.invoice?.display_number || 'Factura'} a fost emisă automat și trimisă separat pe e-mail.`
            : `\n\n${updated.invoice?.display_number || 'Factura'} a fost emisă automat și este disponibilă în Facturi emise.`
          : `\n\nFactura automată nu s-a finalizat: ${automation.error || 'poate fi reluată în siguranță.'}`
        : '';
      const returnConfirmationMessage = updated.return_confirmation
        ? updated.return_confirmation.return_invoice
          ? updated.return_confirmation.return_invoice_email?.sent
            ? `\n\n${updated.return_confirmation.return_invoice.display_number || 'Factura de retur'} a fost emisă automat, conține referința facturii pozitive și a comenzii și a fost trimisă separat clientului.`
            : `\n\n${updated.return_confirmation.return_invoice.display_number || 'Factura de retur'} a fost emisă, dar PDF-ul nu a putut fi trimis: ${updated.return_confirmation.return_invoice_email?.error || 'verifică setările SMTP.'}`
          : '\n\nNu a fost emisă o factură de retur, deoarece comanda nu avea o factură pozitivă.'
        : '';
      const modificationMessage = itemsChanged
        ? modificationEmail?.sent
          ? `\n\nSumarul actualizat, cu pozele, produsele, cantitățile și prețurile, a fost trimis automat la ${modificationEmail.recipient || updated.customer_email}.`
          : `\n\nComanda a fost actualizată, dar sumarul nu a putut fi trimis pe e-mail: ${modificationEmail?.error || 'verifică setările SMTP.'}`
        : '';
      Alert.alert(
        automation?.processed || updated.return_confirmation?.return_invoice ? 'Comandă și factură actualizate' : 'Comanda actualizată',
        `${orderMessage}${automationMessage}${returnConfirmationMessage}${modificationMessage}`
      );
    } catch (saveError) {
      Alert.alert('Nu s-a putut salva', saveError instanceof Error ? saveError.message : 'Incearca din nou.');
    } finally { setSaving(false); }
  };

  const sendCurrentStatus = async () => {
    if (!token || !selected || statusEmailBusy || !selected.customer_email) return;
    setStatusEmailBusy(true);
    try {
      const notification = await shopApi.sendOrderStatusEmail(token, selected.id);
      if (!notification.sent) throw new Error(notification.error || 'E-mailul nu a putut fi trimis.');
      Alert.alert('Status trimis', `Statusul curent al comenzii ${selected.order_number} a fost trimis la ${notification.recipient || selected.customer_email}.`);
    } catch (sendError) {
      Alert.alert('Statusul nu a putut fi trimis', sendError instanceof Error ? sendError.message : 'Încearcă din nou.');
    } finally {
      setStatusEmailBusy(false);
    }
  };

  const issueInvoice = async (order: ShopOrder, sendEmail: boolean, sendReturnEmail: boolean) => {
    if (!token || invoiceBusy) return;
    setInvoiceBusy(order.id);
    try {
      const invoice = await shopApi.issueInvoice(token, order.id, sendEmail, sendReturnEmail);
      clearOrdersSnapshots(token);
      const applyInvoice = (item: ShopOrder) => item.id === order.id ? { ...item, invoice } : item;
      setOrders((current) => current.map(applyInvoice));
      setSelected((current) => current ? applyInvoice(current) : current);
      setInvoicePromptOrder(null);
      setInvoiceSendEmail(false);
      setInvoiceSendReturnEmail(false);
      const notification = invoice.email_notification;
      const pairedMessage = invoice.return_invoice
        ? invoice.return_invoice_email?.sent
          ? `\n\n${invoice.return_invoice.display_number} a fost emisă automat ca factură de retur, cu referință la ${invoice.display_number} și la comanda ${order.order_number}, apoi trimisă clientului.`
          : invoice.return_invoice_email?.requested === false
            ? `\n\n${invoice.return_invoice.display_number} a fost emisă cu referințele complete și nu a fost trimisă pe e-mail, conform selecției tale.`
            : `\n\n${invoice.return_invoice.display_number} a fost emisă cu referințele complete, dar PDF-ul de retur nu a putut fi trimis: ${invoice.return_invoice_email?.error || 'verifică setările SMTP.'}`
        : '';
      Alert.alert(
        invoice.paired_documents ? 'Documentele au fost emise' : invoice.existing ? 'Factura exista deja' : 'Factura a fost emisă',
        (sendEmail
          ? (notification?.sent ? `${invoice.display_number} a fost trimisă la ${notification.recipient || invoice.customer_email}.` : `${invoice.display_number} a fost emisă, dar e-mailul nu a plecat: ${notification?.error || 'verifică setările SMTP.'}`)
          : `${invoice.display_number} este disponibilă în Facturi emise.`) + pairedMessage
      );
    } catch (issueError) {
      Alert.alert('Factura nu a putut fi emisă', issueError instanceof Error ? issueError.message : 'Încearcă din nou.');
    } finally { setInvoiceBusy(null); }
  };

  const chooseInvoiceAction = (order: ShopOrder) => {
    if (order.invoice) {
      closeOrder();
      onOpenInvoice?.(order.invoice.id);
      return;
    }
    if (order.status === 'cancelled' || order.status === 'refunded') {
      Alert.alert('Emiterea nu este permisă', 'Nu poți emite o factură normală pentru o comandă anulată sau rambursată.');
      return;
    }
    setInvoicePromptOrder(order);
    setInvoiceSendEmail(Boolean(order.customer_email));
    setInvoiceSendReturnEmail(order.status === 'return_confirmed' && Boolean(order.customer_email));
  };

  const canAddProducts = Boolean(selected
    && !(['return_requested', 'return_refused', 'return_confirmed', 'refunded', 'cancelled'] as ShopOrder['status'][]).includes(selected.status)
    && !selected.invoice);
  const activeStatus = orderStatuses.find(item => item.value === status);
  const units = orderItemDrafts.reduce((sum, item) => sum + item.quantity, 0);
  const costOfShipping = Number(shippingCostDraft.replace(',', '.')) || 0;
  const itemsTotal = orderItemDrafts.reduce((sum, item) => sum + draftLineAmount(item, selected), 0);
  const displayTotal = !orderItemDrafts.length ? Number(selected?.total || 0) : itemsTotal + costOfShipping;
  const allRefused = returnDecisions.length > 0 && returnDecisions.every(item => item.decision_status === 'refused');
  const partialDecision = returnDecisions.some(item => item.decision_status === 'partial' || item.decision_status === 'refused');
  const returnDeduction = allRefused || returnShippingPayer === 'company' ? 0 : Math.max(0, Number(returnShippingCostDraft.replace(',', '.')) || 0);
  const refundPreview = selected && ['return_confirmed', 'refunded'].includes(selected.status) && selected.return_refund_amount != null
    ? money(selected.return_refund_amount)
    : allRefused ? money(0) : partialDecision ? 'După verificare'
    : money(Math.max(0, Number(selected?.return_items_gross ?? selected?.total ?? 0) + Number(selected?.return_delivery_refund || 0) - returnDeduction));

  if (loading && !loadedOnce) return <View style={styles.state}><ActivityIndicator color={Colors.orange} /><Text style={styles.stateText}>Se incarca comenzile...</Text></View>;
  if (error) return <View style={styles.state}><Text style={styles.error}>{error}</Text><TouchableOpacity style={styles.retry} onPress={() => void load()}><Text style={styles.retryText}>Incearca din nou</Text></TouchableOpacity></View>;

  return (
    <View style={styles.wrap}>
      <View style={styles.stats}>
        <OrderMetricCard icon={Clock3} color="#087FF5" label="Comenzi noi" value={String(orderSummary.new_count)} help="Comenzi în procesare" />
        <OrderMetricCard icon={PackageOpen} color="#c65a0e" label="În pregătire" value={String(orderSummary.processing_count)} help="Se pregătesc" />
        <OrderMetricCard icon={RotateCcw} color="#c23568" label={`Retururi · ${orderSummary.returns_count || 0}`} value={money(orderSummary.returns_total || 0)} help="Facturi de retur emise" />
        <OrderMetricCard icon={WalletCards} color="#7051c1" label="Total" value={money(orderSummary.financial_total)} help="Încasat + ramburs" />
        <OrderMetricCard icon={CreditCard} color="#07805b" label="Încasat" value={money(orderSummary.collected)} help="Plăți încasate" />
        <OrderMetricCard icon={HandCoins} color="#af7007" label="De încasat" value={money(orderSummary.pending_cash)} help="Ramburs în așteptare" />
      </View>
      <View style={styles.orderTools}>
        <View style={styles.search}>
          <Search size={17} color="#087FF5" />
          <TextInput value={query} accessibilityLabel="Caută comenzi" onChangeText={value => { setQuery(value); setPage(1); }}
            placeholder="Client, comandă, telefon sau produs" placeholderTextColor="#58708a" style={styles.searchInput} />
          {!!query && <TouchableOpacity style={styles.clearSearch} accessibilityLabel="Șterge căutarea" onPress={() => { setQuery(''); setPage(1); }}>
            <X size={17} color="#526a84" />
          </TouchableOpacity>}
        </View>
        <View style={styles.actions}>
          <View style={styles.orderCount}>
            <ShoppingCart size={17} color="#116cd4" />
            <Text style={styles.countValue}>{ordersTotal}</Text>
            <Text style={styles.countLabel}>{hasActiveSearch ? (ordersTotal === 1 ? 'rezultat' : 'rezultate') : (ordersTotal === 1 ? 'comandă' : 'comenzi')}</Text>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: filtersOpen }}
            style={[styles.filterButton, (filtersOpen || activeFilterCount > 0) && styles.filterButtonActive]} onPress={() => setFiltersOpen(current => !current)}>
            <SlidersHorizontal size={16} color="#1263b7" />
            <Text style={styles.filterText}>Filtre{activeFilterCount ? ' · ' + activeFilterCount : ''}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.refresh} accessibilityLabel="Reîncarcă comenzile" onPress={() => void load()}>
            <RefreshCw size={17} color="#476582" />
          </TouchableOpacity>
        </View>
      </View>
      {filtersOpen ? <View style={styles.filtersPanel}>
        <View style={styles.filtersHead}><Text style={styles.filtersTitle}>Filtre comenzi</Text><TouchableOpacity onPress={resetFilters} disabled={!query && activeFilterCount === 0}><Text style={[styles.resetFilters, !query && activeFilterCount === 0 && styles.resetFiltersDisabled]}>Resetează</Text></TouchableOpacity></View>
        <Text style={styles.filterGroupLabel}>Status comandă</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChipsContent}>
          <FilterChip label="Toate" active={statusFilter === 'all'} onPress={() => { setStatusFilter('all'); setPage(1); }} />
          <FilterChip label="Returnate" active={statusFilter === 'returned'} onPress={() => { setStatusFilter('returned'); setPage(1); }} />
          {orderStatuses.map((item) => <FilterChip key={item.value} label={item.label} active={statusFilter === item.value} onPress={() => { setStatusFilter(item.value); setPage(1); }} />)}
        </ScrollView>
        <Text style={styles.filterGroupLabel}>Metodă de plată</Text>
        <View style={styles.filterChipsWrap}><FilterChip label="Toate" active={paymentMethodFilter === 'all'} onPress={() => { setPaymentMethodFilter('all'); setPage(1); }} /><FilterChip label="Card online" active={paymentMethodFilter === 'card'} onPress={() => { setPaymentMethodFilter('card'); setPage(1); }} /><FilterChip label="Ramburs" active={paymentMethodFilter === 'cash'} onPress={() => { setPaymentMethodFilter('cash'); setPage(1); }} /></View>
        <Text style={styles.filterGroupLabel}>Status plată</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChipsContent}>
          <FilterChip label="Toate" active={paymentStateFilter === 'all'} onPress={() => { setPaymentStateFilter('all'); setPage(1); }} />
          {paymentStatuses.map((item) => <FilterChip key={item.value} label={item.label} active={paymentStateFilter === item.value} onPress={() => { setPaymentStateFilter(item.value); setPage(1); }} />)}
        </ScrollView>
      </View> : null}
      {pagedOrders.length ? pagedOrders.map(order => (
        <OrderListCard key={order.id} order={order} busy={invoiceBusy} onOpen={open} onInvoice={chooseInvoiceAction} />
      )) : <View style={styles.empty}>
        <PackageCheck size={34} color="#087FF5" />
        <Text style={styles.emptyTitle}>{hasActiveSearch ? 'Nicio comandă găsită' : 'Nicio comandă'}</Text>
        <Text style={styles.emptyText}>{hasActiveSearch ? 'Schimbă căutarea sau resetează filtrele.' : 'Comenzile trimise de pe site vor apărea aici.'}</Text>
      </View>}
      <ShopPagination numbered page={page} pageSize={pageSize} total={ordersTotal} onPageChange={setPage} onPageSizeChange={setPageSize} />

      <Modal visible={Boolean(selected)} animationType="slide" onRequestClose={() => { if (productPanelId) closeProductPanel(); else if (!saving) closeOrder(); }}>
        <SafeAreaView style={styles.modalSafe} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Închide comanda" style={styles.close} onPress={closeOrder} disabled={saving}><X size={21} color={Colors.textSecondary} /></TouchableOpacity>
            <View style={styles.modalHeaderCopy}>
                <Text style={styles.modalKicker}>{selected ? dateTime(selected.created_at) : 'Fișa comenzii'}</Text>
              <Text selectable style={styles.modalTitle} numberOfLines={2} adjustsFontSizeToFit>{selected?.order_number}</Text>
            </View>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Salvează comanda" style={[styles.save, (saving || detailLoading || Boolean(detailErrorMessage)) && styles.disabled]} onPress={() => void save()} disabled={saving || detailLoading || Boolean(detailErrorMessage)}>
              {saving ? <ActivityIndicator color={Colors.white} /> : <><Save size={17} color={Colors.white} /><Text style={styles.saveText}>Salvează</Text></>}
            </TouchableOpacity>
          </View>
          {selected ? <View style={styles.orderNavigation}>
              <View style={styles.summaryStrip}>
                <View style={styles.summaryDetails}>
                  <View style={styles.statusLine}>
                    <View style={[styles.orderPoint, { backgroundColor: listStatusInk[status] }]} />
                    <Text style={styles.summaryStatus}>{activeStatus?.shortLabel || activeStatus?.label}</Text>
                  </View>
                  <Text style={styles.summaryDate}>{units} {units === 1 ? 'bucată' : 'bucăți'} · {selected.payment_method_label || (selected.payment_method === 'card' ? 'Card' : 'Ramburs')}</Text>
                </View>
                <View style={styles.summaryAmount}>
                  <Text style={styles.summaryTotal}>{money(displayTotal)}</Text>
                  <Text style={[styles.summaryDate, { color: paymentInk[paymentStatus] }]}>{paymentStatuses.find(item => item.value === paymentStatus)?.label}</Text>
                </View>
              </View>
            <View accessibilityRole="tablist" style={styles.orderTabs}>
              {orderSections.map(({ id, label, longLabel, Icon }) => {
                const active = orderSection === id;
                return <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: active }} aria-selected={active} accessibilityLabel={longLabel}
                  onPress={() => setOrderSection(id)} style={({ pressed }) => [styles.orderTab, active && styles.orderTabActive, pressed && styles.orderTabPressed]}>
                  <Icon size={19} color={active ? '#065BDD' : '#55718D'} />
                  <Text style={[styles.orderTabLabel, active && styles.orderTabLabelActive]}>{label}</Text>
                </Pressable>;
              })}
            </View>
          </View> : null}
          {selected ? <ScrollView key={orderSection} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.modalContent, { paddingBottom: Math.max(insets.bottom, 20) + 30 }]} showsVerticalScrollIndicator={false}>
            {detailLoading ? <View style={styles.detailLoading}><ActivityIndicator color={Colors.orange} /><Text style={styles.detailLoadingText}>Actualizăm istoricul comenzii...</Text></View> : null}
            {!detailLoading && detailErrorMessage ? <View style={[styles.detailLoading, styles.detailError]}><Text style={styles.detailErrorText}>Detaliile complete nu s-au încărcat.</Text><TouchableOpacity style={styles.detailRetry} onPress={() => void openOrder(selected.id, selected)}><RefreshCw size={13} color="#FFFFFF" /><Text style={styles.detailRetryText}>Reîncearcă</Text></TouchableOpacity></View> : null}
            {orderSection === 'customer' ? <>
            <ClientInfoBlock
              order={selected}
              editing={customerEditing}
              canEdit={!selected.invoice}
              onToggle={() => {
                if (customerEditing) {
                  setCustomerName(String(selected.customer_name || '').toLocaleUpperCase('ro-RO'));
                  setCustomerPhone(selected.customer_phone || '');
                  setCustomerEmail(selected.customer_email || '');
                }
                setCustomerEditing((current) => !current);
              }}
              name={customerName}
              phone={customerPhone}
              email={customerEmail}
              onNameChange={(value) => setCustomerName(value.toLocaleUpperCase('ro-RO'))}
              onPhoneChange={setCustomerPhone}
              onEmailChange={setCustomerEmail}
            />
            <DeliveryInfoBlock order={selected} editing={deliveryEditing} canEdit={!selected.invoice} onToggle={() => { if (deliveryEditing) { setDeliveryAddress(selected.address || ''); setDeliveryCity(selected.city || ''); setDeliveryCounty(selected.county || ''); setDeliveryPostalCode(selected.postal_code || ''); } setDeliveryEditing((current) => !current); }} address={deliveryAddress} city={deliveryCity} county={deliveryCounty} postalCode={deliveryPostalCode} onAddressChange={setDeliveryAddress} onCityChange={setDeliveryCity} onCountyChange={setDeliveryCounty} onPostalCodeChange={setDeliveryPostalCode} />
            <Pressable accessibilityRole="button" onPress={() => setOrderSection('items')} style={styles.quickProducts}>
              <View style={styles.softIcon}><PackageOpen size={19} color="#1360CB" /></View>
              <View style={styles.flexText}>
                <Text style={styles.quickTitle}>Produse și facturi</Text>
                <Text style={styles.quickCaption} numberOfLines={1}>{orderItemDrafts[0]?.product_name || 'Vezi detaliile comenzii'}</Text>
              </View>
              <ChevronRight size={19} color="#44678A" />
            </Pressable>
            </> : null}
            {orderSection === 'items' ? <>
            <View style={styles.productsSectionHead}>
              <Text style={styles.panelHeading}>Produse ({orderItemDrafts.length})</Text>
              {canAddProducts && <TouchableOpacity accessibilityRole="button" style={[styles.addOrderItemButton, !canAddProducts && styles.disabled]} onPress={openAddProductPicker}><Plus size={16} color="#FFFFFF" strokeWidth={2.8} /><Text style={styles.addOrderItemButtonText}>Adaugă produs</Text></TouchableOpacity>}
            </View>
            <View style={styles.items}>{orderItemDrafts.map((item) => {
              const editable = !selected.invoice
                && !(['return_requested', 'return_refused', 'return_confirmed', 'refunded', 'cancelled'] as ShopOrder['status'][]).includes(selected.status)
                && selected.status !== 'completed';
              return <View key={item.order_item_id} style={styles.item}>
                <View style={styles.productTop}>
                  {item.image_url ? <Image source={{ uri: item.image_url }} style={styles.itemImage} resizeMode="contain" /> : <View style={styles.itemQty}><PackageOpen size={24} color="#4974A7" /></View>}
                  <View style={styles.itemCopy}>
                  <View style={styles.itemNameRow}><Text selectable style={styles.itemName}>{item.product_name}</Text>{item.is_new ? <View style={styles.newItemBadge}><Text style={styles.newItemBadgeText}>NOU</Text></View> : null}</View>
                    <Text selectable style={styles.itemSku}>{item.product_sku || 'Fără cod'}</Text>
                  </View>
                {item.product_id ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Deschide fișa produsului ${item.product_name}`} activeOpacity={0.72} style={styles.itemOpen} onPress={() => void openProductPanel(item.product_id)}><ChevronRight size={19} color="#1261C8" strokeWidth={2.7} /></TouchableOpacity> : null}
                </View>
                <View style={styles.itemPriceLine}>
                  <Text style={styles.unitLine}>{item.quantity} {item.unit_of_measure || 'buc'} × {money(Number(item.unit_price.replace(',', '.')) || 0)}</Text>
                  <Text style={styles.itemTotal}>{money(draftLineAmount(item, selected))}</Text>
                </View>
                {(canAddProducts || editable || item.is_new) && <View style={styles.itemEditRow}>
                    {item.is_new ? <TouchableOpacity style={[styles.itemChangeButton, styles.removeNewItemButton]} onPress={() => setOrderItemDrafts((current) => current.filter((draft) => draft.order_item_id !== item.order_item_id))}><Trash2 size={13} color="#C43650" /><Text style={[styles.itemChangeText, styles.removeNewItemText]}>Elimină</Text></TouchableOpacity> : <><TouchableOpacity disabled={!editable} style={[styles.itemChangeButton, !editable && styles.disabled]} onPress={() => openItemProductPicker(item.order_item_id)}><Pencil size={13} color="#2B6FAF" /><Text style={styles.itemChangeText}>Schimbă produsul</Text></TouchableOpacity><TouchableOpacity disabled={!canAddProducts} style={[styles.itemChangeButton, styles.removeNewItemButton, !canAddProducts && styles.disabled]} onPress={() => {
                      if (orderItemDrafts.length <= 1) { Alert.alert('Produs obligatoriu', 'Comanda trebuie să păstreze cel puțin un produs.'); return; }
                      Alert.alert('Ștergi produsul?', `Ștergi „${item.product_name}” din comandă? La salvare se actualizează documentele interne și stocul.`, [{ text: 'Renunță', style: 'cancel' }, { text: 'Șterge', style: 'destructive', onPress: () => setOrderItemDrafts((current) => current.filter((draft) => draft.order_item_id !== item.order_item_id)) }]);
                    }}><Trash2 size={13} color="#C43650" /><Text style={[styles.itemChangeText, styles.removeNewItemText]}>Șterge</Text></TouchableOpacity></>}
                </View>}
              </View>;
            })}</View>
            {selected.invoice ? <Text style={styles.itemCorrectionHint}>Produsele sunt blocate după facturare. Modificările din catalog nu schimbă factura emisă.{selected.invoice.provider === 'smartbill' ? ' Descarci PDF-ul original din SmartBill.' : ''}</Text> : null}
            <View style={styles.totals}>
              <View style={styles.totalRow}><Text style={styles.totalLabel}>{selected.vat_payer ? 'Produse (TVA inclus)' : 'Produse'}</Text><Text style={styles.totalValue}>{money(itemsTotal)}</Text></View>
              {Number(selected.discount_total) > 0 && <Text style={styles.savings}>Reducere inclusă în preț · {money(Number(selected.discount_total))}</Text>}
              <View style={styles.totalRow}><Text style={styles.totalLabel}>Transport</Text><Text style={styles.totalValue}>{money(costOfShipping)}</Text></View>
              <View style={[styles.totalRow, styles.grandTotal]}><Text style={styles.grandTotalLabel}>Total de plată</Text><Text style={styles.grandTotalValue}>{money(displayTotal)}</Text></View>
            </View>
            <View style={[styles.invoicePanel, selected.invoice && styles.invoicePanelIssued]}>
              <View style={styles.invoiceTop}>
              <View style={styles.invoicePanelIcon}>{selected.invoice ? <FileCheck2 size={22} color="#08865A" /> : <FileCheck2 size={22} color={Colors.orange} />}</View>
              <View style={styles.invoicePanelCopy}><Text style={styles.invoicePanelKicker}>Factură fiscală</Text><Text style={styles.invoicePanelTitle}>{selected.invoice ? selected.invoice.display_number : 'În așteptarea emiterii'}</Text><Text style={styles.invoicePanelText}>{selected.invoice ? `${selected.invoice.status === 'paid' ? 'Plătită' : 'Neplătită'} · ${selected.invoice.provider === 'smartbill' ? 'SmartBill' : 'document istoric'} · ${selected.invoice.total.toLocaleString('ro-RO')} ${selected.invoice.currency}` : 'Verifică produsele și datele clientului înainte de emitere în SmartBill.'}</Text></View>
              </View>
              <TouchableOpacity disabled={Boolean(invoiceBusy)} style={[styles.invoicePanelButton, selected.invoice && styles.invoicePanelButtonIssued]} onPress={() => chooseInvoiceAction(selected)}>{invoiceBusy === selected.id || invoiceBusy === selected.invoice?.id ? <ActivityIndicator size="small" color="#FFFFFF" /> : selected.invoice ? <><FileCheck2 size={16} color="#FFFFFF" /><Text style={styles.invoicePanelButtonText}>Vezi factura</Text></> : <><Send size={16} color="#FFFFFF" /><Text style={styles.invoicePanelButtonText}>Emite factura</Text></>}</TouchableOpacity>
            </View>
            {selected.return_invoice ? <View style={[styles.invoicePanel, styles.invoicePanelIssued, { borderColor: '#078F8866', backgroundColor: Theme.colors.surface.muted }]}>
              <View style={styles.invoiceTop}>
              <View style={[styles.invoicePanelIcon, { backgroundColor: '#078F881C' }]}><RotateCcw size={22} color="#078F88" /></View>
              <View style={styles.invoicePanelCopy}><Text style={[styles.invoicePanelKicker, { color: Theme.colors.brand.cyanStrong }]}>{selected.return_invoice.invoice_type === 'correction_return' ? 'FACTURĂ NEGATIVĂ DE CORECȚIE' : 'FACTURĂ DE RETUR'}</Text><Text style={styles.invoicePanelTitle}>{selected.return_invoice.display_number}</Text><Text style={styles.invoicePanelText}>Comanda {selected.order_number}</Text></View>
              </View>
              <TouchableOpacity style={[styles.invoicePanelButton, styles.invoicePanelButtonIssued, { backgroundColor: '#168A7C' }]} onPress={() => { closeOrder(); onOpenInvoice?.(selected.return_invoice!.id); }}><FileCheck2 size={16} color="#FFFFFF" /><Text style={styles.invoicePanelButtonText}>Vezi returul</Text></TouchableOpacity>
            </View> : null}
            </> : null}
            {orderSection === 'status' ? <>
            <View style={styles.info}>
              <View style={styles.payHeader}><WalletCards size={19} color="#1963BE" /><Text style={styles.panelHeading}>Plată</Text><Text style={styles.quickCaption}>{selected.payment_method_label || (selected.payment_method === 'card' ? 'Card online' : 'Ramburs la curier')}</Text></View>
              <View accessibilityRole="radiogroup" style={styles.payOptions}>{paymentStatuses.map(item => {
                const active = paymentStatus === item.value;
                return <Pressable key={item.value} accessibilityRole="radio" accessibilityState={{checked: active}} style={[styles.payChoice, active && styles.payChosen]} onPress={() => setPaymentStatus(item.value)}>
                  {active ? <Check size={14} color="#075BC8" /> : null}
                  <Text style={[styles.payText, active && styles.payTextActive]}>{item.label}</Text>
                </Pressable>;
              })}</View>
            </View>
            <View accessibilityRole="radiogroup" style={styles.info}>
              <View style={styles.payHeader}><ClipboardList size={19} color="#1963BE" /><Text style={styles.panelHeading}>Status comandă</Text></View>
              {orderStatuses.map(item => {
                const StatusIcon = item.icon;
                const active = status === item.value;
                const allowed = canChangeOrderStatus(selected.status, item.value);
                const tone = item.value === 'cancelled' ? '#B52E47' : '#105DC8';
                return <React.Fragment key={item.value}>
                  {item.value === 'return_requested' && <Text style={styles.afterSaleLabel}>Retur și rambursare</Text>}
                  {item.value === 'cancelled' && <View style={styles.breakLine} />}
                  <TouchableOpacity accessibilityRole="radio" accessibilityState={{ checked: active, disabled: !allowed }} disabled={!allowed} activeOpacity={0.76}
                    style={[styles.changeState, active && { backgroundColor: item.value === 'cancelled' ? '#FFF1F2' : '#EAF3FF' }]}
                    onPress={() => { setStatus(item.value); setNotifyCustomer(Boolean(selected.customer_email) && item.value !== selected.status); }}>
                    <StatusIcon size={18} color={active || item.value === 'cancelled' ? tone : '#67809F'} />
                    <View style={styles.flexText}>
                      <Text style={[styles.changeTitle, { color: active || item.value === 'cancelled' ? tone : allowed ? '#173658' : '#748399' }]}>{item.shortLabel || item.label}</Text>
                      {active && <Text style={styles.quickCaption}>{item.description}</Text>}
                    </View>
                    {!allowed ? <LockKeyhole size={15} color="#8498B0"/> : <View style={[styles.choiceRing, active && {borderColor: tone, backgroundColor: tone}]}>{active && <Check size={13} color="#FFF" strokeWidth={3} />}</View>}
                  </TouchableOpacity>
                </React.Fragment>;
              })}
            </View>
            {status === 'cancelled' ? <View style={styles.cancellationReasonCard}><View style={styles.cancellationReasonHead}><Ban size={17} color="#FB7185" /><View><Text style={styles.cancellationReasonKicker}>MOTIV OBLIGATORIU</Text><Text style={styles.cancellationReasonTitle}>{selected.status === 'cancelled' ? 'Motivul anulării' : 'De ce anulăm comanda?'}</Text></View></View><TextInput editable={selected.status !== 'cancelled'} value={cancellationReason} onChangeText={setCancellationReason} multiline maxLength={1000} placeholder="Scrie motivul transmis clientului..." placeholderTextColor="#7B8FA3" style={[styles.cancellationReasonInput, selected.status === 'cancelled' && styles.cancellationReasonInputLocked]} /><Text style={styles.cancellationReasonHelp}>{selected.status === 'cancelled' ? 'Motiv salvat în istoricul comenzii.' : 'Anularea manuală poate fi făcută și după predarea către curier. Clientul primește automat confirmarea pe e-mail.'}</Text></View> : null}
            {(['return_requested', 'return_refused', 'return_confirmed', 'refunded'] as ShopOrder['status'][]).includes(status) ? <View style={styles.returnRequestCard}>
              <View style={styles.returnRequestHero}><View style={styles.returnRequestHeroIcon}><RotateCcw size={22} color={Theme.colors.data.returns} /></View><View style={styles.returnRequestHeroCopy}><Text style={styles.returnRequestKicker}>RETUR · VERIFICARE</Text><Text style={styles.returnRequestTitle}>{selected.return_reason ? 'Datele returului' : 'Verifică produsele returnate'}</Text><Text style={styles.returnRequestSubtitle}>Decide cantitatea acceptată pentru fiecare produs.</Text></View><View style={styles.returnRequestBadge}><Text style={styles.returnRequestBadgeText}>{selected.status === 'return_confirmed' || selected.status === 'refunded' ? 'SALVAT' : 'ACTIV'}</Text></View></View>
              <View style={styles.returnFieldGroup}><Text style={styles.returnFieldLabel}>MOTIVUL RETURULUI</Text><TextInput editable={!selected.return_reason} value={returnReason} onChangeText={setReturnReason} multiline maxLength={1000} placeholder="Motivul returului..." placeholderTextColor="#7B8FA3" style={[styles.cancellationReasonInput, styles.returnFieldInput, !!selected.return_reason && styles.cancellationReasonInputLocked]} /></View>
              <View style={styles.returnFieldGroup}><Text style={styles.returnFieldLabel}>TITULAR CONT</Text><TextInput editable={!selected.return_reason} value={returnAccountHolder} onChangeText={setReturnAccountHolder} maxLength={180} placeholder="Numele titularului contului" placeholderTextColor="#7B8FA3" style={[styles.returnRequestInput, styles.returnFieldInput, !!selected.return_reason && styles.cancellationReasonInputLocked]} /></View>
              <View style={styles.returnFieldGroup}><Text style={styles.returnFieldLabel}>IBAN RAMBURSARE</Text><TextInput editable={!selected.return_reason} autoCapitalize="characters" value={returnBankIban} onChangeText={(value) => setReturnBankIban(value.toUpperCase())} maxLength={40} placeholder="IBAN pentru rambursare" placeholderTextColor="#7B8FA3" style={[styles.returnRequestInput, styles.returnFieldInput, !!selected.return_reason && styles.cancellationReasonInputLocked]} /></View>
              <View style={styles.returnGuidance}><View style={styles.returnGuidanceIcon}><BadgeCheck size={16} color={Theme.colors.state.info} /></View><Text style={styles.returnGuidanceText}>SmartBill folosește exclusiv cantitatea acceptată. Retururile parțiale care necesită intervenție sunt marcate automat.</Text></View>
              <Text style={styles.returnProductsLabel}>PRODUSE SOLICITATE</Text>
              {returnDecisions.map((item, itemIndex) => {
                const locked = selected.status === 'return_confirmed' || selected.status === 'refunded';
                const refusedQuantity = Math.max(0, item.requested_quantity - item.accepted_quantity);
                return <View key={item.order_item_id} style={[styles.returnDecisionCard, item.decision_status === 'partial' && styles.returnDecisionCardPartial]}>
                  <View style={styles.returnDecisionHead}>
                    <View style={styles.returnDecisionProductIcon}><PackageOpen size={18} color={Theme.colors.state.info} /></View><View style={{ flex: 1 }}><Text style={styles.returnDecisionName}>{item.product_name}</Text><Text style={styles.returnDecisionMeta}>{item.product_sku || 'Fără SKU'} · solicitat {item.requested_quantity}</Text></View>
                  </View>
                  <View style={styles.returnDecisionActions}>
                    <TouchableOpacity disabled={locked} onPress={() => setReturnDecisions((current) => current.map((entry, index) => index === itemIndex ? returnDecisionWithAccepted(entry, entry.requested_quantity) : entry))} style={[styles.returnDecisionButton, item.decision_status === 'accepted' && styles.returnDecisionAccept]}><Check size={14} color={item.decision_status === 'accepted' ? Theme.colors.state.success : Colors.textSecondary} /><Text style={[styles.returnDecisionButtonText, item.decision_status === 'accepted' && styles.returnDecisionAcceptText]}>Acceptă tot</Text></TouchableOpacity>
                    <TouchableOpacity disabled={locked} onPress={() => setReturnDecisions((current) => current.map((entry, index) => index === itemIndex ? returnDecisionWithAccepted(entry, 0) : entry))} style={[styles.returnDecisionButton, item.decision_status === 'refused' && styles.returnDecisionRefuse]}><X size={14} color={item.decision_status === 'refused' ? Theme.colors.state.error : Colors.textSecondary} /><Text style={[styles.returnDecisionButtonText, item.decision_status === 'refused' && styles.returnDecisionRefuseText]}>Refuză tot</Text></TouchableOpacity>
                  </View>
                  {item.decision_status !== 'pending' ? <View style={styles.returnQuantityRow}>
                    <View style={styles.returnQuantitySummary}><View style={styles.returnQuantityAcceptedChip}><Text style={styles.returnQuantityAccepted}>Acceptată {item.accepted_quantity}</Text></View><View style={styles.returnQuantityRefusedChip}><Text style={styles.returnQuantityRefused}>Refuzată {refusedQuantity}</Text></View></View>
                    <View style={styles.returnQuantityStepper}><TouchableOpacity disabled={locked || item.accepted_quantity <= 0} onPress={() => setReturnDecisions((current) => current.map((entry, index) => index === itemIndex ? returnDecisionWithAccepted(entry, entry.accepted_quantity - 1) : entry))} style={styles.returnQtyButton}><Text style={styles.returnQtyButtonText}>−</Text></TouchableOpacity><Text style={styles.returnQtyValue}>{item.accepted_quantity}</Text><TouchableOpacity disabled={locked || item.accepted_quantity >= item.requested_quantity} onPress={() => setReturnDecisions((current) => current.map((entry, index) => index === itemIndex ? returnDecisionWithAccepted(entry, entry.accepted_quantity + 1) : entry))} style={styles.returnQtyButton}><Text style={styles.returnQtyButtonText}>+</Text></TouchableOpacity></View>
                  </View> : null}
                  {refusedQuantity > 0 && item.decision_status !== 'pending' ? <TextInput editable={!locked} value={item.decision_reason} onChangeText={(value) => setReturnDecisions((current) => current.map((entry, index) => index === itemIndex ? { ...entry, decision_reason: value } : entry))} placeholder={`Motiv pentru cele ${refusedQuantity} buc. refuzate`} placeholderTextColor="#7B8FA3" style={styles.returnRequestInput} /> : null}
                </View>;
              })}
              {(status === 'return_confirmed' || status === 'refunded') && !(['return_confirmed', 'refunded'] as ShopOrder['status'][]).includes(selected.status) ? <View style={styles.returnShippingChoice}>
                <View style={styles.returnShippingChoiceHead}><View style={styles.returnShippingChoiceIcon}><Truck size={18} color={Theme.colors.state.info} /></View><View style={{ flex: 1 }}><Text style={styles.returnShippingChoiceTitle}>TRANSPORT RETUR</Text><Text style={styles.returnShippingChoiceSubtitle}>Cine suportă costul curierului?</Text></View></View>
                <View style={styles.returnShippingChoiceRow}>{(['customer', 'company'] as const).map((payer) => <TouchableOpacity key={payer} onPress={() => setReturnShippingPayer(payer)} style={[styles.returnShippingChoiceButton, returnShippingPayer === payer && styles.returnShippingChoiceButtonActive]}><View style={styles.returnShippingPayerIcon}>{payer === 'customer' ? <HandCoins size={17} color={returnShippingPayer === payer ? Theme.colors.state.info : Colors.textSecondary} /> : <WalletCards size={17} color={returnShippingPayer === payer ? Theme.colors.state.info : Colors.textSecondary} />}</View><View style={{ flex: 1 }}><Text style={styles.returnShippingChoiceText}>{payer === 'customer' ? 'Clientul' : 'Firma'}</Text><Text style={styles.returnShippingChoiceCaption}>{payer === 'customer' ? 'Se scade din rambursare' : 'Fără reținere pentru client'}</Text></View><View style={[styles.radio, returnShippingPayer === payer && styles.radioActive]}>{returnShippingPayer === payer ? <Check size={12} color="#F7FAFD" strokeWidth={3} /> : null}</View></TouchableOpacity>)}</View>
                {returnShippingPayer === 'customer' ? <View style={styles.returnShippingAmountRow}><View><Text style={styles.returnShippingAmountLabel}>COST CURIER</Text><Text style={styles.returnShippingAmountTitle}>Valoare transport retur</Text></View><View style={styles.shippingCostField}><TextInput selectTextOnFocus keyboardType="decimal-pad" value={returnShippingCostDraft} onChangeText={setReturnShippingCostDraft} style={styles.shippingCostInput} /><Text style={styles.shippingCostCurrency}>lei</Text></View></View> : <Text style={styles.returnShippingChoiceHelp}>{returnShippingPayer === 'company' ? 'Clientului nu i se reține transportul.' : 'Alegerea este obligatorie înainte de confirmare.'}</Text>}
              </View> : null}
              <View style={styles.returnAmounts}>
                <View style={styles.returnAmountCard}>
                  <Text style={styles.returnAmountLabel}>Cost retur curier</Text>
                  <Text style={styles.returnAmountCost}>{returnDeduction > 0 ? '−' : ''}{money(returnDeduction)}</Text>
                </View>
                <View style={styles.returnAmountRight}>
                  <Text style={styles.returnAmountLabel}>Estimare restituire</Text>
                  <Text style={styles.returnAmountValue}>{refundPreview}</Text>
                </View>
              </View>
              <Text style={styles.returnRequestHelp}>SmartBill folosește doar cantitatea acceptată. Retururile parțiale pot necesita verificare manuală. Cubis nu generează NIR.</Text>
            </View> : null}
            {selected.return_deadline_at && (['return_requested', 'return_refused', 'return_confirmed', 'refunded'] as ShopOrder['status'][]).includes(status) ? <Text style={styles.returnRequestHelp}>{selected.return_policy_type === 'b2b_commercial' ? 'Retur comercial PJ' : 'Drept de retragere PF'} · termenul cererii: {dateTime(selected.return_deadline_at)}</Text> : null}
            <TouchableOpacity
              activeOpacity={0.78}
              disabled={status === 'cancelled' || !selected.customer_email || status === selected.status}
              style={[styles.notifyCard, notifyCustomer && styles.notifyCardActive, (status === 'cancelled' || !selected.customer_email || status === selected.status) && styles.notifyCardDisabled]}
              onPress={() => setNotifyCustomer((current) => !current)}>
              <View style={styles.notifyIcon}><BellRing size={19} color={notifyCustomer ? '#075BC8' : '#58718C'} /></View>
              <View style={styles.notifyCopy}><Text style={styles.notifyTitle}>{status === 'return_requested' ? 'Trimite confirmarea solicitării' : status === 'return_confirmed' ? 'Trimite confirmarea returului' : status === 'cancelled' ? 'Confirmare automată pe e-mail' : 'Trimite actualizarea pe e-mail'}</Text><Text style={styles.notifyText}>{!selected.customer_email ? 'Comanda nu are o adresă de e-mail.' : status === 'return_requested' ? `Clientul va primi e-mailul „Am primit solicitarea ta de retur” la ${selected.customer_email}.` : status === 'return_confirmed' ? `Clientul va primi confirmarea aprobării returului la ${selected.customer_email}. Factura de retur, dacă există o factură pozitivă, se trimite automat separat.` : status === 'cancelled' ? `Confirmarea anulării va fi trimisă automat la ${selected.customer_email}.` : status === selected.status ? 'Selectează un status diferit pentru a putea notifica clientul.' : `Clientul va primi rezumatul și linkul de urmărire la ${selected.customer_email}.`}</Text></View>
              <View style={[styles.checkbox, notifyCustomer && styles.checkboxActive]}>{notifyCustomer ? <Check size={13} color="#F7FAFD" strokeWidth={3} /> : <Mail size={13} color={Colors.textMuted} />}</View>
            </TouchableOpacity>
            <TouchableOpacity accessibilityLabel="Trimite statusul curent" activeOpacity={0.78} disabled={!selected.customer_email || statusEmailBusy} style={[styles.currentStatusButton, (!selected.customer_email || statusEmailBusy) && styles.currentStatusButtonDisabled]} onPress={() => void sendCurrentStatus()}>
              <View style={styles.currentStatusIcon}>{statusEmailBusy ? <ActivityIndicator size="small" color="#2B6FAF" /> : <Send size={18} color="#2B6FAF" />}</View>
              <View style={styles.currentStatusCopy}><Text style={styles.currentStatusTitle}>Retrimite statusul salvat</Text><Text numberOfLines={2} style={styles.currentStatusText}>{selected.customer_email ? `Retrimite acum statusul „${orderStatuses.find((item) => item.value === selected.status)?.shortLabel || orderStatuses.find((item) => item.value === selected.status)?.label || selected.status}” la ${selected.customer_email}.` : 'Comanda nu are o adresă de e-mail.'}</Text></View>
              <Text style={styles.currentStatusAction}>{statusEmailBusy ? 'Se trimite' : 'Trimite'}</Text>
            </TouchableOpacity>
            </> : null}
            {orderSection === 'history' ? <>
            <View style={styles.info}>
              <View style={styles.payHeader}><NotebookPen size={19} color="#1963BE"/><Text style={styles.panelHeading}>Notițe interne</Text></View>
              <TextInput value={adminNotes} onChangeText={setAdminNotes} multiline accessibilityLabel="Notițe interne" placeholder="Adaugă informații vizibile doar în CRM" placeholderTextColor="#667D97" style={styles.notes} />
            </View>
            {selected.customer_notes ? <InfoBlock title="Observații client" lines={[selected.customer_notes]} /> : null}
            <OrderStatusTimeline order={selected} />
            </> : null}
          </ScrollView> : null}
          {productPanelId ? <Animated.View
            style={[
              styles.productPanelLayer,
              {
                opacity: productPanelProgress,
                transform: [{ translateX: productPanelProgress.interpolate({ inputRange: [0, 1], outputRange: [34, 0] }) }],
              },
            ]}>
            <View style={styles.productPanelHeader}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Înapoi la comandă" style={styles.productPanelBack} onPress={closeProductPanel}><ArrowLeft size={20} color="#F5F9FD" strokeWidth={2.4} /></TouchableOpacity>
              <View style={styles.productPanelHeaderCopy}><Text style={styles.productPanelKicker}>FIȘA PRODUSULUI</Text><Text numberOfLines={1} style={styles.productPanelTitle}>{productPanel?.product.name || 'Se încarcă produsul...'}</Text><Text selectable style={styles.productPanelHint}>{productPanel ? `COD PRODUS · ${productPanel.product.sku || productPanel.product.supplier_product_code || 'FĂRĂ COD'}` : 'Comanda rămâne deschisă în fundal'}</Text></View>
              <View style={styles.productPanelMark}><PackageOpen size={20} color="#087FF5" /></View>
            </View>
            {productPanelLoading ? <View style={styles.productPanelState}><View style={styles.productPanelLoader}><ActivityIndicator color="#087FF5" /></View><Text style={styles.productPanelStateTitle}>Pregătim fișa produsului</Text><Text style={styles.productPanelStateText}>Datele produsului și istoricul vânzărilor se încarcă.</Text></View> : null}
            {!productPanelLoading && productPanelError ? <View style={styles.productPanelState}><View style={[styles.productPanelLoader, styles.productPanelErrorIcon]}><X size={21} color="#FB7185" /></View><Text style={styles.productPanelStateTitle}>Fișa nu s-a putut încărca</Text><Text style={styles.productPanelStateText}>{productPanelError}</Text><TouchableOpacity style={styles.productPanelRetry} onPress={() => void openProductPanel(productPanelId)}><RefreshCw size={15} color="#F7FAFD" /><Text style={styles.productPanelRetryText}>Încearcă din nou</Text></TouchableOpacity></View> : null}
            {!productPanelLoading && productPanel ? <ScrollView contentContainerStyle={[styles.productPanelContent, { paddingBottom: Math.max(insets.bottom, 18) + 28 }]} showsVerticalScrollIndicator={false}>
              <ProductPanelContent stats={productPanel} />
            </ScrollView> : null}
          </Animated.View> : null}
        </SafeAreaView>
      </Modal>
      <Modal visible={Boolean(itemPickerTarget)} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setItemPickerTarget(null)}>
        <Pressable style={styles.productPickerBackdrop} onPress={() => setItemPickerTarget(null)}>
          <Pressable style={styles.productPickerPanel} onPress={(event) => event.stopPropagation()}>
            <View style={styles.productPickerHead}><View><Text style={styles.productPickerKicker}>{itemPickerTarget === ADD_ITEM_PICKER_TARGET ? 'ADAUGĂ ÎN COMANDĂ' : 'SCHIMBĂ PRODUSUL'}</Text><Text style={styles.productPickerTitle}>Caută după nume sau cod</Text></View><TouchableOpacity style={styles.productPickerClose} onPress={() => setItemPickerTarget(null)}><X size={18} color={Colors.textSecondary} /></TouchableOpacity></View>
            <View style={styles.productPickerSearch}><Search size={17} color="#2B6FAF" /><TextInput autoFocus value={itemProductSearch} onChangeText={setItemProductSearch} placeholder="Denumire, cod, SKU sau EAN" placeholderTextColor={Colors.textMuted} style={styles.productPickerSearchInput} />{itemProductLoading ? <ActivityIndicator size="small" color="#2B6FAF" /> : null}</View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.productPickerResults}>
              {itemProductOptions.map((product) => {
                const sitePrice = Number(product.sale_price && product.sale_price > 0 ? product.sale_price : product.price);
                const imageUrl = product.images?.[0]?.url;
                const alreadyInOrder = itemPickerTarget === ADD_ITEM_PICKER_TARGET && orderItemDrafts.some((item) => item.product_id === product.id);
                return <TouchableOpacity key={product.id} disabled={alreadyInOrder} style={[styles.productPickerResult, alreadyInOrder && styles.disabled]} activeOpacity={0.75} onPress={() => selectOrderItemProduct(product)}>
                  {imageUrl ? <Image source={{ uri: imageUrl }} style={styles.productPickerImage} resizeMode="contain" /> : <View style={styles.productPickerImageFallback}><PackageOpen size={20} color="#2B6FAF" /></View>}
                  <View style={styles.productPickerCopy}><Text style={styles.productPickerName}>{product.name}</Text><Text style={styles.productPickerMeta}>{product.sku || product.supplier_product_code || 'Fără cod'} · stoc {product.stock_mode === 'unlimited' ? 'nelimitat' : product.stock_quantity}</Text></View>
                  <View style={styles.productPickerPrice}><Text style={styles.productPickerPriceLabel}>{alreadyInOrder ? 'DEJA ÎN COMANDĂ' : 'PREȚ SITE'}</Text><Text style={styles.productPickerPriceValue}>{money(sitePrice)}</Text></View>
                </TouchableOpacity>;
              })}
              {!itemProductLoading && itemProductSearch.trim() && !itemProductOptions.length ? <View style={styles.productPickerEmpty}><Search size={22} color={Colors.textMuted} /><Text style={styles.productPickerEmptyText}>Nu am găsit produse. Încearcă denumirea sau codul.</Text></View> : null}
              {!itemProductSearch.trim() ? <Text style={styles.productPickerEmptyText}>Scrie denumirea sau codul produsului. Rezultatele apar automat.</Text> : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={Boolean(replacementPriceDraft)} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setReplacementPriceDraft(null)}>
        <Pressable style={styles.invoicePromptBackdrop} onPress={() => setReplacementPriceDraft(null)}>
          <Pressable style={[styles.invoicePrompt, styles.replacementPrompt]} onPress={(event) => event.stopPropagation()}>
            <View style={styles.invoicePromptHead}><View style={[styles.invoicePromptLogo, styles.replacementPromptLogo]}><HandCoins size={25} color="#2B6FAF" /></View><TouchableOpacity style={styles.invoicePromptClose} onPress={() => setReplacementPriceDraft(null)}><X size={18} color={Colors.textSecondary} /></TouchableOpacity></View>
            <Text style={[styles.invoicePromptEyebrow, { color: Theme.colors.state.info }]}>{replacementPriceDraft?.mode === 'add' ? 'PRODUS NOU ÎN COMANDĂ' : 'PRODUS ÎNLOCUITOR'}</Text>
            <Text style={styles.invoicePromptTitle}>{replacementPriceDraft?.mode === 'add' ? 'Cantitate și preț' : 'Prețul de vânzare'}</Text>
            <Text style={styles.invoicePromptSubtitle}>Prețul afișat pe site este completat automat. Poți seta cantitatea și prețul unitar convenit cu clientul pentru această comandă.</Text>
            {replacementPriceDraft ? <View style={styles.replacementProduct}>
              {replacementPriceDraft.product.images?.[0]?.url ? <Image source={{ uri: replacementPriceDraft.product.images[0].url }} style={styles.replacementProductImage} resizeMode="contain" /> : <View style={styles.replacementProductFallback}><PackageOpen size={22} color="#2B6FAF" /></View>}
              <View style={styles.replacementProductCopy}><Text style={styles.replacementProductName}>{replacementPriceDraft.product.name}</Text><Text style={styles.replacementProductMeta}>{replacementPriceDraft.product.sku || replacementPriceDraft.product.supplier_product_code || 'Fără cod'}</Text></View>
            </View> : null}
            {replacementPriceDraft?.mode === 'add' ? <View style={styles.replacementMoneyField}><Text style={styles.replacementMoneyLabel}>CANTITATE</Text><View style={styles.replacementMoneyInputWrap}><TextInput autoFocus selectTextOnFocus keyboardType="number-pad" value={replacementPriceDraft.quantity} onChangeText={(value) => setReplacementPriceDraft((current) => current ? { ...current, quantity: value.replace(/[^0-9]/g, '') } : current)} style={styles.replacementQuantityInput} /><Text style={styles.replacementMoneyCurrency}>{replacementPriceDraft.product.unit_of_measure || 'buc'}</Text></View></View> : null}
            <View style={styles.replacementMoneyField}><Text style={styles.replacementMoneyLabel}>PREȚ UNITAR</Text><View style={styles.replacementMoneyInputWrap}><TextInput autoFocus={replacementPriceDraft?.mode !== 'add'} selectTextOnFocus keyboardType="decimal-pad" value={replacementPriceDraft?.unit_price || ''} onChangeText={(value) => setReplacementPriceDraft((current) => current ? { ...current, unit_price: value } : current)} style={styles.replacementMoneyInput} /><Text style={styles.replacementMoneyCurrency}>lei</Text></View></View>
            <View style={styles.invoicePromptActions}><TouchableOpacity style={styles.invoicePromptCancel} onPress={() => setReplacementPriceDraft(null)}><Text style={styles.invoicePromptCancelText}>Renunță</Text></TouchableOpacity><TouchableOpacity style={[styles.invoicePromptConfirm, { backgroundColor: Theme.colors.brand.primary }]} onPress={confirmReplacementPrice}><Check size={18} color="#FFFFFF" /><Text style={styles.invoicePromptConfirmText}>{replacementPriceDraft?.mode === 'add' ? 'Adaugă în comandă' : 'Confirmă prețul'}</Text></TouchableOpacity></View>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={replacementTransportPrompt} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setReplacementTransportPrompt(false)}>
        <Pressable style={styles.invoicePromptBackdrop} onPress={() => setReplacementTransportPrompt(false)}>
          <Pressable style={[styles.invoicePrompt, styles.replacementTransportPrompt]} onPress={(event) => event.stopPropagation()}>
            <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={styles.invoicePromptScroll}>
              <View style={styles.invoicePromptHead}><View style={[styles.invoicePromptLogo, styles.replacementTransportLogo]}><Truck size={25} color="#087FF5" /></View><TouchableOpacity style={styles.invoicePromptClose} onPress={() => setReplacementTransportPrompt(false)}><X size={18} color={Colors.textSecondary} /></TouchableOpacity></View>
              <Text style={[styles.invoicePromptEyebrow, { color: Theme.colors.brand.primaryText }]}>COMANDĂ LIVRATĂ ȘI FACTURATĂ</Text>
              <Text style={styles.invoicePromptTitle}>Transportul înlocuirii</Text>
              <Text style={styles.invoicePromptSubtitle}>Se emit factura de retur pentru produsul vechi și o factură nouă pentru produsul înlocuitor. Completează separat transportul facturii noi și transportul returului.</Text>
              <View style={styles.replacementMoneyField}><Text style={styles.replacementMoneyLabel}>TRANSPORT PE FACTURA NOUĂ</Text><View style={styles.replacementMoneyInputWrap}><TextInput selectTextOnFocus keyboardType="decimal-pad" value={shippingCostDraft} onChangeText={setShippingCostDraft} style={styles.replacementMoneyInput} /><Text style={styles.replacementMoneyCurrency}>lei</Text></View></View>
              <View style={[styles.returnShippingChoice, { marginTop: 12 }]}>
                <View style={styles.returnShippingChoiceHead}><View style={styles.returnShippingChoiceIcon}><Truck size={18} color={Theme.colors.state.info} /></View><View style={{ flex: 1 }}><Text style={styles.returnShippingChoiceTitle}>TRANSPORT RETUR</Text><Text style={styles.returnShippingChoiceSubtitle}>Cine suportă costul curierului?</Text></View></View>
                <View style={styles.returnShippingChoiceRow}>{(['customer', 'company'] as const).map((payer) => <TouchableOpacity key={payer} onPress={() => setReturnShippingPayer(payer)} style={[styles.returnShippingChoiceButton, returnShippingPayer === payer && styles.returnShippingChoiceButtonActive]}><View style={styles.returnShippingPayerIcon}>{payer === 'customer' ? <HandCoins size={17} color={returnShippingPayer === payer ? Theme.colors.state.info : Colors.textSecondary} /> : <WalletCards size={17} color={returnShippingPayer === payer ? Theme.colors.state.info : Colors.textSecondary} />}</View><View style={{ flex: 1 }}><Text style={styles.returnShippingChoiceText}>{payer === 'customer' ? 'Clientul' : 'Firma'}</Text><Text style={styles.returnShippingChoiceCaption}>{payer === 'customer' ? 'Se scade din rambursare' : 'Fără reținere pentru client'}</Text></View><View style={[styles.radio, returnShippingPayer === payer && styles.radioActive]}>{returnShippingPayer === payer ? <Check size={12} color="#F7FAFD" strokeWidth={3} /> : null}</View></TouchableOpacity>)}</View>
                {returnShippingPayer === 'customer' ? <View style={styles.returnShippingAmountRow}><View><Text style={styles.returnShippingAmountLabel}>COST CURIER</Text><Text style={styles.returnShippingAmountTitle}>Valoare transport retur</Text></View><View style={styles.shippingCostField}><TextInput selectTextOnFocus keyboardType="decimal-pad" value={returnShippingCostDraft} onChangeText={setReturnShippingCostDraft} style={styles.shippingCostInput} /><Text style={styles.shippingCostCurrency}>lei</Text></View></View> : <Text style={styles.returnShippingChoiceHelp}>{returnShippingPayer === 'company' ? 'Clientului nu i se reține transportul de retur.' : 'Alege Clientul sau Firma pentru a continua.'}</Text>}
              </View>
              <View style={styles.invoicePromptActions}><TouchableOpacity style={styles.invoicePromptCancel} onPress={() => setReplacementTransportPrompt(false)}><Text style={styles.invoicePromptCancelText}>Înapoi</Text></TouchableOpacity><TouchableOpacity style={[styles.invoicePromptConfirm, { backgroundColor: Theme.colors.brand.primaryAction }]} onPress={confirmReplacementTransport}><Check size={18} color="#FFFFFF" /><Text style={styles.invoicePromptConfirmText}>Confirmă transportul</Text></TouchableOpacity></View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={Boolean(invoicePromptOrder)} transparent animationType="fade" statusBarTranslucent onRequestClose={() => { if (!invoiceBusy) setInvoicePromptOrder(null); }}>
        <Pressable style={styles.invoicePromptBackdrop} onPress={() => !invoiceBusy && setInvoicePromptOrder(null)}>
          <Pressable style={styles.invoicePrompt} onPress={(event) => event.stopPropagation()}>
            <View style={styles.invoicePromptGlow} />
            <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={styles.invoicePromptScroll}>
            <View style={styles.invoicePromptHead}><View style={styles.invoicePromptLogo}><FileCheck2 size={26} color="#087FF5" /></View><TouchableOpacity disabled={Boolean(invoiceBusy)} style={styles.invoicePromptClose} onPress={() => setInvoicePromptOrder(null)}><X size={18} color={Colors.textSecondary} /></TouchableOpacity></View>
            <Text style={styles.invoicePromptEyebrow}>DOCUMENT FISCAL · TEMĂ FIXATĂ</Text>
            <Text style={styles.invoicePromptTitle}>{invoicePromptOrder?.status === 'return_confirmed' ? 'Emite factura și returul' : 'Emite factura'}</Text>
            <Text style={styles.invoicePromptSubtitle}>{invoicePromptOrder?.status === 'return_confirmed' ? 'Se emit împreună factura pozitivă și factura de retur. Returul va indica explicit factura pozitivă și comanda, iar tu alegi separat ce PDF-uri trimiți clientului.' : 'Factura va prelua datele, produsele și prețurile comenzii, apoi va scădea stocul. Ieșirea va fi legată automat de costurile reale de achiziție disponibile.'}</Text>
            <View style={styles.invoicePromptSummary}><View><Text style={styles.invoicePromptSummaryLabel}>COMANDĂ</Text><Text style={styles.invoicePromptSummaryValue}>{invoicePromptOrder?.order_number}</Text></View><View style={styles.invoicePromptSummaryRight}><Text style={styles.invoicePromptSummaryLabel}>TOTAL</Text><Text style={styles.invoicePromptSummaryTotal}>{invoicePromptOrder ? money(invoicePromptOrder.total) : ''}</Text></View></View>
            <TouchableOpacity activeOpacity={0.78} disabled={!invoicePromptOrder?.customer_email || Boolean(invoiceBusy)} onPress={() => setInvoiceSendEmail((value) => !value)} style={[styles.invoiceEmailSwitch, invoiceSendEmail && styles.invoiceEmailSwitchActive, !invoicePromptOrder?.customer_email && styles.invoiceEmailSwitchDisabled]}><View style={[styles.invoiceEmailIcon, invoiceSendEmail && styles.invoiceEmailIconActive]}><Mail size={21} color={invoiceSendEmail ? '#FFFFFF' : '#087FF5'} /></View><View style={styles.invoiceEmailCopy}><View style={styles.invoiceEmailTitleRow}><Text style={styles.invoiceEmailTitle}>{invoicePromptOrder?.status === 'return_confirmed' ? 'Trimite factura pozitivă' : 'Trimite factura și pe e-mail'}</Text><View style={[styles.invoiceEmailBadge, invoiceSendEmail && styles.invoiceEmailBadgeActive]}><Text style={[styles.invoiceEmailBadgeText, invoiceSendEmail && styles.invoiceEmailBadgeTextActive]}>{invoiceSendEmail ? 'ACTIV' : 'OPȚIONAL'}</Text></View></View><Text numberOfLines={2} style={styles.invoiceEmailText}>{invoicePromptOrder?.customer_email ? `Atașăm doar PDF-ul la ${invoicePromptOrder.customer_email}` : 'Comanda nu are o adresă de e-mail validă.'}</Text></View><View pointerEvents="none" style={styles.invoiceEmailControl}><Text style={[styles.invoiceEmailState, invoiceSendEmail && styles.invoiceEmailStateActive]}>{invoiceSendEmail ? 'DA' : 'NU'}</Text><Switch value={invoiceSendEmail} trackColor={{ false: '#CBD9E4', true: '#087FF5' }} thumbColor="#FFFFFF" ios_backgroundColor="#CBD9E4" /></View></TouchableOpacity>
            {invoicePromptOrder?.status === 'return_confirmed' ? <TouchableOpacity activeOpacity={0.78} disabled={!invoicePromptOrder.customer_email || Boolean(invoiceBusy)} onPress={() => setInvoiceSendReturnEmail((value) => !value)} style={[styles.invoiceEmailSwitch, invoiceSendReturnEmail && styles.invoiceEmailSwitchActive, !invoicePromptOrder.customer_email && styles.invoiceEmailSwitchDisabled]}><View style={[styles.invoiceEmailIcon, invoiceSendReturnEmail && styles.invoiceEmailIconActive]}><RotateCcw size={21} color={invoiceSendReturnEmail ? '#FFFFFF' : '#078F88'} /></View><View style={styles.invoiceEmailCopy}><View style={styles.invoiceEmailTitleRow}><Text style={styles.invoiceEmailTitle}>Trimite factura de retur</Text><View style={[styles.invoiceEmailBadge, invoiceSendReturnEmail && styles.invoiceEmailBadgeActive]}><Text style={[styles.invoiceEmailBadgeText, invoiceSendReturnEmail && styles.invoiceEmailBadgeTextActive]}>{invoiceSendReturnEmail ? 'ACTIV' : 'OPȚIONAL'}</Text></View></View><Text numberOfLines={2} style={styles.invoiceEmailText}>PDF separat, trimis la aceeași adresă a clientului.</Text></View><View pointerEvents="none" style={styles.invoiceEmailControl}><Text style={[styles.invoiceEmailState, invoiceSendReturnEmail && styles.invoiceEmailStateActive]}>{invoiceSendReturnEmail ? 'DA' : 'NU'}</Text><Switch value={invoiceSendReturnEmail} trackColor={{ false: '#CBD9E4', true: '#0F766E' }} thumbColor="#FFFFFF" ios_backgroundColor="#CBD9E4" /></View></TouchableOpacity> : null}
            <View style={styles.invoicePromptNotice}><BadgeCheck size={17} color="#34D399" /><Text style={styles.invoicePromptNoticeText}>{invoicePromptOrder?.status === 'return_confirmed' ? 'Documentele de retur se emit numai prin fluxul fiscal aprobat.' : 'SmartBill atribuie numărul real, iar factura emisă nu este regenerată când se modifică produsul din catalog.'}</Text></View>
            <View style={styles.invoicePromptActions}><TouchableOpacity disabled={Boolean(invoiceBusy)} style={styles.invoicePromptCancel} onPress={() => setInvoicePromptOrder(null)}><Text style={styles.invoicePromptCancelText}>Renunță</Text></TouchableOpacity><TouchableOpacity disabled={Boolean(invoiceBusy)} style={styles.invoicePromptConfirm} onPress={() => invoicePromptOrder && void issueInvoice(invoicePromptOrder, invoiceSendEmail, invoiceSendReturnEmail)}>{invoiceBusy ? <ActivityIndicator color="#FFFFFF" /> : <><FileCheck2 size={18} color="#FFFFFF" /><Text style={styles.invoicePromptConfirmText}>{invoicePromptOrder?.status === 'return_confirmed' ? 'Emite ambele' : invoiceSendEmail ? 'Emite și trimite' : 'Emite factura'}</Text></>}</TouchableOpacity></View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function ProductPanelContent({ stats }: { stats: ShopProductStats }) {
  const product = stats.product;
  const imageUrl = product.images?.find((image) => Boolean(image.url))?.url;
  const currentPrice = Number(product.promotion_price ?? product.sale_price ?? product.price ?? 0);
  const regularPrice = Number(product.price || 0);
  const stockLabel = product.stock_mode === 'unlimited' ? 'Nelimitat' : `${Number(product.stock_quantity || 0)} buc.`;

  return <>
    <View style={styles.productHero}>
      {imageUrl ? <Image source={{ uri: imageUrl }} resizeMode="contain" style={styles.productHeroImage} /> : <View style={styles.productHeroImageFallback}><PackageOpen size={34} color="#087FF5" /></View>}
      <View style={styles.productHeroCopy}>
        <View style={styles.productHeroBadges}><View style={[styles.productStatusBadge, !product.is_active && styles.productStatusBadgeOff]}><Text style={[styles.productStatusBadgeText, !product.is_active && styles.productStatusBadgeTextOff]}>{product.is_active ? 'ACTIV' : 'OPRIT'}</Text></View>{product.is_featured ? <View style={styles.productFeaturedBadge}><Star size={10} color="#FBBF24" fill="#FBBF24" /><Text style={styles.productFeaturedBadgeText}>RECOMANDAT</Text></View> : null}</View>
        <Text style={styles.productHeroName}>{product.name}</Text>
        <View style={styles.productHeroCode}><Text style={styles.productHeroCodeLabel}>COD PRODUS</Text><Text selectable style={styles.productHeroSku}>{product.sku || product.supplier_product_code || 'FĂRĂ COD'}</Text></View>
        <View style={styles.productPriceLine}>{currentPrice < regularPrice ? <Text style={styles.productOldPrice}>{money(regularPrice)}</Text> : null}<Text style={styles.productCurrentPrice}>{money(currentPrice)}</Text></View>
      </View>
    </View>

    <View style={styles.productMetricGrid}>
      <ProductPanelMetric icon={<TrendingUp size={18} color="#34D399" />} color="#34D399" label="VÂNZĂRI" value={money(stats.revenue)} help={`${stats.orders_count} ${stats.orders_count === 1 ? 'comandă' : 'comenzi'}`} />
      <ProductPanelMetric icon={<ShoppingCart size={18} color="#087FF5" />} color="#087FF5" label="BUCĂȚI VÂNDUTE" value={String(stats.units_sold)} help="Cantitate totală" />
      <ProductPanelMetric icon={<Warehouse size={18} color="#FBBF24" />} color="#FBBF24" label="STOC" value={stockLabel} help={product.stock_available ? 'Disponibil pentru vânzare' : 'Indisponibil'} />
      <ProductPanelMetric icon={<Eye size={18} color="#087FF5" />} color="#087FF5" label="VIZUALIZĂRI" value={String(product.view_count || 0)} help={`${product.review_count || 0} recenzii`} />
    </View>

    <View style={styles.productInfoCard}>
      <View style={styles.productInfoHead}><Text style={styles.productInfoKicker}>IDENTITATE ȘI ACHIZIȚIE</Text><Text style={styles.productInfoTitle}>Date produs</Text></View>
      <ProductPanelRow label="Cod produs / SKU" value={product.sku || product.supplier_product_code || '—'} strong />
      <ProductPanelRow label="Categorie" value={product.category_name || 'Necategorizat'} />
      <ProductPanelRow label="Producător" value={product.manufacturer_name || 'Nespecificat'} />
      <ProductPanelRow label="Furnizor / sursă" value={product.source_name || product.source_domain || 'Nespecificat'} />
      <ProductPanelRow label="Cod furnizor" value={product.supplier_product_code || '—'} />
      <ProductPanelRow label="EAN" value={product.ean || '—'} />
      <ProductPanelRow label="Preț achiziție" value={money(product.cost_price)} strong />
      <ProductPanelRow label="Profit realizat" value={money(stats.profit)} strong positive={stats.profit >= 0} />
    </View>

    {product.short_description ? <View style={styles.productDescriptionCard}><Text style={styles.productDescriptionKicker}>DESCRIERE</Text><Text style={styles.productDescriptionTitle}>{product.description_title || 'Pe scurt'}</Text><Text style={styles.productDescriptionText}>{product.short_description}</Text></View> : null}

    <View style={styles.productInfoCard}>
      <View style={styles.productInfoHead}><Text style={styles.productInfoKicker}>ISTORIC RECENT</Text><Text style={styles.productInfoTitle}>Comenzi și vânzări</Text></View>
      {stats.orders.length ? stats.orders.slice(0, 5).map((sale) => <View key={sale.id} style={styles.productSaleRow}><View style={styles.productSaleIcon}><ShoppingCart size={15} color="#087FF5" /></View><View style={styles.productSaleCopy}><Text style={styles.productSaleOrder}>{sale.order_number}</Text><Text style={styles.productSaleMeta}>{sale.customer_display_name || sale.customer_name || 'Client'} · {dateTime(sale.created_at)}</Text></View><View style={styles.productSaleTotal}><Text style={styles.productSaleQty}>{sale.quantity}×</Text><Text style={styles.productSaleValue}>{money(sale.line_total)}</Text></View></View>) : <View style={styles.productPanelEmpty}><ShoppingCart size={18} color={Colors.textMuted} /><Text style={styles.productPanelEmptyText}>Produsul nu apare încă în nicio comandă.</Text></View>}
    </View>

    <View style={styles.productInfoCard}>
      <View style={styles.productInfoHead}><Text style={styles.productInfoKicker}>FEEDBACK CLIENȚI</Text><Text style={styles.productInfoTitle}>Recenzii · {product.review_average ? `${Number(product.review_average).toFixed(1)}/5` : 'fără notă'}</Text></View>
      {stats.reviews.length ? stats.reviews.slice(0, 3).map((review) => <View key={review.id} style={styles.productReview}><View style={styles.productReviewTop}><Text style={styles.productReviewName}>{review.customer_name || 'Client'}</Text><View style={styles.productReviewRating}><Star size={11} color="#FBBF24" fill="#FBBF24" /><Text style={styles.productReviewRatingText}>{review.rating}/5</Text></View></View><Text style={styles.productReviewText}>{review.message || 'Fără mesaj.'}</Text></View>) : <View style={styles.productPanelEmpty}><Star size={18} color={Colors.textMuted} /><Text style={styles.productPanelEmptyText}>Produsul nu are încă recenzii.</Text></View>}
    </View>
  </>;
}

function ProductPanelMetric({ icon, color, label, value, help }: { icon: React.ReactNode; color: string; label: string; value: string; help: string }) {
  return <View style={[styles.productMetric, { borderColor: `${color}35`, backgroundColor: `${color}0D` }]}><View style={[styles.productMetricIcon, { backgroundColor: `${color}19` }]}>{icon}</View><View style={styles.productMetricCopy}><Text style={[styles.productMetricLabel, { color }]}>{label}</Text><Text numberOfLines={1} style={styles.productMetricValue}>{value}</Text><Text numberOfLines={1} style={styles.productMetricHelp}>{help}</Text></View></View>;
}

function ProductPanelRow({ label, value, strong = false, positive = false }: { label: string; value: string; strong?: boolean; positive?: boolean }) {
  return <View style={styles.productPanelRow}><Text style={styles.productPanelRowLabel}>{label}</Text><Text style={[styles.productPanelRowValue, strong && styles.productPanelRowValueStrong, positive && styles.productPanelRowValuePositive]}>{value}</Text></View>;
}

function draftLineAmount(draft: OrderItemDraft, order: ShopOrder | null) {
  const price = Number(draft.unit_price.replace(',', '.')) || 0;
  const original = order?.items?.find(i => i.id === draft.order_item_id);
  // A rounded per-unit discount may differ from the actual line by one cent.
  if (original && original.product_id === draft.product_id && Number(original.quantity) === draft.quantity &&
      Number(original.discount_total) > 0 && price === Number(original.discounted_unit_price) && original.discounted_line_total != null) {
    return Number(original.discounted_line_total);
  }
  return price * draft.quantity;
}

function OrderStatusTimeline({ order }: { order: ShopOrder }) {
  const events = [...(order.status_history || [])];
  const last = events[events.length - 1];
  if (last?.to_status !== order.status) {
    events.push({ id: 'current', to_status: order.status, from_status: null, order_id: order.id, created_at: '',
      changed_by: null, customer_notified: false, email_status: 'not_requested', email_error: null });
  }
  return <View style={styles.info}>
    <View style={styles.payHeader}><Clock3 size={19} color="#1963BE" /><Text style={styles.panelHeading}>Activitate</Text></View>
    {events.reverse().map((entry, index) => {
      const current = index === 0;
      const item = orderStatuses.find(status => status.value === entry.to_status);
      const StatusIcon = item?.icon || Clock3;
      return <View key={entry.id} style={styles.eventRow}>
        <View style={styles.eventRail}>
          <View style={[styles.eventIcon, current && styles.eventCurrent]}><StatusIcon size={17} color={current ? '#FFF' : '#47688F'} /></View>
          <View style={styles.eventLine}/>
        </View>
        <View style={styles.eventBody}>
          <Text style={styles.changeTitle}>{item?.label || entry.to_status}</Text>
          <Text style={styles.quickCaption}>{[current ? 'Status actual' : '', entry.created_at ? dateTime(entry.created_at) : '', entry.changed_by].filter(Boolean).join(' · ')}</Text>
          {entry.email_status === 'failed' ? <Text style={styles.failedMail}>E-mail netrimis</Text> : entry.customer_notified || entry.email_status === 'sent' ? <Text style={styles.savings}>Client notificat prin e-mail</Text> : null}
        </View>
      </View>;
    })}
    <View style={styles.eventRow}>
      <View style={styles.eventIcon}><ShoppingCart size={17} color="#47688F" /></View>
      <View style={styles.flexText}><Text style={styles.changeTitle}>Comandă plasată</Text><Text style={styles.quickCaption}>{dateTime(order.created_at)}</Text></View>
    </View>
  </View>;
}

const paymentInk = { pending: '#985709', paid: '#087650', failed: '#b7314b', refunded: '#6740bb' };
const listStatusInk: Record<ShopOrder['status'], string> = {
  new: '#1165bd', confirmed: '#087650', processing: '#a25406', shipped: '#6740bb', completed: '#087650',
  return_requested: '#af326c', return_refused: '#b7314b', return_confirmed: '#6740bb', refunded: '#a25406', cancelled: '#b7314b',
};

function OrderListCard({ order, busy, onOpen, onInvoice }: {
  order: ShopOrder; busy: string | null; onOpen: (order: ShopOrder) => void; onInvoice: (order: ShopOrder) => void;
}) {
  const status = orderStatuses.find(item => item.value === order.status) || orderStatuses[0];
  const ink = listStatusInk[status.value];
  const company = isCompanyOrder(order);
  const card = order.payment_method === 'card';
  const PaymentIcon = card ? CreditCard : HandCoins;
  const payment = paymentStatuses.find(item => item.value === order.payment_status);
  const invoiceAllowed = order.invoice || (order.status !== 'cancelled' && order.status !== 'refunded');
  const invoiceColor = order.invoice ? '#087650' : '#1565c4';
  return <TouchableOpacity style={styles.orderCard} activeOpacity={0.76} onPress={() => onOpen(order)}>
    <View style={styles.orderTop}>
      <Text style={styles.orderNumber}>{order.order_number}</Text>
      <View style={[styles.orderBadge, { backgroundColor: ink + '15' }]}>
        <View style={[styles.orderDot, { backgroundColor: ink }]} />
        <Text style={[styles.status, { color: ink }]}>{status.shortLabel || status.label}</Text>
      </View>
    </View>
    <View style={styles.orderCardMain}>
      <View style={styles.orderCopy}>
        <View style={styles.orderIdentity}>
          <Text style={styles.customer}>{shopOrderCustomerDisplayName(order)}</Text>
          <View style={[styles.customerTypeBadge, company && styles.customerTypeBadgeCompany]}>
            <Text style={[styles.customerTypeBadgeText, company && styles.customerTypeBadgeTextCompany]}>{company ? 'PJ' : 'PF'}</Text>
          </View>
        </View>
        <Text style={styles.orderMeta}>{order.customer_phone}</Text>
        <Text style={styles.orderMeta}>{dateTime(order.created_at)}</Text>
      </View>
      <View style={styles.orderArrow}><ChevronRight size={19} color="#1565c4" /></View>
    </View>
    <View style={styles.orderBottom}>
      <View style={styles.orderPayment}>
        <PaymentIcon size={16} color="#507496" />
        <View style={styles.orderCopy}>
          <Text style={styles.paymentMethodText}>{order.payment_method_label || (card ? 'Card online' : 'Ramburs')}</Text>
          {payment && <Text style={[styles.orderMeta, { color: paymentInk[payment.value] }]}>{payment.label}</Text>}
        </View>
      </View>
      <Text style={styles.orderTotal}>{money(order.total)}</Text>
      {invoiceAllowed && <TouchableOpacity disabled={Boolean(busy)} accessibilityRole="button"
        accessibilityLabel={order.invoice ? `Deschide factura ${order.invoice.display_number}` : 'Emite factura'}
        style={[styles.invoiceQuick, order.invoice && styles.invoiceQuickIssued]}
        onPress={event => { event.stopPropagation(); onInvoice(order); }}>
        {busy && (busy === order.id || busy === order.invoice?.id)
          ? <ActivityIndicator size="small" color={invoiceColor} />
          : <FileCheck2 size={18} color={invoiceColor} />}
      </TouchableOpacity>}
    </View>
  </TouchableOpacity>;
}

function OrderMetricCard({ icon: Icon, color, label, value, help }: { icon: typeof Clock3; color: string; label: string; value: string; help: string }) {
  const compact = useWindowDimensions().width < 380;
  return <View style={[styles.metricCard, compact && styles.compactMetric]} accessible accessibilityLabel={`${label}, ${value}. ${help}`}>
    <View style={[styles.metricIcon, { backgroundColor: color + '15' }]}><Icon size={18} color={color} /></View>
    <View style={styles.metricCopy}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, compact && styles.compactValue]}>{value}</Text>
    </View>
  </View>;
}

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const color = '#1263b7';
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{selected:active}} activeOpacity={0.76} onPress={onPress} style={[styles.filterChip, active && { borderColor: color, backgroundColor: `${color}18` }]}>
    {active ? <Check size={12} color={color} strokeWidth={3} /> : null}
    <Text style={[styles.filterChipText, active && { color }]}>{label}</Text>
  </TouchableOpacity>;
}

function InfoBlock({ title, lines }: { title: string; lines: string[] }) {
  return <View style={styles.info}><View style={styles.infoHead}><Text style={styles.infoTitle}>{title}</Text></View>{lines.map((line, index) => <Text key={`${line}-${index}`} style={index === 0 ? styles.infoStrong : styles.infoText}>{line}</Text>)}</View>;
}

function DetailInfoRow({ label, value, strong = false }: { label: string; value?: string | null; strong?: boolean }) {
  return <View style={styles.detailInfoRow}><Text style={styles.detailInfoLabel}>{label}</Text><Text style={[styles.detailInfoValue, strong && styles.detailInfoValueStrong]}>{String(value || '').trim() || '—'}</Text></View>;
}

function ClientInfoBlock({ order, editing, canEdit, onToggle, name, phone, email, onNameChange, onPhoneChange, onEmailChange }: { order: ShopOrder; editing: boolean; canEdit: boolean; onToggle: () => void; name: string; phone: string; email: string; onNameChange: (value: string) => void; onPhoneChange: (value: string) => void; onEmailChange: (value: string) => void }) {
  const companyOrder = isCompanyOrder(order);
  const person = (companyOrder ? order.customer_contact_name || order.customer_name : order.customer_name || '').trim();
  const customer = (companyOrder ? shopOrderCustomerDisplayName(order) : person) || 'Client';
  const initials = customer.split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join('').toLocaleUpperCase('ro-RO');
  return <View style={styles.info}>
    <View style={styles.identity}>
      <View style={styles.monogram}>{companyOrder ? <Building2 size={21} color="#155ECA" /> : <Text style={styles.initials}>{initials}</Text>}</View>
      <View style={styles.flexText}>
        <Text selectable style={styles.infoTitle}>{customer}</Text>
        <Text style={styles.quickCaption}>{companyOrder ? 'Persoană juridică' : 'Persoană fizică'}</Text>
      </View>
      {canEdit ? <TouchableOpacity accessibilityLabel="Editează datele clientului" style={[styles.deliveryEditButton, editing && styles.deliveryEditButtonActive]} onPress={onToggle}>{editing ? <X size={14} color={Colors.orange} /> : <Pencil size={14} color={Colors.textPrimary} />}<Text style={[styles.deliveryEditButtonText, editing && styles.deliveryEditButtonTextActive]}>{editing ? 'Anulează' : 'Editează'}</Text></TouchableOpacity> : <Text style={styles.infoHeadHint}>Facturată</Text>}</View>

    {editing ? <>
      <CustomerEditRow label={companyOrder ? 'Persoană de contact' : 'Nume'} value={name} onChangeText={onNameChange} strong autoCapitalize="characters" />
      <CustomerEditRow label="Telefon" value={phone} onChangeText={onPhoneChange} keyboardType="phone-pad" />
      <CustomerEditRow label="E-mail" value={email} onChangeText={onEmailChange} keyboardType="email-address" autoCapitalize="none" />
      <Text style={styles.deliveryEditHelper}>Salvează comanda pentru a actualiza datele de contact.</Text>
    </> : <>
      {companyOrder ? <DetailInfoRow label="Contact" value={person} strong /> : null}
      <View style={styles.contactLine}><Phone size={16} color="#547395" /><Text selectable style={styles.contactValue}>{order.customer_phone || 'Fără telefon'}</Text></View>
      <View style={styles.contactLine}><Mail size={16} color="#547395" /><Text selectable style={styles.contactValue}>{order.customer_email || 'Fără e-mail'}</Text></View>
    </>}
    {companyOrder ? <View style={styles.companyDetails}>
      <Text style={styles.companyDetailsTitle}>DATE FISCALE</Text>
      <DetailInfoRow label="CUI / CIF" value={order.company_cui} />
      <DetailInfoRow label="Registrul Comerțului" value={order.company_registration_number} />
      <DetailInfoRow label="Sediu social" value={order.company_address} />
    </View> : null}
    {!canEdit ? <Text style={styles.customerEditLocked}>Datele clientului nu mai pot fi schimbate după emiterea facturii.</Text> : null}
    {order.customer_phone ? <View style={styles.contactActions}>
      <TouchableOpacity style={styles.contactCall} activeOpacity={0.78} onPress={() => void callCustomer(order.customer_phone)}><Phone size={16} color="#172B40" /><Text style={styles.contactCallText}>Apelează</Text></TouchableOpacity>
      <TouchableOpacity style={styles.contactWhatsApp} activeOpacity={0.78} onPress={() => void openCustomerWhatsApp(order.customer_phone)}><WhatsAppLogo size={17} /><Text style={styles.contactWhatsAppText}>WhatsApp</Text></TouchableOpacity>
    </View> : null}
  </View>;
}

function CustomerEditRow({ label, value, onChangeText, strong = false, keyboardType = 'default', autoCapitalize = 'sentences' }: { label: string; value: string; onChangeText: (value: string) => void; strong?: boolean; keyboardType?: 'default' | 'phone-pad' | 'email-address'; autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters' }) {
  return <View style={styles.deliveryEditRow}><Text style={styles.detailInfoLabel}>{label}</Text><TextInput value={value} onChangeText={onChangeText} keyboardType={keyboardType} autoCapitalize={autoCapitalize} autoCorrect={false} style={[styles.deliveryInput, strong && styles.deliveryInputStrong]} placeholder="Completează" placeholderTextColor={Colors.textMuted} /></View>;
}

function DeliveryEditRow({ label, value, onChangeText, strong = false }: { label: string; value: string; onChangeText: (value: string) => void; strong?: boolean }) {
  return <View style={styles.deliveryEditRow}><Text style={styles.detailInfoLabel}>{label}</Text><TextInput value={value} onChangeText={onChangeText} style={[styles.deliveryInput, strong && styles.deliveryInputStrong]} placeholder="Completează" placeholderTextColor={Colors.textMuted} /></View>;
}

function DeliveryInfoBlock({ order, editing, canEdit, onToggle, address, city, county, postalCode, onAddressChange, onCityChange, onCountyChange, onPostalCodeChange }: { order: ShopOrder; editing: boolean; canEdit: boolean; onToggle: () => void; address: string; city: string; county: string; postalCode: string; onAddressChange: (value: string) => void; onCityChange: (value: string) => void; onCountyChange: (value: string) => void; onPostalCodeChange: (value: string) => void }) {
  return <View style={styles.info}>
    <View style={styles.infoHead}><View style={styles.headingRow}><MapPin size={19} color="#1963BE"/><Text style={styles.panelHeading}>Livrare</Text></View>{canEdit ? <TouchableOpacity accessibilityLabel="Editează adresa de livrare" style={[styles.deliveryEditButton, editing && styles.deliveryEditButtonActive]} onPress={onToggle}>{editing ? <X size={14} color={Colors.orange} /> : <Pencil size={14} color={Colors.textPrimary} />}<Text style={[styles.deliveryEditButtonText, editing && styles.deliveryEditButtonTextActive]}>{editing ? 'Anulează' : 'Editează'}</Text></TouchableOpacity> : <Text style={styles.infoHeadHint}>Facturată</Text>}</View>
    {editing ? <><DeliveryEditRow label="Adresă completă" value={address} onChangeText={onAddressChange} strong /><DeliveryEditRow label="Localitate" value={city} onChangeText={onCityChange} /><DeliveryEditRow label="Județ" value={county} onChangeText={onCountyChange} /><DeliveryEditRow label="Cod poștal" value={postalCode} onChangeText={onPostalCodeChange} /><Text style={styles.deliveryEditHelper}>Salvează modificările folosind butonul „Salvează” din partea de sus.</Text></> : <View style={styles.destination}>
      <Text selectable style={styles.deliveryStreet}>{order.address || 'Adresă nespecificată'}</Text>
      <Text selectable style={styles.locality}>{[order.city, order.county, order.postal_code].filter(Boolean).join(' · ')}</Text>
    </View>}
    <View style={styles.serviceRow}>
      <View style={styles.softIcon}><Truck size={18} color="#2064B6" /></View>
      <View style={styles.flexText}><Text style={styles.quickCaption}>Transport</Text><Text selectable style={styles.serviceName}>{order.shipping_method_name || 'Nespecificat'}</Text></View>
      <Text style={styles.serviceName}>{money(order.shipping_cost)}</Text>
    </View>
    <View style={styles.serviceRow}>
      <View style={styles.softIcon}>{order.payment_method === 'card' ? <CreditCard size={18} color="#2064B6"/> : <HandCoins size={18} color="#2064B6"/>}</View>
      <View style={styles.flexText}><Text style={styles.quickCaption}>Metodă de plată</Text><Text style={styles.serviceName}>{order.payment_method_label || (order.payment_method === 'card' ? 'Card online' : 'Ramburs la curier')}</Text></View>
    </View>
    {!canEdit ? <Text style={styles.customerEditLocked}>Datele de livrare nu mai pot fi schimbate după emiterea facturii.</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { marginTop: 16 }, state: { minHeight: 260, alignItems: 'center', justifyContent: 'center', gap: 12, borderRadius: 24, backgroundColor: Theme.colors.surface.base, marginTop: 16 }, stateText: { color: Colors.textSecondary, fontFamily: 'Inter-Regular', fontSize: 11 }, error: { color: Theme.colors.state.error, fontFamily: 'Inter-Regular', fontSize: 11, textAlign: 'center', paddingHorizontal: 22 }, retry: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: Colors.orangeDim }, retryText: { color: Colors.orange, fontFamily: 'Inter-SemiBold', fontSize: 10 },
  orderTools: { padding: 10, gap: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: '#d7e4f0', borderRadius: 16, marginBottom: 10 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  search: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#cfdeee', borderRadius: 12, paddingHorizontal: 10, backgroundColor: '#f7fafd' },
  searchInput: { minWidth: 0, flex: 1, minHeight: 40, color: '#14324e', fontFamily: 'Inter-Regular', fontSize: 13 },
  clearSearch: { width: 30, height: 36, alignItems: 'center', justifyContent: 'center' },
  orderCount: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 3 },
  countValue: { color: '#14324e', fontFamily: 'Inter-Bold', fontSize: 17 },
  countLabel: { flexShrink: 1, color: '#526a84', fontFamily: 'Inter-Medium', fontSize: 13 },
  refresh: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#dae5f0', borderRadius: 12 },
  filterButton: { flexDirection: 'row', gap: 6, paddingHorizontal: 11, height: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#dae5f0', borderRadius: 12 },
  filterButtonActive: { borderColor: '#b7d7fa', backgroundColor: '#edf5ff' },
  filterText: { color: '#1263b7', fontFamily: 'Inter-SemiBold', fontSize: 13 },
  filtersPanel: { overflow: 'hidden', borderWidth: 1, borderColor: '#d7e4f0', borderRadius: 16, paddingHorizontal: 12, backgroundColor: '#fff', marginBottom: 10 },
  filtersHead: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderBottomWidth: 1, borderBottomColor: '#e8eef5', marginBottom: 10 },
  filtersTitle: { color: '#14324e', fontFamily: 'Inter-SemiBold', fontSize: 14 },
  resetFilters: { color: '#1263b7', fontFamily: 'Inter-SemiBold', fontSize: 12, paddingVertical: 11 },
  resetFiltersDisabled: { color: '#8799ab' },
  filterGroupLabel: { color: '#526a84', fontFamily: 'Inter-SemiBold', fontSize: 12, marginBottom: 6 },
  filterChipsContent: { gap: 7, paddingRight: 12, paddingBottom: 12 },
  filterChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingBottom: 12 },
  filterChip: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderWidth: 1, borderColor: '#dae5f0', borderRadius: 11, paddingHorizontal: 11, backgroundColor: '#f7fafd' },
  filterChipText: { color: '#476582', fontFamily: 'Inter-Medium', fontSize: 12 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, paddingVertical: 12, paddingHorizontal: 3, marginBottom: 10, backgroundColor: '#fff', borderColor: '#d7e4f0', borderWidth: 1, borderRadius: 16 },
  metricCard: { flexGrow: 1, flexBasis: '33%', minWidth: 126, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  metricIcon: { width: 33, height: 33, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  metricCopy: { gap: 2, minWidth: 0, flex: 1 },
  metricLabel: { color: '#526a84', fontFamily: 'Inter-Medium', fontSize: 12 },
  metricValue: { color: '#14324e', fontFamily: 'Inter-Bold', fontSize: 15 },
  compactMetric: { paddingHorizontal: 5, gap: 5 },
  compactValue: { fontSize: 13 },
  orderCard: { gap: 10, borderWidth: 1, borderColor: '#d7e4f0', borderRadius: 16, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8, backgroundColor: '#fff', marginBottom: 9 },
  orderCardMain: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  orderCopy: { flex: 1, minWidth: 0, gap: 2 },
  orderTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 7 },
  orderIdentity: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  orderNumber: { flexShrink: 1, color: '#14324e', fontFamily: 'Inter-SemiBold', fontSize: 13, lineHeight: 18 },
  customerTypeBadge: { alignItems: 'center', justifyContent: 'center', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3, backgroundColor: '#edf5ff' },
  customerTypeBadgeCompany: { backgroundColor: '#f2edfc' },
  customerTypeBadgeText: { color: '#2465ad', fontFamily: 'Inter-SemiBold', fontSize: 10 },
  customerTypeBadgeTextCompany: { color: '#65449d' },
  orderBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 5, paddingHorizontal: 8, borderRadius: 9 },
  orderDot: { width: 6, height: 6, borderRadius: 3 },
  status: { fontFamily: 'Inter-SemiBold', fontSize: 11 },
  customer: { flexShrink: 1, color: '#14324e', fontFamily: 'Inter-SemiBold', fontSize: 14 },
  orderMeta: { color: '#526a84', fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 16 },
  orderBottom: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: '#e8eef5', paddingTop: 8 },
  orderPayment: { flex: 1, minWidth: 102, flexDirection: 'row', alignItems: 'center', gap: 7 },
  paymentMethodText: { color: '#264967', fontFamily: 'Inter-SemiBold', fontSize: 12 },
  orderTotal: { color: '#14324e', fontFamily: 'Inter-Bold', fontSize: 15 },
  invoiceQuick: { width: 42, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#edf5ff' },
  invoiceQuickIssued: { backgroundColor: '#e8f8f0' },
  orderArrow: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#edf5ff' },
  empty: { minHeight: 230, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: Theme.colors.surface.base }, emptyTitle: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 15, marginTop: 13 }, emptyText: { color: Colors.textSecondary, fontFamily: 'Inter-Regular', fontSize: 10, marginTop: 5 }, emptyReset: { minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 999, paddingHorizontal: 15, backgroundColor: Colors.orangeDim, marginTop: 13 }, emptyResetText: { color: Colors.orange, fontFamily: 'Inter-Bold', fontSize: 9 },
  statusLine: { flexDirection: 'row', gap: 7, alignItems: 'center' },
  orderPoint: { width: 8, height: 8, borderRadius: 5 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 11 },
  monogram: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#E1EEFF', alignItems: 'center', justifyContent: 'center' },
  initials: { fontSize: 16, fontFamily: 'Inter-SemiBold', color: '#175EC0' },
  flexText: { flex: 1, minWidth: 0, gap: 2 },
  quickCaption: { fontSize: 12, lineHeight: 17, fontFamily: 'Inter-Regular', color: '#58718C', flexShrink: 1 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  panelHeading: { color: '#132F51', fontFamily: 'Inter-SemiBold', fontSize: 16, letterSpacing: -0.3, flexShrink: 1 },
  contactLine: { flexDirection: 'row', gap: 11, alignItems: 'center', paddingVertical: 5, paddingLeft: 2 },
  contactValue: { flex: 1, color: '#284465', fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  destination: { backgroundColor: '#F5F8FC', padding: 13, borderRadius: 12, marginBottom: 2, gap: 3 },
  deliveryStreet: { fontFamily: 'Inter-SemiBold', fontSize: 15, lineHeight: 21, color: '#173557' },
  locality: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 19, color: '#526C89' },
  serviceRow: { flexDirection: 'row', gap: 11, marginTop: 13, alignItems: 'center' },
  softIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#EFF5FD', alignItems: 'center', justifyContent: 'center' },
  serviceName: { color: '#183859', fontFamily: 'Inter-Medium', fontSize: 14 },
  quickProducts: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 14, backgroundColor: '#FFF', borderRadius: 17, borderWidth: 1, borderColor: '#E0E8F3' },
  quickTitle: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: '#153355' },
  productTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemPriceLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10, backgroundColor: '#F5F8FC' },
  unitLine: { color: '#405D7E', fontFamily: 'Inter-Medium', fontSize: 13 },
  savings: { color: '#08764F', fontFamily: 'Inter-Medium', fontSize: 12, lineHeight: 17 },
  invoiceTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  payHeader: { flexDirection: 'row', gap: 9, alignItems: 'center', marginBottom: 12 },
  payOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  payChoice: { flexBasis: '46%', flexGrow: 1, minHeight: 41, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', borderRadius: 11, gap: 5, backgroundColor: '#F3F6FA', borderWidth: 1, borderColor: 'transparent' },
  payChosen: { backgroundColor: '#EAF3FF', borderColor: '#ABCFFA' },
  payText: { fontFamily: 'Inter-Medium', fontSize: 13, color: '#435E7D' },
  payTextActive: { color: '#075BC8' },
  changeState: { flexDirection: 'row', gap: 11, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 9, minHeight: 48, borderRadius: 12 },
  changeTitle: { fontFamily: 'Inter-SemiBold', color: '#173658', fontSize: 14, lineHeight: 20 },
  choiceRing: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.5, borderColor: '#B5C9DF', alignItems: 'center', justifyContent: 'center' },
  afterSaleLabel: { marginTop: 10, borderTopWidth: 1, borderColor: '#E3ECF6', paddingVertical: 12, fontFamily: 'Inter-SemiBold', color: '#2C4E6F', fontSize: 14 },
  breakLine: { borderTopWidth: 1, borderColor: '#E3ECF6', marginVertical: 10 },
  eventRow: { flexDirection: 'row', gap: 12 },
  eventRail: { alignItems: 'center', width: 36 },
  eventIcon: { width: 36, height: 36, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EFF4FB' },
  eventCurrent: { backgroundColor: '#1165D4' },
  eventLine: { width: 2, backgroundColor: '#DDE8F6', flex: 1, minHeight: 16, marginVertical: 4 },
  eventBody: { flex: 1, gap: 3, paddingBottom: 22, paddingTop: 1 },
  failedMail: { color: '#AD2541', fontFamily: 'Inter-Medium', fontSize: 12 },
  modalSafe: { flex: 1, backgroundColor: '#F3F6FB' },
  modalHeader: { minHeight: 65, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 15, paddingVertical: 9, backgroundColor: '#fff' },
  close: { width: 38, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#F2F6FB' },
  modalHeaderCopy: { flex: 1, minWidth: 0, flexDirection: 'column-reverse', gap: 2 },
  modalKicker: { color: '#526882', fontFamily: 'Inter-Regular', fontSize: 12 },
  modalTitle: { color: '#102949', fontFamily: 'Inter-SemiBold', fontSize: 19, letterSpacing: -0.5 },
  save: { paddingHorizontal: 12, minHeight: 41, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, backgroundColor: '#075ED5' },
  saveText: { color: '#fff', fontFamily: 'Inter-SemiBold', fontSize: 13 },
  disabled: { opacity: 0.55 },
  orderNavigation: { paddingHorizontal: 14, backgroundColor: '#fff', borderBottomWidth: 1, borderColor: '#DFE7F2' },
  summaryStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 11, paddingHorizontal: 15, backgroundColor: '#EDF5FF', borderRadius: 15, marginTop: 1, marginBottom: 5 },
  summaryDetails: { flex: 1, minWidth: 0, gap: 3 },
  summaryAmount: { alignItems: 'flex-end', gap: 3 },
  summaryStatus: { color: '#133858', fontFamily: 'Inter-SemiBold', fontSize: 14, flexShrink: 1 },
  summaryDate: { color: '#526A83', fontFamily: 'Inter-Regular', fontSize: 12 },
  summaryTotal: { color: '#112F56', fontFamily: 'Inter-SemiBold', fontSize: 19, letterSpacing: -0.5 },
  orderTabs: { flexDirection: 'row' },
  orderTab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 9, gap: 4, borderBottomWidth: 2, borderColor: 'transparent' },
  orderTabActive: { borderColor: '#086AE8' },
  orderTabPressed: { opacity: 0.68 },
  orderTabLabel: { fontFamily: 'Inter-Medium', fontSize: 12, color: '#526B87' },
  orderTabLabelActive: { color: '#065BDD', fontFamily: 'Inter-SemiBold' },
  modalContent: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 13, paddingTop: 12 },
  productPanelLayer: { ...StyleSheet.absoluteFill, zIndex: 40, elevation: 40, backgroundColor: Theme.colors.surface.base },
  productPanelHeader: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: '#D8E5EF', paddingHorizontal: 12, backgroundColor: Theme.colors.surface.base },
  productPanelBack: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 14, backgroundColor: Theme.colors.surface.muted },
  productPanelHeaderCopy: { flex: 1, minWidth: 0 }, productPanelKicker: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 10, letterSpacing: 1 }, productPanelTitle: { color: Theme.colors.text.primary, fontFamily: 'Inter-Bold', fontSize: 13, marginTop: 2 }, productPanelHint: { color: '#7F8993', fontFamily: 'Inter-Regular', fontSize: 11.5, marginTop: 2 },
  productPanelMark: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: 'rgba(56,189,248,.11)' },
  productHeroCode: { alignSelf: 'flex-start', borderWidth: 1, borderColor: 'rgba(56,189,248,.34)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: 'rgba(56,189,248,.08)', marginTop: 7 }, productHeroCodeLabel: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 10, letterSpacing: 0.75 },
  productPanelContent: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 14 },
  productPanelState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30 }, productPanelLoader: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(56,189,248,.28)', borderRadius: 19, backgroundColor: 'rgba(56,189,248,.09)' }, productPanelErrorIcon: { borderColor: 'rgba(251,113,133,.3)', backgroundColor: 'rgba(251,113,133,.09)' }, productPanelStateTitle: { color: Theme.colors.text.primary, fontFamily: 'Inter-Bold', fontSize: 15, marginTop: 15 }, productPanelStateText: { maxWidth: 340, color: '#8F888F', fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17, textAlign: 'center', marginTop: 6 }, productPanelRetry: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 14, paddingHorizontal: 16, backgroundColor: Theme.colors.brand.primaryAction, marginTop: 16 }, productPanelRetryText: { color: '#F7FAFD', fontFamily: 'Inter-Bold', fontSize: 12 },
  productHero: { minHeight: 150, flexDirection: 'row', alignItems: 'center', gap: 14, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(56,189,248,.24)', borderRadius: 24, padding: 14, backgroundColor: Theme.colors.surface.muted }, productHeroImage: { width: 116, height: 116, flexShrink: 0, borderRadius: 20, backgroundColor: Theme.colors.surface.muted }, productHeroImageFallback: { width: 116, height: 116, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: 'rgba(56,189,248,.09)' }, productHeroCopy: { flex: 1, minWidth: 0 }, productHeroBadges: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginBottom: 8 }, productStatusBadge: { minHeight: 21, alignItems: 'center', justifyContent: 'center', borderRadius: 999, paddingHorizontal: 8, backgroundColor: 'rgba(52,211,153,.13)' }, productStatusBadgeOff: { backgroundColor: 'rgba(251,113,133,.13)' }, productStatusBadgeText: { color: Theme.colors.state.success, fontFamily: 'Inter-Bold', fontSize: 10.5, letterSpacing: 0.7 }, productStatusBadgeTextOff: { color: Theme.colors.state.error }, productFeaturedBadge: { minHeight: 21, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, backgroundColor: 'rgba(251,191,36,.1)' }, productFeaturedBadgeText: { color: Theme.colors.state.warning, fontFamily: 'Inter-Bold', fontSize: 10.3, letterSpacing: 0.45 }, productHeroName: { color: Theme.colors.text.primary, fontFamily: 'Inter-Bold', fontSize: 15, lineHeight: 20 }, productHeroSku: { color: '#818991', fontFamily: 'Inter-Regular', fontSize: 11, marginTop: 5 }, productPriceLine: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 7, marginTop: 10 }, productOldPrice: { color: '#777179', fontFamily: 'Inter-SemiBold', fontSize: 11, textDecorationLine: 'line-through', textDecorationColor: '#09BFD9' }, productCurrentPrice: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 15 },
  productMetricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }, productMetric: { minWidth: 150, flexGrow: 1, flexBasis: '47%', minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: 9, overflow: 'hidden', borderWidth: 1, borderRadius: 18, padding: 10 }, productMetricIcon: { width: 38, height: 38, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 13 }, productMetricCopy: { flex: 1, minWidth: 0 }, productMetricLabel: { fontFamily: 'Inter-Bold', fontSize: 10.5, letterSpacing: 0.55 }, productMetricValue: { color: Theme.colors.text.primary, fontFamily: 'Inter-Bold', fontSize: 12, marginTop: 3 }, productMetricHelp: { color: Theme.colors.text.muted, fontFamily: 'Inter-Regular', fontSize: 11.5, marginTop: 2 },
  productInfoCard: { overflow: 'hidden', borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 22, padding: 14, backgroundColor: Theme.colors.surface.base, marginTop: 10 }, productInfoHead: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#D8E5EF', paddingBottom: 10, marginBottom: 2 }, productInfoKicker: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 10.5, letterSpacing: 0.8 }, productInfoTitle: { color: Theme.colors.text.primary, fontFamily: 'Inter-Bold', fontSize: 13, marginTop: 3 }, productPanelRow: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#D8E5EF', paddingVertical: 8 }, productPanelRowLabel: { flexShrink: 0, color: '#817B83', fontFamily: 'Inter-Medium', fontSize: 12 }, productPanelRowValue: { flex: 1, color: '#C9C2BC', fontFamily: 'Inter-SemiBold', fontSize: 13.5, lineHeight: 18, textAlign: 'right' }, productPanelRowValueStrong: { color: Theme.colors.text.secondary, fontFamily: 'Inter-Bold', fontSize: 13.5 }, productPanelRowValuePositive: { color: Theme.colors.state.success },
  productDescriptionCard: { borderWidth: 1, borderColor: 'rgba(251,146,60,.2)', borderRadius: 21, padding: 14, backgroundColor: 'rgba(251,146,60,.055)', marginTop: 10 }, productDescriptionKicker: { color: Theme.colors.brand.secondary, fontFamily: 'Inter-Bold', fontSize: 10.5, letterSpacing: 0.8 }, productDescriptionTitle: { color: Theme.colors.text.primary, fontFamily: 'Inter-Bold', fontSize: 12, marginTop: 4 }, productDescriptionText: { color: '#A59DA4', fontFamily: 'Inter-Regular', fontSize: 12.5, lineHeight: 17, marginTop: 7 },
  productSaleRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#D8E5EF', paddingVertical: 8 }, productSaleIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: 'rgba(56,189,248,.1)' }, productSaleCopy: { flex: 1, minWidth: 0 }, productSaleOrder: { color: Theme.colors.text.secondary, fontFamily: 'Inter-Bold', fontSize: 12.5 }, productSaleMeta: { color: '#7E7880', fontFamily: 'Inter-Regular', fontSize: 11.5, marginTop: 3 }, productSaleTotal: { alignItems: 'flex-end', gap: 2 }, productSaleQty: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 11.5 }, productSaleValue: { color: Theme.colors.text.primary, fontFamily: 'Inter-Bold', fontSize: 12.5 },
  productReview: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#D8E5EF', paddingVertical: 11 }, productReviewTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, productReviewName: { color: Theme.colors.text.primary, fontFamily: 'Inter-Bold', fontSize: 12.5 }, productReviewRating: { flexDirection: 'row', alignItems: 'center', gap: 4 }, productReviewRatingText: { color: Theme.colors.state.warning, fontFamily: 'Inter-Bold', fontSize: 11 }, productReviewText: { color: '#999199', fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17, marginTop: 6 }, productPanelEmpty: { minHeight: 82, alignItems: 'center', justifyContent: 'center', gap: 7 }, productPanelEmptyText: { color: '#817A82', fontFamily: 'Inter-Regular', fontSize: 12, textAlign: 'center' },
  detailLoading: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderRadius: 15, backgroundColor: Colors.orangeDim, marginBottom: 9 }, detailLoadingText: { color: Colors.orange, fontFamily: 'Inter-SemiBold', fontSize: 12 }, detailError: { justifyContent: 'space-between', borderWidth: 1, borderColor: Theme.colors.state.error, paddingHorizontal: 11, backgroundColor: Theme.colors.state.errorSoft }, detailErrorText: { flex: 1, color: Theme.colors.state.error, fontFamily: 'Inter-SemiBold', fontSize: 12 }, detailRetry: { minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 10, paddingHorizontal: 10, backgroundColor: '#B94759' }, detailRetryText: { color: Theme.colors.text.onBrand, fontFamily: 'Inter-Bold', fontSize: 12 },
  info: { borderWidth: 1, borderColor: '#E0E8F3', borderRadius: 19, backgroundColor: '#FFFFFF', padding: 16, marginBottom: 12 },
  infoHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 11 },
  infoTitle: { color: '#102A4B', fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 22, letterSpacing: -0.3 }, companyDetails: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#D8E5EF', paddingTop: 8, marginTop: 8 }, companyDetailsTitle: { color: Theme.colors.state.success, fontFamily: 'Inter-Bold', fontSize: 11, letterSpacing: 0.8, marginBottom: 2 },
  infoHeadHint: { color: Colors.textMuted, fontFamily: 'Inter-Bold', fontSize: 10, letterSpacing: 0.6 },
  infoStrong: { color: Colors.textPrimary, fontFamily: 'Inter-SemiBold', fontSize: 12 }, infoText: { color: Colors.textSecondary, fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, marginTop: 2 },
  detailInfoRow: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#D8E5EF', paddingVertical: 8 },
  detailInfoLabel: { flexShrink: 0, color: Colors.textMuted, fontFamily: 'Inter-Medium', fontSize: 13 },
  detailInfoValue: { flex: 1, color: '#142F4B', fontFamily: 'Inter-Medium', fontSize: 14, lineHeight: 19, textAlign: 'right' },
  detailInfoValueStrong: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 14 },
  deliveryEditButton: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, borderRadius: 11, backgroundColor: '#F3F6FA' },
  deliveryEditButtonActive: { borderColor: Colors.orange, backgroundColor: Colors.orangeDim },
  deliveryEditButtonText: { fontFamily: 'Inter-Medium', fontSize: 12, color: '#244469' },
  deliveryEditButtonTextActive: { color: Colors.orange },
  deliveryEditRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#22C55E55', paddingVertical: 6 },
  deliveryInput: { flex: 1, minHeight: 38, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 11, paddingHorizontal: 10, color: Colors.textPrimary, backgroundColor: Theme.colors.surface.subtle, fontFamily: 'Inter-SemiBold', fontSize: 13, textAlign: 'right' },




  deliveryInputStrong: { fontFamily: 'Inter-Bold', fontSize: 13 },
  deliveryEditHelper: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17, borderRadius: 10, padding: 9, backgroundColor: Colors.orangeDim, marginTop: 8 },
  customerEditLocked: { color: Theme.colors.state.error, fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17, borderRadius: 10, padding: 9, backgroundColor: Theme.colors.state.errorSoft, marginTop: 9 },
  contactActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  contactCall: { flex: 1, flexDirection: 'row', backgroundColor: '#ECF4FF', minHeight: 43, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 7 },
  contactCallText: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: '#125AC1' },
  contactWhatsApp: { flex: 1, flexDirection: 'row', backgroundColor: '#E6F8F1', minHeight: 43, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 7 },
  contactWhatsAppText: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: '#08784C' },

  productsSectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, paddingHorizontal: 3, gap: 6 },

  addOrderItemButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#075ED5', borderRadius: 11, minHeight: 40, paddingHorizontal: 12, gap: 5 }, addOrderItemButtonText: { color: Theme.colors.text.onBrand, fontFamily: 'Inter-Bold', fontSize: 12 },
  items: { overflow: 'hidden', borderRadius: 18, backgroundColor: Theme.colors.surface.base }, item: { padding: 14, borderRadius: 18, borderWidth: 1, borderColor: '#E0E8F3', backgroundColor: '#FFF', gap: 12 }, itemImage: { width: 56, height: 56, borderRadius: 11, backgroundColor: '#F6F9FC' }, itemQty: { width: 53, height: 53, borderRadius: 13, backgroundColor: '#F0F6FF', alignItems: 'center', justifyContent: 'center' }, itemCopy: { flex: 1, minWidth: 0, gap: 4 }, itemNameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }, itemName: { flexShrink: 1, color: '#102E4D', fontFamily: 'Inter-SemiBold', fontSize: 14, lineHeight: 20 }, newItemBadge: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 3, backgroundColor: '#2563EB22' }, newItemBadgeText: { color: Theme.colors.state.info, fontFamily: 'Inter-Bold', fontSize: 10.5, letterSpacing: 0.7 }, itemSku: { color: Colors.textMuted, fontFamily: 'Inter-Regular', fontSize: 12, marginTop: 3 }, itemTotal: { color: '#142F51', fontFamily: 'Inter-SemiBold', fontSize: 15 }, itemOpen: { width: 36, height: 40, borderRadius: 12, backgroundColor: '#F0F6FF', alignItems: 'center', justifyContent: 'center' },
  itemUnitPrices: { minHeight: 15, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginTop: 3 }, itemOldPrice: { color: Colors.textMuted, fontFamily: 'Inter-SemiBold', fontSize: 11, textDecorationLine: 'line-through', textDecorationColor: Colors.orange }, itemDiscountPrice: { color: Theme.colors.state.success, fontFamily: 'Inter-Bold', fontSize: 11 }, itemTotals: { alignItems: 'flex-end', gap: 2 }, itemOldTotal: { color: Colors.textMuted, fontFamily: 'Inter-SemiBold', fontSize: 11, textDecorationLine: 'line-through', textDecorationColor: Colors.orange }, itemDiscountTotal: { color: Theme.colors.state.success, fontFamily: 'Inter-Bold', fontSize: 13 },

  itemEditRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  itemChangeButton: { minHeight: 40, flexGrow: 1, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 8, backgroundColor: '#EFF5FE', borderRadius: 11 },
  itemChangeText: { color: Theme.colors.state.info, fontFamily: 'Inter-Bold', fontSize: 12.5 },
  removeNewItemButton: { backgroundColor: '#FFF2F4' }, removeNewItemText: { color: Theme.colors.state.error },
  itemPriceField: { minHeight: 39, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 12, paddingHorizontal: 9, backgroundColor: Theme.colors.surface.brandSoft },
  itemPriceLabel: { color: '#B8A18D', fontFamily: 'Inter-Bold', fontSize: 10.5, letterSpacing: 0.4 },
  itemPriceInput: { width: 74, paddingVertical: 0, color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 13, textAlign: 'right' },
  fieldLocked: { opacity: 0.48 },
  itemPriceCurrency: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 11 },
  shippingCostEditor: { minHeight: 72, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 18, padding: 12, backgroundColor: Theme.colors.surface.brandSoft, marginTop: 9 },
  returnShippingChoice: { borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 22, padding: 13, backgroundColor: Theme.colors.surface.base, marginTop: 10, gap: 10, shadowColor: Theme.colors.shadow.color, shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  returnShippingChoiceHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  returnShippingChoiceIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: Theme.colors.state.infoSoft },
  returnShippingChoiceTitle: { color: Theme.colors.state.info, fontFamily: 'Inter-Bold', fontSize: 12, letterSpacing: 0.75 },
  returnShippingChoiceSubtitle: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 11, marginTop: 3 },
  returnShippingChoiceRow: { gap: 8 },
  returnShippingChoiceButton: { width: '100%', minHeight: 64, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 17, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: Theme.colors.surface.subtle },
  returnShippingChoiceButtonActive: { borderColor: Theme.colors.border.focus, backgroundColor: Theme.colors.surface.brandSoft },
  returnShippingPayerIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Theme.colors.surface.muted },
  radioActive: { borderColor: Theme.colors.border.focus, backgroundColor: Theme.colors.brand.primaryAction },
  returnShippingChoiceText: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 10 },
  returnShippingChoiceCaption: { color: Colors.textMuted, fontFamily: 'Inter-Regular', fontSize: 11, lineHeight: 16, marginTop: 2 },
  returnShippingAmountRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 17, padding: 10, backgroundColor: Theme.colors.surface.subtle },
  returnShippingAmountLabel: { color: Theme.colors.state.info, fontFamily: 'Inter-Bold', fontSize: 10.5, letterSpacing: 0.7 },
  returnShippingAmountTitle: { color: Colors.textSecondary, fontFamily: 'Inter-SemiBold', fontSize: 12.5, marginTop: 3 },
  returnShippingChoiceHelp: { color: Colors.textSecondary, fontFamily: 'Inter-Regular', fontSize: 12.5, lineHeight: 17, borderRadius: 13, padding: 10, backgroundColor: Theme.colors.surface.muted },
  shippingCostCopy: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9 },
  shippingCostLabel: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 12, letterSpacing: 0.6 },
  shippingCostHelp: { color: Colors.textMuted, fontFamily: 'Inter-Regular', fontSize: 11.5, marginTop: 3 },
  shippingCostField: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 12, paddingHorizontal: 10, backgroundColor: Theme.colors.surface.subtle },
  shippingCostInput: { width: 72, paddingVertical: 0, color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 13, textAlign: 'right' },
  shippingCostCurrency: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 11 },
  itemCorrectionHint: { color: Theme.colors.state.info, fontFamily: 'Inter-Regular', fontSize: 11.5, lineHeight: 16, borderRadius: 13, padding: 10, backgroundColor: Theme.colors.surface.brandSoft, marginTop: 8 },
  productPickerBackdrop: { flex: 1, justifyContent: 'center', padding: 16, backgroundColor: Theme.colors.overlay.scrim },
  productPickerPanel: { width: '100%', maxWidth: 620, maxHeight: '86%', alignSelf: 'center', overflow: 'hidden', borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 28, padding: 16, backgroundColor: Theme.colors.surface.base },
  productPickerHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  productPickerKicker: { color: Theme.colors.state.info, fontFamily: 'Inter-Bold', fontSize: 10, letterSpacing: 0.9 },
  productPickerTitle: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 21, marginTop: 4 },
  productPickerClose: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: Theme.colors.surface.muted },
  productPickerSearch: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 15, paddingHorizontal: 12, backgroundColor: Theme.colors.background.canvas, marginTop: 14 },
  productPickerSearchInput: { flex: 1, color: Colors.textPrimary, fontFamily: 'Inter-SemiBold', fontSize: 13 },
  productPickerResults: { gap: 8, paddingTop: 12, paddingBottom: 8 },
  productPickerResult: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 16, padding: 9, backgroundColor: Theme.colors.surface.muted },
  productPickerImage: { width: 52, height: 52, borderRadius: 13, backgroundColor: Theme.colors.background.canvas },
  productPickerImageFallback: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: Theme.colors.surface.brandSoft },
  productPickerCopy: { flex: 1, minWidth: 0 },
  productPickerName: { color: Colors.textPrimary, fontFamily: 'Inter-SemiBold', fontSize: 14 },
  productPickerMeta: { color: Colors.textMuted, fontFamily: 'Inter-Regular', fontSize: 12, marginTop: 4 },
  productPickerPrice: { alignItems: 'flex-end' },
  productPickerPriceLabel: { color: '#8DA9C7', fontFamily: 'Inter-Bold', fontSize: 10.5, letterSpacing: 0.5 },
  productPickerPriceValue: { color: Theme.colors.state.info, fontFamily: 'Inter-Bold', fontSize: 11, marginTop: 4 },
  productPickerEmpty: { alignItems: 'center', gap: 9, paddingVertical: 26 },
  productPickerEmptyText: { color: Colors.textMuted, fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17, textAlign: 'center', paddingVertical: 12 },
  replacementPrompt: { borderColor: Theme.colors.border.default, backgroundColor: Theme.colors.surface.base },
  replacementPromptLogo: { borderColor: Theme.colors.border.default, backgroundColor: Theme.colors.surface.brandSoft },
  replacementTransportPrompt: { borderColor: Theme.colors.border.default, backgroundColor: Theme.colors.surface.brandSoft },
  replacementTransportLogo: { borderColor: Theme.colors.border.default, backgroundColor: Theme.colors.surface.brandSoft },
  replacementProduct: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 11, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 17, padding: 10, backgroundColor: Theme.colors.surface.muted, marginTop: 15 },
  replacementProductImage: { width: 54, height: 54, borderRadius: 13, backgroundColor: Theme.colors.background.canvas },
  replacementProductFallback: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: Theme.colors.surface.brandSoft },
  replacementProductCopy: { flex: 1, minWidth: 0 },
  replacementProductName: { color: Colors.textPrimary, fontFamily: 'Inter-SemiBold', fontSize: 14 },
  replacementProductMeta: { color: Colors.textMuted, fontFamily: 'Inter-Regular', fontSize: 11.5, marginTop: 5 },
  replacementMoneyField: { minHeight: 66, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 17, paddingHorizontal: 13, paddingVertical: 10, backgroundColor: Theme.colors.surface.subtle, marginTop: 12 },
  replacementMoneyLabel: { flex: 1, color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 11, letterSpacing: 0.7 },
  replacementMoneyInputWrap: { minHeight: 43, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, paddingHorizontal: 10, backgroundColor: Theme.colors.surface.brandSoft },
  replacementMoneyInput: { width: 94, paddingVertical: 0, color: Theme.colors.text.primary, fontFamily: 'Inter-Bold', fontSize: 16, textAlign: 'right' },
  replacementQuantityInput: { width: 64, paddingVertical: 0, color: Theme.colors.text.primary, fontFamily: 'Inter-Bold', fontSize: 16, textAlign: 'right' },
  replacementMoneyCurrency: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 10 },
  totals: { backgroundColor: '#FFF', gap: 12, borderRadius: 18, borderColor: '#E0E8F3', borderWidth: 1, padding: 16, marginVertical: 12 },
  totalRow: { minHeight: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  totalLabel: { color: Colors.textSecondary, fontFamily: 'Inter-Medium', fontSize: 13 },
  totalValue: { color: Colors.textPrimary, fontFamily: 'Inter-SemiBold', fontSize: 13, fontVariant: ['tabular-nums'] },
  discountLabel: { color: Theme.colors.state.success, fontFamily: 'Inter-SemiBold', fontSize: 13 },
  discountValue: { color: Theme.colors.state.success, fontFamily: 'Inter-Bold', fontSize: 13, fontVariant: ['tabular-nums'] },
  grandTotal: { paddingTop: 13, borderTopWidth: 1, borderColor: '#DFE8F2' },
  grandTotalLabel: { fontFamily: 'Inter-SemiBold', fontSize: 15, color: '#193754' },
  grandTotalValue: { fontFamily: 'Inter-SemiBold', fontSize: 20, color: '#075BC8' },
  invoicePanel: { padding: 15, borderRadius: 18, backgroundColor: '#F0F6FF', borderColor: '#CDDEF7', borderWidth: 1, gap: 14, marginBottom: 12 }, invoicePanelIssued: { borderColor: Theme.colors.state.success, backgroundColor: Theme.colors.surface.muted }, invoicePanelIcon: { width: 41, height: 41, borderRadius: 12, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center' }, invoicePanelCopy: { flex: 1, minWidth: 0 }, invoicePanelKicker: { fontFamily: 'Inter-Medium', fontSize: 12, color: '#375F93' }, invoicePanelTitle: { fontFamily: 'Inter-SemiBold', fontSize: 15, lineHeight: 20, color: '#143657', marginVertical: 3 }, invoicePanelText: { color: '#45647E', fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 18 }, invoicePanelButton: { minHeight: 43, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', backgroundColor: '#075ED5', gap: 8, borderRadius: 12 }, invoicePanelButtonIssued: { backgroundColor: '#14865A' }, invoicePanelButtonText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: '#FFF' },
  invoicePromptBackdrop: { flex: 1, justifyContent: 'center', padding: 18, backgroundColor: Theme.colors.overlay.scrim }, invoicePrompt: { width: '100%', maxWidth: 510, maxHeight: '94%', alignSelf: 'center', overflow: 'hidden', borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 31, padding: 20, backgroundColor: Theme.colors.surface.brandSoft, shadowColor: Theme.colors.shadow.color, shadowOpacity: 0.5, shadowRadius: 28, shadowOffset: { width: 0, height: 18 }, elevation: 14 }, invoicePromptScroll: { paddingBottom: 2 }, invoicePromptGlow: { position: 'absolute', width: 190, height: 190, borderRadius: 999, right: -80, top: -95, backgroundColor: Theme.colors.surface.brandSoft }, invoicePromptHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, invoicePromptLogo: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 18, backgroundColor: Theme.colors.surface.brandSoft }, invoicePromptClose: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: Theme.colors.surface.muted }, invoicePromptEyebrow: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 10.5, letterSpacing: 1, marginTop: 18 }, invoicePromptTitle: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 25, letterSpacing: -0.5, marginTop: 6 }, invoicePromptSubtitle: { color: Colors.textSecondary, fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, marginTop: 8 }, invoicePromptSummary: { minHeight: 72, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 19, padding: 14, backgroundColor: Theme.colors.surface.base, marginTop: 16 }, invoicePromptSummaryRight: { alignItems: 'flex-end' }, invoicePromptSummaryLabel: { color: Colors.textMuted, fontFamily: 'Inter-Bold', fontSize: 12, letterSpacing: 0.8 }, invoicePromptSummaryValue: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 12, marginTop: 4 }, invoicePromptSummaryTotal: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 15, marginTop: 4 }, invoiceEmailSwitch: { minHeight: 88, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 22, paddingHorizontal: 13, paddingVertical: 12, backgroundColor: Theme.colors.surface.base, marginTop: 11, shadowColor: Theme.colors.shadow.color, shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 2 }, invoiceEmailSwitchActive: { borderColor: Theme.colors.border.focus, backgroundColor: Theme.colors.surface.brandSoft }, invoiceEmailSwitchDisabled: { opacity: 0.48 }, invoiceEmailIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 16, backgroundColor: Theme.colors.surface.brandSoft }, invoiceEmailIconActive: { borderColor: Theme.colors.brand.secondary, backgroundColor: Theme.colors.brand.primaryAction }, invoiceEmailCopy: { flex: 1, minWidth: 0 }, invoiceEmailTitleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }, invoiceEmailTitle: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 12.5 }, invoiceEmailBadge: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 3, backgroundColor: Theme.colors.surface.muted }, invoiceEmailBadgeActive: { backgroundColor: Theme.colors.surface.brandSoft }, invoiceEmailBadgeText: { color: Colors.textMuted, fontFamily: 'Inter-Bold', fontSize: 10, letterSpacing: 0.55 }, invoiceEmailBadgeTextActive: { color: '#A54E16' }, invoiceEmailText: { color: Theme.colors.text.secondary, fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17, marginTop: 5 }, invoiceEmailControl: { alignItems: 'center', gap: 4 }, invoiceEmailState: { color: Theme.colors.text.muted, fontFamily: 'Inter-Bold', fontSize: 10.5, letterSpacing: 0.6 }, invoiceEmailStateActive: { color: Theme.colors.brand.primaryText }, invoicePromptNotice: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, padding: 11, backgroundColor: Theme.colors.state.successSoft, marginTop: 10 }, invoicePromptNoticeText: { flex: 1, color: Theme.colors.state.success, fontFamily: 'Inter-SemiBold', fontSize: 12.5, lineHeight: 17 }, invoicePromptActions: { flexDirection: 'row', gap: 9, marginTop: 15 }, invoicePromptCancel: { flex: 0.8, minHeight: 50, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 17, backgroundColor: Theme.colors.surface.muted }, invoicePromptCancelText: { color: Colors.textSecondary, fontFamily: 'Inter-Bold', fontSize: 12 }, invoicePromptConfirm: { flex: 1.3, minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 17, backgroundColor: Colors.orange, shadowColor: Colors.orange, shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4 }, invoicePromptConfirmText: { color: Theme.colors.text.onBrand, fontFamily: 'Inter-Bold', fontSize: 12 },
  radio: { width: 21, height: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 99 },
  notifyCard: { minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 20, padding: 12, backgroundColor: Theme.colors.surface.base, marginTop: 10 }, notifyCardActive: { borderColor: Colors.orange, backgroundColor: Theme.colors.surface.brandSoft }, notifyCardDisabled: { borderColor: '#DDE6F0', backgroundColor: '#F8FAFE' }, notifyIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: Colors.orangeDim }, notifyCopy: { flex: 1, minWidth: 0 }, notifyTitle: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 14 }, notifyText: { color: Colors.textMuted, fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17, marginTop: 4 }, checkbox: { width: 25, height: 25, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 8, backgroundColor: Theme.colors.surface.base }, checkboxActive: { borderColor: Colors.orange, backgroundColor: Colors.orange },
  currentStatusButton: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 18, padding: 11, backgroundColor: Theme.colors.surface.brandSoft, marginTop: 8 }, currentStatusButtonDisabled: { opacity: 0.48 }, currentStatusIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: Theme.colors.surface.brandSoft }, currentStatusCopy: { flex: 1, minWidth: 0 }, currentStatusTitle: { color: Theme.colors.text.primary, fontFamily: 'Inter-Bold', fontSize: 13 }, currentStatusText: { color: '#8DA9C7', fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17, marginTop: 3 }, currentStatusAction: { color: Theme.colors.state.info, fontFamily: 'Inter-SemiBold', fontSize: 12, letterSpacing: 0.6 },
  cancellationReasonCard: { borderWidth: 1, borderColor: Theme.colors.state.error, borderRadius: 21, padding: 13, backgroundColor: Theme.colors.surface.muted, marginTop: 10 }, cancellationReasonHead: { flexDirection: 'row', alignItems: 'center', gap: 9 }, cancellationReasonKicker: { color: Theme.colors.state.error, fontFamily: 'Inter-Bold', fontSize: 11, letterSpacing: 0.8 }, cancellationReasonTitle: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 13, marginTop: 2 }, cancellationReasonInput: { minHeight: 94, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 15, padding: 12, color: Colors.textPrimary, backgroundColor: Theme.colors.surface.base, fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, textAlignVertical: 'top', marginTop: 11 }, cancellationReasonInputLocked: { opacity: 0.72 }, cancellationReasonHelp: { color: '#AA8991', fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17, marginTop: 8 },
  returnRequestCard: { borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 25, padding: 12, backgroundColor: Theme.colors.surface.subtle, marginTop: 10, shadowColor: Theme.colors.shadow.color, shadowOpacity: 0.13, shadowRadius: 16, shadowOffset: { width: 0, height: 7 }, elevation: 3 },
  returnRequestHero: { minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 20, padding: 11, backgroundColor: Theme.colors.surface.base },
  returnRequestHeroIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: Theme.colors.state.errorSoft },
  returnRequestHeroCopy: { flex: 1, minWidth: 0 },
  returnRequestKicker: { color: Theme.colors.data.returns, fontFamily: 'Inter-Bold', fontSize: 11.5, letterSpacing: 0.75 },
  returnRequestTitle: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 13, marginTop: 3 },
  returnRequestSubtitle: { color: Colors.textMuted, fontFamily: 'Inter-Regular', fontSize: 12.5, lineHeight: 17, marginTop: 3 },
  returnRequestBadge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: Theme.colors.state.errorSoft },
  returnRequestBadgeText: { color: Theme.colors.data.returns, fontFamily: 'Inter-Bold', fontSize: 10, letterSpacing: 0.55 },
  returnFieldGroup: { marginTop: 10 },
  returnFieldLabel: { color: Colors.textSecondary, fontFamily: 'Inter-Bold', fontSize: 11, letterSpacing: 0.65, marginLeft: 3 },
  returnFieldInput: { marginTop: 6 },
  returnRequestInput: { minHeight: 50, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 15, paddingHorizontal: 12, color: Colors.textPrimary, backgroundColor: Theme.colors.surface.base, fontFamily: 'Inter-Regular', fontSize: 13, marginTop: 9 },
  returnGuidance: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 16, padding: 10, backgroundColor: Theme.colors.state.infoSoft, marginTop: 10 },
  returnGuidanceIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: Theme.colors.surface.base },
  returnGuidanceText: { flex: 1, color: Colors.textSecondary, fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17.5 },
  returnProductsLabel: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 11, letterSpacing: 0.75, marginTop: 14, marginLeft: 3 },
  returnAmounts: { flexDirection: 'row', gap: 8, marginTop: 10 },
  returnAmountCard: { flex: 1, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 16, padding: 10, backgroundColor: Theme.colors.surface.base },
  returnAmountRight: { flex: 1, alignItems: 'flex-end', borderWidth: 1, borderColor: Theme.colors.state.successSoft, borderRadius: 16, padding: 10, backgroundColor: Theme.colors.state.successSoft },
  returnAmountLabel: { color: Colors.textMuted, fontFamily: 'Inter-SemiBold', fontSize: 12, letterSpacing: 0.65 },
  returnAmountCost: { color: Theme.colors.state.error, fontFamily: 'Inter-Bold', fontSize: 12, marginTop: 4 },
  returnAmountValue: { color: Theme.colors.state.success, fontFamily: 'Inter-Bold', fontSize: 13, marginTop: 4 },
  returnRequestHelp: { color: Colors.textSecondary, fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17, marginTop: 9 },
  returnDecisionCard: { marginTop: 8, padding: 11, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 19, backgroundColor: Theme.colors.surface.base, shadowColor: Theme.colors.shadow.color, shadowOpacity: 0.08, shadowRadius: 9, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  returnDecisionCardPartial: { borderColor: '#E9B45F', backgroundColor: Theme.colors.surface.base },
  returnDecisionHead: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  returnDecisionProductIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: Theme.colors.state.infoSoft },
  returnDecisionName: { color: Colors.textPrimary, fontFamily: 'Inter-SemiBold', fontSize: 14 },
  returnDecisionMeta: { color: Colors.textMuted, fontFamily: 'Inter-Regular', fontSize: 12, marginTop: 3 },
  returnDecisionActions: { flexDirection: 'row', gap: 7, marginTop: 10 },
  returnDecisionButton: { flex: 1, minHeight: 42, paddingHorizontal: 8, borderRadius: 13, borderWidth: 1, borderColor: Theme.colors.border.default, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: Theme.colors.surface.subtle },
  returnDecisionAccept: { backgroundColor: Theme.colors.state.successSoft, borderColor: Theme.colors.state.success },
  returnDecisionRefuse: { backgroundColor: Theme.colors.state.errorSoft, borderColor: Theme.colors.state.error },
  returnDecisionButtonText: { color: Colors.textSecondary, fontFamily: 'Inter-Bold', fontSize: 12 },
  returnDecisionAcceptText: { color: Theme.colors.state.success },
  returnDecisionRefuseText: { color: Theme.colors.state.error },
  returnQuantityRow: { gap: 9, marginTop: 10 },
  returnQuantitySummary: { flexDirection: 'row', gap: 6 },
  returnQuantityAcceptedChip: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 6, backgroundColor: Theme.colors.state.successSoft },
  returnQuantityRefusedChip: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 6, backgroundColor: Theme.colors.state.errorSoft },
  returnQuantityAccepted: { color: Theme.colors.state.success, fontFamily: 'Inter-Bold', fontSize: 12 },
  returnQuantityRefused: { color: Theme.colors.state.error, fontFamily: 'Inter-Bold', fontSize: 12 },
  returnQuantityStepper: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 16, padding: 5, backgroundColor: Theme.colors.surface.muted },
  returnQtyButton: { width: 40, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: Theme.colors.surface.brandSoft },
  returnQtyButtonText: { color: Theme.colors.state.info, fontFamily: 'Inter-Bold', fontSize: 16 },
  returnQtyValue: { minWidth: 40, textAlign: 'center', color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 13 },
  notes: { backgroundColor: '#F7F9FC', borderRadius: 12, minHeight: 98, padding: 13, textAlignVertical: 'top', fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 21, borderColor: '#DBE5F0', borderWidth: 1, color: '#183451' },
});
