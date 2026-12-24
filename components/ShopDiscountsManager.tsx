import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import {
  Banknote, BarChart3, CalendarDays, ChevronRight, Globe, Pencil, Percent, Plus, RefreshCw, Package, ShieldCheck,
  Search, ShoppingBag, Tag, Trash2, Users, X,
} from 'lucide-react-native';
import ShopPagination from '@/components/ShopPagination';
import { Action, blue, border, green, inactive, Metric, muted, Sheet, styles as s, ui } from '@/components/ShopRecordUI';
import { benefit, formatDate, money, period, Status } from '@/components/discounts/DiscountUI';
import DiscountForm from '@/components/discounts/DiscountForm';
import { useAuth } from '@/contexts/AuthContext';
import useAndroidSearchBack from '@/hooks/useAndroidSearchBack';
import { shopApi, type ShopPromotion as Campaign, type ShopPromotionStats } from '@/services/shopApi';
import * as offers from '@/shared/discounts';

type Dialog = { kind: 'edit'; item?: Campaign } | { kind: 'remove' | 'results'; item: Campaign };
type Props = { onScrollToList: (y: number) => void; onOpenOrder: (id: string) => void };
type CardProps = { item: Campaign; state: offers.Status; open: (dialog: Dialog) => void };

function CampaignCard({ item, state, open }: CardProps) {
  const Icon = item.discount_type === 'percent' ? Percent : Banknote;
  const results = () => open({ kind: 'results', item });
  return <View style={s.card}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={'Rezultate · ' + item.code} onPress={results} style={ui.block}>
      <View style={s.row}>
        <View style={s.avatar}><Icon size={19} color={blue} /></View>
        <View style={s.grow}>
          <Text style={s.name}>{item.title}</Text>
          <Text style={s.caption}>{item.code} · {item.auto_apply ? 'Automată' : 'Cod manual'}</Text>
        </View>
        <Status state={state} />
      </View>
      <View style={styles.info}>
        <View style={s.row}>
          <Text style={[s.heading, s.blue]}>{benefit(item)}</Text>
          <Text style={[s.caption, { flexShrink: 1 }]}>{offers.scope(item)}{item.min_order_value ? ' · de la ' + money(item.min_order_value) : ''}</Text>
        </View>
        <View style={ui.wrap}>
          <Users size={14} color={muted} /><Text style={s.caption}>{offers.audience(item)}</Text>
          <CalendarDays size={14} color={muted} /><Text style={s.caption}>{period(item)}</Text>
        </View>
      </View>
    </TouchableOpacity>
    <View style={[s.row, s.cardBottom]}>
      <View style={s.grow}>
        <Text style={s.label}>{item.application_count === 1 ? '1 aplicare' : item.application_count + ' aplicări'}</Text>
        <Text style={s.caption}>{money(item.total_discount_given)}</Text>
      </View>
      <Action compact Icon={Pencil} label={'Editează · ' + item.code} onPress={() => open({ kind: 'edit', item })} />
      <Action compact danger Icon={Trash2} label={'Șterge · ' + item.code} onPress={() => open({ kind: 'remove', item })} />
      <Action compact primary Icon={ChevronRight} label={'Vezi rezultatele · ' + item.code} onPress={results} />
    </View>
  </View>;
}

