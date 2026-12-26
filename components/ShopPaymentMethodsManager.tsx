import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View } from 'react-native';
import {
  AlertCircle, ArrowDown, ArrowUp, Check, Eye, Info, RefreshCw, RotateCcw, Star, Type, Wallet,
} from 'lucide-react-native';
import { SvgXml } from 'react-native-svg';
import { useAuth } from '@/contexts/AuthContext';
import { shopApi, type ShopPaymentSettings, type ShopStripeSyncProgress, type ShopStripeSyncSummary } from '@/services/shopApi';
import * as payments from '@/shared/payments';
import { Action, blue, border, green, ink, muted, panel, recordFont, red, Sheet, styles as s } from '@/components/ShopRecordUI';

function PaymentIcon({ svg, width, height }: payments.Method['icon']) {
  return <View style={styles.symbol} aria-hidden>
    <SvgXml xml={svg} width={width} height={height} />
  </View>;
}

function PaymentMethod({ method, input, onChange, configured, saving, selected, index }: {
  method: payments.Method; input: payments.PaymentDraft; onChange: (draft: payments.PaymentDraft) => void;
  configured: boolean; saving: boolean; selected: boolean; index: number;
}) {
  const [focused, setFocused] = useState(false);
  const { title, enabled, label } = method;
  const missing = !configured;
  const on = Boolean(input[enabled]);
  return <View style={[styles.method, !on && styles.muted, selected && styles.preferred]}>
    <View style={s.row}>
      <PaymentIcon {...method.icon} />
      <View style={s.grow}>
        <Text style={styles.methodTitle}>{title}</Text>
        <Text style={styles.methodDescription}>{missing ? 'Indisponibilă până la configurarea Stripe.' : method.hint}</Text>
      </View>
      <Switch {...(Platform.OS === 'web' ? { activeThumbColor: '#fff' } : {})} accessibilityLabel={title} value={on} disabled={saving || (missing && !on)}
        onValueChange={value => onChange({ ...input, [enabled]: value })}
        trackColor={{ true: blue, false: '#a7b9cc' }} thumbColor="#fff" ios_backgroundColor="#a7b9cc" />
    </View>
    {label && <View style={styles.fieldGroup}>
      <Text style={s.label}>Denumire în magazin</Text>
      <View style={[styles.field, focused && styles.selected]}>
        <Type size={16} color={focused ? blue : muted} />
        <TextInput value={input[label]} onChangeText={value => onChange({ ...input, [label]: value })}
          accessibilityLabel={'Denumire în magazin pentru ' + title} editable={!saving} maxLength={120}
          style={styles.input} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          placeholder={title} placeholderTextColor={muted} returnKeyType="done" />
      </View>
    </View>}
    {input.method_order && <View style={styles.tools}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Implicită pentru prima comandă – ' + title}
        accessibilityState={{ selected, disabled: saving || missing || !on }}
        disabled={saving || missing || !on} onPress={() => onChange({ ...input, first_order_method: method.value })}
        style={({ pressed }) => [styles.tool, styles.star, (selected || pressed) && styles.selected, (!on || missing || saving) && styles.disabled]}>
        <Star size={16} color={selected ? blue : muted} fill={selected ? blue : 'none'} />
        <Text style={[styles.toolText, selected && { color: blue }]}>{selected ? 'Implicită' : 'Setează implicită'}</Text>
      </Pressable>
      <Text style={[s.caption, styles.position]}>{index + 1} / {input.method_order.length}</Text>
      {[-1, 1].map(delta => {
        const Icon = delta < 0 ? ArrowUp : ArrowDown;
        const disabled = saving || !input.method_order?.[index + delta];
        return <Pressable key={delta} accessibilityRole="button" disabled={disabled}
          accessibilityLabel={(delta < 0 ? 'Mută mai sus – ' : 'Mută mai jos – ') + title}
          onPress={() => onChange(payments.move(input, method.value, delta))}
          style={({ pressed }) => [styles.tool, pressed && styles.selected, disabled && styles.disabled]}>
          <Icon size={17} color={ink} />
        </Pressable>;
      })}
    </View>}
  </View>;
}

function Preview({ visible, selected, values }: ReturnType<typeof payments.checkout>) {
  return <View style={styles.stack}>
    <Text style={s.caption}>Prima comandă pe un dispozitiv compatibil</Text>
    {visible.map(({ id, icon, label, title, detail }) =>
      <View style={[s.stateRow, { backgroundColor: 'white' }, id === selected?.id && styles.selected]} key={id}>
        <PaymentIcon {...icon} />
        <View style={s.grow}>
          <Text style={s.name}>{label ? values[label] : title}</Text>
          <Text style={s.caption}>{detail}</Text>
        </View>
        {id === selected?.id && <View style={styles.check}><Check size={14} color="white" /></View>}
      </View>
    )}
    {!visible.length && <Text style={s.error}>Nicio metodă disponibilă</Text>}
    {!!values.method_order && <Text style={s.caption}>Dacă metoda implicită nu este disponibilă, se selectează prima metodă compatibilă din listă.</Text>}
  </View>;
}

