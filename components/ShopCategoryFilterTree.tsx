import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, ChevronDown, ChevronRight, Folder, FolderOpen, Layers, Minus, Tag } from 'lucide-react-native';
import { branchGuides, branchSelection, initialBranches, partialBranches, visibleBranches, type CategoryBranch } from '@/shared/catalog';

const blue = '#0867d7';
const line = '#a8c9ed';
const step = 21;

type Props = {
  tree: CategoryBranch[];
  selected?: string | string[];
  query: string;
  onApply: (ids: string[]) => void;
};

export default function ShopCategoryFilterTree({ tree, selected, query, onApply }: Props) {
  const [expanded, setExpanded] = useState(() => initialBranches(tree, selected));
  const [draft, setDraft] = useState(() => new Set(Array.isArray(selected) ? selected : selected ? [selected] : []));
  const list = useRef<FlatList<CategoryBranch>>(null);
  const rows = useMemo(() => visibleBranches(tree, expanded, query), [tree, expanded, query]);
  const guides = useMemo(() => branchGuides(rows), [rows]);
  const partial = useMemo(() => partialBranches(tree, draft), [tree, draft]);
  const canExpand = tree.some(node => node.count && !expanded.has(node.id));
  const searching = Boolean(query.trim());
  const disableExpand = searching || !tree.some(row => row.count);
  useEffect(() => { list.current?.scrollToOffset({ offset: 0, animated: false }); }, [query]);
  const toggle = (id: string) => {
    const next = new Set(expanded);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpanded(next);
  };
  return <>
    <View style={s.bar}>
      <Pressable accessibilityRole="button" disabled={disableExpand} style={[s.link, disableExpand && s.disabled]}
        onPress={() => setExpanded(new Set(canExpand ? tree.filter(row => row.count).map(row => row.id) : []))}>
        <Layers size={15} color={blue} />
        <Text style={s.linkText}>{canExpand ? 'Extinde tot' : 'Restrânge tot'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={[s.link, !draft.size && s.disabled]} disabled={!draft.size} onPress={() => setDraft(new Set())}>
        <Text style={s.linkText}>Resetează</Text>
      </Pressable>
    </View>
    <FlatList ref={list} data={rows} style={s.list} keyboardShouldPersistTaps="handled" keyExtractor={row => row.id}
      keyboardDismissMode="on-drag" ListEmptyComponent={<Text style={s.empty}>Nicio categorie găsită.</Text>}
      renderItem={({item, index}) => {
        const {id, name, count, ancestors} = item;
        const depth = Math.min(ancestors.length, 5);
        const open = !!count && (searching || expanded.has(id));
        const checked = draft.has(id);
        const mixed = partial.has(id);
        const Icon = !count ? Tag : open ? FolderOpen : Folder;
        const Arrow = open ? ChevronDown : ChevronRight;
        return <View style={[s.row, {paddingLeft: step * depth}]}>
          {guides[index].slice(-depth).map((through, column) => {
            const elbow = column === depth - 1;
            if (!through && !elbow) return null;
            const left = column * step + 16;
            return <React.Fragment key={column}>
              <View pointerEvents="none" style={[s.vertical, {left, bottom: through ? 0 : '50%'}]} />
              {elbow && <View pointerEvents="none" style={[s.horizontal, {left}]} />}
            </React.Fragment>;
          })}
          {open && <View pointerEvents="none" style={[s.vertical, {top:'50%', marginTop:11, left:depth * step + 16}]} />}
          {count > 0 && <Pressable accessibilityRole="button" aria-expanded={open}
            accessibilityLabel={(open ? 'Restrânge ' : 'Extinde ') + name} disabled={searching} onPress={() => toggle(id)} style={s.arrow}>
            <Arrow size={17} color="#436a92" />
          </Pressable>}
          <Pressable accessibilityRole="checkbox" accessibilityLabel={item.label}
            aria-checked={mixed ? 'mixed' : checked}
            onPress={() => setDraft(current => branchSelection(tree, current, id, !current.has(id)))}
            style={({pressed})=>[s.option, !count && s.leaf, (checked || pressed) && s.highlight]}>
            <View style={[s.box, (checked || mixed) && s.solid]}>
              {mixed ? <Minus size={13} strokeWidth={3} color="#fff"/> : checked ? <Check size={14} strokeWidth={3} color="#fff"/> : null}
            </View>
            <Icon size={16} color={count ? blue : '#6286ad'} />
            <Text style={[s.name, !!count && s.parent, (checked || mixed) && s.blue]}>{name}</Text>
            {count > 0 && <Text style={s.badge}>{count}</Text>}
          </Pressable>
        </View>;
      }} />
    <View style={[s.bar, s.footer]}>
      <Text accessibilityLiveRegion="polite" style={s.name}>
        {draft.size === 0 ? 'Toate categoriile' : draft.size === 1 ? '1 categorie bifată' : draft.size + ' categorii bifate'}
      </Text>
      <Pressable accessibilityRole="button" style={s.apply} onPress={() => onApply(tree.filter(row => draft.has(row.id)).map(row => row.id))}>
        <Check size={17} color="#fff" /><Text style={s.applyText}>Aplică</Text>
      </Pressable>
    </View>
  </>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 46 },
  list: { flex: 1, minHeight: 0, borderTopWidth: 1, borderTopColor: '#e5eef7' },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  link: { minHeight: 40, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, gap: 6 },
  linkText: { fontFamily:'Inter-Medium', fontSize:13, color:blue },
  disabled: { opacity: .48 },
  vertical: { position: 'absolute', top: 0, bottom: 0, width: 1.5, backgroundColor: line },
  horizontal: { position: 'absolute', top: '50%', width: 12, height: 1.5, backgroundColor: line },
  arrow: { width: 33, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  option: { flexDirection: 'row', flex: 1, alignItems: 'center', gap: 8, minHeight: 42, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 8 },
  leaf: { marginLeft: 10 },
  highlight: { backgroundColor:'#ebf4ff' },
  box: { width: 20, height: 20, alignItems:'center', justifyContent:'center', borderRadius:6, borderWidth:1.5, borderColor:'#aec6df', backgroundColor:'#fff' },
  solid: { backgroundColor:blue, borderColor:blue },
  name: { flex:1, fontFamily:'Inter-Medium', fontSize:14, color:'#24435f' },
  parent: { fontFamily:'Inter-SemiBold' },
  blue: { color:blue },
  badge: { fontFamily:'Inter-Medium', fontSize:12, borderRadius:6, paddingVertical:2, paddingHorizontal:6, color:'#507090', backgroundColor:'#eaf1fa' },
  footer: { paddingTop:12, borderTopColor:'#e1ebf6', borderTopWidth:1 },
  apply: { flexDirection:'row', gap:7, alignItems:'center', justifyContent:'center', minHeight:45, borderRadius:12, backgroundColor:blue, paddingHorizontal:20 },
  applyText: { fontFamily:'Inter-SemiBold', color:'#fff', fontSize:15 },
  empty: { fontFamily:'Inter-Regular', fontSize:14, color:'#52718e', textAlign:'center', paddingVertical:24 },
});
