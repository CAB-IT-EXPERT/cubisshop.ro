import React, { useState } from 'react';
import { Keyboard, Platform, StyleSheet, Switch, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  AlignLeft, Banknote, CalendarDays, Check, ChevronLeft, ChevronRight, Globe, Hash, type LucideIcon,
  Package, Percent, ShieldCheck, ShoppingBag, Tag, Type, Users, X,
} from 'lucide-react-native';
import { Action, blue, border, ink, muted, panel, Sheet, styles as s, ui } from '@/components/ShopRecordUI';
import { shopApi, type ShopPromotion, type ShopPromotionPayload as Payload } from '@/services/shopApi';
import * as offers from '@/shared/discounts';
import DiscountPicker from './DiscountPicker';
import { formatDate, Summary } from './DiscountUI';

const steps = [
  { title: 'Oferta', Icon: Tag }, { title: 'Eligibilitate', Icon: Users }, { title: 'Publicare', Icon: CalendarDays },
];

function draft(item?: ShopPromotion): Payload {
  return {
    code: item?.code || '', title: item?.title || '', description: item?.description || '',
    discount_type: item?.discount_type || 'percent', discount_value: item?.discount_value ?? 10, min_order_value: item?.min_order_value ?? null,
    audience: item?.audience || 'all', scope: item?.scope || 'global', usage_mode: item?.usage_mode || 'unlimited',
    product_ids: item?.product_ids?.length ? item.product_ids : item?.product_id ? [item.product_id] : [],
    product_id: item?.product_id || null, customer_ids: item?.customer_ids || [],
    auto_apply: item?.auto_apply ?? true, show_banner: item?.show_banner ?? true, banner_text: item?.banner_text || '',
    valid_from: item?.valid_from || null, valid_until: item?.valid_until || null, is_active: item?.is_active ?? true,
  };
}

function Label({ Icon, title }: { Icon: LucideIcon; title: string }) {
  return <View style={s.row}><Icon size={15} color={blue} /><Text style={styles.label}>{title}</Text></View>;
}

function Field({ Icon, title, ...props }: { Icon: LucideIcon; title: string } & React.ComponentProps<typeof TextInput>) {
  const [focused, setFocused] = useState(false);
  return <View style={ui.block}>
    <Label Icon={Icon} title={title} />
    <TextInput accessibilityLabel={title} placeholderTextColor={muted} style={[ui.field, props.multiline && styles.multiline, focused && s.focused]}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} {...props} />
  </View>;
}

function Choice<T extends string>({ Icon, title, choices, value, onChange }: {
  Icon: LucideIcon; title: string; choices: Record<T, string>; value: T; onChange: (choice: T) => void;
}) {
  return <View style={ui.block}>
    <Label Icon={Icon} title={title} />
    <View style={s.filters}>
      {(Object.keys(choices) as T[]).map(key => <TouchableOpacity key={key} accessibilityRole="button"
        accessibilityState={{ selected: value === key }} onPress={() => onChange(key)}
        style={[s.filter, styles.choice, value === key && s.chosen]}>
        <Text style={[s.filterLabel, styles.center, value === key && s.blue]}>{choices[key]}</Text>
      </TouchableOpacity>)}
    </View>
  </View>;
}

function Toggle({ Icon, title, hint, value, onChange }: {
  Icon: LucideIcon; title: string; hint: string; value: boolean; onChange: (next: boolean) => void;
}) {
  return <View style={[s.row, styles.toggle]}>
    <Icon color={blue} size={17} />
    <View style={s.grow}><Text style={s.name}>{title}</Text><Text style={s.caption}>{hint}</Text></View>
    <Switch accessibilityLabel={title} value={value} onValueChange={onChange}
      trackColor={{ true: blue, false: '#b2c4d6' }} thumbColor="white" />
  </View>;
}

