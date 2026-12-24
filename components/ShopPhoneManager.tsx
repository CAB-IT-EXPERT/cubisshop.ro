import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { CalendarDays, Check, Clock3, Copy, Eye, House, Layers, Monitor, MonitorSmartphone, Pencil, PhoneCall, Smartphone } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SvgXml } from 'react-native-svg';
import { Theme } from '@/constants/colors';
import { shopApi, SHOP_API_BASE } from '@/services/shopApi';
import { createEditor, days, placements, placementPreview, todayLabel, options, request, validDay, type PhoneState } from '@/shared/phone';
import { validPhone } from '@/shared/whatsapp';

const { brand, border, surface, text } = Theme.colors;
const { regular, semibold, bold } = Theme.typography;
const icons: Record<string, typeof Monitor> = { mobile: Smartphone, desktop: Monitor, both: MonitorSmartphone, home: House, all: Layers };
type Picker = { index: number; key: 'from' | 'to'; date: Date };

function PhoneSwitch({ label, hint, value, disabled, onToggle, children }: {
  label: string; hint?: string; value: boolean; disabled: boolean; onToggle: () => void; children?: React.ReactNode;
}) {
  const progress = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    const motion = Animated.timing(progress, { toValue: value ? 1 : 0, duration: 170, useNativeDriver: Platform.OS !== 'web' });
    motion.start();
    return () => motion.stop();
  }, [value, progress]);
  return <Pressable accessibilityRole="switch" aria-checked={value} accessibilityState={{ checked: value, disabled }}
    accessibilityLabel={label} accessibilityHint={hint} disabled={disabled} onPress={onToggle}
    style={({ pressed }) => [children ? s.place : s.flip, (pressed || disabled) && s.pressed]}>
    {children}
    <View style={[s.track, value && s.on]}>
      <Animated.View style={[s.thumb, { transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) }] }]} />
    </View>
  </Pressable>;
}