function Results({ token, item, onClose, edit, onOpenOrder }: {
  token: string; item: Campaign; onClose: () => void; edit: (campaign: Campaign) => void; onOpenOrder: Props['onOpenOrder'];
}) {
  const [detail, setDetail] = useState<ShopPromotionStats>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setError('');
    shopApi.getPromotionStats(token, item.id).then(result => {
      if (current) setDetail(result);
    }).catch(reason => {
      if (current) setError(reason instanceof Error ? reason.message : 'Rezultatele nu au putut fi încărcate.');
    });
    return () => { current = false; };
  }, [token, item.id, retry]);
  const campaign = detail?.promotion || item;
  return <Sheet title="Rezultatele campaniei" Icon={BarChart3} onClose={onClose}
    footer={<Action Icon={Pencil} label="Editează reducerea" primary onPress={() => edit(campaign)} />}>
    <Text style={s.heading}>{campaign.title}</Text>
    <View style={styles.coupon}>
      <View style={styles.value}>
        <Text style={styles.amount}>{benefit(campaign)}</Text>
        {!!campaign.min_order_value && <Text style={s.caption}>de la {money(campaign.min_order_value)}</Text>}
      </View>
      <View style={s.grow}>
        <Text style={s.name}>{campaign.code}</Text>
        <Text style={s.caption}>{campaign.auto_apply ? 'Aplicare automată' : 'Cod manual'}</Text>
      </View>
      <Status state={offers.status(campaign)} />
    </View>
    {!!campaign.description && <Text style={s.caption}>{campaign.description}</Text>}
    <View style={s.metrics}>
      <View style={s.metricRow}>
        <Metric Icon={ShoppingBag} label="Aplicări valide" value={detail?.summary.application_count ?? '—'} color={blue} />
        <Metric Icon={Tag} label="Total reduceri" value={detail ? money(detail.summary.total_discount_given) : '—'} color={green} />
      </View>
      <View style={s.metricRow}>
        <Metric Icon={Percent} label="Reducere medie" value={detail ? money(detail.summary.average_discount) : '—'} color={inactive} />
        <Metric Icon={Banknote} label="Valoare comenzi" value={detail ? money(detail.summary.orders_total) : '—'} color={green} />
      </View>
    </View>
    <View style={styles.facts}>
      <Users size={16} color={blue} />
      <View style={s.grow}><Text style={s.caption}>Public</Text><Text style={s.label}>{offers.audience(campaign)}</Text></View>
      <Package size={16} color={blue} />
      <View style={s.grow}><Text style={s.caption}>Se aplică la</Text><Text style={s.label}>{offers.scope(campaign)}</Text></View>
    </View>
    <View style={styles.facts}>
      <CalendarDays size={16} color={blue} />
      <View style={s.grow}><Text style={s.caption}>Perioadă</Text><Text style={s.label}>{period(campaign, true)}</Text></View>
      <ShieldCheck size={16} color={blue} />
      <View style={s.grow}><Text style={s.caption}>Utilizare</Text><Text style={s.label}>{offers.usage[campaign.usage_mode]}</Text></View>
    </View>
    <Text style={s.heading}>Aplicări recente</Text>
    {error ? <>
      <Text style={s.error}>{error}</Text>
      <Action Icon={RefreshCw} label="Încearcă din nou" onPress={() => setRetry(retry + 1)} />
    </> : !detail ? <View style={styles.empty}>
      <ActivityIndicator color={blue} /><Text style={s.caption}>Se încarcă rezultatele…</Text>
    </View> : <>
      <View>
        {!detail.applications.length && <View style={styles.empty}>
          <View style={s.avatar}><ShoppingBag size={18} color={blue} /></View>
          <View style={s.grow}><Text style={s.name}>Nicio comandă încă</Text>
            <Text style={s.caption}>Comenzile cu această reducere vor apărea aici.</Text></View>
        </View>}
        {detail.applications.map(order => <TouchableOpacity key={order.id} accessibilityRole="button"
          accessibilityLabel={'Comanda ' + order.order_number} style={[s.row, ui.line]} onPress={() => { onClose(); onOpenOrder(order.id); }}>
          <View style={s.grow}>
            <Text style={s.name}>{order.order_number}</Text>
            <Text style={s.caption}>{order.customer_display_name || order.customer_name || order.customer_email || 'Client'}</Text>
            <Text style={s.caption}>{formatDate(order.created_at)}</Text>
          </View>
          <View style={styles.end}>
            <Text style={[s.name, { color: order.is_counted ? green : muted }]}>{order.is_counted ? '−' : ''}{money(order.discount_total)}</Text>
            <Text style={s.caption}>{order.is_counted ? 'Total ' + money(order.total) : 'Exclusă din total'}</Text>
          </View>
          <ChevronRight size={17} color={blue} />
        </TouchableOpacity>)}
      </View>
    </>}
  </Sheet>;
}

