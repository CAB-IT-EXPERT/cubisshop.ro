import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Archive, Boxes, Check, ChevronDown, ChevronRight, FileText, Info, Mail, Power, RefreshCw, ShieldCheck } from 'lucide-react-native';
import { Action, blue, border, centered, green, ink, muted, red, styles as s, ui } from '@/components/ShopRecordUI';
import { useAuth } from '@/contexts/AuthContext';
import { shopApi, ShopSmartBillSettings } from '@/services/shopApi';

type Props = { bottomInset?: number };
type CapabilityTone = 'success' | 'warning' | 'blocked';

const smartBillLogo = require('../assets/images/smartbill-logo.png');

const capabilityLabels: Record<string, string> = {
  catalog_read: 'Catalog și stoc',
  invoice_issue: 'Emiterea facturilor',
  invoice_read: 'Citirea facturilor',
  stock_read: 'Stoc contabil',
  series_read: 'Serii fiscale',
  pdf_read: 'PDF original',
  multi_warehouse_invoice: 'Facturi din mai multe gestiuni',
  series_numbering: 'Numerotarea seriilor',
  full_reverse: 'Stornare integrală',
  partial_reverse: 'Stornare parțială',
  stock_reentry: 'Reintrarea în stoc',
  goods_receipts_v3: 'Recepții marfă V3',
};

const capabilityStatusLabels: Record<string, string> = {
  available: 'Disponibil',
  disponibil: 'Disponibil',
  documented: 'Documentat',
  smartbill_authoritative: 'Sursă SmartBill',
  documented_write_blocked: 'Documentat · blocat',
  manual_required: 'Verificare manuală',
  not_guaranteed_by_api_contract: 'Limitare API',
  draft_write_blocked: 'Draft · blocat',
};

function capabilityTone(status: string): CapabilityTone {
  if (status.includes('blocked')) return 'blocked';
  if (status === 'manual_required' || status === 'not_guaranteed_by_api_contract') return 'warning';
  return 'success';
}

