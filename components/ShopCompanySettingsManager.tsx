import { Action, blue, border, centered, green, muted, panel, Sheet, styles as s, ui } from '@/components/ShopRecordUI';
import { WhatsAppLogo } from '@/components/ShopWhatsAppManager';
import { useAuth } from '@/contexts/AuthContext';
import { ShopCompanySettings, shopApi } from '@/services/shopApi';
import { validPhone } from '@/shared/whatsapp';
import * as ImagePicker from 'expo-image-picker';
import {
  AlertCircle, Building2, CheckCircle2, Landmark, MapPin, Pencil, Phone, Plus, Receipt,
  RefreshCw, Save, Stamp, Trash2, Upload, type LucideIcon,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, Platform, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';

type PhoneFocus = 'whatsapp' | 'phone' | null;
const sections = [
  { title: 'Firmă', name: 'Date juridice', Icon: Building2 },
  { title: 'Contact', name: 'Contact și site', Icon: Phone },
  { title: 'Documente', name: 'Documente', Icon: Receipt },
] as const;
type Editor = { item: ShopCompanySettings; section: number; focus?: PhoneFocus };
const essentials = [
  ['legal_name', 'denumire legală'], ['cui', 'CUI'], ['address', 'sediu'],
  ['email', 'e-mail'], ['phone', 'telefon'], ['iban', 'IBAN'],
] as const;

const emptyCompany = (): ShopCompanySettings => ({
  id: 0,
  legal_name: '',
  trade_name: 'Cubis Shop',
  cui: '',
  registration_number: '',
  address: '',
  city: '',
  county: '',
  postal_code: '',
  country: 'România',
  physical_address: 'București–Ilfov',
  email: '',
  phone: '',
  whatsapp_enabled: false,
  website: 'https://cubisshop.ro',
  bank_name: '',
  iban: '',
  share_capital: '',
  stamp_url: null,
  is_default: true,
  vat_payer: false,
  vat_rate: 19,
});

function Fact({ label, value }: { label: string; value: string }) {
  return <View style={styles.fact}>
    <Text style={s.caption}>{label}</Text>
    <Text selectable style={styles.factValue}>{value || 'Necompletat'}</Text>
  </View>;
}

function Summary({ item, edit, remove }: { item: ShopCompanySettings; edit: (section: number) => void; remove?: () => void }) {
  const { width } = useWindowDimensions();
  const missing = essentials.filter(([key]) => !item[key]?.trim()).map(([, label]) => label);
  const completion = Math.round((1 - missing.length / essentials.length) * 100);
  const name = item.trade_name || item.legal_name || 'Firmă fără nume';
  const address = [item.address, item.city, item.city !== item.county && item.county, item.postal_code, item.country].filter(Boolean).join(', ');
  return <View style={styles.summary}>
    <View style={styles.top}>
      <View style={s.row}>
        <View style={s.avatar}><Building2 color={blue} size={21} /></View>
        <View style={s.grow}>
          <View style={ui.wrap}>
            <Text style={styles.name}>{name}</Text>
            {item.is_default && <View style={styles.badge}><View style={styles.dot} /><Text style={styles.active}>Implicită</Text></View>}
          </View>
          {!!item.legal_name && name !== item.legal_name && <Text style={s.caption}>{item.legal_name}</Text>}
        </View>
      </View>
      <View style={s.row}>
        <View style={s.grow}>
          <View style={s.row}><Text style={[s.label, s.grow]}>Profil completat</Text><Text style={s.name}>{completion}%</Text></View>
          <View style={styles.track}><View style={[styles.bar, { width: `${completion}%` }]} /></View>
        </View>
        <Action label="Editează" Icon={Pencil} primary onPress={() => edit(0)} />
        {!!remove && <Action label="Șterge firma" Icon={Trash2} danger compact onPress={remove} />}
      </View>
      {!!missing.length && <Text style={s.caption}>De completat · {missing.join(', ')}</Text>}
    </View>
    <View style={width >= 740 && s.wide}>
      {sections.map(({ name: label, Icon }, index) => <View key={label} style={[styles.group, width >= 740 && styles.column]}>
        <TouchableOpacity style={s.row} onPress={() => edit(index)} accessibilityRole="button" accessibilityLabel={`Editează · ${label}`}>
          <View style={s.factIcon}><Icon size={17} color={blue} /></View>
          <Text style={[s.heading, s.grow]}>{label}</Text>
          <View style={styles.edit}><Pencil size={16} color={blue} /></View>
        </TouchableOpacity>
        {index === 0 && <>
          <Fact label="CUI / CIF" value={item.cui} />
          <Fact label="Registrul comerțului" value={item.registration_number} />
          <Fact label="Sediu social" value={item.address ? address : ''} />
        </>}
        {index === 1 && <>
          <Fact label="Telefon" value={item.phone} />
          <Fact label="E-mail" value={item.email} />
          <Fact label="Website" value={item.website} />
          <Fact label="Adresă publică" value={item.physical_address} />
          <View style={s.row}><WhatsAppLogo size={16} color="#05945d" />
            <Text style={[s.label, s.grow]}>WhatsApp</Text>
            <Text style={item.whatsapp_enabled ? styles.active : s.caption}>{item.whatsapp_enabled ? 'Activ' : 'Inactiv'}</Text>
          </View>
        </>}
        {index === 2 && <>
          <Fact label="Regim TVA" value={item.vat_payer ? `Plătitoare · ${String(item.vat_rate).replace('.', ',')}%` : 'Neplătitoare de TVA'} />
          <Fact label="Bancă" value={item.bank_name} />
          <Fact label="IBAN" value={item.iban} />
          <Fact label="Capital social" value={item.share_capital} />
          {item.stamp_url ? <View style={styles.fact}><Text style={s.caption}>Ștampilă</Text>
            <Image source={{ uri: item.stamp_url }} resizeMode="contain" style={styles.preview} /></View>
            : <Fact label="Ștampilă" value="Fără ștampilă" />}
        </>}
      </View>)}
    </View>
  </View>;
}

export default function ShopCompanySettingsManager({ highlightPhone = null }: { highlightPhone?: PhoneFocus }) {
  const { token } = useAuth();
  const [companies, setCompanies] = useState<ShopCompanySettings[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [removing, setRemoving] = useState<ShopCompanySettings | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const pendingPhone = useRef(highlightPhone);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setLoadError('');
    try {
      const list = await shopApi.listCompanySettings(token);
      setCompanies(list);
      if (pendingPhone.current) {
        const item = list.find(entry => entry.is_default) || list[0] || emptyCompany();
        setEditor({ item, section: 1, focus: pendingPhone.current });
        pendingPhone.current = null;
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Datele firmei nu s-au putut încărca.');
    } finally { setLoading(false); }
  }, [token]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(timeout);
  }, [notice]);

  const confirmRemoval = async () => {
    if (!token || !removing || deleting || companies.length <= 1) return;
    setDeleting(true);
    try {
      await shopApi.deleteCompanySettings(token, removing.id);
      setRemoving(null);
      setNotice('Firma a fost ștearsă.');
      await load();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Firma nu a putut fi ștearsă.');
    } finally { setDeleting(false); }
  };

  return <View style={s.content}>
    {loading ? <View style={s.state}><ActivityIndicator color={blue} /><Text style={s.stateText}>Se încarcă datele firmei…</Text></View>
      : loadError ? <View style={s.state}><AlertCircle size={24} color={blue} /><Text style={s.stateText}>{loadError}</Text>
        <Action label="Încearcă din nou" Icon={RefreshCw} onPress={load} /></View>
      : <>
        <View style={s.row}>
          <Text style={[s.caption, s.grow]}>Datele folosite în magazin și pe documente.</Text>
          <Action compact label="Actualizează datele firmei" Icon={RefreshCw} onPress={load} />
        </View>
        {!!notice && <View style={styles.success} accessibilityLiveRegion="polite">
          <CheckCircle2 size={17} color={green} /><Text style={[s.label, { color: green }]}>{notice}</Text>
        </View>}
        {companies.map(item => <Summary key={item.id} item={item} edit={section => setEditor({ item, section })}
          remove={companies.length > 1 ? () => { setDeleteError(''); setRemoving(item); } : undefined} />)}
        {!companies.length && <View style={s.state}>
          <View style={s.avatar}><Building2 color={blue} size={21} /></View>
          <Text style={s.heading}>Configurează prima firmă</Text>
          <Text style={s.stateText}>Adaugă denumirea legală și datele de contact ale magazinului.</Text>
          <Action label="Configurează firma" Icon={Plus} primary onPress={() => setEditor({ item: emptyCompany(), section: 0 })} />
        </View>}
      </>}
    {editor && token && <CompanyEditor initial={editor} multiple={companies.length > 1} token={token}
      onClose={() => setEditor(null)} onSaved={saved => {
        setEditor(null);
        setNotice('Datele firmei au fost salvate.');
        if (companies.length > 1) void load();
        else setCompanies([saved]);
      }} />}
    {removing && <Sheet title="Ștergi firma?" Icon={Trash2} danger busy={deleting} error={deleteError}
      onClose={() => setRemoving(null)} footer={<>
        <Action label="Renunță" disabled={deleting} onPress={() => setRemoving(null)} />
        <Action label="Șterge firma" Icon={Trash2} primary danger busy={deleting} onPress={confirmRemoval} />
      </>}>
      <Text style={s.name}>{removing.legal_name || removing.trade_name}</Text>
      <Text style={s.caption}>Datele și ștampila firmei vor fi șterse definitiv.</Text>
    </Sheet>}
  </View>;
}

