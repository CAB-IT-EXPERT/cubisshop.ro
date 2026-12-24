import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PrivacyInbox from './PrivacyInbox';
import { orderStatus } from '@/constants/orderStatus';
import useAndroidSearchBack from '@/hooks/useAndroidSearchBack';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Ban,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LogIn,
  Mail,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  UsersRound,
  WalletCards,
  X,
} from 'lucide-react-native';
import ShopPagination from './ShopPagination';
import { useAuth } from '@/contexts/AuthContext';
import { shopApi, ShopCustomerDetail, ShopCustomerSummary, ShopOrder } from '@/services/shopApi';

const money = (value: number) => `${new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value || 0)} lei`;
const fullDate = new Intl.DateTimeFormat('ro-RO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const shortDate = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' });
function dateTime(value?: string | null, short = false) {
  if (!value) return '—';
  const date = new Date(value.replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? '—' : (short ? shortDate : fullDate).format(date);
}

const ORDER_PAGE_SIZE = 5;
const filters = { all: 'Toți', active: 'Activi', inactive: 'Dezactivați' };
type Filter = keyof typeof filters;
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function initials(name: string) {
  return String(name || 'Client').trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'C';
}

export default function ShopCustomersManager({ onScrollToList, onOpenOrder }: { onScrollToList?: (y: number) => void; onOpenOrder?: (orderId: string) => void }) {
  const { token, user } = useAuth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 720;
  const [items, setItems] = useState<ShopCustomerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const toolbarY = useRef(0);
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const search = useCallback((value: string) => { setQuery(value); setPage(1); }, []);
  useAndroidSearchBack(query, useCallback(() => search(''), [search]));
  const [detailPage, setDetailPage] = useState(1);
  const [selected, setSelected] = useState<ShopCustomerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [statusSaving, setStatusSaving] = useState<string | null>(null);
  const [statusDialog, setStatusDialog] = useState<(ShopCustomerSummary | ShopCustomerDetail) | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const response = await shopApi.listCustomers(token);
      setItems(Array.isArray(response) ? response : []);
    } catch (error) {
      Alert.alert('Clienții nu s-au putut încărca', error instanceof Error ? error.message : 'Încearcă din nou.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const needle = normalize(query);
    const digits = needle.replace(/[+().\s-]/g, '');
    return items.filter(item => {
      if (filter !== 'all' && item.is_active !== (filter === 'active')) return false;
      return !needle || normalize(item.full_name || '').includes(needle) || normalize(item.email).includes(needle)
        || (!!digits && !!item.phone?.replace(/\D/g, '').includes(digits));
    });
  }, [items, query, filter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const detailOrders = selected?.orders || [];
  const detailTotalPages = Math.max(1, Math.ceil(detailOrders.length / ORDER_PAGE_SIZE));
  const visibleDetailOrders = detailOrders.slice((detailPage - 1) * ORDER_PAGE_SIZE, detailPage * ORDER_PAGE_SIZE);

  useEffect(() => { setPage((current) => Math.min(current, totalPages)); }, [totalPages]);
  useEffect(() => { setDetailPage((current) => Math.min(current, detailTotalPages)); }, [detailTotalPages]);

  const totals = useMemo(() => ({
    active: items.filter((item) => item.is_active).length,
    orders: items.reduce((sum, item) => sum + Number(item.orders_count || 0), 0),
    value: items.reduce((sum, item) => sum + Number(item.orders_total || 0), 0),
  }), [items]);

  const openCustomer = async (id: string) => {
    if (!token) return;
    setDetailLoading(true);
    try { setDetailPage(1); setSelected(await shopApi.getCustomer(token, id)); }
    catch (error) { Alert.alert('Fișa nu s-a putut deschide', error instanceof Error ? error.message : 'Încearcă din nou.'); }
    finally { setDetailLoading(false); }
  };

  const saveStatus = async (customer: ShopCustomerSummary | ShopCustomerDetail, next: boolean) => {
    if (!token || statusSaving) return;
    setStatusSaving(customer.id);
    try {
      await shopApi.updateCustomerStatus(token, customer.id, next);
      setItems((current) => current.map((item) => item.id === customer.id ? { ...item, is_active: next } : item));
      setSelected((current) => current?.id === customer.id ? { ...current, is_active: next } : current);
      setStatusDialog(null);
    } catch (error) {
      Alert.alert('Starea nu s-a putut modifica', error instanceof Error ? error.message : 'Încearcă din nou.');
    } finally { setStatusSaving(null); }
  };

  const changeStatus = (customer: ShopCustomerSummary | ShopCustomerDetail, next: boolean) => {
    if (next) return void saveStatus(customer, true);
    setStatusDialog(customer);
  };

  const counts = { all: items.length, active: totals.active, inactive: items.length - totals.active };
  const hasFilters = !!query || filter !== 'all';
  const showToolbar = () => onScrollToList?.(Math.max(0, toolbarY.current - 8));
  const closeSheet = () => {
    if (detailLoading || statusSaving) return;
    if (statusDialog) setStatusDialog(null);
    else setSelected(null);
  };

  if (loading) return <View style={styles.loading}>
    <ActivityIndicator color={blue} /><Text style={styles.name}>Se încarcă clienții…</Text>
  </View>;

  return <View style={styles.page}>
    <View style={styles.summary}>
      <Metric Icon={UsersRound} label="Clienți" value={String(items.length)} color={blue} />
      <Metric Icon={ShoppingBag} label="Comenzi" value={String(totals.orders)} color="#6558bf" />
      <Metric Icon={WalletCards} label="Valoare" value={money(totals.value)} color="#087e65" wide />
    </View>
    {token && user?.role === 'admin' && <PrivacyInbox key={token} token={token} onChanged={load} />}
    <View style={styles.toolbar} onLayout={e => { toolbarY.current = e.nativeEvent.layout.y; }}>
      <View style={styles.searchRow}>
        <View style={[styles.search, searchFocused && styles.searchFocused]}>
          <Search size={17} color={blue} />
          <TextInput value={query} onChangeText={search} onFocus={() => { setSearchFocused(true); showToolbar(); }}
            onBlur={() => setSearchFocused(false)}
            placeholder="Nume, e-mail sau telefon" accessibilityLabel="Caută un client" autoCorrect={false}
            autoCapitalize="none" returnKeyType="search" placeholderTextColor={muted} style={styles.input} />
          {!!query && <TouchableOpacity style={styles.clear} accessibilityRole="button"
            accessibilityLabel="Șterge căutarea" onPress={() => search('')}><X size={17} color={muted} /></TouchableOpacity>}
        </View>
        <TouchableOpacity style={styles.refresh} accessibilityRole="button" onPress={() => void load()}
          accessibilityLabel="Actualizează clienții"><RefreshCw size={18} color={blue} /></TouchableOpacity>
      </View>
      <View style={styles.filters}>
        {(Object.keys(filters) as Filter[]).map(key => <TouchableOpacity key={key} accessibilityRole="button"
          accessibilityState={{ selected: filter === key }} accessibilityLabel={`${filters[key]}, ${counts[key]}`}
          style={[styles.filter, filter === key && styles.chosen]}
          onPress={() => { setFilter(key); setPage(1); }}>
          <Text style={[styles.filterLabel, filter === key && styles.blue]}>{filters[key]}</Text>
          <Text style={[styles.count, filter === key && styles.blue]}>{counts[key]}</Text>
        </TouchableOpacity>)}
      </View>
    </View>

    <View style={styles.listHead}>
      <Text accessibilityLiveRegion="polite" style={styles.listTitle}>{filtered.length} {filtered.length === 1 ? 'client' : 'clienți'}</Text>
      {!!filtered.length && <Text style={styles.note}>Pagina {safePage} din {totalPages}</Text>}
    </View>
    <View style={[styles.list, !compact && styles.listWide]}>
      {visibleItems.map(item => {
        const name = item.full_name || 'Client fără nume';
        return <View key={item.id} style={[styles.card, !compact && styles.cardWide]}>
          <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={`Deschide fișa pentru ${name}, ${item.is_active ? 'cont activ' : 'cont dezactivat'}, ${item.orders_count} comenzi, ${money(item.orders_total)}`}
            style={styles.customer} onPress={() => void openCustomer(item.id)}>
            <View style={styles.identity}>
              <View style={styles.avatar}><Text style={styles.initials}>{initials(item.full_name || item.email)}</Text></View>
              <View style={styles.copy}>
                <Text numberOfLines={2} style={styles.name}>{name}</Text>
                <Text numberOfLines={1} style={styles.note}>{item.email}</Text>
                {!!item.phone && <Text style={styles.note}>{item.phone}</Text>}
              </View>
              <View style={[styles.status, !item.is_active && styles.statusOff]}>
                <View style={[styles.dot, !item.is_active && styles.dotOff]} />
                <Text style={[styles.statusText, !item.is_active && styles.statusTextOff]}>{item.is_active ? 'Activ' : 'Dezactivat'}</Text>
              </View>
            </View>
            <View style={styles.cardFooter}>
              <View style={styles.copy}>
                <Text style={styles.ordersCount}>{item.orders_count} {item.orders_count === 1 ? 'comandă' : 'comenzi'}</Text>
                {!!item.last_order_at && <Text style={styles.note}>Ultima · {dateTime(item.last_order_at, true)}</Text>}
              </View>
              <Text style={styles.amount}>{money(item.orders_total)}</Text>
              <View style={styles.open}><ChevronRight size={18} color={blue} /></View>
            </View>
          </TouchableOpacity>
          {!compact && <View style={styles.inlineAccess}>
            <Text style={styles.note}>{item.is_active ? 'Acces permis' : 'Acces blocat'}</Text>
            <Switch value={item.is_active} disabled={!!statusSaving} accessibilityLabel={`Acces pentru ${name}`}
              onValueChange={value => changeStatus(item, value)} trackColor={{ false: '#dbdfe6', true: blue }} thumbColor="#fff" />
          </View>}
        </View>;
      })}
      {!filtered.length && <View style={styles.empty}>
        <Search size={26} color={blue} />
        <Text style={styles.name}>{hasFilters ? 'Niciun client găsit' : 'Nu există încă niciun client'}</Text>
        <Text style={styles.emptyHint}>{hasFilters ? 'Încearcă alt nume, e-mail sau număr de telefon.' : 'Conturile create în magazin vor apărea aici.'}</Text>
        {hasFilters && <TouchableOpacity style={styles.reset} accessibilityRole="button" onPress={() => { search(''); setFilter('all'); }}>
          <Text style={styles.action}>Resetează filtrele</Text>
        </TouchableOpacity>}
      </View>}
    </View>
    <ShopPagination numbered page={safePage} pageSize={pageSize} total={filtered.length}
      onPageChange={next => { setPage(next); showToolbar(); }} onPageSizeChange={setPageSize} />

    <Modal visible={!!selected || detailLoading || !!statusDialog} transparent animationType="fade" onRequestClose={closeSheet}>
      <View style={[styles.backdrop, compact && styles.bottom, { paddingTop: insets.top + 10 }]}>
        {statusDialog ? <View style={[styles.confirm, compact && styles.confirmSheet, { paddingBottom: Math.max(20, insets.bottom + 12) }]}>
          <ScrollView contentContainerStyle={styles.confirmContent}>
            <View style={styles.warning}><Ban size={24} color={red} /></View>
            <Text style={styles.title}>Dezactivezi contul?</Text>
            <Text style={styles.confirmText}><Text style={styles.name}>{statusDialog.full_name || statusDialog.email}</Text> va fi deconectat imediat. Istoricul comenzilor și datele comerciale se păstrează.</Text>
            <View style={styles.notice}>
              <ShieldCheck size={18} color={blue} />
              <Text style={[styles.note, styles.flex]}>Poți reactiva contul oricând din fișa clientului.</Text>
            </View>
            <View style={styles.confirmActions}>
              <TouchableOpacity accessibilityRole="button" disabled={!!statusSaving} style={styles.cancel} onPress={closeSheet}>
                <Text style={styles.cancelText}>Păstrează activ</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" disabled={!!statusSaving} style={styles.danger}
                onPress={() => void saveStatus(statusDialog, false)}>
                {statusSaving ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.dangerText}>Dezactivează</Text>}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View> : <View style={[styles.sheet, compact && styles.bottomSheet]}>
          {detailLoading ? <View style={styles.loading}><ActivityIndicator color={blue} /><Text style={styles.name}>Se deschide fișa clientului…</Text></View> : selected && <>
            <View style={styles.head}>
              <View style={[styles.avatar, styles.avatarBlue]}><Text style={styles.white}>{initials(selected.full_name || selected.email)}</Text></View>
              <View style={styles.copy}>
                <Text style={styles.action}>Fișă client</Text>
                <Text numberOfLines={2} style={styles.title}>{selected.full_name || 'Client fără nume'}</Text>
              </View>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Închide fișa" style={styles.close} onPress={closeSheet}>
                <X size={19} color={ink} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.sheetContent, { paddingBottom: Math.max(20, insets.bottom + 12) }]}>
              <View style={styles.access}>
                {selected.is_active ? <ShieldCheck size={21} color={green} /> : <Ban size={21} color={red} />}
                <View style={styles.copy}>
                  <Text style={styles.name}>{selected.is_active ? 'Cont activ' : 'Cont dezactivat'}</Text>
                  <Text style={styles.note}>{selected.is_active ? 'Autentificare permisă' : 'Autentificare blocată'}</Text>
                </View>
                <Switch value={selected.is_active} disabled={!!statusSaving} accessibilityLabel="Acces la cont"
                  onValueChange={value => changeStatus(selected, value)} trackColor={{ false: '#dbdfe6', true: green }} thumbColor="#fff" />
              </View>
              {!selected.is_active && <View style={styles.notice}>
                <View style={styles.copy}>
                  <Text style={styles.ordersCount}>Mesaj afișat clientului</Text>
                  <Text style={styles.note}>Acest cont a fost dezactivat. Contactează Cubis Shop pentru mai multe detalii.</Text>
                </View>
              </View>}
              <View style={styles.contact}>
                <InfoCard Icon={Mail} label="E-mail" value={selected.email} />
                <InfoCard Icon={Phone} label="Telefon" value={selected.phone || 'Necompletat'} />
                <InfoCard Icon={CalendarDays} label="Client din" value={dateTime(selected.created_at)} />
                <InfoCard Icon={LogIn} label="Ultima autentificare" value={dateTime(selected.last_login_at)} />
              </View>
              <View style={styles.detailSummary}>
                <View style={styles.copy}>
                  <Text style={styles.note}>Valoare totală</Text>
                  <Text style={[styles.name, styles.blue]}>{money(selected.orders_total)}</Text>
                </View>
                <View style={styles.copy}>
                  <Text style={styles.note}>Ultima comandă</Text>
                  <Text style={styles.name}>{dateTime(selected.last_order_at, true)}</Text>
                </View>
              </View>
              <View style={styles.listHead}>
                <Text style={[styles.listTitle, styles.flex]}>Comenzi ({selected.orders_count})</Text>
                {detailTotalPages > 1 && <View style={styles.detailPager}>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Pagina anterioară a comenzilor" disabled={detailPage === 1}
                    style={styles.open} onPress={() => setDetailPage(current => current - 1)}>
                    <ChevronLeft size={17} color={detailPage === 1 ? '#a7b9cc' : blue} />
                  </TouchableOpacity>
                  <Text style={styles.note}>{detailPage} din {detailTotalPages}</Text>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Pagina următoare a comenzilor" disabled={detailPage === detailTotalPages}
                    style={styles.open} onPress={() => setDetailPage(current => current + 1)}>
                    <ChevronRight size={17} color={detailPage === detailTotalPages ? '#a7b9cc' : blue} />
                  </TouchableOpacity>
                </View>}
              </View>
              {visibleDetailOrders.map(order => <OrderCard key={order.id} order={order} onPress={() => { setSelected(null); onOpenOrder?.(order.id); }} />)}
              {!detailOrders.length && <View style={styles.empty}><ShoppingBag size={22} color={blue} /><Text style={styles.name}>Nicio comandă încă</Text></View>}
            </ScrollView>
          </>}
        </View>}
      </View>
    </Modal>
  </View>;
}