export default function ShopInvoiceConfigurator({ bottomInset = 0 }: Props) {
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const [settings, setSettings] = useState<ShopSmartBillSettings | null>(null);
  const [series, setSeries] = useState('');
  const [dueDays, setDueDays] = useState('7');
  const [notes, setNotes] = useState('');
  const [archivePdf, setArchivePdf] = useState(true);
  const [issuingEnabled, setIssuingEnabled] = useState(false);
  const [busy, setBusy] = useState('load');
  const [expandedCapability, setExpandedCapability] = useState<string | null>(null);
  const wide = width >= 720;

  const apply = useCallback((next: ShopSmartBillSettings) => {
    setSettings(next);
    setSeries(next.invoice_series || '');
    setDueDays(String(next.due_days));
    setNotes(next.default_notes || '');
    setArchivePdf(next.archive_pdf_enabled !== false);
    setIssuingEnabled(Boolean(next.issuing_enabled));
  }, []);

  const load = useCallback(async () => {
    if (!token) return;
    setBusy('load');
    try { apply(await shopApi.getSmartBillSettings(token)); }
    catch (error) { Alert.alert('SmartBill nu s-a încărcat', error instanceof Error ? error.message : 'Încearcă din nou.'); }
    finally { setBusy(''); }
  }, [apply, token]);

  useEffect(() => { void load(); }, [load]);

  const availableSeries = useMemo(() => Array.isArray(settings?.series) ? settings.series : [], [settings?.series]);
  const selectedSeries = useMemo(() => availableSeries.find((item) => item.name === series) || null, [availableSeries, series]);
  const capabilities = useMemo(() => Object.entries(settings?.capabilities || {}), [settings?.capabilities]);
  const dirty = Boolean(settings && (series !== (settings.invoice_series || '') || !dueDays || Number(dueDays) !== settings.due_days || notes.trim() !== settings.default_notes || archivePdf !== settings.archive_pdf_enabled || issuingEnabled !== settings.issuing_enabled));
  const syncMinutes = Math.max(1, Math.round((settings?.auto_sync_interval_seconds || 300) / 60));

  const toggleIssuing = (value: boolean) => {
    if (value && !settings?.issuing_ready) {
      Alert.alert('Emiterea nu poate fi activată', settings?.issuing_block_reason || 'Finalizează testarea conexiunilor, sincronizarea și alegerea seriei.');
      return;
    }
    setIssuingEnabled(value);
  };

  const toggleCapability = (key: string) => {
    setExpandedCapability((current) => current === key ? null : key);
  };

  const run = async () => {
    if (!token || busy) return;
    setBusy('sync');
    try {
      const updated = await shopApi.syncSmartBillReferences(token);
      if (dirty) setSettings(updated);
      else apply(updated);
      Alert.alert('Sincronizare terminată', 'Seriile și gestiunile produselor au fost actualizate. Sincronizarea automată rămâne activă.');
    } catch (error) { Alert.alert('Verificare eșuată', error instanceof Error ? error.message : 'Încearcă din nou.'); }
    finally { setBusy(''); }
  };

  const save = async () => {
    if (!token || !settings || busy) return;
    if (!series || !selectedSeries) return Alert.alert('Serie obligatorie', 'Alege o serie preluată din SmartBill.');
    const parsedDueDays = Math.trunc(Number(dueDays));
    if (!/^\d+$/.test(dueDays) || !Number.isFinite(parsedDueDays) || parsedDueDays < 0 || parsedDueDays > 365) return Alert.alert('Scadență invalidă', 'Alege între 0 și 365 de zile.');
    setBusy('save');
    try {
      apply(await shopApi.updateSmartBillSettings(token, { invoice_series: series, due_days: parsedDueDays, default_notes: notes.trim(), archive_pdf_enabled: archivePdf, issuing_enabled: issuingEnabled }));
      Alert.alert('Configurare salvată', 'SmartBill va aloca numărul real la emitere. Cubis nu menține o numerotare fiscală paralelă.');
    } catch (error) { Alert.alert('Configurare nesalvată', error instanceof Error ? error.message : 'Încearcă din nou.'); }
    finally { setBusy(''); }
  };

  if (!settings) return <View style={[s.state, styles.loading]}>
    <Image source={smartBillLogo} resizeMode="contain" style={styles.logo} />
    {busy ? <><ActivityIndicator color={blue} /><Text style={s.name}>Se încarcă SmartBill…</Text></> :
      <><Text style={s.name}>Configurarea nu a putut fi încărcată.</Text><Action label="Încearcă din nou" onPress={load} Icon={RefreshCw} /></>}
  </View>;

  const switchProps = {
    trackColor: { false: '#a7b9cc', true: blue }, thumbColor: '#fff',
    ...(Platform.OS === 'web' ? { activeThumbColor: '#fff' } : {}),
  };
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    style={[styles.page, { marginBottom: 66 + bottomInset }]}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
      <View style={[s.card, styles.section]}>
        <View style={s.row}>
          <Image source={smartBillLogo} resizeMode="contain" style={styles.logo} />
          <View style={s.grow}>
            <Text style={s.heading}>Sincronizare</Text>
            <Text style={s.caption}>{settings.read_enabled ? `La fiecare ${syncMinutes} min` : 'Indisponibilă'}</Text>
          </View>
          <Action compact label="Sincronizează acum" Icon={RefreshCw} disabled={!!busy || !settings.read_enabled} busy={busy === 'sync'} onPress={run} />
        </View>
        <View style={[s.row, s.cardBottom]}>
          <View style={s.grow}>
            <View style={styles.metric}><FileText size={16} color={blue} /><Text style={s.label}>Serii fiscale · {availableSeries.length}</Text></View>
            <Text style={s.caption}>{settings.series_last_synced_at || 'În așteptare'}</Text>
          </View>
          <View style={[s.grow, styles.divider]}>
            <View style={styles.metric}><Boxes size={16} color={blue} /><Text style={s.label}>Gestiuni · {settings.warehouses?.length || 0}</Text></View>
            <Text style={s.caption}>{settings.warehouse_last_synced_at || 'În așteptare'}</Text>
          </View>
        </View>
      </View>
      <View style={[styles.columns, wide && s.wide]}>
        <View style={[s.card, styles.section, wide && styles.half]}>
          <View style={s.row}><FileText size={19} color={blue} /><Text style={s.heading}>Detalii factură</Text></View>
          <View style={[s.cardBottom, ui.block]}>
            <Text style={s.label}>Seria facturii</Text>
            {availableSeries.map(item => {
              const selected = series === item.name;
              return <TouchableOpacity key={item.name} accessibilityRole="radio" aria-checked={selected} accessibilityLabel={`Seria ${item.name}`}
                onPress={() => setSeries(item.name)} disabled={!!busy} style={[s.row, styles.choice, selected && styles.selected]}>
                <View style={s.grow}><Text style={[s.name, selected && s.blue]}>{item.name}</Text></View>
                <Text style={s.caption}>Nr. următor · {item.next_number ?? '—'}</Text>
                <View style={[styles.radio, selected && styles.checked]} />
              </TouchableOpacity>;
            })}
            <Text style={s.caption}>{availableSeries.length ? 'SmartBill alocă numărul fiscal la emitere.' : 'Nu există serii. Sincronizează datele din SmartBill.'}</Text>
          </View>
          <View style={s.row}>
            <Text style={[s.label, s.grow]}>Scadență</Text>
            <TextInput style={[ui.field, styles.days]} value={dueDays} keyboardType="number-pad" accessibilityLabel="Zile scadență"
              editable={!busy} maxLength={3} onChangeText={value => setDueDays(value.replace(/\D/g, ''))} />
            <Text style={s.caption}>zile</Text>
          </View>
          <View style={ui.block}>
            <Text style={s.label}>Note implicite</Text>
            <TextInput style={[ui.field, styles.notes]} value={notes} placeholderTextColor={muted} maxLength={4000} multiline
              accessibilityLabel="Note implicite" editable={!busy} placeholder="Mesaj opțional afișat pe factură" onChangeText={setNotes} />
          </View>
        </View>
        <View style={[s.card, styles.section, wide && styles.half]}>
          <View style={s.row}><ShieldCheck size={19} color={blue} /><Text style={s.heading}>Emitere și livrare</Text></View>
          <View style={[s.row, s.cardBottom]}>
            <View style={s.factIcon}><Power size={17} color={blue} /></View>
            <View style={s.grow}><Text style={s.name}>Emitere facturi</Text>
              <Text style={s.caption}>{issuingEnabled ? 'Facturile noi se emit în SmartBill.' : settings.issuing_block_reason || 'Emiterea în SmartBill este oprită.'}</Text></View>
            <Switch {...switchProps} accessibilityLabel="Emitere facturi" value={issuingEnabled} onValueChange={toggleIssuing}
              disabled={!!busy || (!issuingEnabled && !settings.issuing_ready)} />
          </View>
          <View style={[s.row, s.cardBottom]}>
            <View style={s.factIcon}><Archive size={17} color={blue} /></View>
            <View style={s.grow}><Text style={s.name}>Arhivare PDF</Text><Text style={s.caption}>Păstrează pe server o copie a PDF-ului original.</Text></View>
            <Switch {...switchProps} accessibilityLabel="Arhivare PDF" value={archivePdf} onValueChange={setArchivePdf} disabled={!!busy} />
          </View>
          <View style={[s.row, s.cardBottom]}>
            <View style={s.factIcon}><Mail size={17} color={blue} /></View>
            <View style={s.grow}><Text style={s.name}>E-mail prin SmartBill</Text><Text style={s.caption}>Regulile pentru card și ramburs se aleg în Automatizări.</Text></View>
            <Text style={[s.label, { color: settings.email_enabled ? green : red }]}>{settings.email_enabled ? 'Permis' : 'Blocat'}</Text>
          </View>
          <View style={s.stateRow}><Info size={16} color={blue} /><Text style={[s.caption, s.grow]}>Stocul contabil rămâne în SmartBill. Alege gestiunea în fișa fiecărui produs.</Text></View>
        </View>
      </View>
      <View style={[s.card, styles.section]}>
        <View style={s.row}><ShieldCheck size={19} color={blue} /><Text style={[s.heading, s.grow]}>Verificări SmartBill</Text><Text style={s.label}>{capabilities.length}</Text></View>
        {capabilities.map(([key,item]) => {
          const status = String(item.status || '').trim().toLowerCase();
          const tone = capabilityTone(status);
          const expanded = key === expandedCapability;
          const Arrow = expanded ? ChevronDown : ChevronRight;
          const title = capabilityLabels[key] || key.replace(/_/g, ' ');
          return <View key={key} style={[s.cardBottom, ui.block]}>
            <TouchableOpacity style={s.row} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded }} onPress={() => toggleCapability(key)}>
              <View style={s.grow}>
                <Text style={[s.name, expanded && s.blue]}>{title}</Text>
                <Text style={[s.caption,{color: tone === 'blocked' ? red : tone === 'warning' ? '#935811' : green}]}>
                  {capabilityStatusLabels[status] || status.replace(/_/g, ' ') || 'Stare necunoscută'}
                </Text>
              </View>
              <Arrow size={18} color={muted} />
            </TouchableOpacity>
            {expanded && <Text style={s.caption}>{item.detail}</Text>}
          </View>;
        })}
        {!capabilities.length && <Text style={s.caption}>Nu există verificări suplimentare.</Text>}
      </View>
    </ScrollView>
    <View style={[ui.footer, styles.footer]}>
      <Text style={[s.caption,s.grow]}>{dirty ? 'Modificări nesalvate' : 'Configurare salvată'}</Text>
      <Action primary label="Salvează" busy={busy === 'save'} disabled={!!busy || !dirty} onPress={save} Icon={Check} />
    </View>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f5f9fd' },
  loading: { flex: 1, borderWidth: 0 },
  logo: { width: 46, height: 46 },
  section: { paddingVertical: 14, gap: 12 },
  columns: { gap: 10 },
  half: { flex: 1, minWidth: 0 },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  divider: { borderLeftWidth: 1, borderLeftColor: border, paddingLeft: 10 },
  choice: { padding: 11, minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: border },
  selected: { backgroundColor: '#edf6ff', borderColor: '#6ab0fa' },
  radio: { ...centered, width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: '#adc5dd' },
  checked: { borderColor: blue, borderWidth: 5 },
  days: { width: 76, textAlign: 'center', color: ink },
  notes: { minHeight: 72, textAlignVertical: 'top' },
  footer: { backgroundColor: 'white', paddingVertical: 8 },
});