function StripeDialog({ token, mode, onClose }: { token: string; mode: string; onClose: (started: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<ShopStripeSyncProgress>();
  const [summary, setSummary] = useState<ShopStripeSyncSummary>();
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!busy) return;
    const began = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [busy]);
  async function start() {
    if (busy) return;
    setProgress(undefined);
    setError('');
    setSeconds(0);
    setBusy(true);
    try {
      setSummary(await shopApi.syncStripeCatalog(token, setProgress));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Sincronizarea nu a reușit.');
    } finally { setBusy(false); }
  }
  const close = () => { if (!busy) onClose(!!(summary || error)); };
  return <Sheet title={'Stripe · ' + mode} Icon={RefreshCw} onClose={close} busy={busy} error={error}
    footer={summary ? <Action label="Gata" Icon={Check} onPress={close} primary /> :
      <Action primary label={error ? 'Reîncearcă' : 'Sincronizează'} Icon={RefreshCw} busy={busy} onPress={start} />}>
    {busy ? <>
      <View style={s.row}>
        <Text style={[s.name, s.grow]}>{progress ? `${progress.processed} din ${progress.total} produse · ${progress.percent}%` : 'Se pregătește catalogul…'}</Text>
        <Text style={s.caption}>{payments.elapsed(seconds)}</Text>
      </View>
      <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: progress?.percent || 0 }}>
        <View style={{ width: `${progress?.percent || 0}%`, backgroundColor: blue, height: 6 }} />
      </View>
    </> : summary ? <>
      <Text style={s.heading}>{summary.errors.length ? 'Sincronizare cu erori' : 'Sincronizare finalizată'}</Text>
      {Object.entries({ Sincronizate: summary.synced, Arhivate: summary.archived, Omise: summary.skipped, Erori: summary.errors.length }).map(([label, count]) =>
        <View style={s.row} key={label}><Text style={[s.label, s.grow]}>{label}</Text><Text style={s.name}>{count}</Text></View>)}
      {summary.errors.map((issue, index) => <Text style={s.error} key={index}>{issue.product_id} · {issue.error}</Text>)}
    </> : <>
      <Text style={s.heading}>Sincronizezi catalogul?</Text>
      <Text style={s.caption}>Actualizezi produsele și prețurile din catalogul Stripe. Produsele retrase din magazin pot fi arhivate în Stripe.</Text>
    </>}
  </Sheet>;
}