function Metric({ Icon, label, value, color, wide }: { Icon: typeof UsersRound; label: string; value: string; color: string; wide?: boolean }) {
  return <View style={[styles.metric, wide && styles.metricWide]}>
    <View style={styles.metricLabel}><Icon size={15} color={color} /><Text style={styles.note}>{label}</Text></View>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} style={styles.metricValue}>{value}</Text>
  </View>;
}

function InfoCard({ Icon, label, value }: { Icon: typeof Mail; label: string; value: string }) {
  return <View style={styles.identity}>
    <View style={styles.open}><Icon size={17} color={blue} /></View>
    <View style={styles.copy}><Text style={styles.note}>{label}</Text><Text selectable style={styles.name}>{value}</Text></View>
  </View>;
}

function OrderCard({ order, onPress }: { order: ShopOrder; onPress: () => void }) {
  return <TouchableOpacity style={styles.orderCard} activeOpacity={0.74} accessibilityRole="button" accessibilityLabel={`Deschide comanda ${order.order_number}`} onPress={onPress}>
    <View style={styles.identity}>
      <View style={styles.copy}>
        <Text style={styles.ordersCount}>{order.order_number}</Text>
        <Text style={styles.note}>{dateTime(order.created_at)}</Text>
      </View>
      <View style={styles.orderAmount}>
        <Text style={styles.name}>{money(order.total)}</Text>
        <Text style={styles.note}>{orderStatus[order.status] || order.status}</Text>
      </View>
      <ChevronRight size={17} color={blue} />
    </View>
    {order.items?.slice(0, 3).map(item => <View key={item.id} style={styles.identity}>
      <View style={styles.thumb}>{item.image_url ? <Image source={{ uri: item.image_url }} style={styles.image} resizeMode="contain" /> : <ShoppingBag size={16} color={muted} />}</View>
      <View style={styles.copy}>
        <Text numberOfLines={1} style={styles.ordersCount}>{item.product_name}</Text>
        <Text style={styles.note}>{item.quantity} × {money(item.unit_price)}</Text>
      </View>
    </View>)}
    {order.items?.length > 3 && <Text style={styles.action}>+ încă {order.items.length - 3} produse</Text>}
  </TouchableOpacity>;
}