function DateField({ title, value, onChange }: { title: string; value: string | null; onChange: (value: string | null) => void }) {
  const [picker, setPicker] = useState<{ value: Date; mode: 'date' | 'time' } | null>(null);
  const apply = (date: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    onChange(`${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`);
    setPicker(null);
  };
  return <View style={ui.block}>
    <Label title={title} Icon={CalendarDays} />
    {Platform.OS === 'web' ? <input aria-label={title} type="datetime-local" value={value?.replace(' ', 'T').slice(0,16) || ''}
      style={{ fontSize: 14, fontFamily: 'Inter-Regular', height: 44, padding: '0 10px', border: '1px solid '+border, borderRadius: 12, color: ink, minWidth: 0 }}
      onChange={event => onChange(event.target.value || null)} /> :
      <View style={s.row}>
        <TouchableOpacity style={[styles.date, s.grow, s.row]} accessibilityRole="button" accessibilityLabel={title}
          onPress={() => setPicker({ value: new Date((value || offers.shopTime()).replace(' ', 'T')), mode: 'date' })}>
          <Text style={value ? s.name : s.caption}>{value ? formatDate(value) : 'Alege data și ora'}</Text>
        </TouchableOpacity>
        {!!value && <Action Icon={X} compact label={'Șterge data · ' + title} onPress={() => { setPicker(null); onChange(null); }} />}
      </View>}
    {picker && (Platform.OS === 'ios' ? <>
      <DateTimePicker value={picker.value} mode="datetime" display="spinner" themeVariant="light" locale="ro-RO"
        onValueChange={(_, date) => setPicker({ ...picker, value: date })} />
      <View style={s.row}>
        <Action label="Renunță" onPress={() => setPicker(null)} />
        <Action label="Aplică" primary onPress={() => apply(picker.value)} />
      </View>
    </> : <DateTimePicker key={picker.mode} value={picker.value} mode={picker.mode} is24Hour onDismiss={() => setPicker(null)}
      onValueChange={(_, date) => {
        if (picker.mode === 'date') setPicker({ value: date, mode: 'time' });
        else {
          const selected = new Date(picker.value);
          selected.setHours(date.getHours(), date.getMinutes());
          apply(selected);
        }
      }} />)}
  </View>;
}

