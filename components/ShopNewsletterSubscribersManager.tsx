import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput,
  TouchableOpacity, useWindowDimensions, View,
} from 'react-native';
import {
  CalendarDays, ChevronRight, Clock3, Globe, Mail, MailCheck, MailX, Phone, RefreshCw,
  Search, ShieldCheck, TriangleAlert, X,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ShopPagination from '@/components/ShopPagination';
import { useAuth } from '@/contexts/AuthContext';
import useAndroidSearchBack from '@/hooks/useAndroidSearchBack';
import { shopApi, type ShopNewsletterSubscriber as Subscriber } from '@/services/shopApi';

import { blue, ink, muted, green, red, inactive, Metric, styles } from '@/components/ShopRecordUI';

const filters = { all: 'Toți', subscribed: 'Abonați', unsubscribed: 'Dezabonați', error: 'Erori' };
type Filter = keyof typeof filters;
const formatter = new Intl.DateTimeFormat('ro-RO', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

function dateTime(value: string | null) {
  const date = value && new Date(value.replace(' ', 'T'));
  return date && !Number.isNaN(date.getTime()) ? formatter.format(date) : 'Dată neprecizată';
}

function sourceLabel(source: string) {
  const value = (source || '').toLowerCase();
  if (value.startsWith('website_newsletter')) return 'Formular pe site';
  if (value === 'checkout_historical') return 'Comandă din istoric';
  if (value === 'checkout') return 'Finalizare comandă';
  return 'Sursă neprecizată';
}

function normalize(value: string) {
  return (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function matches(item: Subscriber, key: Filter) {
  return key === 'all' || (key === 'error' ? !!item.last_error : item.status === key);
}

function Avatar({ person }: { person: Subscriber }) {
  const name = person.full_name?.trim() || person.email?.split('@')[0] || 'A';
  const initials = name.split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('');
  return <View style={styles.avatar}><Text style={styles.initials}>{initials}</Text></View>;
}

function Status({ person }: { person: Subscriber }) {
  const active = person.status === 'subscribed';
  const color = active ? green : inactive;
  return <View style={[styles.status, { backgroundColor: active ? '#e8f8f0' : '#f3eff8' }]}>
    <View style={[styles.dot, { backgroundColor: color }]} />
    <Text style={[styles.statusLabel, { color }]}>{active ? 'Abonat' : 'Dezabonat'}</Text>
  </View>;
}

function SubscriberCard({ person, narrow, onPress }: { person: Subscriber; narrow: boolean; onPress: () => void }) {
  const name = person.full_name?.trim();
  const unsubscribed = person.status === 'unsubscribed';
  const activity = unsubscribed ? 'Dezabonare' : person.last_error ? 'Eroare la trimitere'
    : person.last_notified_at ? 'Notificare trimisă' : 'Fără notificări';
  const date = unsubscribed ? person.unsubscribed_at : person.last_error ? null : person.last_notified_at;
  return <TouchableOpacity style={styles.card} activeOpacity={0.75} onPress={onPress}
    accessibilityRole="button" accessibilityHint="Deschide fișa abonatului">
    <View style={styles.row}>
      <Avatar person={person} />
      <View style={styles.grow}>
        <Text style={styles.name} numberOfLines={1}>{name || person.email}</Text>
        {!!name && <Text style={styles.caption} numberOfLines={1}>{person.email}</Text>}
        {!!person.phone && <Text style={styles.caption}>{person.phone}</Text>}
      </View>
      <Status person={person} />
    </View>
    <View style={[styles.row, styles.cardBottom, narrow && styles.narrowRow]}>
      <View style={styles.grow}>
        <Text style={styles.label}>{sourceLabel(person.consent_source)}</Text>
        <Text style={styles.caption}>{dateTime(person.consent_at)}</Text>
      </View>
      <View style={styles.grow}>
        <Text style={[styles.label, !unsubscribed && !!person.last_error && styles.failed]}>{activity}</Text>
        {!!date && <Text style={styles.caption}>{dateTime(date)}</Text>}
        {unsubscribed && !!person.last_error && <Text style={styles.failed}>Eroare la trimitere</Text>}
      </View>
      <View style={!narrow && styles.open}><ChevronRight size={18} color={blue} /></View>
    </View>
  </TouchableOpacity>;
}

function Fact({ Icon, label, value }: { Icon: typeof Mail; label: string; value: string }) {
  return <View style={styles.row}>
    <View style={styles.factIcon}><Icon size={17} color={blue} /></View>
    <View style={styles.grow}>
      <Text style={styles.caption}>{label}</Text>
      <Text selectable style={styles.name}>{value}</Text>
    </View>
  </View>;
}

function SubscriberDetails({ person, onClose }: { person: Subscriber; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const compact = useWindowDimensions().width < 600;
  return <Modal transparent animationType="fade" onRequestClose={onClose}>
    <View style={[styles.backdrop, compact && styles.bottom, { paddingTop: insets.top + 10 }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
      <View style={[styles.sheet, compact && styles.bottomSheet]}>
        <View style={[styles.row, styles.sheetHead]}>
          <Avatar person={person} />
          <View style={styles.grow}>
            <Text style={[styles.label, styles.blue]}>Fișă abonat</Text>
            <Text style={styles.title} numberOfLines={2}>{person.full_name?.trim() || person.email}</Text>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Închide fișa" style={styles.close} onPress={onClose}>
            <X size={19} color={ink} />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={[styles.sheetContent, { paddingBottom: Math.max(20, insets.bottom + 12) }]}>
          <View style={styles.stateRow}>
            <Text style={[styles.heading, styles.grow]}>Abonare la newsletter</Text>
            <Status person={person} />
          </View>
          <View style={styles.group}>
            <Fact Icon={Mail} label="E-mail" value={person.email || 'Necompletat'} />
            <Fact Icon={Phone} label="Telefon" value={person.phone || 'Necompletat'} />
          </View>
          <Text style={styles.heading}>Consimțământ și notificări</Text>
          <View style={styles.group}>
            <Fact Icon={Globe} label="Sursa abonării" value={sourceLabel(person.consent_source)} />
            <Fact Icon={ShieldCheck} label="Data consimțământului" value={dateTime(person.consent_at)} />
            {!person.consent_at && !!person.created_at && <Fact Icon={Clock3} label="Înregistrare" value={dateTime(person.created_at)} />}
            {person.status === 'unsubscribed' && <Fact Icon={CalendarDays} label="Dezabonare" value={dateTime(person.unsubscribed_at)} />}
            <Fact Icon={MailCheck} label="Ultima notificare trimisă" value={person.last_notified_at ? dateTime(person.last_notified_at) : 'Nicio notificare trimisă'} />
          </View>
          {!!person.last_error && <View style={styles.alert}>
            <TriangleAlert size={18} color={red} />
            <View style={styles.grow}>
              <Text style={[styles.name, styles.failed]}>Eroare la ultima trimitere</Text>
              <Text selectable style={styles.failed}>{person.last_error}</Text>
            </View>
          </View>}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

export default function ShopNewsletterSubscribersManager({ onScrollToList }: { onScrollToList?: (y: number) => void }) {
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const toolbarY = useRef(0);
  const [items, setItems] = useState<Subscriber[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [focused, setFocused] = useState(false);
  const [selected, setSelected] = useState<Subscriber | null>(null);
  const [refresh, setRefresh] = useState(0);

  const search = useCallback((value: string) => { setQuery(value); setPage(1); }, []);
  const clear = useCallback(() => search(''), [search]);
  useAndroidSearchBack(query, clear);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setLoading(true);
    setError('');
    shopApi.listNewsletterSubscribers(token).then(response => {
      if (active) setItems(Array.isArray(response) ? response : []);
    }).catch(reason => {
      if (active) setError(reason instanceof Error && reason.message ? reason.message : 'Abonații nu s-au putut încărca.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token, refresh]);

  const reload = () => setRefresh(previous => previous + 1);
  const totals = useMemo(() => ({
    subscribed: items.filter(item => item.status === 'subscribed').length,
    notified: items.filter(item => item.last_notified_at).length,
    errors: items.filter(item => item.last_error).length,
  }), [items]);

  const matching = useMemo(() => {
    const needle = normalize(query);
    if (!needle) return items;
    const digits = needle.replace(/[+().\s-]/g, '');
    return items.filter(item => normalize(item.full_name).includes(needle) || normalize(item.email).includes(needle)
      || (!!digits && item.phone?.replace(/\D/g, '').includes(digits)));
  }, [items, query]);
  const filtered = useMemo(() => matching.filter(item => matches(item, filter)), [matching, filter]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const showResults = () => onScrollToList?.(Math.max(0, toolbarY.current - 8));

  if (loading || error) return <View style={styles.content}>
    <View style={styles.state}>
      {loading ? <><ActivityIndicator color={blue} /><Text style={styles.stateText}>Se încarcă abonații…</Text></>
        : <><Text style={styles.error}>{error}</Text>
          <TouchableOpacity accessibilityRole="button" style={styles.retry} onPress={reload}>
            <Text style={styles.retryText}>Încearcă din nou</Text>
          </TouchableOpacity></>}
    </View>
  </View>;

  return <View style={styles.content}>
    <View style={[styles.metrics, width >= 720 && styles.wide]}>
      <View style={styles.metricRow}>
        <Metric Icon={Mail} label="Abonați activi" value={totals.subscribed} color={blue} />
        <Metric Icon={MailX} label="Dezabonați" value={items.length - totals.subscribed} color={inactive} />
      </View>
      <View style={styles.metricRow}>
        <Metric Icon={MailCheck} label="Notificați" value={totals.notified} color={green} />
        <Metric Icon={TriangleAlert} label="Erori la trimitere" value={totals.errors} color={red} />
      </View>
    </View>

    <View style={styles.toolbar} onLayout={e => { toolbarY.current = e.nativeEvent.layout.y; }}>
      <View style={styles.searchRow}>
        <View style={[styles.search, focused && styles.focused]}>
          <Search size={17} color={blue} />
          <TextInput value={query} onChangeText={search} onFocus={() => { setFocused(true); showResults(); }}
            onBlur={() => setFocused(false)} autoCapitalize="none" autoCorrect={false} returnKeyType="search"
            placeholder="Nume, e-mail sau telefon" placeholderTextColor={muted} style={styles.input} accessibilityLabel="Caută abonați" />
          {!!query && <TouchableOpacity style={styles.clear} accessibilityRole="button"
            accessibilityLabel="Șterge căutarea" onPress={clear}><X size={17} color={muted} /></TouchableOpacity>}
        </View>
        <TouchableOpacity style={styles.refresh} accessibilityRole="button"
          accessibilityLabel="Actualizează abonații" onPress={reload}><RefreshCw size={18} color={blue} /></TouchableOpacity>
      </View>
      <View style={styles.filters}>
        {(Object.keys(filters) as Filter[]).map(key => {
          const count = key === 'all' ? matching.length : matching.filter(item => matches(item, key)).length;
          return <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{ selected: filter === key }}
            accessibilityLabel={`${filters[key]}, ${count}`} style={[styles.filter, filter === key && styles.chosen]}
            onPress={() => { setFilter(key); setPage(1); }}>
            <Text style={[styles.filterLabel, filter === key && styles.blue]}>{filters[key]}</Text>
            {width >= 420 && <Text style={[styles.caption, filter === key && styles.blue]}>{count}</Text>}
          </TouchableOpacity>;
        })}
      </View>
    </View>

    {paged.length ? <>
      <View style={styles.results}>
        <Text style={styles.heading}>{filtered.length === 1 ? '1 persoană' : `${filtered.length} persoane`}</Text>
        <Text style={styles.caption}>Pagina {safePage} din {pageCount}</Text>
      </View>
      {paged.map(person => <SubscriberCard key={person.id} person={person} narrow={width < 365}
        onPress={() => { Keyboard.dismiss(); setSelected(person); }} />)}
      <ShopPagination numbered page={safePage} pageSize={pageSize} total={filtered.length}
        onPageChange={next => { setPage(next); showResults(); }} onPageSizeChange={setPageSize} />
    </> : <View style={styles.state}>
      {items.length ? <Search size={26} color={blue} /> : <Mail size={26} color={blue} />}
      <Text style={styles.heading}>{items.length ? 'Nu am găsit abonați' : 'Nu există încă abonați'}</Text>
      <Text style={styles.stateText}>{items.length ? 'Încearcă alt nume, e-mail sau telefon ori schimbă filtrul.' : 'Abonările de pe site și din comenzi vor apărea aici.'}</Text>
      {!!items.length && <TouchableOpacity style={styles.retry} accessibilityRole="button" onPress={() => { clear(); setFilter('all'); }}>
        <Text style={styles.retryText}>Resetează filtrele</Text>
      </TouchableOpacity>}
    </View>}

    {selected && <SubscriberDetails person={selected} onClose={() => setSelected(null)} />}
  </View>;
}