const ink = '#14324e', muted = '#58708a', blue = '#0965cf', green = '#087650', red = '#b42d46';
const surface = { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#d7e4f0' };
const row = { flexDirection: 'row', alignItems: 'center' } as const;
const center = { alignItems: 'center', justifyContent: 'center' } as const;
const text = { color: ink, fontFamily: 'Inter-SemiBold' };
const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 1050, alignSelf: 'center', padding: 12, gap: 10 },
  flex: { flex: 1, minWidth: 0 },
  loading: { ...center, minHeight: 220, gap: 12 },
  blue: { color: blue },
  white: { ...text, fontSize: 16, color: '#fff' },
  name: { ...text, fontSize: 14, lineHeight: 19 },
  title: { ...text, fontSize: 19, lineHeight: 24, letterSpacing: -0.5 },
  note: { color: muted, fontSize: 12, lineHeight: 16, fontFamily: 'Inter-Regular' },
  action: { ...text, color: blue, fontSize: 13 },
  copy: { minWidth: 0, flex: 1, gap: 3 },
  summary: { ...row, ...surface, paddingVertical: 13 },
  metric: { flex: 1, minWidth: 0, alignItems: 'center', gap: 5, paddingHorizontal: 2 },
  metricWide: { flex: 1.5 },
  metricLabel: { ...row, gap: 4, flexWrap: 'wrap', justifyContent: 'center' },
  metricValue: { ...text, fontSize: 16, letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  toolbar: { ...surface, padding: 9, gap: 8 },
  searchRow: { ...row, gap: 8 },
  search: { ...surface, ...row, backgroundColor: '#f7fafd', flex: 1, minWidth: 0, gap: 7, minHeight: 46, paddingLeft: 10, paddingRight: 4, borderRadius: 12 },
  searchFocused: { borderColor: '#2581e6', backgroundColor: '#fff' },
  input: { flex: 1, minHeight: 42, minWidth: 0, padding: 0, outlineWidth: 0, outlineStyle: 'solid', outlineColor: 'transparent', fontSize: 13, color: ink, fontFamily: 'Inter-Regular' },
  refresh: { ...center, backgroundColor: '#edf5ff', width: 44, height: 44, borderRadius: 12 },
  clear: { ...center, width: 32, height: 36 },
  filters: { ...row, padding: 3, borderRadius: 12, backgroundColor: '#f2f6fb', flexWrap: 'wrap' },
  filter: { ...row, flexGrow: 1, justifyContent: 'center', minHeight: 38, gap: 5, paddingHorizontal: 4, borderRadius: 10, borderWidth: 1, borderColor: 'transparent' },
  filterLabel: { ...text, color: '#49627c', fontSize: 12 },
  count: { fontFamily: 'Inter-Medium', color: muted, fontSize: 12 },
  chosen: { backgroundColor: '#fff', borderColor: '#c4daf3' },
  listHead: { ...row, justifyContent: 'space-between', paddingHorizontal: 3, gap: 8, minHeight: 24 },
  listTitle: { ...text, fontSize: 15 },
  list: { gap: 9 },
  listWide: { flexDirection: 'row', flexWrap: 'wrap' },
  card: { ...surface, paddingHorizontal: 12, paddingVertical: 10 },
  cardWide: { width: '49%', minWidth: 330, flexGrow: 1 },
  customer: { gap: 10, flexGrow: 1, justifyContent: 'space-between' },
  identity: { ...row, gap: 9 },
  avatar: { ...center, width: 42, height: 42, borderRadius: 13, borderWidth: 1, borderColor: '#dcecff', backgroundColor: '#edf5ff' },
  avatarBlue: { backgroundColor: blue, borderColor: blue },
  initials: { ...text, color: '#155da8', fontSize: 15 },
  status: { ...row, alignSelf: 'flex-start', borderRadius: 8, backgroundColor: '#e8f8f0', paddingHorizontal: 7, paddingVertical: 5, gap: 5 },
  statusOff: { backgroundColor: '#f5f1f3' },
  dot: { width: 6, height: 6, borderRadius: 4, backgroundColor: '#16a372' },
  dotOff: { backgroundColor: '#a78592' },
  statusText: { ...text, color: green, fontSize: 11 },
  statusTextOff: { color: '#6a5560' },
  cardFooter: { ...row, gap: 8, borderTopWidth: 1, borderColor: '#e8eef5', paddingTop: 9 },
  ordersCount: { ...text, fontSize: 13, lineHeight: 17 },
  amount: { ...text, flexShrink: 1, fontSize: 15, fontVariant: ['tabular-nums'] },
  open: { ...center, width: 36, height: 36, backgroundColor: '#edf5ff', borderRadius: 11 },
  inlineAccess: { ...row, justifyContent: 'space-between', paddingTop: 9, marginTop: 10, borderTopWidth: 1, borderColor: '#e8eef5' },
  empty: { ...surface, ...center, width: '100%', padding: 24, gap: 8 },
  emptyHint: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, textAlign: 'center', color: muted },
  reset: { ...center, marginTop: 4, borderRadius: 10, paddingHorizontal: 14, minHeight: 42, backgroundColor: '#edf5ff' },
  backdrop: { ...center, flex: 1, backgroundColor: 'rgba(11,33,56,0.52)' },
  bottom: { justifyContent: 'flex-end' },
  sheet: { width: '94%', maxWidth: 660, maxHeight: '94%', borderRadius: 22, overflow: 'hidden', backgroundColor: '#fff' },
  bottomSheet: { width: '100%', maxWidth: '100%', maxHeight: '98%', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  head: { ...row, gap: 11, padding: 15, backgroundColor: '#f4f9ff', borderBottomWidth: 1, borderColor: '#d7e4f0' },
  close: { ...center, ...surface, width: 40, height: 40, borderRadius: 12 },
  sheetContent: { padding: 14, gap: 12 },
  access: { ...surface, ...row, gap: 10, padding: 12, borderRadius: 13 },
  contact: { gap: 13, paddingHorizontal: 2, paddingVertical: 4 },
  detailSummary: { ...row, gap: 8, borderRadius: 13, padding: 12, backgroundColor: '#f3f8fe' },
  detailPager: { ...row, gap: 7 },
  orderCard: { ...surface, gap: 11, padding: 12, borderRadius: 14 },
  orderAmount: { gap: 3, alignItems: 'flex-end', maxWidth: '40%' },
  thumb: { ...center, ...surface, width: 40, height: 40, borderRadius: 10, overflow: 'hidden' },
  image: { width: 36, height: 36 },
  confirm: { width: '100%', maxWidth: 432, maxHeight: '95%', borderRadius: 22, backgroundColor: '#fff' },
  confirmSheet: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  confirmContent: { padding: 20, paddingBottom: 0, alignItems: 'center', gap: 14 },
  warning: { ...center, width: 50, height: 50, borderRadius: 16, backgroundColor: '#fff0f2' },
  confirmText: { textAlign: 'center', color: muted, fontSize: 14, lineHeight: 21, fontFamily: 'Inter-Regular' },
  notice: { ...row, gap: 9, padding: 12, backgroundColor: '#f1f7ff', borderRadius: 12 },
  confirmActions: { ...row, width: '100%', flexWrap: 'wrap', gap: 9 },
  cancel: { ...surface, ...center, flexGrow: 1, paddingHorizontal: 7, minHeight: 46, borderRadius: 12 },
  cancelText: { ...text, fontSize: 13 },
  danger: { ...center, flexGrow: 1, minHeight: 46, paddingHorizontal: 7, borderRadius: 12, backgroundColor: red },
  dangerText: { ...text, color: '#fff', fontSize: 13 },
});