export default function ShopPhoneManager({ token, onConfigure }: { token: string; onConfigure: () => void }) {
  const editor = useRef<ReturnType<typeof createEditor> | null>(null);
  const [state, setState] = useState<PhoneState | null>(null);
  const [picker, setPicker] = useState<Picker | null>(null);
  const narrow = useWindowDimensions().width < 370;

  useEffect(() => {
    const model = createEditor({
      settings: draft => request(SHOP_API_BASE, token, draft),
      company: () => shopApi.getCompanySettings(token),
    }, setState);
    editor.current = model;
    void model.load();
    return () => { editor.current = null; model.dispose(); };
  }, [token]);

  const feedback = state?.error ? (
    <View style={[s.card, s.message]}>
      <Text accessibilityRole="alert" style={s.error}>{state.error}</Text>
      {(!state.draft || state.conflict) && <Pressable accessibilityRole="button" onPress={() => void editor.current?.load()} style={s.secondary}>
        <Text style={s.action}>Reîncarcă</Text>
      </Pressable>}
    </View>
  ) : null;
  if (!state?.draft) return <View style={s.page}>{feedback || <ActivityIndicator color={brand.primaryAction} />}</View>;
  const { draft, phone, busy, dirty, conflict, invalid, saved } = state;
  const locked = busy || conflict;
  const cannotSave = locked || invalid >= 0 || !dirty;
  const setTime = (index: number, key: 'from' | 'to', value: string) => editor.current?.day(index, { [key]: value });
  const applyTime = (date: Date) => {
    if (!picker) return;
    const value = [date.getHours(), date.getMinutes()].map(n => String(n).padStart(2, '0')).join(':');
    setTime(picker.index, picker.key, value);
    setPicker(null);
  };
  const timeControl = (index: number, key: 'from' | 'to') => {
    const day = draft.week[index];
    const label = days[index] + (key === 'from' ? ' – deschidere' : ' – închidere');
    const style = [s.time, !validDay(day) && s.badTime];
    if (Platform.OS === 'web') {
      return <TextInput value={day[key]} editable={!locked} selectTextOnFocus accessibilityLabel={label}
        style={[...style, s.value]} maxLength={5} keyboardType="number-pad" onChangeText={value => {
          const digits = value.replace(/\D/g, '').slice(0, 4);
          setTime(index, key, digits.length > 2 ? digits.slice(0, 2) + ':' + digits.slice(2) : digits);
        }} />;
    }
    return <Pressable accessibilityRole="button" accessibilityLabel={label + ' ' + day[key]}
      disabled={locked} style={({ pressed }) => [...style, pressed && s.pressed]} onPress={() => {
        const [h, m] = day[key].split(':').map(Number);
        setPicker({ index, key, date: new Date(2026, 0, 12, h, m) });
      }}>
      <Text style={s.value}>{day[key]}</Text>
    </Pressable>;
  };
  return <>
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    <LinearGradient style={s.contact} colors={['#092e68', '#0056c9', '#049bea']} start={{ x: 0, y: 0 }} end={{ x: 1, y: .8 }}>
      <View pointerEvents="none" style={s.rings}><View style={s.ring} /></View>
      <View style={s.row}>
        <View style={s.mark}><PhoneCall size={22} color="#fff" /></View>
        <View style={s.copy}>
          <Text style={s.caption}>Telefonul firmei</Text>
          <Text selectable adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={1} style={[s.number, narrow && { fontSize: 15 }]}>{phone || 'Necompletat'}</Text>
          <View style={s.today}><Clock3 size={12} color="#d9efff" /><Text style={s.caption}>{todayLabel(draft.week)}</Text></View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={phone ? 'Modifică' : 'Adaugă'} accessibilityHint="Deschide câmpul Telefon din Datele firmei"
          disabled={busy || dirty} onPress={onConfigure} style={({ pressed }) => [s.edit, (pressed || busy || dirty) && s.pressed]}>
          <Pencil size={narrow ? 18 : 14} color={brand.primaryText} />{!narrow && <Text style={s.action}>{phone ? 'Modifică' : 'Adaugă'}</Text>}
        </Pressable>
      </View>
      {!validPhone(phone) && <Text style={s.notice}>Pentru apel direct, completează un număr valid în Datele firmei.</Text>}
    </LinearGradient>
    <View style={s.card}>
      <View style={s.heading}>
        <View style={s.icon}><Eye color={brand.primaryText} size={18} /></View><Text style={s.title}>Afișare pe site</Text>
        <Text style={s.small}>{placements.filter(p => draft[p.key]).length} din {placements.length} active</Text>
      </View>
      {placements.map(({ key, name, hint }) => (
        <PhoneSwitch key={key} label={name} hint={hint} value={draft[key]} disabled={locked} onToggle={() => editor.current?.toggle(key)}>
          <View style={s.example}><SvgXml xml={placementPreview(key, draft[key])} width={49} height={36} /></View>
          <View style={s.copy}><Text style={s.label}>{name}</Text><Text style={s.small}>{hint}</Text></View>
        </PhoneSwitch>
      ))}
      {draft.floating && <View style={s.choices}>
        {options.map(({ key, name, choices }) => <View key={key} style={s.segments} accessibilityLabel={name}>
          {Object.entries(choices).map(([value, label]) => {
            const Icon = icons[value];
            const active = draft[key] === value;
            return <Pressable key={value} accessibilityRole="button" aria-selected={active} accessibilityState={{ selected: active, disabled: locked }}
              accessibilityLabel={label} disabled={locked} onPress={() => editor.current?.choose(key, value)}
              style={({ pressed }) => [s.option, active && s.selected, pressed && s.pressed]}>
              <Icon size={15} color={active ? brand.primaryText : text.secondary} />
              <Text style={[s.optionLabel, active && s.selectedText]}>{label}</Text>
            </Pressable>;
          })}
        </View>)}
      </View>}
    </View>
    <View style={s.card}>
      <View style={s.heading}><View style={s.icon}><CalendarDays color={brand.primaryText} size={18} /></View><Text style={s.title}>Program de lucru</Text><Text style={s.small}>Ora României</Text></View>
      {draft.week.map((day, i) => <View key={days[i]}>
        <View style={s.day}>
          <PhoneSwitch label={'Deschis ' + days[i].toLowerCase()} disabled={locked}
            value={day.open} onToggle={() => editor.current?.day(i, { open: !day.open })} />
          <Text style={[s.label, s.copy]}>{days[i]}</Text>
          {day.open ? <View style={s.times}>{timeControl(i, 'from')}<Text style={s.small}>–</Text>{timeControl(i, 'to')}</View>
            : <Text style={s.closed}>Închis</Text>}
        </View>
        {!validDay(day) && <Text style={s.error}>Alege ora de închidere după ora de deschidere.</Text>}
      </View>)}
      <Pressable style={({ pressed }) => [s.secondary, (pressed || locked) && s.pressed]} accessibilityRole="button"
        disabled={locked || !validDay(draft.week[0])} onPress={() => editor.current?.weekdays()}>
        <Copy size={16} color={brand.primaryText} /><Text style={s.action}>Copiază programul de luni până vineri</Text>
      </Pressable>
    </View>
    </ScrollView>
    {feedback}
    {saved && <Text accessibilityLiveRegion="polite" style={s.success}>Programul și afișarea au fost salvate.</Text>}
    {dirty && !conflict && <View style={[s.row, s.actions]}>
      <Pressable accessibilityRole="button" disabled={busy} style={s.secondary} onPress={() => editor.current?.reset()}>
        <Text style={s.action}>Renunță</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={cannotSave} style={({ pressed }) => [s.save, (pressed || cannotSave) && s.pressed]} onPress={() => void editor.current?.save()}>
        <Check size={18} color="white" /><Text style={s.saveText}>{busy ? 'Se salvează…' : 'Salvează'}</Text>
      </Pressable>
    </View>}
    {picker && Platform.OS === 'android' && <DateTimePicker value={picker.date} mode="time" is24Hour
      onChange={(event, date) => event.type === 'set' && date ? applyTime(date) : setPicker(null)} />}
    {picker && Platform.OS === 'ios' && <Modal transparent animationType="fade" onRequestClose={() => setPicker(null)}>
      <View style={s.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setPicker(null)} accessibilityLabel="Închide" />
        <View style={[s.card, s.dialog]}>
          <Text style={[s.title, { flex: 0 }]}>{days[picker.index]} · {picker.key === 'from' ? 'Deschidere' : 'Închidere'}</Text>
          <DateTimePicker value={picker.date} mode="time" display="spinner" themeVariant="light" locale="ro-RO"
            onChange={(_, date) => { if (date) setPicker({ ...picker, date }); }} />
          <View style={s.row}>
            <Pressable accessibilityRole="button" style={s.secondary} onPress={() => setPicker(null)}><Text style={s.action}>Renunță</Text></Pressable>
            <Pressable accessibilityRole="button" style={s.save} onPress={() => applyTime(picker.date)}><Text style={s.saveText}>Aplică</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>}
  </>;
}