function Remove({ item, token, onClose, onRemoved }: {
  item: Campaign; token: string; onClose: () => void; onRemoved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    if (busy) return;
    setBusy(true);
    try {
      await shopApi.deletePromotion(token, item.id);
      onRemoved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Reducerea nu a putut fi ștearsă.');
      setBusy(false);
    }
  }
  return <Sheet title="Ștergi reducerea?" Icon={Trash2} danger busy={busy} onClose={onClose} error={error}
    footer={<><Action label="Renunță" disabled={busy} onPress={onClose} />
      <Action danger primary busy={busy} Icon={Trash2} label="Șterge" onPress={remove} /></>}>
    <Text style={s.heading}>{item.title} · {item.code}</Text>
    <Text style={s.caption}>Clienții nu vor mai putea folosi această reducere. Dacă vrei să o păstrezi pentru mai târziu, dezactiveaz-o din Publicare.</Text>
  </Sheet>;
}

export default function ShopDiscountsManager({ onScrollToList, onOpenOrder }: Props) {
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [items, setItems] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [filter, setFilter] = useState<offers.Filter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [revision, setRevision] = useState(0);
  const [clock, setClock] = useState(() => offers.shopTime());
  const toolbarY = useRef(0);
  const clear = useCallback(() => { setQuery(''); setPage(1); }, []);
  useAndroidSearchBack(query, clear);
  const reset = () => { clear(); setFilter('all'); };
  const showResults = () => onScrollToList(Math.max(0, toolbarY.current - 8));
  const open = (next: Dialog) => { Keyboard.dismiss(); setDialog(next); };
  const close = () => setDialog(null);
  const reload = () => { close(); setRevision(n => n + 1); };

  useEffect(() => {
    if (!token) return;
    let current = true;
    setLoading(true);
    setError('');
    shopApi.listPromotions(token).then(rows => {
      if (current) { setClock(offers.shopTime()); setItems(rows); }
    }).catch(reason => {
      if (current) setError(reason instanceof Error ? reason.message : 'Reducerile nu au putut fi încărcate.');
    }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [token, revision]);

  useEffect(() => offers.watchStatus(items, () => setClock(offers.shopTime())), [items]);
  const { rows, counts, totals } = useMemo(() => offers.list(items, query, filter, clock), [items, query, filter, clock]);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const paged = rows.slice((safePage - 1) * pageSize, safePage * pageSize);
  if (!token || loading || error) return <View style={s.content}>
    <View style={s.state}>
      {error ? <><Text style={s.error}>{error}</Text>
        <Action Icon={RefreshCw} label="Încearcă din nou" onPress={reload} /></>
        : <><ActivityIndicator color={blue} /><Text style={s.caption}>Se încarcă reducerile…</Text></>}
    </View>
  </View>;

  return <View style={s.content}>
    <View style={[s.metrics, width >= 720 && s.wide]}>
      <View style={s.metricRow}>
        <Metric Icon={Tag} label="Campanii active" value={totals.active} color={green} />
        <Metric Icon={Globe} label="În bara site-ului" value={totals.banners} color={blue} />
      </View>
      <View style={s.metricRow}>
        <Metric Icon={ShoppingBag} label="Aplicări" value={totals.applications} color={inactive} />
        <Metric Icon={Banknote} label="Total reduceri" value={money(totals.discount)} color={green} />
      </View>
    </View>
    <View style={s.toolbar} onLayout={e => { toolbarY.current = e.nativeEvent.layout.y; }}>
      <View style={s.searchRow}>
        <View style={[s.search, focused && s.focused]}>
          <Search size={17} color={blue} />
          <TextInput value={query} onChangeText={text => { setQuery(text); setPage(1); }}
            onFocus={() => { setFocused(true); showResults(); }} onBlur={() => setFocused(false)}
            autoCapitalize="none" autoCorrect={false} returnKeyType="search" accessibilityLabel="Caută reduceri"
            placeholder="Titlu, cod sau descriere" placeholderTextColor={muted} style={s.input} />
          {!!query && <TouchableOpacity style={s.clear} accessibilityRole="button"
            accessibilityLabel="Șterge căutarea" onPress={clear}><X size={17} color={muted} /></TouchableOpacity>}
        </View>
        <Action compact Icon={RefreshCw} label="Actualizează reducerile" onPress={reload} />
      </View>
      <View style={s.filters}>
        {(Object.keys(offers.filters) as offers.Filter[]).map(key =>
          <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{ selected: filter === key }}
            accessibilityLabel={offers.filters[key] + ', ' + counts[key]}
            style={[s.filter, width < 375 && styles.narrow, filter === key && s.chosen]}
            onPress={() => { Keyboard.dismiss(); setFilter(key); setPage(1); }}>
            <Text style={[s.filterLabel, filter === key && s.blue]}>{offers.filters[key]}</Text>
            {width >= 520 && <Text style={[s.caption, filter === key && s.blue]}>{counts[key]}</Text>}
          </TouchableOpacity>)}
      </View>
    </View>
    <View style={s.results}>
      <View style={s.grow}>
        <Text style={s.heading}>{rows.length === 1 ? '1 campanie' : rows.length + ' campanii'}</Text>
        {rows.length > 0 && <Text style={s.caption}>Pagina {safePage} din {pageCount}</Text>}
      </View>
      <Action primary Icon={Plus} label="Adaugă reducere" onPress={() => open({ kind: 'edit' })} />
    </View>
    {paged.length ? <>
      {paged.map(({ item, key }) => <CampaignCard key={item.id} item={item} state={key} open={open} />)}
      <ShopPagination numbered page={safePage} pageSize={pageSize} total={rows.length}
        onPageChange={next => { setPage(next); showResults(); }} onPageSizeChange={size => { setPageSize(size); setPage(1); showResults(); }} />
    </> : <View style={s.state}>
      {items.length ? <Search size={26} color={blue} /> : <Tag size={26} color={blue} />}
      <Text style={s.heading}>{items.length ? 'Nu am găsit reduceri' : 'Nu există încă reduceri'}</Text>
      <Text style={s.stateText}>{items.length ? 'Încearcă alt titlu sau cod ori schimbă filtrul.' : 'Adaugă prima reducere pentru a oferi un procent sau o sumă fixă.'}</Text>
      {!!items.length && <Action label="Resetează filtrele" onPress={reset} />}
    </View>}
    {dialog?.kind === 'edit' && <DiscountForm token={token} item={dialog.item} onClose={close}
      onSaved={() => { if (!dialog.item) reset(); reload(); }} />}
    {dialog?.kind === 'results' && <Results token={token} item={dialog.item} onClose={close}
      onOpenOrder={onOpenOrder} edit={item => open({ kind: 'edit', item })} />}
    {dialog?.kind === 'remove' && <Remove token={token} item={dialog.item} onClose={close} onRemoved={reload} />}
  </View>;
}

const styles = StyleSheet.create({
  narrow: { flexBasis: '30%' },
  info: { backgroundColor: '#f6f9fd', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, gap: 5 },
  coupon: { ...s.stateRow, padding: 12, borderRadius: 13, backgroundColor: '#f0f7ff' },
  amount: { ...s.title, textAlign: 'center', color: blue },
  value: { paddingRight: 10, borderRightWidth: 1, borderColor: '#bbd7f0', maxWidth: '45%' },
  facts: { ...s.row, alignItems: 'flex-start' },
  empty: { ...s.stateRow, justifyContent: 'center', minHeight: 76, borderStyle: 'dashed', borderColor: border },
  end: { alignItems: 'flex-end', maxWidth: '43%' },
});
