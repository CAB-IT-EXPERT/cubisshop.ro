import React from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type LucideIcon, X } from 'lucide-react-native';

export const blue = '#0965cf';
export const ink = '#14324e';
export const muted = '#58708a';
export const border = '#d7e4f0';
export const green = '#087650';
export const inactive = '#776795';
export const red = '#b13651';

export function Metric({ Icon, label, value, color }: { Icon: LucideIcon; label: string; value: number | string; color: string }) {
  return <View style={styles.metric}>
    <View style={styles.metricHeading}><Icon size={15} color={color} /><Text style={styles.metricLabel}>{label}</Text></View>
    <Text style={styles.metricValue}>{value}</Text>
  </View>;
}

export const panel = { backgroundColor: '#fff', borderColor: border, borderWidth: 1, borderRadius: 16 } as const;
export const centered = { alignItems: 'center', justifyContent: 'center' } as const;
// Native uses Expo's registered font name. Standalone web previews can render
// before the font files load, so always provide an explicit sans-serif fallback.
export function recordFont(weight: 'Regular' | 'Medium' | 'SemiBold' | 'Bold') {
  const name = `Inter-${weight}`;
  return Platform.OS === 'web' ? `${name}, system-ui, "Segoe UI", Arial, sans-serif` : name;
}
const caption = { fontFamily: recordFont('Regular'), fontSize: 12, lineHeight: 17, color: muted } as const;
const heading = { fontFamily: recordFont('SemiBold'), fontSize: 15, lineHeight: 20, color: ink } as const;
export const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 920, alignSelf: 'center', padding: 12, gap: 10 },
  metrics: { ...panel, gap: 10, paddingVertical: 11 },
  wide: { flexDirection: 'row' },
  metricRow: { flexDirection: 'row', flexGrow: 1, gap: 4, paddingHorizontal: 10 },
  metric: { flex: 1, gap: 3, alignItems: 'center' },
  metricHeading: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metricLabel: { ...caption, flexShrink: 1, textAlign: 'center' },
  metricValue: { ...heading, textAlign: 'center', fontVariant: ['tabular-nums'] },
  caption, heading,
  blue: { color: blue },
  toolbar: { ...panel, gap: 8, padding: 9 },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  search: { ...panel, flexDirection: 'row', flex: 1, alignItems: 'center', gap: 7, minHeight: 46, borderRadius: 12, backgroundColor: '#f7fafd', paddingHorizontal: 10 },
  focused: { borderColor: '#2581e6', backgroundColor: 'white' },
  input: { flex: 1, minWidth: 0, color: ink, fontFamily: caption.fontFamily, fontSize: 13, paddingVertical: 9, paddingHorizontal: 0 },
  clear: { ...centered, width: 30, height: 40, marginRight: -6 },
  refresh: { ...centered, width: 44, height: 44, borderRadius: 12, backgroundColor: '#edf5ff' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', padding: 3, gap: 2, backgroundColor: '#f2f6fb', borderRadius: 12 },
  filter: { ...centered, flexDirection: 'row', flexGrow: 1, minHeight: 38, gap: 4, paddingHorizontal: 3, borderRadius: 9, borderWidth: 1, borderColor: 'transparent' },
  filterLabel: { ...caption, fontFamily: heading.fontFamily, color: '#49627c' },
  chosen: { borderColor: '#c4daf3', backgroundColor: 'white' },
  results: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 3, marginTop: 2 },
  card: { ...panel, paddingVertical: 10, paddingHorizontal: 12, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  grow: { flex: 1, minWidth: 0, gap: 2 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 9 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  statusLabel: { ...caption, fontFamily: heading.fontFamily, fontSize: 11 },
  name: { ...heading, fontSize: 14, lineHeight: 19 },
  narrowRow: { gap: 5 },
  cardBottom: { paddingTop: 8, borderTopColor: '#e6edf5', borderTopWidth: 1 },
  open: { ...centered, width: 34, height: 36, borderRadius: 10, backgroundColor: '#edf5ff' },
  state: { ...panel, ...centered, minHeight: 180, padding: 20, gap: 10 },
  stateText: { ...caption, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  error: { ...caption, color: '#ae273e', textAlign: 'center' },
  retry: { ...centered, minHeight: 42, borderRadius: 11, backgroundColor: '#edf5ff', paddingHorizontal: 16 },
  retryText: { ...heading, fontSize: 13, color: blue },

  label: { ...caption, color: ink, fontFamily: recordFont('Medium') },
  avatar: { ...centered, width: 38, height: 38, borderRadius: 12, backgroundColor: '#edf5ff' },
  initials: { ...heading, color: blue, fontSize: 14 },
  failed: { ...caption, color: red },
  backdrop: { flex: 1, ...centered, backgroundColor: 'rgba(11,32,55,0.42)' },
  bottom: { justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '96%', backgroundColor: 'white', overflow: 'hidden', borderRadius: 22 },
  bottomSheet: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, maxWidth: '100%' },
  sheetHead: { backgroundColor: '#f5faff', padding: 14, borderBottomColor: border, borderBottomWidth: 1 },
  title: { ...heading, fontSize: 18, lineHeight: 23 },
  close: { ...panel, ...centered, width: 42, height: 42, borderRadius: 12 },
  sheetContent: { padding: 16, gap: 16 },
  stateRow: { ...panel, backgroundColor: '#f6faff', flexDirection: 'row', alignItems: 'center', padding: 12, gap: 8 },
  group: { gap: 13 },
  factIcon: { ...centered, width: 34, height: 34, borderRadius: 11, backgroundColor: '#edf5ff' },
  alert: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 12, borderRadius: 14, backgroundColor: '#fff5f6', borderColor: '#f3cbd3', borderWidth: 1 },
});

