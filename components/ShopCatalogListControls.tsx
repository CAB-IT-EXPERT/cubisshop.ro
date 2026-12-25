import React, { useMemo, useState } from 'react';
import { FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlignLeft, ArrowUpDown, Check, ChevronDown, ChevronUp, CircleCheck, Factory, FolderTree, Globe, ImageIcon,
  Layers, Link2, Package, Search, Shapes, SlidersHorizontal, Star, Tags, X, type LucideIcon,
} from 'lucide-react-native';
import {
  productChoices, productFilterLabel, type FilterGroup, type ProductFilterKey, type CatalogFilterKey, type FilterSelections,
} from '@/shared/catalog';
import ShopCategoryFilterTree from './ShopCategoryFilterTree';

const icons = {
  status: CircleCheck, stock: Package, category_id: Layers, manufacturer_id: Factory,
  brand_id: Tags, source_id: Globe, smartbill: Link2, featured: Star,
  level: Layers, parent_id: FolderTree, icon: Shapes, thumbnail: ImageIcon, description: AlignLeft,
  logo: ImageIcon, website: Globe, domain: Link2,
};
const blue = '#0965cf';
type FilterKey = ProductFilterKey | CatalogFilterKey;
type Props<K extends FilterKey, S extends string> = {
  groups: FilterGroup<K>[];
  sorts: [S, string][];
  sort: S;
  filters: FilterSelections<K>;
  searching: boolean;
  onSort: (order: S) => void;
  onFilters: (next: FilterSelections<K>) => void;
  expanded: boolean;
  onExpand: (open: boolean) => void;
};

export default function ShopCatalogListControls<K extends FilterKey, S extends string>({
  groups, sorts, sort, filters, searching, onSort, onFilters, expanded, onExpand,
}: Props<K, S>) {
  const [panel, setPanel] = useState<'sort' | K | null>(null);
  const [query, setQuery] = useState('');
  const insets = useSafeAreaInsets();
  const narrow = useWindowDimensions().width < 370;
  const active = groups.filter(item => filters[item.key]);
  const group = groups.find(item => item.key === panel);
  const label = ([key, text]: [S, string]) => key === 'default' && searching ? 'Relevanță' : text;
  const sortLabel = label(sorts.find(([id]) => id === sort) || sorts[0]);
  const options = useMemo<[string, string][]>(() => {
    if (!group || group.tree) return [];
    return query.trim() ? productChoices(group.options, query) : [['', 'Toate'], ...group.options];
  }, [group, query]);
  const toggle = () => {
    Keyboard.dismiss();
    onExpand(!expanded);
  };
  const open = (key: 'sort' | K) => { Keyboard.dismiss(); setQuery(''); setPanel(key); };
  const close = () => { Keyboard.dismiss(); setPanel(null); };
  const chooseFilter = (key: K, value: string | string[]) => {
    const next = { ...filters, [key]: value };
    if (!value.length) delete next[key];
    onFilters(next);
  };
  const choice = (key: string, title: string, checked: boolean, choose: () => void) => (
    <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked }} onPress={choose}
      style={({ pressed }) => [s.row, (checked || pressed) && s.highlight]}>
      <Text style={[s.text, s.grow, checked && s.blue]}>{title}</Text>
      {checked && <Check size={18} color={blue} />}
    </Pressable>
  );
  const ToggleIcon = expanded ? ChevronUp : ChevronDown;
  const PanelIcon = group ? icons[group.key] : ArrowUpDown;
  return <>
    <View style={s.line}>
      <Pressable accessibilityRole="button" accessibilityLabel="Sortare" accessibilityValue={{ text: sortLabel }}
        style={[s.button, s.grow, narrow && s.tight]} onPress={() => open('sort')}>
        <ArrowUpDown size={16} color={blue} />
        <Text style={[s.small, s.grow]} numberOfLines={2}>{sortLabel}</Text>
        <ChevronDown size={15} color="#577492" />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
        accessibilityLabel={`${expanded ? 'Restrânge' : 'Extinde'} filtrele, ${active.length} active`} onPress={toggle}
        style={[s.button, narrow && s.tight, (expanded || active.length > 0) && s.highlight]}>
        <SlidersHorizontal size={16} color={blue} />
        <Text style={[s.small, s.blue]}>Filtre</Text>
        {active.length > 0 && <Text style={s.count}>{active.length}</Text>}
        <ToggleIcon size={15} color={blue} />
      </Pressable>
    </View>
    {expanded ? <View style={s.grid}>
      {groups.map(item => {
        const Icon: LucideIcon = icons[item.key];
        const description = productFilterLabel(item, filters);
        return <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.label}
          accessibilityValue={{ text: description }} onPress={() => open(item.key)}
          style={({ pressed }) => [s.field, (pressed || !!filters[item.key]) && s.highlight]}>
          <View style={s.fieldHeader}>
            <Icon size={14} color={filters[item.key] ? blue : '#547391'} />
            <Text style={[s.caption, s.grow]}>{item.label}</Text>
          </View>
          <View style={s.fieldHeader}>
            <Text numberOfLines={1} style={[s.small, s.grow, filters[item.key] && s.blue]}>{productFilterLabel(item, filters, true)}</Text>
            <ChevronDown size={14} color={blue} />
          </View>
        </Pressable>;
      })}
      <View style={[s.line, s.footer]}>
        {active.length > 0 && <Pressable accessibilityRole="button" style={s.action} onPress={() => onFilters({})}>
          <X size={15} color={blue} /><Text style={[s.small, s.blue]}>Șterge filtrele</Text>
        </Pressable>}
        <Pressable accessibilityRole="button" style={[s.action, s.collapse]} onPress={toggle}>
          <ChevronUp size={15} color={blue} /><Text style={[s.small, s.blue]}>Restrânge</Text>
        </Pressable>
      </View>
    </View> : active.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.line}>
      {active.map(item => {
        const description = item.label + ' · ' + productFilterLabel(item, filters, true);
        return <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={'Elimină ' + description}
          onPress={() => chooseFilter(item.key, '')} style={s.chip}>
          <Text style={[s.small, s.blue, s.shrink]} numberOfLines={1}>{description}</Text><X size={14} color={blue} />
        </Pressable>;
      })}
      {active.length > 1 && <Pressable onPress={() => onFilters({})} style={s.chip}><Text style={[s.small, s.blue]}>Șterge filtrele</Text></Pressable>}
    </ScrollView>}
    {(panel === 'sort' || group) && <Modal transparent animationType="fade" visible onRequestClose={close}>
      <KeyboardAvoidingView style={s.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Anulează" />
        <View style={[s.sheet, group?.tree && { height: '86%' }, { paddingBottom: 14 + insets.bottom }]}>
          <View style={s.header}>
            <PanelIcon size={20} color={blue} />
            <Text style={[s.title, s.grow]}>{group?.label ?? 'Sortare'}</Text>
            <Pressable accessibilityLabel="Închide" style={s.circle} onPress={close}><X size={18} color="#365475" /></Pressable>
          </View>
          {!group ? <ScrollView keyboardShouldPersistTaps="handled">
            {sorts.map(item => choice(item[0], label(item), item[0] === sort, () => { onSort(item[0]); close(); }))}
          </ScrollView> : <>
            {(!!group.tree || group.options.length > 10) && <View style={[s.button, s.search]}>
              <Search size={17} color={blue} />
              <TextInput value={query} autoCorrect={false} autoCapitalize="none" style={[s.text, s.grow]}
                accessibilityLabel={'Caută în ' + group.label} placeholder={group.tree ? 'Caută în categorii…' : 'Caută în listă…'} onChangeText={setQuery} placeholderTextColor="#61768d" />
              {!!query && <Pressable hitSlop={8} accessibilityLabel="Golește câmpul" onPress={() => setQuery('')}><X size={16} color={blue} /></Pressable>}
            </View>}
            {group.tree ? <ShopCategoryFilterTree tree={group.tree} selected={filters[group.key]} query={query}
              onApply={ids => { chooseFilter(group.key, ids); close(); }} />
            : <FlatList data={options} keyboardShouldPersistTaps="handled" keyExtractor={item => 'option-' + item[0]}
              ListEmptyComponent={<Text style={[s.text, s.hint]}>Nicio opțiune găsită.</Text>}
              renderItem={({ item: [id, name] }) => choice(id, name, (filters[group.key] || '') === id, () => {
                chooseFilter(group.key, id); close();
              })} />}
          </>}
        </View>
      </KeyboardAvoidingView>
    </Modal>}
  </>;
}