const s = StyleSheet.create({
  page: { padding: 12, gap: 12, width: '100%', maxWidth: 645, alignSelf: 'center', paddingBottom: 18 },
  actions: { paddingHorizontal: 13, paddingVertical: 9, backgroundColor: surface.base, borderTopColor: border.default, borderTopWidth: 1 },
  card: { paddingHorizontal: 14, paddingBottom: 10, borderWidth: 1, borderColor: border.default, borderRadius: 19, backgroundColor: surface.base },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  contact: { padding: 15, borderRadius: 19, overflow: 'hidden' },
  rings: { width: 204, height: 204, position: 'absolute', top: -116, right: -24, borderRadius: 102, borderWidth: 18, borderColor: '#ffffff0d', backgroundColor: '#ffffff0c', padding: 17 },
  ring: { flex: 1, borderRadius: 90, borderWidth: 1, borderColor: '#ffffff35', backgroundColor: '#00286722' },
  mark: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff19', borderWidth: 1, borderColor: '#ffffff46', borderRadius: 13 },
  caption: { color: '#e1f3ff', fontSize: 11, lineHeight: 16, fontFamily: regular },
  notice: { color: 'white', lineHeight: 17, fontFamily: regular, fontSize: 12, marginTop: 9 },
  today: { flexDirection: 'row', gap: 5, alignItems: 'center', marginTop: 1 },
  number: { color: 'white', fontFamily: bold, fontSize: 17, letterSpacing: -.25, fontVariant: ['tabular-nums'] },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  small: { color: text.secondary, fontSize: 11, lineHeight: 16, fontFamily: regular },
  edit: { minWidth: 40, minHeight: 40, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, borderRadius: 11, backgroundColor: 'white', paddingHorizontal: 10 },
  action: { fontSize: 12, color: brand.primaryText, fontFamily: bold, flexShrink: 1, textAlign: 'center' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 12 },
  title: { flex: 1, color: text.primary, fontFamily: bold, fontSize: 15, letterSpacing: -.25 },
  label: { fontSize: 13, fontFamily: semibold, color: text.primary },
  place: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderColor: '#eaf1fa', paddingVertical: 11, minHeight: 62 },
  icon: { backgroundColor: surface.brandSoft, width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  example: { width: 53, height: 41, backgroundColor: '#eff6ff', borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  flip: { width: 44, minHeight: 44, justifyContent: 'center' },
  track: { width: 42, height: 24, borderRadius: 12, padding: 3, backgroundColor: '#c5d2e2' },
  on: { backgroundColor: '#0877eb' },
  thumb: { width: 18, height: 18, borderRadius: 9, backgroundColor: 'white' },
  choices: { gap: 7, marginBottom: 3 },
  segments: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 13, backgroundColor: '#eef4fb' },
  option: { flex: 1, backgroundColor: 'transparent', borderWidth: 1, borderColor: 'transparent', flexDirection: 'row', gap: 5, minHeight: 39, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  optionLabel: { flexShrink: 1, fontFamily: semibold, fontSize: 12, textAlign: 'center', color: text.secondary },
  selected: { backgroundColor: 'white', borderColor: '#d9e7fa' },
  selectedText: { color: brand.primaryText },
  day: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 52, borderTopWidth: 1, borderColor: '#eaf1fa' },
  times: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  time: { width: 60, minHeight: 38, backgroundColor: '#f6faff', borderRadius: 10, borderWidth: 1, borderColor: '#d8e6f8', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 0 },
  badTime: { borderColor: '#dc6876', backgroundColor: '#fff7f9' },
  value: { textAlign: 'center', fontVariant: ['tabular-nums'], fontFamily: semibold, fontSize: 13, color: text.primary },
  closed: { marginRight: 7, fontSize: 12, color: text.secondary, fontFamily: regular },
  secondary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, gap: 7, backgroundColor: surface.brandSoft, borderRadius: 12, minHeight: 44 },
  save: { flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', backgroundColor: brand.primaryAction, justifyContent: 'center', gap: 8, borderRadius: 13 },
  saveText: { fontSize: 14, fontFamily: bold, color: 'white' },
  pressed: { opacity: .53 },
  error: { marginVertical: 6, color: Theme.colors.state.error, fontFamily: regular, fontSize: 12, lineHeight: 18 },
  success: { color: '#08774f', textAlign: 'center', padding: 12, fontSize: 13, fontFamily: semibold },
  message: { paddingTop: 9, gap: 6 },
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 14, backgroundColor: '#051d4166' },
  dialog: { padding: 18, width: '100%', maxWidth: 390, gap: 10 },
});
