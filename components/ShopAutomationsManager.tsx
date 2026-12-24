import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Switch, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import {
  AlertCircle, Check, CreditCard, Eye, Mail, MailMinus, Pencil, ReceiptText, RefreshCw, ShieldCheck, ShoppingBag, Truck,
} from 'lucide-react-native';
import { Action, blue, border, green, ink, muted, panel, red, Sheet, styles as s } from '@/components/ShopRecordUI';
import { useAuth } from '@/contexts/AuthContext';
import { shopApi, type ShopInvoiceAutomationSettings } from '@/services/shopApi';
import * as automation from '@/shared/automations';

type Settings = ShopInvoiceAutomationSettings;
type SaveState = 'ready' | 'saving' | 'saved' | 'error';
const methods = { card: CreditCard, cod: Truck };
const steps = { bag: ShoppingBag, receipt: ReceiptText, mail: Mail, mailOff: MailMinus, edit: Pencil };
const { labels, flows } = automation;

function Preview({ flow, select, settings }: {
  flow: automation.Flow; select: (flow: automation.Flow) => void; settings: Settings;
}) {
  return <View style={styles.stack}>
    <View style={styles.segment}>
      {flows.map(item => {
        const selected = item.id === flow.id;
        const Icon = methods[item.id];
        return <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityState={{ selected }}
          accessibilityLabel={item.short} style={[styles.tab, selected && s.chosen]} onPress={() => select(item)}>
          <Icon size={17} color={selected ? blue : muted} />
          <Text style={[s.label, { color: selected ? blue : muted }]}>{item.short}</Text>
        </TouchableOpacity>;
      })}
    </View>
    <View accessibilityLiveRegion="polite">
      {automation.preview(flow, settings).map((step, index) => {
        const Icon = steps[step.icon];
        const last = index === 2;
        return <View key={step.icon} style={[styles.step, !last && styles.continues]}>
          {!last && <View style={styles.connector} />}
          <View style={[s.avatar, last && styles.mint, !step.active && styles.muted]}>
            <Icon size={19} color={!step.active ? muted : last ? green : blue} />
          </View>
          <View style={s.grow}>
            <Text style={s.name}>{step.title}</Text>
            <Text style={s.caption}>{step.note}</Text>
          </View>
        </View>;
      })}
    </View>
    <View style={styles.notice}>
      <ShieldCheck size={18} color={green} />
      <View style={s.grow}>
        <Text style={s.label}>{labels.safety}</Text>
        <Text style={s.caption}>{labels.explanation}</Text>
      </View>
    </View>
  </View>;
}

function Method({ flow, settings, change }: {
  flow: automation.Flow; settings: Settings; change: (key: automation.Rule) => void;
}) {
  const Icon = methods[flow.id];
  const cod = flow.id === 'cod';
  return <View style={styles.method}>
    <View style={[styles.head, cod && styles.codHead]}>
      <View style={[s.avatar, cod && styles.mint]}><Icon size={21} color={cod ? green : blue} /></View>
      <View style={s.grow}>
        <Text style={s.name}>{flow.title}</Text>
        <Text style={s.caption}>{flow.trigger}</Text>
      </View>
    </View>
    {(['issue', 'email'] as const).map(rule => {
      const key = flow[rule];
      const checked = settings[key];
      const disabled = rule === 'email' && !settings[flow.issue];
      const Symbol = rule === 'email' ? Mail : ReceiptText;
      return <TouchableOpacity key={key} accessibilityRole="switch" accessibilityState={{ checked, disabled }}
        accessibilityLabel={labels[rule] + ' · ' + flow.title} accessibilityHint={disabled ? labels.locked : undefined}
        activeOpacity={0.75} disabled={disabled} onPress={() => change(key)}
        style={[styles.rule, rule === 'email' && styles.borderTop]}>
        <Symbol color={checked ? blue : muted} size={17} />
        <View style={s.grow}>
          <Text style={[styles.ruleName, disabled && { color: muted }]}>{labels[rule]}</Text>
          {disabled && <Text style={s.caption}>{labels.locked}</Text>}
        </View>
        <View style={disabled && styles.disabled} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Switch {...(Platform.OS === 'web' ? { activeThumbColor: '#fff', tabIndex: -1 } : {})}
            value={checked} disabled={disabled} accessible={false} thumbColor="#fff"
            trackColor={{ true: blue, false: '#a7b9cc' }} ios_backgroundColor="#a7b9cc" />
        </View>
      </TouchableOpacity>;
    })}
  </View>;
}

