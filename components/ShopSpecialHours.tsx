import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ban, CalendarDays, ChevronDown, CircleMinus, Clock3, Pencil, Plus, Sparkles, Sun, Sunrise, Trash2, TreePalm, TreePine, X } from 'lucide-react-native';
import { Theme } from '@/constants/colors';
import { durations, hours, lastDay, moveStart, periodIcon, periodLabel, romanianTime, shortcuts, specialPreset, specialPreview, type Day, type SpecialHours } from '@/shared/phone';
import ShopScheduleIcons, { PeriodSymbol } from './ShopScheduleIcons';

const { brand, border, surface, text } = Theme.colors;
const { regular, semibold } = Theme.typography;
const icons = [Sun, Sunrise, TreePalm, TreePine, Sparkles];
type Field = 'start' | 'end' | 'from' | 'to';
type Editing = { index: number; row: SpecialHours; range: boolean; remove: boolean };
type Props = {
  week: Day[]; rows: SpecialHours[]; locked: boolean; busy: boolean; error: string;
  onSave: (index: number, row: SpecialHours | null) => Promise<boolean>;
};
const pad = (n: number) => String(n).padStart(2, '0');
const civilDate = (d: Date) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
const wallTime = (d: Date) => pad(d.getHours()) + ':' + pad(d.getMinutes());