type Props = { item?: ShopPromotion; token: string; onClose: () => void; onSaved: () => void };
export default function DiscountForm({ item, token, onClose, onSaved }: Props) {
  const { width } = useWindowDimensions();
  const [form, setForm] = useState(() => draft(item));
  const [value, setValue] = useState(String(form.discount_value).replace('.', ','));
  const [minimum, setMinimum] = useState(String(form.min_order_value ?? '').replace('.', ','));
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  function change(patch: Partial<Payload>) {
    setError('');
    setForm(previous => ({ ...previous, ...patch }));
  }
  function navigate(next: number) {
    Keyboard.dismiss();
    setError('');
    setStep(next);
  }
  async function save() {
    if (busy) return;
    Keyboard.dismiss();
    const productIds = form.scope === 'product' ? form.product_ids : [];
    const payload: Payload = {
      ...form, title: form.title.trim(), code: form.code.trim().toUpperCase(), description: form.description.trim(),
      product_ids: productIds, product_id: productIds[0] || null, customer_ids: form.audience === 'selected' ? form.customer_ids : [],
      banner_text: form.banner_text.trim() || form.title.trim(),
    };
    const issue = offers.validate(payload);
    if (issue) { setStep(issue.step); setError(issue.message); return; }
    setBusy(true);
    try {
      if (item) await shopApi.updatePromotion(token, item.id, payload);
      else await shopApi.createPromotion(token, payload);
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Reducerea nu a putut fi salvată.');
      setBusy(false);
    }
  }

  return <Sheet title={item ? 'Editează reducerea' : 'Adaugă reducere'} Icon={Tag} onClose={onClose} busy={busy} editing error={error} step={step}
    tabs={<View style={styles.tabs}>
      {steps.map(({ title, Icon }, i) => <TouchableOpacity key={title} accessibilityRole="button" accessibilityState={{ selected: step === i }}
        onPress={() => navigate(i)} disabled={busy} style={[styles.tab, i === step && styles.current]}>
        {width >= 375 && <Icon size={15} color={i === step ? blue : muted} />}
        <Text style={[s.filterLabel, i === step && s.blue]}>{title}</Text>
      </TouchableOpacity>)}
    </View>}
    footer={<>
      {step > 0 && <Action disabled={busy} label="Înapoi" Icon={ChevronLeft} compact={!!item && step === 1 && width < 410} onPress={() => navigate(step - 1)} />}
      <View style={s.grow} />
      {step < 2 && <Action label="Înainte" Icon={width >= 360 ? ChevronRight : undefined} primary={!item} disabled={busy} onPress={() => navigate(step + 1)} />}
      {(!!item || step === 2) && <Action Icon={Check} label="Salvează" busy={busy} primary onPress={save} />}
    </>}>
    {step === 0 && <>
      <Field Icon={Type} title="Titlul campaniei *" value={form.title} maxLength={180} placeholder="Reducere de bun venit" onChangeText={title => change({ title })} />
      <Field Icon={Hash} title="Cod reducere *" value={form.code} maxLength={80} placeholder="BUNVENIT10" autoCapitalize="characters"
        autoCorrect={false} onChangeText={code => change({ code: code.toUpperCase() })} />
      <Choice Icon={Tag} title="Tip reducere" choices={{ percent: 'Procent (%)', fixed: 'Sumă fixă (lei)' }}
        value={form.discount_type} onChange={discount_type => change({ discount_type })} />
      <View style={width >= 370 ? s.row : s.group}>
        <View style={width >= 370 && s.grow}>
          <Field Icon={form.discount_type === 'percent' ? Percent : Banknote} title={form.discount_type === 'percent' ? 'Valoare (%) *' : 'Valoare (lei) *'}
            keyboardType="decimal-pad" value={value} onChangeText={text => { setValue(text); change({ discount_value: Number(text.replace(',', '.')) }); }} />
        </View>
        <View style={width >= 370 && s.grow}>
          <Field Icon={ShoppingBag} title="Minim (lei)" placeholder="Fără prag" value={minimum} keyboardType="decimal-pad"
            onChangeText={text => { setMinimum(text); change({ min_order_value: text.trim() ? Number(text.replace(',', '.')) : null }); }} />
        </View>
      </View>
      <Field Icon={AlignLeft} title="Descriere" multiline maxLength={500} placeholder="În ce condiții se aplică oferta?"
        value={form.description} onChangeText={description => change({ description })} />
      <Summary item={form} />
    </>}
    {step === 1 && <>
      <Choice Icon={Users} title="Cine beneficiază" choices={{ all: 'Toți clienții', registered: 'Cu cont', selected: 'Selectați' }}
        value={form.audience} onChange={audience => change({ audience })} />
      {form.audience === 'selected' && <DiscountPicker token={token} ids={form.customer_ids} onChange={customer_ids => change({ customer_ids })} />}
      <Choice Icon={Package} title="Unde se aplică" choices={{ global: 'Toată comanda', product: 'Produse selectate' }}
        value={form.scope} onChange={scope => change({ scope })} />
      {form.scope === 'product' && <DiscountPicker products token={token} ids={form.product_ids} onChange={product_ids => change({ product_ids })} />}
      <Choice Icon={ShieldCheck} title="Limita de utilizare" choices={offers.usage}
        value={form.usage_mode} onChange={usage_mode => change({ usage_mode })} />
    </>}
    {step === 2 && <>
      <DateField title="Începe la" value={form.valid_from} onChange={valid_from => change({ valid_from })} />
      <DateField title="Se termină la" value={form.valid_until} onChange={valid_until => change({ valid_until })} />
      <Text style={s.caption}>Ora României. Lasă datele libere pentru o ofertă fără limită de timp.</Text>
      <View style={styles.toggles}>
        <Toggle Icon={Tag} title="Reducere activă" hint="Disponibilă în perioada aleasă." value={form.is_active} onChange={is_active => change({ is_active })} />
        <View style={styles.divider} />
        <Toggle Icon={ShoppingBag} title="Aplicare automată" hint="Clientul primește reducerea fără să scrie codul." value={form.auto_apply} onChange={auto_apply => change({ auto_apply })} />
        <View style={styles.divider} />
        <Toggle Icon={Globe} title="Afișează în bara site-ului" hint="Anunțul apare deasupra meniului magazinului." value={form.show_banner} onChange={show_banner => change({ show_banner })} />
      </View>
      {form.show_banner && <Field Icon={Type} title="Textul anunțului" multiline maxLength={260} placeholder={form.title || 'Se folosește titlul campaniei'}
        value={form.banner_text} onChangeText={banner_text => change({ banner_text })} />}
    </>}
  </Sheet>;
}

const styles = StyleSheet.create({
  label: { ...s.name, fontSize: 13, flexShrink: 1 },
  date: { ...panel, minHeight: 46, paddingHorizontal: 10, backgroundColor: '#f9fbfe' },
  multiline: { minHeight: 72, textAlignVertical: 'top', lineHeight: 20 },
  choice: { flex: 1, minHeight: 44, paddingVertical: 5 },
  center: { textAlign: 'center' },
  toggles: { ...panel, paddingHorizontal: 11 },
  toggle: { paddingVertical: 12 },
  divider: { height: 1, backgroundColor: border },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderColor: border, paddingTop: 6, paddingHorizontal: 8 },
  tab: { ...s.row, gap: 5, justifyContent: 'center', flexGrow: 1, minHeight: 44, borderBottomWidth: 2, borderColor: 'transparent' },
  current: { backgroundColor: '#edf5ff', borderColor: blue, borderTopLeftRadius: 10, borderTopRightRadius: 10 },
});