const s = StyleSheet.create({
  line: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  button: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 11,
    borderWidth: 1, borderColor: '#d8e6f4', backgroundColor: '#f8fbff' },
  small: { fontFamily: 'Inter-Medium', fontSize: 13, color: '#26435f' },
  tight: { paddingHorizontal: 7, gap: 4 },
  text: { fontFamily: 'Inter-Medium', fontSize: 15, color: '#1b3956' },
  blue: { color: blue },
  count: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: '#fff', backgroundColor: blue, borderRadius: 10, overflow: 'hidden', lineHeight: 20, minWidth: 20, textAlign: 'center' },
  chip: { flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 10, minHeight: 34, maxWidth: 248, backgroundColor: '#ebf4ff', borderRadius: 10 },
  overlay: { flex: 1, backgroundColor: 'rgba(9,30,57,.42)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { maxHeight: '88%', width: '100%', maxWidth: 560, backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: '#e6edf5', marginBottom: 6, paddingVertical: 13, paddingHorizontal: 6 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 18, color: '#14324e' },
  circle: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#f0f5fb', alignItems: 'center', justifyContent: 'center' },
  row: { minHeight: 52, paddingVertical: 10, paddingHorizontal: 12, gap: 11, flexDirection: 'row', alignItems: 'center', borderRadius: 12 },
  highlight: { backgroundColor: '#eaf4ff', borderColor: '#bbdafe' },
  value: { flex: 1, textAlign: 'right', color: '#5d748b' },
  search: { marginVertical: 8, minHeight: 46 },
  hint: { padding: 18, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 2 },
  field: { flexGrow: 1, flexBasis: '47%', minWidth: 0, borderRadius: 11, borderWidth: 1, borderColor: '#d8e6f4',
    paddingHorizontal: 10, paddingVertical: 9, backgroundColor: '#fbfdff', gap: 5 },
  fieldHeader: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  caption: { fontFamily: 'Inter-Medium', fontSize: 11, color: '#526d87' },
  footer: { width: '100%', flexWrap: 'wrap' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 5, minHeight: 36 },
  collapse: { marginLeft: 'auto' },
});
