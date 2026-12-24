import React from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Theme } from '@/constants/colors';
import { Monitor, MonitorSmartphone, Smartphone } from 'lucide-react-native';
import { devices, pages, type FloatingDevice, type PageKey, type PageVisibility } from '@/shared/phone';

const icons = { mobile: Smartphone, desktop: Monitor, both: MonitorSmartphone };

export function FloatingDevices({ value, disabled, onChange }: {
  value: FloatingDevice;
  disabled: boolean;
  onChange: (device: FloatingDevice) => void;
}) {
  return <View style={s.choices}>
    <Text style={s.deviceLabel}>Dispozitive cu buton flotant</Text>
    <View style={s.segments} accessibilityLabel="Dispozitive">
      {(Object.keys(devices) as FloatingDevice[]).map(key => {
        const Icon = icons[key];
        const active = value === key;
        return <Pressable key={key} accessibilityRole="button" aria-selected={active}
          accessibilityState={{ selected: active, disabled }} accessibilityLabel={devices[key]}
          disabled={disabled} onPress={() => onChange(key)}
          style={({ pressed }) => [s.option, active && s.selected, pressed && s.pressed]}>
          <Icon size={15} color={active ? Theme.colors.brand.primaryText : Theme.colors.text.secondary} />
          <Text style={[s.optionLabel, active && s.selectedText]}>{devices[key]}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

type Props = {
  values: PageVisibility;
  active: boolean;
  disabled: boolean;
  onToggle: (key: PageKey) => void;
};

export default function ShopFloatingPages({ values, active, disabled, onToggle }: Props) {
  const accent = '#0877eb';
  return <View style={s.group}>
    <View style={s.heading}>
      <Text style={s.title}>Afișarea butonului flotant</Text>
      <Text style={s.count}>{active ? `${pages.filter(({ key }) => values[key]).length} din ${pages.length}` : 'Buton inactiv'}</Text>
    </View>
    {pages.map(({ key, name, label, path }) => (
      <Pressable key={key} accessibilityRole="switch" accessibilityLabel={label}
        aria-checked={values[key]} accessibilityState={{ checked: values[key], disabled }}
        disabled={disabled} onPress={() => onToggle(key)}
        style={({ pressed }) => [s.row, pressed && s.pressed]}>
        <Svg width={18} height={18} viewBox="0 0 24 24" aria-hidden>
          <Path d={path} fill="none" stroke={values[key] ? accent : '#617996'} strokeWidth={1.8}
            strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
        <Text style={s.name}>{name}</Text>
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Switch value={values[key]} accessible={false} thumbColor="#fff"
            trackColor={{ true: accent, false: '#bdccdc' }}
            {...(Platform.OS === 'web' ? { activeThumbColor: '#fff', tabIndex: -1 } : {})} />
        </View>
      </Pressable>
    ))}
  </View>;
}

const s = StyleSheet.create({
  choices: { marginTop: 13, borderTopWidth: 1, borderTopColor: Theme.colors.border.default, paddingTop: 12, gap: 8 },
  deviceLabel: { color: Theme.colors.text.secondary, fontSize: 12, fontFamily: Theme.typography.regular },
  segments: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 13, backgroundColor: '#eef4fb' },
  option: { flex: 1, borderWidth: 1, borderColor: 'transparent', flexDirection: 'row', gap: 5, minHeight: 39, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  optionLabel: { flexShrink: 1, fontFamily: Theme.typography.semibold, fontSize: 12, textAlign: 'center', color: Theme.colors.text.secondary },
  selected: { backgroundColor: 'white', borderColor: '#d9e7fa' },
  selectedText: { color: Theme.colors.brand.primaryText },
  group: { marginTop: 13, borderTopWidth: 1, borderTopColor: Theme.colors.border.default, paddingTop: 13 },
  heading: { flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 5 },
  title: { flex: 1, color: Theme.colors.text.primary, fontFamily: Theme.typography.semibold, fontSize: 14 },
  count: { color: Theme.colors.text.secondary, fontSize: 11, fontFamily: Theme.typography.regular },
  row: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 5 },
  name: { flex: 1, color: Theme.colors.text.primary, fontFamily: Theme.typography.regular, fontSize: 13 },
  pressed: { opacity: 0.65 },
});