function SaveNotice({ mode, updated, error }: { mode: SaveState; updated?: string | null; error: string }) {
  const failed = mode === 'error';
  const date = updated ? new Date(updated.replace(' ', 'T')) : null;
  const time = date && !Number.isNaN(date.getTime()) ? date.toLocaleString('ro-RO', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  return <View style={s.row} accessibilityLiveRegion="polite">
    {mode === 'saving' ? <ActivityIndicator size="small" color={blue} /> :
      failed ? <AlertCircle size={20} color={red} /> : <View style={styles.check}><Check size={15} color={green} /></View>}
    <View style={s.grow}>
      <Text style={[s.label, { color: failed ? red : mode === 'saving' ? blue : green }]}>
        {{ ready: 'Salvare automată', saving: 'Se salvează…', saved: 'Modificări salvate', error: 'Modificarea nu s-a salvat' }[mode]}
      </Text>
      <Text style={s.caption}>
        {failed ? 'Am revenit la setările salvate. ' + error : time ? 'Ultima actualizare · ' + time : 'Modificările se aplică pe server.'}
      </Text>
    </View>
  </View>;
}

export default function ShopAutomationsManager() {
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const wide = width >= 720;
  const [settings, setSettings] = useState<Settings>();
  const [flow, select] = useState(flows[0]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [mode, setMode] = useState<SaveState>('ready');
  const [error, setError] = useState('');
  const saves = useRef<{ version: number; queue: Promise<void>; draft?: Settings; confirmed?: Settings }>({
    version: 0, queue: Promise.resolve(),
  });

  useEffect(() => {
    if (!token) return;
    let active = true;
    const session = saves.current;
    setSettings(undefined);
    setError('');
    setMode('ready');
    shopApi.getInvoiceAutomationSettings(token).then(result => {
      if (!active) return;
      session.confirmed = session.draft = result;
      setSettings(result);
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'Încearcă din nou.');
    });
    return () => { active = false; session.version++; };
  }, [token, revision]);

  const persist = (next: Settings) => {
    if (!token) return;
    const session = saves.current;
    const version = ++session.version;
    setMode('saving');
    setError('');
    session.queue = session.queue.then(async () => {
      try {
        const result = await shopApi.updateInvoiceAutomationSettings(token, automation.settings(next));
        session.confirmed = result;
        if (version !== session.version) return;
        session.draft = result;
        setSettings(result);
        setMode('saved');
      } catch (reason) {
        if (version !== session.version) return;
        session.draft = session.confirmed;
        setSettings(session.confirmed);
        setError(reason instanceof Error ? reason.message : 'Încearcă din nou.');
        setMode('error');
      }
    });
  };

  function toggle(method: automation.Flow, key: automation.Rule) {
    const previous = saves.current.draft;
    if (!previous || (key === method.email && !previous[method.issue])) return;
    const next = { ...previous, ...automation.settings({ ...previous, [key]: !previous[key] }) };
    saves.current.draft = next;
    select(method);
    setSettings(next);
    persist(next);
  }

  const reload = () => setRevision(value => value + 1);
  if (!token || !settings) return <View style={s.content}>
    <View style={s.state}>{error ? <>
      <AlertCircle size={22} color={red} />
      <Text style={s.name}>Automatizările nu s-au încărcat</Text>
      <Text style={s.error}>{error}</Text>
      <Action label="Încearcă din nou" Icon={RefreshCw} onPress={reload} />
    </> : <><ActivityIndicator color={blue} /><Text style={s.caption}>Se încarcă automatizările…</Text></>}</View>
  </View>;

  const count = Object.values(automation.settings(settings)).filter(Boolean).length;
  return <View style={[s.content, wide && styles.wide]}>
    <View style={[styles.stack, wide && styles.column]}>
      <View style={s.row}>
        <ReceiptText size={20} color={blue} />
        <View style={s.grow}>
          <Text style={s.heading}>Facturare</Text>
          <Text style={s.caption}>{count} din 4 reguli active</Text>
        </View>
        {!wide && <Action Icon={Eye} label="Previzualizare" onPress={() => setPreviewOpen(true)} compact={width < 380} />}
        <Action Icon={RefreshCw} label="Actualizează automatizările" onPress={reload} compact disabled={mode === 'saving'} />
      </View>
      {flows.map(method => <Method key={method.id} flow={method} settings={settings} change={key => toggle(method, key)} />)}
      <SaveNotice mode={mode} updated={settings.updated_at} error={error} />
    </View>
    {wide ? <View style={[styles.column, styles.preview]}>
      <View style={s.row}><Eye size={18} color={blue} /><Text style={s.heading}>Previzualizare</Text></View>
      <Preview flow={flow} select={select} settings={settings} />
    </View> : previewOpen && <Sheet Icon={Eye} title="Previzualizare" onClose={() => setPreviewOpen(false)}>
      <Preview flow={flow} select={select} settings={settings} />
    </Sheet>}
  </View>;
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  wide: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  column: { flex: 1, minWidth: 0 },
  method: { ...panel, overflow: 'hidden' },
  head: { ...s.row, backgroundColor: '#f7fbff', padding: 13 },
  codHead: { backgroundColor: '#f6fcfb' },
  mint: { backgroundColor: '#e2f7f1' },
  muted: { backgroundColor: '#f1f4f8' },
  disabled: { opacity: 0.52 },
  rule: { ...s.row, marginHorizontal: 13, paddingLeft: 5, paddingVertical: 9, minHeight: 52 },
  ruleName: { ...s.label, color: ink, fontSize: 13, lineHeight: 18 },
  borderTop: { borderTopWidth: 1, borderTopColor: '#e4ecf5' },
  check: { ...s.avatar, width: 26, height: 26, borderRadius: 13, backgroundColor: '#e2f7f1' },
  preview: { ...panel, padding: 15, gap: 14 },
  segment: { ...s.row, gap: 4, padding: 4, borderRadius: 13, backgroundColor: '#f0f5fb' },
  tab: { ...s.row, flex: 1, minHeight: 40, justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: 'transparent' },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  continues: { paddingBottom: 19 },
  connector: { position: 'absolute', top: 41, bottom: 3, left: 18, width: 2, backgroundColor: border },
  notice: { flexDirection: 'row', gap: 9, paddingTop: 14, borderTopWidth: 1, borderTopColor: border },
});
