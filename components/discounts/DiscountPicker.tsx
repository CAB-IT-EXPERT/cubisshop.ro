import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Check, Package, Search, UserRound, X } from 'lucide-react-native';
import { blue, border, muted, panel, styles as s, ui } from '@/components/ShopRecordUI';
import { shopApi, type ShopCustomerSummary, type ShopProduct } from '@/services/shopApi';
import { normalize } from '@/shared/discounts';

type Option = { id: string; title: string; hint: string; image?: string; keywords?: string };
type Props = { products?: boolean; token: string; ids: string[]; onChange: (ids: string[]) => void };
function product(item: ShopProduct): Option {
  const stock = item.stock_mode === 'unlimited' ? 'Nelimitat'
    : item.stock_quantity > 0 ? item.stock_quantity + ' în stoc' : 'Stoc epuizat';
  return { id: item.id, title: item.name, hint: (item.sku || item.supplier_product_code || 'Fără cod') + ' · ' + stock, image: item.images?.[0]?.url };
}
function customer(item: ShopCustomerSummary): Option {
  return { id: item.id, title: item.full_name || item.email, hint: item.email, keywords: normalize([item.full_name, item.email, item.phone].join(' ')) };
}

export default function DiscountPicker({ token, ids, onChange, products }: Props) {
  const [query, setQuery] = useState('');
  const [known, setKnown] = useState<Map<string, Option>>(() => new Map());
  const [productsFound, setProductsFound] = useState<Option[]>([]);
  const [hydrating, setHydrating] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [all, setAll] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [limit, setLimit] = useState(8);
  const mounted = useRef(true);
  const selected = useMemo(() => new Set(ids), [ids]);
  const every = !!all?.length && all.every(id => selected.has(id));
  const placeholder = products ? 'Caută după nume sau cod produs' : 'Caută după nume, e-mail sau telefon';
  const Icon = products ? Package : UserRound;
  const term = normalize(query);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const matches = useMemo(() => {
    if (products) return productsFound;
    if (!term) return [];
    return [...known.values()].filter(item => item.keywords?.includes(term));
  }, [products, productsFound, term, known]);

  // Load the selected names separately from search so checking a result
  // never clears the list or repeats the same search.
  const missing = useMemo(() => products ? ids.filter(id => !known.has(id)) : [], [products, ids, known]);
  const needsContacts = !products && all === null;
  useEffect(() => {
    if (!needsContacts && !missing.length) {
      setHydrating(false);
      setLoadError('');
      return;
    }
    let current = true;
    async function loadNames() {
      setHydrating(true);
      setLoadError('');
      try {
        if (needsContacts) {
          const contacts = (await shopApi.listCustomers(token)).map(customer);
          if (!current) return;
          setKnown(new Map(contacts.map(item => [item.id, item])));
          setAll(contacts.map(item => item.id));
          return;
        }
        const entries: [string, Option][] = [];
        for (let i = 0; i < missing.length; i += 250) {
          const rows = await shopApi.listProductOptions(token, { ids: missing.slice(i, i + 250), limit: 250 });
          if (!current) return;
          const byId = new Map(rows.map(row => [row.id, product(row)]));
          for (const id of missing.slice(i, i + 250)) {
            entries.push([id, byId.get(id) || { id, title: 'Produs indisponibil · ' + id.slice(0,8), hint: '' }]);
          }
        }
        setKnown(previous => new Map([...previous, ...entries]));
      } catch (reason) {
        if (current) setLoadError(reason instanceof Error ? reason.message : 'Selecțiile nu au putut fi încărcate.');
      } finally {
        if (current) setHydrating(false);
      }
    }
    void loadNames();
    return () => { current = false; };
  }, [missing, needsContacts, retry, token]);

  useEffect(() => {
    setError('');
    if (!products || !term) {
      setBusy(false);
      setProductsFound([]);
      return;
    }
    let current = true;
    setBusy(true);
    const timer = setTimeout(async () => {
      try {
        const rows = (await shopApi.listProductOptions(token, { q: query.trim(), limit: 40 })).map(product);
        if (!current) return;
        setProductsFound(rows);
        setKnown(previous => new Map([...previous, ...rows.map(row => [row.id, row] as const)]));
      } catch (reason) {
        if (current) setError(reason instanceof Error ? reason.message : 'Căutarea nu a reușit.');
      } finally {
        if (current) setBusy(false);
      }
    }, 220);
    return () => { current = false; clearTimeout(timer); };
  }, [products, query, term, token, retry]);

  async function toggleAll() {
    if (every) return onChange([]);
    setSelecting(true);
    try {
      const values = all ?? await shopApi.listProductOptionIds(token);
      if (!mounted.current) return;
      setAll(values);
      if (values.length > 2500) {
        setError('Pentru mai mult de 2.500 de selecții, alege întreaga comandă sau toți clienții.');
        return;
      }
      onChange(values);
    } catch (reason) {
      if (mounted.current) setError(reason instanceof Error ? reason.message : 'Selecția nu a reușit.');
    } finally { if (mounted.current) setSelecting(false); }
  }
  const toggle = (id: string) => onChange(selected.has(id) ? ids.filter(key => key !== id) : [...ids, id]);
  const selectResults = () => onChange([...new Set([...ids, ...matches.map(item => item.id)])]);

  return <View style={styles.picker}>
    <View style={ui.wrap}>
      <Text style={s.name}>{products ? 'Produse' : 'Clienți'} · {ids.length}</Text>
      <TouchableOpacity style={styles.all} accessibilityRole="button" disabled={busy || selecting || hydrating || (!products && !all)} onPress={toggleAll}>
        <Text style={s.retryText}>{every ? 'Deselectează tot' : products ? 'Toate produsele' : 'Toți clienții'}</Text>
      </TouchableOpacity>
    </View>
    {!!ids.length && <View style={ui.wrap}>
      {ids.slice(0, limit).map(id => {
        const option = known.get(id);
        const title = option?.title || (hydrating ? 'Se încarcă…' : (products ? 'Produs ' : 'Client ') + id.slice(0,8));
        return <TouchableOpacity key={id} accessibilityRole="button" accessibilityLabel={'Elimină ' + title}
          style={styles.chip} onPress={() => toggle(id)} disabled={selecting}>
          {option?.image ? <Image source={{ uri: option.image }} resizeMode="contain" style={styles.image} /> : <Icon size={16} color={blue} />}
          <Text style={[s.label, s.blue, styles.chipName]} numberOfLines={1}>{title}</Text>
          <X size={15} color={blue} />
        </TouchableOpacity>;
      })}
      {ids.length > limit && <TouchableOpacity style={styles.all} accessibilityRole="button" onPress={() => setLimit(limit + 20)}>
        <Text style={s.retryText}>Arată mai multe ({ids.length - limit})</Text>
      </TouchableOpacity>}
    </View>}
    <View style={s.row}>
      <View style={[s.search, { backgroundColor: 'white' }]}>
        <Search size={16} color={blue} />
        <TextInput value={query} onChangeText={setQuery} accessibilityLabel={placeholder} placeholder={products ? 'Nume sau cod produs' : 'Nume, e-mail sau telefon'}
          placeholderTextColor={muted} style={s.input} autoCapitalize="none" autoCorrect={false} />
        {!!query && <TouchableOpacity style={s.clear} accessibilityRole="button" accessibilityLabel="Golește căutarea" onPress={() => setQuery('')}>
          <X size={16} color={blue} />
        </TouchableOpacity>}
      </View>
    </View>
    {busy || selecting || hydrating ? <ActivityIndicator color={blue} /> : (error || loadError) ? <TouchableOpacity accessibilityRole="button" onPress={() => setRetry(retry + 1)}>
      <Text style={s.error}>{error || loadError} Încearcă din nou</Text>
    </TouchableOpacity> : !!term && (matches.length ? <>
      <TouchableOpacity accessibilityRole="button" style={styles.all} onPress={selectResults}>
        <Text style={s.retryText}>Selectează rezultatele ({matches.length})</Text>
      </TouchableOpacity>
      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 205 }}>
        {matches.map(item => <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityState={{ selected: selected.has(item.id) }}
          accessibilityLabel={item.title} onPress={() => toggle(item.id)} style={[s.row, ui.line]}>
          {item.image ? <Image source={{ uri: item.image }} style={styles.image} resizeMode="contain" /> : <Icon size={18} color={blue} />}
          <View style={s.grow}><Text style={s.name}>{item.title}</Text><Text style={s.caption}>{item.hint}</Text></View>
          {selected.has(item.id) && <Check size={16} color={blue} />}
        </TouchableOpacity>)}
      </ScrollView>
    </> : <Text style={s.caption}>Nu am găsit rezultate.</Text>)}
  </View>;
}

const styles = StyleSheet.create({
  picker: { ...panel, backgroundColor: '#f5f9fe', padding: 10, gap: 8 },
  chip: { ...panel, ...s.row, borderColor: border, maxWidth: '100%', minHeight: 38, gap: 6, paddingHorizontal: 9, borderRadius: 10 },
  chipName: { flexShrink: 1 },
  image: { width: 26, height: 26, borderRadius: 5 },
  all: { marginLeft: 'auto', minHeight: 36, justifyContent: 'center' },
});