type ActionProps = {
  label: string; Icon?: LucideIcon; onPress: () => void; primary?: boolean;
  danger?: boolean; compact?: boolean; busy?: boolean; disabled?: boolean;
};
export function Action({ label, Icon, onPress, primary, danger, compact, busy, disabled }: ActionProps) {
  const color = primary ? 'white' : danger ? red : blue;
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    disabled={busy || disabled} style={[ui.action, primary && { backgroundColor: danger ? red : blue, borderColor: 'transparent' },
      compact && ui.iconOnly, (disabled || busy) && { opacity: 0.6 }]}>
    {busy ? <ActivityIndicator size="small" color={color} /> : Icon && <Icon size={17} color={color} />}
    {!compact && <Text style={[styles.retryText, { color }]}>{label}</Text>}
  </TouchableOpacity>;
}

type SheetProps = {
  title: string; Icon: LucideIcon; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode;
  tabs?: React.ReactNode; error?: string; busy?: boolean; danger?: boolean; editing?: boolean; step?: number;
  onShow?: () => void;
};

export function Sheet({ title, Icon, onClose, children, footer, tabs, error, busy, danger, editing, step, onShow }: SheetProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const narrow = width < 600;
  return <Modal visible transparent animationType="fade" onShow={onShow} onRequestClose={() => { if (!busy) onClose(); }}>
    <KeyboardAvoidingView style={[styles.backdrop, narrow && styles.bottom, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} disabled={busy || editing} accessible={false} />
      <View accessibilityViewIsModal style={[styles.sheet, narrow && styles.bottomSheet, { paddingBottom: narrow ? insets.bottom : 0 }]}>
        <View style={[styles.sheetHead, styles.row]}>
          <View style={[styles.avatar, { backgroundColor: danger ? '#ffebf0' : '#e1efff' }]}><Icon size={20} color={danger ? red : blue} /></View>
          <Text style={[styles.title, styles.grow]}>{title}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Închide" style={styles.close} disabled={busy} onPress={onClose}>
            <X size={19} color={ink} />
          </TouchableOpacity>
        </View>
        {tabs}
        <ScrollView key={step} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={false}
          contentContainerStyle={styles.sheetContent} style={{ flexShrink: 1 }}>
          <View pointerEvents={busy ? 'none' : 'auto'} style={styles.group}>{children}</View>
        </ScrollView>
        {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
        {!!footer && <View style={ui.footer}>{footer}</View>}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

export const ui = StyleSheet.create({
  action: { ...centered, ...panel, gap: 6, flexDirection: 'row', borderRadius: 12, paddingHorizontal: 12, minHeight: 44 },
  iconOnly: { width: 44, paddingHorizontal: 0 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: border },
  error: { ...styles.error, padding: 10, backgroundColor: '#fff3f6' },
  block: { gap: 7 },
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  line: { paddingVertical: 8, borderTopColor: '#e6edf5', borderTopWidth: 1 },
  field: { ...panel, ...styles.input, flex: undefined, minHeight: 46, borderRadius: 12, paddingHorizontal: 11, backgroundColor: '#f9fbfe', fontSize: 14 },
});
