import React from 'react';
import { Text, View } from 'react-native';
import { Tag } from 'lucide-react-native';
import { blue, green, styles as s } from '@/components/ShopRecordUI';
import type { ShopPromotionPayload } from '@/services/shopApi';
import * as offers from '@/shared/discounts';

const amounts = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const shortDate = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const money = (value: number) => amounts.format(value) + ' lei';
export const benefit = (item: ShopPromotionPayload) => item.discount_type === 'percent'
  ? Number(item.discount_value).toLocaleString('ro-RO') + '%' : money(item.discount_value);
export function formatDate(value: string, full = true) {
  // Format the Romanian wall time stored by the API without shifting it on travelling devices.
  const day = new Date(value.slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(day.getTime())) return value;
  return shortDate.format(day) + (full && value.length >= 16 ? ', ' + value.slice(11, 16) : '');
}
export function period({ valid_from: start, valid_until: end }: ShopPromotionPayload, full = false) {
  if (start && end) return formatDate(start, full) + ' – ' + formatDate(end, full);
  if (start) return 'Din ' + formatDate(start, full);
  if (end) return 'Până la ' + formatDate(end, full);
  return 'Fără termen';
}

const colors = { active: green, scheduled: blue, expired: '#a34909', off: '#616578' };
export function Status({ state }: { state: offers.Status }) {
  const color = colors[state];
  return <View style={[s.status, { backgroundColor: color + '15' }]}>
    <View style={[s.dot, { backgroundColor: color }]} />
    <Text style={[s.statusLabel, { color }]}>{offers.labels[state]}</Text>
  </View>;
}

export function Summary({ item }: { item: ShopPromotionPayload }) {
  const valid = Number.isFinite(item.discount_value) && item.discount_value > 0;
  return <View style={s.stateRow}>
    <Tag size={20} color={blue} />
    <View style={s.grow}>
      <Text style={s.caption}>{item.code || 'Cod reducere'} · {item.auto_apply ? 'Automată' : 'Cod manual'}</Text>
      <Text style={[s.name, s.blue]}>{valid ? benefit(item) + (item.min_order_value ? ' de la ' + money(item.min_order_value) : ' fără prag minim') : 'Introdu valoarea reducerii'}</Text>
    </View>
  </View>;
}