export default function ShopSpecialHours({ week, rows, locked, busy, error, onSave }: Props) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [picker, setPicker] = useState<{ key: Field; date: Date; mode: 'date' | 'time' } | null>(null);
  const [history, setHistory] = useState(false);
  const [choosingIcon, setChoosingIcon] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const today = romanianTime().date;
  function show(index: number, row: SpecialHours, remove = false) {
    setAttempted(false);
    setEditing({ index, row, remove, range: row.start !== row.end });
  }
  function close() {
    setEditing(null);
    setPicker(null);
    setChoosingIcon(false);
  }
  function change(patch: Partial<SpecialHours>) {
    if (!editing) return;
    const row = patch.start ? moveStart(editing.row, patch.start) : { ...editing.row, ...patch };
    setEditing({ ...editing, row });
    setAttempted(false);
  }
  function applyPicker(date: Date) {
    if (picker) change({ [picker.key]: picker.mode === 'date' ? civilDate(date) : wallTime(date) });
    setPicker(null);
  }
  function field(key: Field, title: string) {
    if (!editing) return null;
    const value = editing.row[key];
    const isDate = key === 'start' || key === 'end';
    const mode = isDate ? 'date' : 'time';
    const display = isDate ? value.split('-').reverse().join('.') : value;
    const Icon = isDate ? CalendarDays : Clock3;
    return <View style={s.flex}>
      <Text style={s.label}>{title}</Text>
      {Platform.OS === 'web' ?
        <input aria-label={title} type={mode} value={value} min={key === 'end' ? editing.row.start : undefined}
          style={{ ...s.webInput, boxSizing: 'border-box', minWidth: 0, width: '100%', borderStyle: 'solid' }}
          onChange={event => change({ [key]: event.target.value })} /> :
        <Pressable accessibilityRole="button" accessibilityLabel={title + ', ' + display} style={s.field}
          onPress={() => setPicker({ key, mode, date: new Date(isDate ? value + 'T12:00:00' : '2026-01-12T' + value + ':00') })}>
          <Icon color={brand.primaryText} size={16} /><Text style={s.value}>{display}</Text>
        </Pressable>}
    </View>;
  }
  function option(label: string, active: boolean, action: () => void, Icon?: typeof Clock3) {
    return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={action}
      style={[s.flex, s.button, active && s.selected]}>
      {Icon && <Icon size={16} color={active ? brand.primaryText : text.secondary} />}
      <Text style={[s.buttonText, active && s.blue]}>{label}</Text>
    </Pressable>;
  }
  function item(row: SpecialHours, index: number) {
    const active = row.start <= today && today <= row.end;
    const name = row.label || 'Program special';
    const summary = name + ', ' + periodLabel(row);
    return <View key={row.start} style={[s.row, s.item, active && s.active]}>
      <PeriodSymbol row={row} size={25} />
      <View style={s.flex}>
        <Text style={s.title}>{name}</Text>
        <Text style={s.muted}>{active ? 'Azi · ' : ''}{periodLabel(row)}</Text>
        <Text style={[s.label, { color: row.open ? '#006d58' : '#9a4a0d' }]}>{hours(row)}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={'Editează ' + summary} disabled={locked}
        style={s.iconButton} onPress={() => show(index, row)}><Pencil color={brand.primaryText} size={17} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={'Șterge ' + summary} disabled={locked}
        style={s.iconButton} onPress={() => show(index, row, true)}><Trash2 color="#b6394a" size={18} /></Pressable>
    </View>;
  }
  const past = rows.filter(row => row.end < today);
  const input = editing && { ...editing.row, end: editing.range ? editing.row.end : editing.row.start,
    label: editing.row.label.trim(), ...(!editing.row.open && { from: '09:00', to: '14:00' }) };
  const preview = editing && input && (editing.remove ?
    { details: periodLabel(input) + ' · ' + hours(input), note: 'În aceste zile se va aplica programul obișnuit.', error: '' } :
    specialPreview(week, rows, editing.index, input));
  const symbol = input && periodIcon(input);
  const dismiss = () => {
    if (busy) return;
    if (choosingIcon) setChoosingIcon(false);
    else if (picker) setPicker(null);
    else close();
  };
  return <View style={s.card}>
    <View style={s.row}>
      <View style={s.icon}><CalendarDays size={19} color={brand.primaryText} /></View>
      <Text style={[s.heading, s.flex]}>Program special</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Adaugă perioadă" disabled={locked}
        onPress={() => show(-1, specialPreset())} style={[s.button, s.primary, locked && s.disabled]}>
        <Plus size={16} color="white" /><Text style={s.white}>Adaugă</Text>
      </Pressable>
    </View>
    <Text style={s.muted}>Setează zile libere sau alte ore de răspuns. Programul obișnuit revine automat.</Text>
    <View style={[s.row, s.wrap]}>
      {shortcuts.map((name, i) => {
        const Icon = icons[i];
        return <Pressable key={name} accessibilityRole="button" accessibilityLabel={name} disabled={locked}
          style={({ pressed }) => [s.button, s.chip, pressed && s.active]} onPress={() => {
            const preset = specialPreset(name);
            const match = rows.findIndex(p => p.start === preset.start && p.end === preset.end);
            show(match, rows[match] || preset);
          }}>
          <Icon size={16} color={brand.primaryText} /><Text style={s.value}>{name}</Text>
        </Pressable>;
      })}
    </View>
    <View style={s.row}><View style={s.dot} /><Text style={[s.flex, s.muted]}>În afara programului, indicatorul devine gri. Clienții pot suna și comanda în continuare.</Text></View>
    {rows.map((row, i) => row.end >= today && item(row, i))}
    {!!past.length && <>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: history }} style={s.button} onPress={() => setHistory(!history)}>
        <Text style={s.buttonText}>Perioade trecute ({past.length})</Text>
        <ChevronDown size={16} color={text.secondary} style={{ transform: [{ rotate: history ? '180deg' : '0deg' }] }} />
      </Pressable>
      {history && past.map(item).reverse()}
    </>}
    {editing && input && preview && <Modal transparent animationType="fade" onRequestClose={dismiss}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessibilityLabel="Închide fereastra" />
        <View style={s.modal}>
          {choosingIcon ? <ShopScheduleIcons selected={input.icon} onBack={dismiss} onChoose={icon => {
            change({ icon });
            setChoosingIcon(false);
          }} /> : <>
          <View style={[s.row, s.header]}>
            <View style={s.icon}><CalendarDays size={19} color={brand.primaryText} /></View>
            <View style={s.flex}>
              <Text style={s.heading}>{editing.remove ? 'Ștergi această perioadă?' : editing.index < 0 ? 'Program special nou' : 'Editează perioada'}</Text>
              <Text style={s.muted}>Ora României</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Închide" style={s.iconButton} onPress={dismiss}><X size={20} color={text.secondary} /></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
            {!editing.remove && !(picker && Platform.OS === 'ios') && <>
              <View style={[s.row, { alignItems: 'flex-end' }]}>
                <View style={s.flex}><Text style={s.label}>Denumire pe site <Text style={s.muted}>(opțional)</Text></Text>
                  <TextInput value={editing.row.label} onChangeText={label => change({ label })} style={[s.field, s.value]}
                    maxLength={48} accessibilityLabel="Denumire pe site" placeholder="Ex. Concediu de vară" placeholderTextColor={text.secondary} /></View>
                <View><Text style={s.label}>Iconiță</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={'Alege o iconiță · ' + (symbol?.name || 'Fără iconiță')}
                    style={[s.field, { backgroundColor:'#f6faff' }]} onPress={() => setChoosingIcon(true)}>
                    {symbol ? <PeriodSymbol row={input} /> : <Ban size={23} color={text.secondary} />}
                    <ChevronDown size={14} color={brand.primaryText} />
                  </Pressable>
                </View>
              </View>
              <View style={s.segment}>
                {option('O zi', !editing.range, () => setEditing({ ...editing, range: false }))}
                {option('Mai multe zile', editing.range, () => setEditing({ ...editing, range: true,
                  row: { ...input, end: editing.row.end > input.start ? editing.row.end : lastDay(input.start, 2) } }))}
              </View>
              <View style={s.row}>{field('start', editing.range ? 'Prima zi' : 'Data')}{editing.range && field('end', 'Ultima zi inclusă')}</View>
              {editing.range && <View style={[s.row, { gap: 5 }]}>
                {durations.map(n => {
                  const end = lastDay(input.start, n);
                  const selected = !!end && input.end === end;
                  return <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected }} disabled={!end}
                    style={[s.flex, s.button, s.duration, selected && s.durationOn]} onPress={() => change({ end })}>
                    <Text style={[s.muted, selected && s.blue]}>{n} zile</Text>
                  </Pressable>;
                })}
              </View>}
              <View style={s.segment}>
                {option('Închis', !input.open, () => change({ open: false }), CircleMinus)}
                {option('Alte ore', input.open, () => change({ open: true }), Clock3)}
              </View>
              {input.open && <View style={s.row}>{field('from', 'Deschidere')}{field('to', 'Închidere')}</View>}
            </>}
            {picker && <DateTimePicker value={picker.date} mode={picker.mode} is24Hour locale="ro-RO" themeVariant="light"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              minimumDate={picker.key === 'end' ? new Date(input.start + 'T00:00:00') : undefined}
              onChange={(event, date) => {
                if (!date || event.type !== 'set') setPicker(null);
                else if (Platform.OS === 'ios') setPicker({ ...picker, date });
                else applyPicker(date);
              }} />}
            {preview.error ? <Text accessibilityRole="alert" style={s.error}>{preview.error}</Text> :
              <View style={[s.active, s.preview]}>
                {!editing.remove && <Text style={s.muted}>Program afișat clienților</Text>}
                <View style={s.row}>
                  {symbol && <View style={s.symbol}><PeriodSymbol row={input} /></View>}
                  <View style={[s.flex, { gap: 3 }]}>
                    <Text style={[s.title, s.blue]}>{input.label || 'Program special'}</Text>
                    <Text style={s.value}>{preview.details}</Text>
                  </View>
                </View>
                <Text style={s.muted}>{preview.note}</Text>
              </View>}
            {attempted && !!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
          </ScrollView>
          <View style={[s.row, s.footer]}>
            <Pressable onPress={dismiss} disabled={busy} style={s.button} accessibilityRole="button">
              <Text style={s.buttonText}>Renunță</Text>
            </Pressable>
            {picker && Platform.OS === 'ios' ?
              <Pressable style={[s.flex, s.button, s.primary]} onPress={() => applyPicker(picker.date)} accessibilityRole="button">
                <Text style={s.white}>Aplică</Text>
              </Pressable> :
              <Pressable disabled={locked || !!preview.error} accessibilityRole="button"
                style={[s.flex, s.button, s.primary, editing.remove && s.danger, (locked || !!preview.error) && s.disabled]}
                onPress={async () => {
                  setAttempted(true);
                  if (await onSave(editing.index, editing.remove ? null : input)) close();
                }}>
                <Text style={s.white}>{busy ? 'Se salvează…' : editing.remove ? 'Șterge perioada' : 'Salvează perioada'}</Text>
              </Pressable>}
          </View>
          </>}
        </View>
      </KeyboardAvoidingView>
    </Modal>}
  </View>;
}

