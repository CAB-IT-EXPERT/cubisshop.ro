import React from 'react';
import { StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { ArrowDown, ArrowUp, RotateCcw, Star } from 'lucide-react-native';
import { SvgXml } from 'react-native-svg';
import type { ShopPaymentSettings, ShopShippingPaymentRules } from '@/services/shopApi';
import { changeShippingPayment, shipping, type ShippingChange } from '@/shared/payments';

type Props = {
  settings: ShopPaymentSettings | null;
  name: string;
  rules?: ShopShippingPaymentRules;
  onChange: (rules: ShopShippingPaymentRules | undefined) => void;
};

const blue = '#0864C8';
export function ShippingPayments({ settings, name, rules, onChange }: Props) {
  if (!settings) return <Text style={s.warning}>Nu am putut încărca metodele de plată. Reîncarcă pagina de livrări.</Text>;
  const view = shipping(settings, name, rules);
  return <View style={s.container}>
    <View style={s.line}>
      <Text style={s.title}>Metode de plată</Text>
      <Text style={s.count}>{view.visible.length} din {view.rows.length} active</Text>
    </View>
    <Text style={s.help}>Alege ordinea și plata implicită pentru această livrare. Titlul va apărea în magazin, pe comandă și în e-mailuri.</Text>
    {!settings.shipping_rules_supported && <Text style={s.warning}>Previzualizare. Pentru salvarea setărilor de plată trebuie actualizat API-ul.</Text>}
    {view.rows.map((row, i) => {
      const selected = row === view.selected;
      const change = (patch: ShippingChange) => onChange(changeShippingPayment(rules, view.rows, row.value, patch));
      return <View key={row.value} style={[s.card, row.enabled && s.active]}>
        <View style={s.line}>
          <View style={s.symbol} accessible={false}>
            <SvgXml xml={row.icon.svg} width={row.id === 'google_pay' ? 58 : 38} height={row.id === 'google_pay' ? 39 : 27} />
          </View>
          <Text style={s.method}>{row.title}</Text>
          <Switch accessibilityLabel={row.title} value={row.enabled} disabled={!row.active}
            onValueChange={enabled => change({ enabled })} trackColor={{true:'#0875ED',false:'#BDCEE2'}} thumbColor="#fff" />
        </View>
        {row.enabled && <>
          <View style={s.line}>
            <Text style={s.hint}>Titlu în magazin</Text>
            <TouchableOpacity accessibilityRole="button" disabled={!row.custom} style={s.reset}
              onPress={() => change({ label:'' })} accessibilityLabel={'Titlu automat pentru ' + row.title}>
              <RotateCcw size={13} color={blue} /><Text style={s.link}>Automat</Text>
            </TouchableOpacity>
          </View>
          <TextInput value={row.custom} onChangeText={value => change({ label:value.replace(/[\r\n]/g, ' ') })}
            maxLength={120} multiline submitBehavior="blurAndSubmit" accessibilityLabel={'Titlu în magazin pentru ' + row.title}
            style={s.input} placeholder={row.fallback} placeholderTextColor="#486887" />
        </>}
        {!row.active && <Text style={s.help}>Oprită în „Metode de plată”. Activeaz-o acolo pentru a o folosi aici.</Text>}
        <View style={s.line}>
          {row.enabled ? <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected }}
            accessibilityLabel={'Implicită pentru această livrare · ' + row.title}
            onPress={() => change({ preferred: view.preferred !== row })}
            style={[s.action, s.prefer, selected && s.preferred]}>
            <Star size={15} color={blue} fill={selected ? blue : 'transparent'} />
            <Text style={s.link}>{selected ? 'Implicită' : 'Setează implicită'}</Text>
          </TouchableOpacity> : <Text style={s.hint}>Inactivă</Text>}
          {([-1, 1] as const).map(delta => {
            const disabled = !view.rows[i + delta];
            const Arrow = delta === -1 ? ArrowUp : ArrowDown;
            return <TouchableOpacity key={delta} accessibilityRole="button" disabled={disabled}
              accessibilityLabel={(delta === -1 ? 'Mută în sus · ' : 'Mută în jos · ') + row.title}
              style={[s.action, disabled && s.disabled]} onPress={() => change({delta})}>
              <Arrow size={18} color={blue} />
            </TouchableOpacity>;
          })}
        </View>
      </View>;
    })}
    {!!view.error && <Text style={s.warning} accessibilityRole="alert">{view.error}</Text>}
    <TouchableOpacity accessibilityRole="button" onPress={() => onChange(settings.shipping_rules_supported ? {} : undefined)} style={s.reset}>
      <RotateCcw size={15} color={blue} /><Text style={s.link}>Revino la setările generale</Text>
    </TouchableOpacity>
  </View>;
}

const s = StyleSheet.create({
  container: { gap:10, paddingVertical:12 },
  line: { flexDirection:'row', alignItems:'center', gap:7 },
  title: { flex:1, color:'#112F52', fontFamily:'Inter-SemiBold', fontSize:16 },
  count: { color:blue, fontSize:12, fontFamily:'Inter-Medium', paddingVertical:4, paddingHorizontal:9, backgroundColor:'#EDF6FF', borderRadius:12 },
  help: { fontFamily:'Inter-Regular', fontSize:13, lineHeight:18, color:'#516A83' },
  warning: { fontFamily:'Inter-Medium', color:'#874807', fontSize:13, lineHeight:19, backgroundColor:'#FFF6E6', borderRadius:10, padding:10 },
  card: { borderWidth:1, borderColor:'#E0EAF5', backgroundColor:'#F7FAFC', borderRadius:16, padding:12, gap:8 },
  active: { backgroundColor:'#FFF', borderColor:'#CDDEF5' },
  symbol: { alignItems:'center', justifyContent:'center', width:42, height:38 },
  method: { flex:1, color:'#183356', fontSize:14, fontFamily:'Inter-SemiBold' },
  hint: { flex:1, fontSize:12, fontFamily:'Inter-Medium', color:'#536A82' },
  reset: { alignItems:'center', justifyContent:'center', flexDirection:'row', gap:6, minHeight:32 },
  link: { fontFamily:'Inter-Medium', fontSize:12, flexShrink:1, color:blue },
  input: { paddingHorizontal:11, paddingVertical:10, lineHeight:20, fontSize:14, fontFamily:'Inter-Regular', color:'#14314D',
    backgroundColor:'#F8FBFF', borderWidth:1, borderColor:'#CDDEF5', borderRadius:11, minHeight:46 },
  action: { flexDirection:'row', alignItems:'center', justifyContent:'center', gap:6, minWidth:42, minHeight:42,
    padding:6, borderRadius:10, backgroundColor:'#F0F6FD' },
  prefer: { flex:1 },
  preferred: { backgroundColor:'#DEF0FF' },
  disabled: { opacity:0.35 },
});