export default function ShopPaymentMethodsManager() {
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const wide = width >= 720;
  const [settings, setSettings] = useState<ShopPaymentSettings>();
  const [input, setInput] = useState<payments.PaymentDraft>();
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<'preview' | 'stripe'>();
  function edit(next: payments.PaymentDraft) {
    setSaved(false);
    setError('');
    setInput(next);
  }
  const reload = () => setRevision(value => value + 1);
  useEffect(() => {
    if (!token) return;
    let current = true;
    setSettings(undefined);
    setError('');
    shopApi.getPaymentSettings(token).then(result => {
      if (!current) return;
      setSettings(result);
      edit(payments.draft(result));
    }).catch(reason => {
      if (current) setError(reason instanceof Error ? reason.message : 'Metodele nu au putut fi încărcate.');
    });
    return () => { current = false; };
  }, [token, revision]);

  if (!token || !settings || !input) return <View style={s.content}>
    <View style={s.state}>{error ? <>
      <Text style={s.error}>{error}</Text>
      <Action label="Reîncearcă" Icon={RefreshCw} onPress={reload} />
    </> : <><ActivityIndicator color={blue} /><Text style={s.caption}>Se încarcă metodele de plată…</Text></>}</View>
  </View>;
  const checkout = payments.checkout(settings, input);
  const stripe = payments.stripe(settings);
  const locked = saving || checkout.changed;
  const warning = error || checkout.error;
  const save = async () => {
    if (!checkout.changed || checkout.error || saving) return;
    setSaving(true);
    setError('');
    try {
      const result = await shopApi.updatePaymentSettings(token, checkout.values);
      setSettings(result);
      setInput(payments.draft(result));
      setSaved(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Modificările nu au fost salvate.');
    } finally { setSaving(false); }
  };
  return <View style={[s.content, wide && styles.wide]}>
    <View style={[styles.stack, wide && styles.column]}>
      <View style={s.row}>
        <Wallet color={blue} size={20} />
        <View style={s.grow}>
          <Text style={s.heading}>Metode disponibile</Text>
          <Text style={s.caption}>{checkout.visible.length} din {payments.methods.length} active</Text>
        </View>
        {!wide && <Action label="Previzualizare" compact={width < 420} Icon={Eye} onPress={() => setDialog('preview')} />}
        <Action label="Actualizează" Icon={RefreshCw} compact disabled={locked} onPress={reload} />
      </View>
      {input.method_order && <Text style={s.caption}>Mută metodele cu săgețile. Steaua arată ce este selectat la prima comandă. Clientul poate alege oricând altă metodă.</Text>}
      {checkout.ordered.map((method, index) => <PaymentMethod key={method.id} method={method} input={input} onChange={edit}
        index={index} selected={checkout.selected === method}
        configured={payments.available(method, settings)} saving={saving} />)}
      <View style={s.row} accessibilityLiveRegion="polite">
        {warning ? <AlertCircle size={16} color={red} /> : saved ? <Check size={16} color={green} /> : <Info size={16} color={muted} />}
        <Text style={[s.caption, s.grow, warning ? { color: red } : saved && { color: green }]}>
          {warning || (saved ? 'Modificări salvate' : checkout.changed ? 'Modificări nesalvate' : 'Denumirile apar în magazin după salvare.')}
        </Text>
      </View>
      <View style={s.row}>
        <View style={s.grow}><Action label="Resetează" Icon={RotateCcw} onPress={() => edit(payments.draft(settings))} disabled={saving || !checkout.changed} /></View>
        <View style={s.grow}><Action primary label="Salvează" Icon={Check} onPress={save} busy={saving} disabled={!checkout.changed || !!checkout.error} /></View>
      </View>
    </View>
    <View style={[styles.stack, wide && styles.column]}>
      {wide && <View style={styles.method}>
        <View style={s.row}><Eye size={18} color={blue} /><Text style={s.heading}>Previzualizare</Text></View>
        <Preview {...checkout} />
      </View>}
      <View style={styles.method}>
        <View style={s.row}>
          <Text style={styles.stripe}>stripe</Text>
          <Text style={[s.name, s.grow]}>Catalog produse</Text>
          <Text style={[styles.mode, stripe.note ? styles.caution : null]}>{stripe.mode}</Text>
        </View>
        {!!stripe.note && <Text style={s.caption}>{stripe.note}</Text>}
        {settings.stripe_configured && <View style={styles.stats}>
          <View style={s.grow}><Text style={s.title}>{settings.stripe_synced_products}</Text><Text style={s.caption}>Sincronizate</Text></View>
          <View style={[s.grow, styles.divider]}>
            <Text style={[s.title, !!settings.stripe_sync_errors && { color: red }]}>{settings.stripe_sync_errors}</Text>
            <Text style={s.caption}>Erori</Text>
          </View>
        </View>}
        <Action label="Sincronizează catalogul" Icon={RefreshCw} disabled={locked || !settings.stripe_configured} onPress={() => setDialog('stripe')} />
        {checkout.changed && <Text style={s.caption}>Salvează sau resetează modificările înainte de sincronizare.</Text>}
      </View>
    </View>
    {dialog === 'preview' && <Sheet Icon={Eye} title="Previzualizare" onClose={() => setDialog(undefined)}><Preview {...checkout} /></Sheet>}
    {dialog === 'stripe' && <StripeDialog token={token} mode={stripe.mode} onClose={started => {
      setDialog(undefined);
      if (started) reload();
    }} />}
  </View>;
}

const styles = StyleSheet.create({
  stack: { gap: 11 },
  wide: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  column: { flex: 1, minWidth: 0 },
  method: { ...panel, gap: 11, padding: 14 },
  preferred: { borderColor: '#8fbffa' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tool: { minHeight: 40, minWidth: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1, borderColor: border, backgroundColor: 'white' },
  star: { paddingHorizontal: 9, flexShrink: 1, gap: 6 },
  toolText: { fontFamily: recordFont('Medium'), fontSize: 13, lineHeight: 17, color: ink, flexShrink: 1 },
  position: { marginLeft: 'auto', marginRight: 4, fontVariant: ['tabular-nums'] },
  disabled: { opacity: 0.46 },
  methodTitle: { ...s.name, fontSize: 15, lineHeight: 21, letterSpacing: -0.2 },
  methodDescription: { ...s.caption, fontSize: 13, lineHeight: 18 },
  muted: { backgroundColor: '#fafbfd' },
  symbol: { width: 52, height: 42, alignItems: 'center', justifyContent: 'center' },
  fieldGroup: { gap: 5 },
  field: { ...s.row, ...panel, paddingHorizontal: 11, borderRadius: 11, backgroundColor: '#f8fbff' },
  input: { ...s.input, height: 44, color: ink, fontSize: 14, paddingHorizontal: 0 },
  selected: { backgroundColor: '#f0f7ff', borderColor: '#4893ea' },
  check: { backgroundColor: blue, padding: 3, borderRadius: 10 },
  stripe: { fontFamily: recordFont('Bold'), fontSize: 21, letterSpacing: -1.3, color: '#635bff' },
  mode: { ...s.label, borderRadius: 8, color: green, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: '#e8f8f0' },
  caution: { color: '#995500', backgroundColor: '#fff4df' },
  stats: { ...s.row, borderBlockColor: border, borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: 10 },
  divider: { borderLeftWidth: 1, borderLeftColor: border, paddingLeft: 16 },
  track: { height: 6, backgroundColor: '#deebfb', borderRadius: 3, overflow: 'hidden' },
});