const s = StyleSheet.create({
  card: { padding: 14, gap: 10, borderWidth: 1, borderColor: border.default, borderRadius: 19, backgroundColor: surface.base },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexWrap: 'wrap', gap: 6 },
  icon: { width: 34, height: 34, borderRadius: 11, backgroundColor: surface.brandSoft, alignItems: 'center', justifyContent: 'center' },
  iconButton: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#f4f8fc', justifyContent: 'center', alignItems: 'center' },
  heading: { fontSize: 15, fontFamily: semibold, color: text.primary, letterSpacing: -.25 },
  title: { fontSize: 14, fontFamily: semibold, color: text.primary },
  muted: { fontSize: 12, fontFamily: regular, color: text.secondary, lineHeight: 18 },
  label: { fontSize: 12, fontFamily: semibold, color: text.primary },
  value: { fontSize: 13, fontFamily: regular, color: text.primary, fontVariant: ['tabular-nums'] },
  buttonText: { fontSize: 13, fontFamily: semibold, color: text.secondary, textAlign: 'center' },
  button: { minHeight: 40, flexDirection: 'row', gap: 5, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 9, borderRadius: 11 },
  primary: { backgroundColor: brand.primaryAction, paddingHorizontal: 12, minHeight: 44 },
  white: { fontFamily: semibold, fontSize: 13, color: '#fff', textAlign: 'center' },
  blue: { color: brand.primaryText },
  danger: { backgroundColor: '#b6293c' },
  disabled: { opacity: .48 },
  chip: { borderWidth: 1, borderColor: '#dce8f8', borderRadius: 22, backgroundColor: '#f8fbff', paddingHorizontal: 10 },
  dot: { width: 8, height: 8, backgroundColor: '#8b9db5', borderRadius: 4, marginHorizontal: 4 },
  duration: { borderWidth: 1, borderColor: border.default, paddingHorizontal: 3, minHeight: 36 },
  durationOn: { backgroundColor: surface.brandSoft, borderColor: '#88bcff' },
  item: { borderTopWidth: 1, borderColor: border.default, paddingTop: 10, gap: 6 },
  active: { backgroundColor: '#edf6ff', borderRadius: 12, padding: 10, borderTopWidth: 0 },
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 12, backgroundColor: '#0a284a75' },
  modal: { maxHeight: '94%', width: '100%', maxWidth: 454, borderRadius: 22, backgroundColor: surface.base, overflow: 'hidden' },
  header: { padding: 16, borderBottomWidth: 1, borderColor: border.default },
  body: { padding: 16, gap: 14 },
  footer: { padding: 13, borderTopWidth: 1, borderColor: border.default },
  field: { minHeight: 45, borderRadius: 11, marginTop: 6, borderWidth: 1, borderColor: '#cdddf1', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 6 },
  webInput: { minHeight: 45, borderRadius: 11, marginTop: 6, borderWidth: 1, borderColor: '#cdddf1', padding: 8, fontFamily: regular, fontSize: 13, color: text.primary },
  segment: { flexDirection: 'row', alignItems: 'stretch', padding: 4, backgroundColor: '#edf3fb', borderRadius: 14 },
  selected: { backgroundColor: '#fff', elevation: 1 },
  preview: { gap: 8, padding: 13 },
  symbol: { width: 41, height: 41, borderRadius: 12, backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center' },
  error: { fontSize: 13, color: '#aa2031', backgroundColor: '#fff0f2', padding: 12, borderRadius: 12, fontFamily: regular },
});