function CompanyEditor({ initial, multiple, token, onSaved, onClose }: {
  initial: Editor; multiple: boolean; token: string; onSaved: (item: ShopCompanySettings) => void; onClose: () => void;
}) {
  const { width } = useWindowDimensions();
  const [section, setSection] = useState(initial.section);
  const [company, setCompany] = useState(() => ({ ...initial.item, is_default: !multiple || initial.item.is_default }));
  const [rate, setRate] = useState(String(company.vat_rate ?? 19).replace('.', ','));
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const [needsPhone, setNeedsPhone] = useState(false);
  const [spotlight, setSpotlight] = useState<PhoneFocus>(initial.focus || null);
  const phoneRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const hasPhone = validPhone(company.phone);
  const busy = picking || saving;

  useEffect(() => {
    if (!spotlight || needsPhone || section !== 1) return;
    const frame = requestAnimationFrame(() => {
      phoneRef.current?.focus();
      if (Platform.OS === 'web') {
        const input = phoneRef.current as unknown as HTMLInputElement | null;
        input?.select();
        input?.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [spotlight, section, needsPhone]);

  const update = <K extends keyof ShopCompanySettings>(key: K, value: ShopCompanySettings[K]) => {
    setError('');
    setCompany(current => ({
      ...current, [key]: value,
      ...(key === 'phone' && !validPhone(String(value)) ? { whatsapp_enabled: false } : {}),
    }));
  };

  const pickStamp = async () => {
    if (busy) return;
    setError('');
    setPicking(true);
    Keyboard.dismiss();
    try {
      if (Platform.OS !== 'web' && !(await ImagePicker.requestMediaLibraryPermissionsAsync()).granted) {
        setError('Permite accesul la fotografii pentru a selecta ștampila.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: .85, base64: true });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset?.base64) throw new Error('Nu am putut citi imaginea. Alege alt fișier.');
      const mime = asset.base64.startsWith('iVBOR') ? 'image/png' : asset.base64.startsWith('/9j/') ? 'image/jpeg' :
        asset.base64.startsWith('UklGR') ? 'image/webp' : null;
      if (!mime || asset.base64.length > 8 * 1024 * 1024) {
        setError('Alege o imagine JPG, PNG sau WebP de cel mult 6 MB.');
        return;
      }
      setCompany(current => ({ ...current, stamp_base64: `data:${mime};base64,${asset.base64}`, remove_stamp: false }));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Imaginea nu a putut fi selectată.'); }
    finally { setPicking(false); }
  };
  const stamp = company.remove_stamp ? null : company.stamp_base64 || company.stamp_url;
  const save = async () => {
    if (busy) return;
    Keyboard.dismiss();
    const invalid = (step: number, message: string) => { setSection(step); setError(message); };
    if (!company.legal_name?.trim()) return invalid(0, 'Completează denumirea legală a firmei.');
    if (company.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(company.email.trim())) return invalid(1, 'Verifică adresa de e-mail.');
    if (company.website?.trim() && !/^https?:\/\/[^\s/]+/i.test(company.website.trim())) return invalid(1, 'Scrie adresa completă, inclusiv https://');
    const vat = Number(rate.trim().replace(',', '.'));
    if (company.vat_payer && (!/^\d{1,3}([.,]\d{1,2})?$/.test(rate.trim()) || vat > 100)) {
      return invalid(2, 'Introdu o cotă TVA între 0 și 100, cu maximum două zecimale.');
    }
    const data = { ...company, vat_rate: company.vat_payer ? vat : initial.item.vat_rate, iban: (company.iban || '').replace(/\s/g, '').toUpperCase() };
    setError('');
    setSaving(true);
    try {
      const saved = company.id
        ? await shopApi.updateCompanySettings(token, company.id, {
          ...data,
          // Preserve changes made from the other app when this switch was untouched.
          whatsapp_enabled: initial.item.whatsapp_enabled === company.whatsapp_enabled ? undefined : hasPhone && company.whatsapp_enabled,
        })
        : await shopApi.createCompanySettings(token, data);
      onSaved(saved);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Datele firmei nu au putut fi salvate.');
      setSaving(false);
    }
  };

  const tabs = <View style={styles.tabs}>
    {sections.map(({ title, Icon }, index) => <TouchableOpacity key={title} accessibilityRole="button"
      disabled={busy} accessibilityLabel={title} accessibilityState={{ selected: section === index }}
      style={[s.filter, styles.tab, section === index && s.chosen]}
      onPress={() => { Keyboard.dismiss(); setSpotlight(null); setSection(index); }}>
      {width >= 375 && <Icon size={15} color={section === index ? blue : muted} />}
      <Text style={[s.filterLabel, section === index && s.blue]}>{title}</Text>
    </TouchableOpacity>)}
  </View>;
  const dismissPhone = () => setNeedsPhone(false);
  return <Sheet title={needsPhone ? 'Adaugă un telefon' : company.id ? 'Editează firma' : 'Configurează firma'}
    Icon={needsPhone ? Phone : Building2} onClose={needsPhone ? dismissPhone : onClose} busy={busy} editing={!needsPhone}
    onShow={() => { if (spotlight && Platform.OS !== 'web') phoneRef.current?.focus(); }}
    step={needsPhone ? 3 : section} error={needsPhone ? '' : error} tabs={needsPhone ? undefined : tabs}
    footer={needsPhone
      ? <Action primary label="Adaugă telefon" Icon={Phone} onPress={() => { setSpotlight('whatsapp'); dismissPhone(); }} />
      : <>
        <Action label="Renunță" disabled={busy} onPress={onClose} />
        <Action label="Salvează firma" Icon={Save} primary busy={saving} disabled={picking} onPress={save} />
      </>}>
    {needsPhone ? <View style={s.row}>
      <View style={styles.waIcon}><WhatsAppLogo size={21} /></View>
      <Text style={[s.name, s.grow]}>Completează câmpul Telefon cu un număr valid în Datele firmei pentru a activa butonul de WhatsApp.</Text>
    </View> : section === 0 ? <>
      <Field label="Denumire legală *" value={company.legal_name} maxLength={180} onChangeText={value => update('legal_name', value)} placeholder="Denumirea completă a firmei" />
      <Field label="Nume comercial" value={company.trade_name} maxLength={180} onChangeText={value => update('trade_name', value)} placeholder="Cubis Shop" />
      <View style={styles.pair}>
        <Field label="CUI / CIF" value={company.cui} maxLength={60} onChangeText={value => update('cui', value)} />
        <Field label="Registrul comerțului" value={company.registration_number} maxLength={80} onChangeText={value => update('registration_number', value)} />
      </View>
      {multiple && <Toggle label="Firmă implicită" hint="Folosită automat pentru comenzi și documente." value={company.is_default} onChange={value => update('is_default', value)} />}
      <Heading Icon={MapPin} title="Sediu social" />
      <Field label="Adresa sediului social" value={company.address} maxLength={255} onChangeText={value => update('address', value)} />
      <View style={styles.pair}>
        <Field label="Localitate" value={company.city} maxLength={120} onChangeText={value => update('city', value)} />
        <Field label="Județ" value={company.county} maxLength={120} onChangeText={value => update('county', value)} />
      </View>
      <View style={styles.pair}>
        <Field label="Cod poștal" value={company.postal_code} maxLength={30} onChangeText={value => update('postal_code', value)} />
        <Field label="Țară" value={company.country} maxLength={80} onChangeText={value => update('country', value)} />
      </View>
    </> : section === 1 ? <>
      <Field inputRef={phoneRef} label={spotlight === 'whatsapp' ? 'Telefon · WhatsApp' : 'Telefon'} value={company.phone}
        keyboardType="phone-pad" maxLength={50} placeholder="+40 7xx xxx xxx" selectTextOnFocus={!!spotlight}
        onBlur={() => setSpotlight(null)} spotlight={spotlight} onChangeText={value => update('phone', value)} />
      <Toggle label="Buton de WhatsApp" whatsapp value={hasPhone && !!company.whatsapp_enabled}
        hint={!hasPhone ? 'Adaugă un număr valid pentru activare.' : company.whatsapp_enabled ? 'Activ pe site. Alege paginile din Personalizare.' : 'Permite contactul direct pe site.'}
        onChange={value => update('whatsapp_enabled', value)} onBlocked={hasPhone ? undefined : () => { Keyboard.dismiss(); setNeedsPhone(true); }} />
      <Field label="E-mail" value={company.email} maxLength={180} onChangeText={value => update('email', value)} keyboardType="email-address" autoCapitalize="none" placeholder="contact@exemplu.ro" />
      <Field label="Website" value={company.website} maxLength={180} onChangeText={value => update('website', value)} autoCapitalize="none" keyboardType="url" />
      <Heading Icon={MapPin} title="Adresă publică" />
      <Field label="Adresă fizică sau zonă deservită" value={company.physical_address} maxLength={255} onChangeText={value => update('physical_address', value)} placeholder="București–Ilfov" />
      <Text style={s.caption}>Dacă nu ai un punct fix, poți completa doar zona deservită.</Text>
    </> : <>
      <Toggle label="Plătitoare de TVA" hint="Activează dacă firma este înregistrată în scopuri de TVA." value={company.vat_payer} onChange={value => update('vat_payer', value)} />
      {company.vat_payer && <View style={s.row}>
        <View style={{ width: 110 }}><Field label="Cotă TVA (%)" value={rate} onChangeText={value => { setError(''); setRate(value); }} keyboardType="decimal-pad" /></View>
        <Text style={[s.caption, s.grow]}>TVA este inclusă în prețul final și apare separat în comandă.</Text>
      </View>}
      <Heading Icon={Landmark} title="Date bancare" />
      <Field label="Bancă" value={company.bank_name} maxLength={180} onChangeText={value => update('bank_name', value)} />
      <Field label="IBAN" value={company.iban} maxLength={80} onChangeText={value => update('iban', value.toUpperCase().replace(/\s/g, ''))} autoCapitalize="characters" />
      <Field label="Capital social" value={company.share_capital} maxLength={80} onChangeText={value => update('share_capital', value)} placeholder="200 lei" />
      <Heading Icon={Stamp} title="Ștampila firmei" />
      {stamp && <Image source={{ uri: stamp }} resizeMode="contain" accessibilityLabel="Ștampila firmei" style={styles.stamp} />}
      <View style={s.row}>
        <View style={s.grow}><Action label={stamp ? 'Schimbă ștampila' : 'Alege ștampila'} Icon={Upload} onPress={pickStamp} busy={picking} /></View>
        {!!stamp && <Action label="Elimină ștampila" Icon={Trash2} compact danger onPress={() => {
          setCompany(current => ({ ...current, stamp_base64: undefined, remove_stamp: true }));
          setError('');
        }} />}
      </View>
      <Text style={s.caption}>JPG, PNG sau WebP · maximum 6 MB</Text>
    </>}
  </Sheet>;
}

function Heading({ Icon, title }: { Icon: LucideIcon; title: string }) {
  return <View style={[s.row, s.cardBottom]}><Icon size={16} color={blue} /><Text style={s.name}>{title}</Text></View>;
}

function Field({ label, inputRef, spotlight, onBlur, ...props }: React.ComponentProps<typeof TextInput> & {
  label: string; inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>; spotlight?: PhoneFocus;
}) {
  const [focused, setFocused] = useState(false);
  return <View style={styles.field}>
    <Text style={[s.label, focused && s.blue, spotlight === 'whatsapp' && { color: green }]}>{label}</Text>
    <TextInput ref={inputRef} accessibilityLabel={label} placeholderTextColor="#72889d" autoCorrect={false} {...props}
      onFocus={() => setFocused(true)} onBlur={event => { setFocused(false); onBlur?.(event); }}
      style={[ui.field, focused && styles.focus, spotlight === 'whatsapp' && styles.waFocus, spotlight === 'phone' && styles.phoneFocus]} />
  </View>;
}

function Toggle({ label, hint, value, onChange, onBlocked, whatsapp }: {
  label: string; hint: string; value: boolean; onChange: (value: boolean) => void; onBlocked?: () => void; whatsapp?: boolean;
}) {
  return <TouchableOpacity style={[s.stateRow, whatsapp && value && styles.waActive]} accessibilityRole={onBlocked ? 'button' : 'switch'}
    accessibilityLabel={label} accessibilityState={onBlocked ? undefined : { checked: value }} accessibilityHint={hint}
    activeOpacity={.8} onPress={onBlocked || (() => onChange(!value))}>
    {whatsapp && <View style={styles.waIcon}><WhatsAppLogo size={20} /></View>}
    <View style={s.grow}><Text style={s.name}>{label}</Text><Text style={s.caption}>{hint}</Text></View>
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Switch disabled={!!onBlocked} value={value} accessible={false} thumbColor="#fff"
        trackColor={{ true: whatsapp ? '#0ca664' : blue, false: '#a7b9cc' }}
        {...(Platform.OS === 'web' ? { activeThumbColor: '#fff', tabIndex: -1 } : {})} />
    </View>
  </TouchableOpacity>;
}

const styles = StyleSheet.create({
  summary: { ...panel, overflow: 'hidden' },
  top: { padding: 14, gap: 12, backgroundColor: '#f9fcff' },
  name: { ...s.title, flexShrink: 1 },
  badge: { ...s.status, backgroundColor: '#e5f7ef' },
  active: { ...s.statusLabel, color: green },
  dot: { ...s.dot, backgroundColor: '#16a372' },
  track: { height: 5, borderRadius: 4, marginTop: 4, backgroundColor: '#dfebf7' },
  bar: { height: 5, borderRadius: 4, backgroundColor: blue },
  group: { paddingHorizontal: 14, paddingBottom: 15, paddingTop: 10, borderTopColor: border, borderTopWidth: 1, gap: 9 },
  column: { flex: 1, minWidth: 0 },
  edit: { ...centered, width: 40, height: 42, borderRadius: 12, backgroundColor: '#f3f8ff' },
  fact: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', columnGap: 10, rowGap: 2, flexWrap: 'wrap' },
  factValue: { ...s.label, fontSize: 13, lineHeight: 18, flexShrink: 1, textAlign: 'right', flexGrow: 1 },
  success: { ...s.row, backgroundColor: '#eafaf2', borderRadius: 12, padding: 12 },
  tabs: { ...s.filters, marginHorizontal: 12, marginTop: 12, flexWrap: 'nowrap' },
  tab: { minHeight: 41 },
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  field: { flexGrow: 1, flexBasis: 'auto', flexShrink: 1, minWidth: 0, gap: 5 },
  focus: { ...s.focused, outlineWidth: 0 },
  waFocus: { borderWidth: 2, borderColor: '#0ca664', backgroundColor: '#f0fdf7' },
  phoneFocus: { borderWidth: 2, borderColor: '#1580eb', backgroundColor: '#edf7ff' },
  waActive: { backgroundColor: '#effbf6', borderColor: '#c4ebd6' },
  waIcon: { ...centered, width: 33, height: 33, backgroundColor: '#0ca664', borderRadius: 11 },
  stamp: { ...panel, width: '100%', height: 96 },
  preview: { width: 92, height: 50 },
});
