import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';

export function ProductLabel({ icon: Icon, children, focused, required }: {
  icon: LucideIcon; children: string; focused?: boolean; required?: boolean;
}) {
  return <View style={s.labelRow}>
    <Icon size={16} color={focused ? '#0765d3' : '#4376ab'} strokeWidth={1.85} />
    <Text style={[s.label, focused && s.active]}>{children}{required && <Text style={s.required}> *</Text>}</Text>
  </View>;
}

export function ProductInput({ style, editable = true, onFocus, onBlur, invalid, ...props }:
  React.ComponentProps<typeof TextInput> & { invalid?: boolean }) {
  const [focused, setFocused] = useState(false);
  return <TextInput
    selectionColor="#1467c7" {...props} editable={editable}
    onFocus={event => { setFocused(true); onFocus?.(event); }}
    onBlur={event => { setFocused(false); onBlur?.(event); }}
    style={[s.input, style, !editable && s.inactive, focused && s.focused, invalid && s.invalid]}
  />;
}

const s = StyleSheet.create({
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 18 },
  label: { flexShrink: 1, color: '#193650', fontFamily: 'Inter-SemiBold', fontSize: 13, lineHeight: 18 },
  active: { color: '#0765d3' },
  required: { color: '#c5374e' },
  input: {
    minHeight: 46, minWidth: 0, borderWidth: 1, borderColor: '#cfdfee', borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 10, color: '#162f4b', backgroundColor: '#fff',
    fontFamily: 'Inter-Regular', fontSize: 14,
  },
  inactive: { color: '#526a84', backgroundColor: '#eef3f8' },
  focused: { borderColor: '#237ede', backgroundColor: '#fcfdff' },
  invalid: { borderColor: '#c5374e', backgroundColor: '#fff5f6' },
});
