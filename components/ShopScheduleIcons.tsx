import React, { useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { ArrowLeft, Ban, Check, Search, Sparkles } from 'lucide-react-native';
import { Theme } from '@/constants/colors';
import { findScheduleIcons, periodIcon, scheduleGroups, scheduleIconSvg, type ScheduleIcon, type SpecialHours } from '@/shared/phone';

const { brand, border, surface, text } = Theme.colors;
const { regular, semibold } = Theme.typography;

export function PeriodSymbol({ row, size = 27 }: { row: SpecialHours; size?: number }) {
  const symbol = periodIcon(row);
  return symbol ? <SvgXml xml={scheduleIconSvg(symbol.id)} width={size} height={size} /> : null;
}

type Props = {
  selected?: string;
  onChoose: (id?: string) => void;
  onBack: () => void;
};

export default function ShopScheduleIcons({ selected, onChoose, onBack }: Props) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState(scheduleGroups[0]);
  const list = useRef<FlatList<ScheduleIcon>>(null);
  const items = findScheduleIcons(query, group);
  function option(label: string, active: boolean, onPress: () => void, Icon?: typeof Sparkles) {
    return <Pressable key={label} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }}
      style={({ pressed }) => [s.option, (active || pressed) && s.highlight]}>
      {Icon && <Icon size={16} color={active ? brand.primaryText : text.secondary} />}
      <Text style={[s.optionText, active && s.blue]}>{label}</Text>
    </Pressable>;
  }
  return <View style={s.wrap}>
    <View style={s.header}>
      <Pressable style={s.back} accessibilityRole="button" accessibilityLabel="Înapoi la perioadă" onPress={onBack}>
        <ArrowLeft size={20} color={brand.primaryText} />
      </Pressable>
      <View style={s.flex}>
        <Text style={s.heading}>Alege o iconiță</Text>
        <Text style={s.muted}>Se va vedea lângă program, pe site.</Text>
      </View>
    </View>
    <View style={s.search}>
      <Search size={17} color={text.secondary} />
      <TextInput value={query} onChangeText={value => {
        setQuery(value);
        list.current?.scrollToOffset({ offset: 0, animated: false });
      }} accessibilityLabel="Caută o iconiță" placeholder="Sărbătoare, dată sau simbol" placeholderTextColor={text.secondary}
        autoCorrect={false} clearButtonMode="while-editing" style={[s.flex, s.input]} />
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.tabs} keyboardShouldPersistTaps="handled">
      {scheduleGroups.map(name => option(name, group === name, () => {
        setGroup(name);
        list.current?.scrollToOffset({ offset: 0, animated: false });
      }))}
    </ScrollView>
    <FlatList ref={list} data={items} keyExtractor={item => item.id} numColumns={3} initialNumToRender={15}
      style={s.list} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      ListEmptyComponent={<Text style={[s.muted, s.empty]}>Niciun rezultat. Încearcă alt cuvânt sau alege „Toate”.</Text>}
      renderItem={({ item }) => {
        const chosen = item.id === selected;
        return <View style={s.cell}>
          <Pressable accessibilityRole="button" accessibilityLabel={item.name} accessibilityState={{ selected: chosen }}
            onPress={() => onChoose(item.id)} style={({ pressed }) => [s.tile, (chosen || pressed) && s.chosen]}>
            <SvgXml xml={scheduleIconSvg(item.id)} width={31} height={31} />
            <Text style={s.name}>{item.name}</Text>
            {chosen && <View style={s.check}><Check size={12} color="#fff" strokeWidth={3} /></View>}
          </Pressable>
        </View>;
      }} />
    <View style={s.footer}>
      {option('Automat', !selected, () => onChoose(), Sparkles)}
      {option('Fără iconiță', selected === 'none', () => onChoose('none'), Ban)}
    </View>
  </View>;
}

const s = StyleSheet.create({
  wrap: { flexShrink: 1, padding: 14, gap: 10 },
  flex: { flex: 1, minWidth: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  back: { backgroundColor: surface.brandSoft, width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  heading: { color: text.primary, fontFamily: semibold, fontSize: 17, letterSpacing: -.3, marginBottom: 3 },
  muted: { color: text.secondary, fontFamily: regular, fontSize: 12, lineHeight: 18 },
  search: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: border.default, borderRadius: 13 },
  input: { fontSize: 14, minHeight: 42, color: text.primary, fontFamily: regular },
  tabs: { flexGrow: 0, flexShrink: 0, marginHorizontal: -4 },
  option: { minHeight: 39, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10, borderRadius: 18 },
  highlight: { backgroundColor: surface.brandSoft },
  optionText: { color: text.secondary, fontFamily: semibold, fontSize: 12 },
  blue: { color: brand.primaryText },
  list: { flexGrow: 0, flexShrink: 1, height: 416, marginHorizontal: -4 },
  cell: { width: '33.333%', padding: 4 },
  tile: { flex: 1, minHeight: 94, alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 15, padding: 4, backgroundColor: '#f8fbff', borderWidth: 1, borderColor: '#dfebf8' },
  name: { color: text.primary, fontSize: 12, fontFamily: regular, textAlign: 'center' },
  chosen: { backgroundColor: surface.brandSoft, borderColor: '#3e97ff' },
  check: { position: 'absolute', top: 4, right: 4, padding: 3, backgroundColor: brand.primaryAction, borderRadius: 10 },
  empty: { padding: 18, textAlign: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, borderColor: border.default },
});
