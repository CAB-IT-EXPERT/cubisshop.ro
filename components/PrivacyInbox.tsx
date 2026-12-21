import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Download, FileJson, FileText, LockKeyhole, Mail, MailMinus, Pencil, RefreshCw, Search, Send, ShieldCheck, Trash2, Undo2, X } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Theme } from '@/constants/colors';
import { PrivacyPlan, PrivacyRequest, shopApi } from '@/services/shopApi';

const c = Theme.colors;
const font = Theme.typography;
const perPage = 4;
const filters = { all: 'Toate', new: 'Noi', working: 'În lucru', resolved: 'Finalizate' };
const states = {
  new: ['Nouă', c.brand.primaryText, c.surface.brandSoft],
  working: ['În lucru', c.state.warning, c.state.warningSoft],
  resolved: ['Finalizată', c.state.success, c.state.successSoft],
};
const actions = {
  erase: ['Gestionează ștergerea', Trash2, c.state.error, c.state.errorSoft, c.state.errorBright],
  access: ['Pregătește copia datelor', FileText, c.brand.primaryText, c.surface.brandSoft, c.brand.primary],
  correct: ['Rectifică datele', Pencil, '#6245BE', '#F3F0FF', '#9173EA'],
  marketing: ['Gestionează dezabonarea', Mail, c.brand.secondaryAction, c.surface.cyanSoft, c.brand.cyanStrong],
  portable: ['Pregătește exportul JSON', Download, c.state.success, c.state.successSoft, '#0AB690'],
  restrict: ['Gestionează restricționarea', LockKeyhole, c.state.warning, c.state.warningSoft, c.state.warningBright],
} as const;
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const dateFormat = new Intl.DateTimeFormat('ro-RO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function Tool({ label, Icon, onPress, disabled }: { label: string; Icon: typeof X; onPress: () => void; disabled?: boolean }) {
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
    onPress={onPress} style={[s.tool, disabled && s.disabled]}><Icon size={18} color={c.brand.navySoft} /></TouchableOpacity>;
}

function Emblem() {
  return <LinearGradient colors={[c.brand.primary,c.brand.primaryAction]} style={s.emblem}>
    <ShieldCheck color={c.text.onBrand} size={21}/></LinearGradient>;
}

function Summary({ row, onPress }: { row: PrivacyRequest; onPress?: () => void }) {
  const [, Icon, color, backgroundColor] = actions[row.kind] ?? actions.access;
  const [label, ink, tint] = states[row.status];
  const content = <>
    <View style={[s.mark, { backgroundColor }]}><Icon size={17} color={color} /></View>
    <View style={s.flex}>
      <Text style={s.subject}>{row.label}</Text>
      {!!onPress && <Text style={s.small} numberOfLines={1}>{row.email}</Text>}
      <View style={s.metadata}>
        <View style={[s.badge, { backgroundColor: tint }]}><Text style={[s.badgeText, { color: ink }]}>{label}</Text></View>
        <Text style={s.date}>{dateFormat.format(new Date(row.created_at.replace(' ','T')))}</Text>
      </View>
    </View>
    {!!onPress && <ChevronRight size={17} color={c.text.muted} />}
  </>;
  return onPress ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={row.label + ' · ' + row.email}
    style={[s.row,s.listItem]} onPress={onPress}>{content}</TouchableOpacity> : <View style={s.row}>{content}</View>;
}

function Attachment({ kind, file }: { kind: PrivacyRequest['kind']; file: string }) {
  const [expanded, setExpanded] = useState(false);
  const [, , accent, tint] = actions[kind];
  const name = kind === 'access' ? 'cubis-date-personale.json' : 'cubis-portabilitate.json';
  const size = useMemo(() => {
    const bytes = typeof TextEncoder === 'function'
      ? new TextEncoder().encode(file).length
      : encodeURIComponent(file).replace(/%[0-9A-F]{2}/g, '_').length;
    return bytes < 1000 ? bytes + ' B' : (bytes / 1000).toLocaleString('ro-RO', { maximumFractionDigits: 1 }) + ' KB';
  }, [file]);
  const Chevron = expanded ? ChevronUp : ChevronDown;
  return <View style={[s.attachment, { borderColor: accent + '30' }]}>
    <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded }}
      accessibilityLabel={`${expanded ? 'Ascunde' : 'Vezi'} fișierul ${name}, ${size}`}
      onPress={() => setExpanded(!expanded)} style={s.attachmentRow}>
      <View style={[s.mark, {backgroundColor:tint}]}><FileJson color={accent} size={21}/></View>
      <View style={s.flex}>
        <Text style={s.filename}>{name}</Text>
        <Text style={s.fileSize}>Fișier JSON · {size}</Text>
      </View>
      <View style={[s.chevron, {backgroundColor:tint}]}><Chevron size={16} color={accent}/></View>
    </TouchableOpacity>
    {expanded && <ScrollView nestedScrollEnabled style={s.preview} persistentScrollbar>
      <Text selectable style={s.file}>{file}</Text>
    </ScrollView>}
  </View>;
}

const effectIcons: Partial<Record<PrivacyRequest['kind'], (typeof X)[]>> = {
  erase: [Trash2, MailMinus, ShieldCheck],
  marketing: [MailMinus, ShieldCheck],
  restrict: [LockKeyhole, ShieldCheck],
};

function OperationScope({kind, plan}: { kind: PrivacyRequest['kind']; plan: PrivacyPlan }) {
  const icons = effectIcons[kind];
  const lines = plan.scope.split('. ');
  if (!plan.available || !icons || lines.length !== icons.length) return <Text style={s.scope}>{plan.scope}</Text>;
  const [, , accent, tint] = actions[kind];
  return <View style={[s.attachment, {borderColor:accent + '30'}]}>
    {icons.map((Icon, i) => {
      const kept = i === lines.length - 1;
      return <View key={i} style={[s.attachmentRow, i > 0 && s.separator]}>
        <View style={[s.effectIcon, {backgroundColor:kept ? c.state.successSoft : tint}]}>
          <Icon color={kept ? c.state.success : accent} size={16}/>
        </View>
        <Text style={[s.scope,s.flex]}>{lines[i]}{kept ? '' : '.'}</Text>
      </View>;
    })}
  </View>;
}

function Operation({ kind, plan, changes, confirming, change, discard }: {
  kind: PrivacyRequest['kind']; plan: PrivacyPlan; changes: Record<string,string>; confirming: boolean;
  change: (key:string,value:string) => void; discard: () => void;
}) {
  const [, KindIcon, accent, tint, bright] = actions[kind];
  const Icon = kind === 'access' ? Send : KindIcon;
  return <LinearGradient colors={[tint,c.surface.subtle]} start={{x:0,y:0}} end={{x:1,y:0.6}}
    style={[s.operation, {borderColor:accent + '30'}]}>
    <View style={s.operationHead}>
      <LinearGradient colors={[bright,accent]} start={{x:0,y:0}} end={{x:1,y:1}} style={s.mark}>
        <Icon size={18} color={c.text.onBrand}/>
      </LinearGradient>
      <Text style={[s.subject,s.flex]}>{plan.title}</Text>
      {!confirming && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Renunță la operațiune"
        hitSlop={5} style={s.discard} onPress={discard}>
        <Undo2 size={14} color={c.brand.navySoft}/><Text style={s.discardText}>Renunță</Text>
      </TouchableOpacity>}
    </View>
    <OperationScope kind={kind} plan={plan}/>
    {!!plan.file && <Attachment kind={kind} file={plan.file}/>}
    {plan.fields.map(field => confirming && !(field.key in changes) ? null : <View key={field.key}
      style={[s.field, confirming && s.changed, confirming && {borderColor:accent + '30'}]}>
      <Text style={s.caption}>{field.label}</Text>
      {confirming ? <View style={s.row}>
        <Text style={[s.scope,s.shrink]}>{field.value || 'Necompletat'}</Text>
        <ArrowRight size={17} color={accent}/>
        <Text style={[s.subject,s.shrink,{color:accent}]}>{changes[field.key]}</Text>
      </View> :
        <TextInput accessibilityLabel={field.label} style={s.edit} value={changes[field.key] ?? field.value}
          onChangeText={value => change(field.key, value)} maxLength={field.max} />}
    </View>)}
  </LinearGradient>;
}

export default function PrivacyInbox({ token, onChanged }: { token: string; onChanged: () => void }) {
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<PrivacyRequest[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<keyof typeof filters>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [id, setId] = useState('');
  const [plan, setPlan] = useState<PrivacyPlan | null>(null);
  const [changes, setChanges] = useState<Record<string,string>>({});
  const [confirming, setConfirming] = useState(false);
  const [verified, setVerified] = useState(false);
  const [drafts, setDrafts] = useState<Record<string,string>>({});
  const reload = useRef(false);
  const generation = useRef({ serial: 0 }).current;
  const selected = rows.find(row => row.id === id);
  const draft = drafts[id] || '';
  const count = useMemo(() => rows.filter(row => row.status !== 'resolved').length, [rows]);
  const filtered = useMemo(() => {
    const key = normalize(query);
    return rows.filter(row => (filter === 'all' || filter === row.status) && (!key || normalize(row.label + ' ' + row.email).includes(key)));
  }, [rows, query, filter]);
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const current = Math.min(page, pages);
  const start = (current - 1) * perPage;

  const refresh = useCallback(async () => {
    const key = ++generation.serial;
    setLoading(true);
    setError('');
    try {
      const result = await shopApi.listPrivacyRequests(token);
      if (key === generation.serial) setRows(result);
    } catch (e) {
      if (key === generation.serial) setError(e instanceof Error ? e.message : 'Lista nu a putut fi încărcată.');
    } finally { if (key === generation.serial) setLoading(false); }
  }, [token, generation]);
  useEffect(() => {
    void refresh();
    return () => { generation.serial++; };
  }, [refresh, generation]);

  function reset() {
    setPlan(null); setChanges({}); setConfirming(false); setVerified(false); setError('');
  }
  function close() {
    if (busy) return;
    Keyboard.dismiss();
    setOpen(false); setId('');
    if (selected) reset();
    if (reload.current) { reload.current = false; onChanged(); }
  }
  function back() {
    if (busy) return;
    Keyboard.dismiss();
    if (confirming) { setVerified(false); setConfirming(false); setError(''); }
    else if (plan) reset();
    else if (id) { setId(''); reset(); }
    else close();
  }
  async function prepare() {
    if (busy || !selected) return;
    setBusy(true); setError('');
    try { setPlan(await shopApi.previewPrivacyRequest(token, id)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Nu am putut verifica datele.'); }
    finally { setBusy(false); }
  }

  const allowed = selected?.status === 'new' || (plan
    ? plan.available && (!plan.fields.length || Object.keys(changes).length > 0) && (!confirming || verified)
    : !!draft.trim());
  async function submit() {
    if (!selected || busy || selected.status === 'resolved' || !allowed) return;
    Keyboard.dismiss();
    const status = selected.status === 'new' ? 'working' : 'resolved';
    if (status === 'resolved' && !confirming) { setConfirming(true); setError(''); return; }
    setBusy(true); setError('');
    try {
      let reply = draft.trim();
      if (plan) {
        const result = await shopApi.executePrivacyRequest(token, selected, plan, changes, reply);
        reply = result.reply;
        if (['correct','erase','restrict'].includes(selected.kind)) reload.current = true;
      } else {
        await shopApi.updatePrivacyRequest(token, id, status, reply);
      }
      setRows(prev => prev.map(row => row.id === id ? { ...row, status, reply } : row));
      if (status === 'resolved') setDrafts(prev => ({ ...prev, [id]: '' }));
      reset();
    } catch (e) { setError(e instanceof Error ? e.message : 'Actualizarea a eșuat.'); }
    finally { setBusy(false); }
  }
  const actionTitle = selected?.status === 'new' ? 'Preia cererea' : plan
    ? (confirming ? (selected?.kind === 'erase' ? 'Șterge și trimite' : 'Aplică și trimite') : 'Verifică operațiunea')
    : (confirming ? 'Trimite și finalizează' : 'Doar răspuns');
  const resolved = selected?.status === 'resolved';
  return <>
    <TouchableOpacity style={s.launch} accessibilityRole="button" accessibilityLabel="Solicitări GDPR" onPress={() => {
      setOpen(true); if (error || (!loading && !rows.length)) void refresh();
    }}>
      <Emblem /><Text style={[s.subject,s.flex]}>Solicitări GDPR</Text>
      <View style={s.badge}><Text style={s.badgeText}>{loading ? '…' : error ? 'Reîncearcă' : count === 1 ? '1 deschisă' : count + ' deschise'}</Text></View>
      <ChevronRight size={17} color={c.brand.primaryText} />
    </TouchableOpacity>
    <Modal visible={open} transparent animationType="fade" onRequestClose={back} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.overlay}>
        <Pressable onPress={close} style={StyleSheet.absoluteFill} accessibilityLabel="Închide fereastra" />
        <View style={[s.modal, { marginTop: insets.top + 10, marginBottom: insets.bottom + 10 }]} accessibilityViewIsModal>
          <LinearGradient colors={Theme.gradients.modal} start={{ x:0, y:0 }} end={{ x:1, y:0 }} style={s.header}>
            {selected ? <Tool label="Înapoi" Icon={ChevronLeft} onPress={back} disabled={busy}/> : <Emblem/>}
            <Text style={[s.heading, !!selected && s.center]}>{confirming ? 'Confirmă trimiterea' : selected ? 'Detalii solicitare' : 'Solicitări GDPR'}</Text>
            {!selected && <Tool label="Actualizează" Icon={RefreshCw} onPress={refresh} disabled={loading}/>}
            <Tool label="Închide" Icon={X} onPress={close} disabled={busy}/>
          </LinearGradient>
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
          {!selected ? <>
            <View style={s.bar}>
              <View style={s.search}>
                <Search size={17} color={c.text.muted} />
                <TextInput style={s.searchInput} value={query} onChangeText={v => {setQuery(v);setPage(1);}}
                  autoCapitalize="none" autoCorrect={false} accessibilityLabel="Caută în solicitări"
                  placeholder="E-mail sau tip de cerere" placeholderTextColor={c.text.muted}/>
                {!!query && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Șterge căutarea" hitSlop={8} onPress={() => {setQuery('');setPage(1);}}><X size={16} color={c.text.muted}/></TouchableOpacity>}
              </View>
              <View style={s.tabs}>{(Object.keys(filters) as (keyof typeof filters)[]).map(key =>
                <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{selected:filter===key}} style={[s.tab, filter===key && s.activeTab]}
                  onPress={() => {Keyboard.dismiss();setFilter(key);setPage(1);}}>
                  <Text style={[s.tabText, filter===key && s.activeLabel]}>{filters[key]}</Text>
                </TouchableOpacity>)}</View>
            </View>
            <ScrollView key={current + filter + query} keyboardShouldPersistTaps="handled" style={s.scroll}>
              {loading ? <ActivityIndicator style={s.blank} color={c.brand.primaryAction} /> : filtered.length ?
                filtered.slice(start,start+perPage).map(row => <Summary row={row} key={row.id} onPress={() => {Keyboard.dismiss(); reset();setId(row.id);}}/>) :
                <View style={s.blank}><ShieldCheck size={30} color={c.brand.primaryText}/><Text style={s.subject}>{error ? 'Lista nu este disponibilă' : !rows.length ? 'Nicio solicitare confirmată' : 'Niciun rezultat'}</Text>
                  {!!(error || rows.length) && <TouchableOpacity style={s.link} onPress={() => {
                    if (error) void refresh(); else { setPage(1);setQuery('');setFilter('all'); }
                  }}><Text style={s.linkText}>{error ? 'Reîncearcă' : 'Resetează filtrele'}</Text></TouchableOpacity>}
                </View>}
            </ScrollView>
            {!loading && filtered.length > 0 && <View style={s.footer}>
              <Text style={[s.small,s.flex]}>{start+1}–{Math.min(start+perPage,filtered.length)} din {filtered.length}</Text>
              <Tool label="Pagina anterioară" Icon={ChevronLeft} disabled={current===1} onPress={() => setPage(current-1)} />
              <Text style={s.page}>{current} / {pages}</Text>
              <Tool label="Pagina următoare" Icon={ChevronRight} disabled={current===pages} onPress={() => setPage(current+1)} />
            </View>}
          </> : <>
            <ScrollView key={id + String(confirming) + String(!!plan)} keyboardShouldPersistTaps="handled" style={s.scroll} contentContainerStyle={s.detail}>
              <Summary row={selected}/>
              <View style={s.message}>
                <Text style={s.caption}>{confirming ? 'Destinatar' : 'Solicitant'}</Text>
                <Text selectable style={s.subject}>{selected.email}</Text>
                {!confirming && <Text selectable style={s.body}>{selected.details || 'Fără detalii suplimentare.'}</Text>}
              </View>
              {plan ? <Operation kind={selected.kind} plan={plan} confirming={confirming} changes={changes} discard={reset} change={(key,value) => {
                setChanges(prev => {
                  const next = { ...prev, [key]:value };
                  if (value === plan.fields.find(field=>field.key===key)?.value) delete next[key];
                  return next;
                });
              }}/> : selected.status === 'working' && !confirming ?
                <TouchableOpacity accessibilityRole="button" style={s.prepare} disabled={busy} onPress={prepare}>
                  <ShieldCheck size={19} color={c.brand.primaryText}/><Text style={[s.linkText,s.flex]}>{actions[selected.kind]?.[0] || 'Verifică datele'}</Text><ChevronRight size={17} color={c.brand.primaryText}/>
                </TouchableOpacity> : null}
              {resolved || confirming ? <View style={[s.message,s.reply]}>
                <Text style={s.caption}>{resolved ? 'Răspuns trimis' : 'Răspuns de trimis'}</Text>
                <Text selectable style={s.body}>{resolved ? selected.reply : [plan?.receipt,draft.trim()].filter(Boolean).join('\n\n')}</Text>
              </View> : selected.status === 'working' ?
                <View style={s.field}>
                  <Text style={s.caption}>{plan ? 'Mesaj suplimentar (opțional)' : 'Răspuns către client'}</Text>
                  <TextInput multiline maxLength={2000} accessibilityLabel="Răspuns către client" placeholder="Scrie răspunsul…" placeholderTextColor={c.text.muted}
                    style={[s.edit,s.textarea]} value={draft} onChangeText={value => setDrafts(prev => ({...prev,[id]:value}))}/>
                  <Text style={s.limit}>{draft.length} / 2000</Text>
                </View> : null}
              {confirming && plan && <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{checked:verified}} style={s.row} onPress={() => setVerified(!verified)}>
                <View style={[s.check,verified && s.checked]}>{verified && <Check size={16} color={c.text.onBrand}/>}</View>
                <Text style={[s.body,s.flex]}>Am verificat identitatea, destinatarul și operațiunea descrisă.</Text>
              </TouchableOpacity>}
              {!resolved && <Text style={s.small}>{confirming ? (plan ? 'Răspunsul va fi trimis prin e-mail, iar cererea va fi închisă.' : 'Se trimite doar răspunsul și se închide cererea. Datele nu se modifică.') : 'Verifică identitatea și datele clientului înainte de procesare.'}</Text>}
            </ScrollView>
            <View style={s.footer}>
              <TouchableOpacity accessibilityRole="button" onPress={back} disabled={busy} style={s.back}><Text style={s.linkText}>{confirming ? 'Editează' : 'Înapoi'}</Text></TouchableOpacity>
              {!resolved && <TouchableOpacity accessibilityRole="button" style={[s.primary,!!plan && confirming && selected.kind==='erase' && s.danger, (!allowed || busy) && s.disabled]}
                disabled={busy || !allowed} onPress={submit}>
                {busy ? <ActivityIndicator color={c.text.onBrand} /> : <><Send size={15} color={c.text.onBrand}/><Text style={s.primaryText}>{actionTitle}</Text></>}
              </TouchableOpacity>}
            </View>
          </>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </>;
}

const s = StyleSheet.create({
  launch: { flexDirection:'row', alignItems:'center', gap:9, padding:11, borderRadius:18, borderWidth:1, borderColor:c.border.brandSoft, backgroundColor:c.surface.base },
  flex: { flex:1, minWidth:0 },
  overlay: { flex:1, justifyContent:'center', alignItems:'center', backgroundColor:c.overlay.scrim, paddingHorizontal:10 },
  modal: { width:'100%', maxWidth:480, maxHeight:'94%', flexShrink:1, borderRadius:24, overflow:'hidden', backgroundColor:c.surface.base, ...Theme.shadow.modal },
  header: { flexDirection:'row', alignItems:'center', gap:8, paddingHorizontal:13, paddingVertical:14, borderBottomWidth:1, borderColor:c.border.subtle },
  emblem: { width:36,height:36,borderRadius:12,alignItems:'center',justifyContent:'center' },
  heading: { color:c.text.primary, flex:1, fontFamily:font.bold, fontSize:17, letterSpacing:-.4 },
  center: { textAlign:'center' },
  tool: { width:38,height:38,alignItems:'center',justifyContent:'center',borderRadius:12,backgroundColor:c.surface.base,borderColor:c.border.default,borderWidth:1 },
  disabled: { opacity:.42 },
  bar: { gap:10, paddingHorizontal:14, paddingVertical:12, borderBottomWidth:1, borderColor:c.border.subtle },
  search: { borderWidth:1,borderColor:c.border.default,borderRadius:13,minHeight:42,flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:12 },
  searchInput: { flex:1,minWidth:0,fontFamily:font.regular,fontSize:13,paddingVertical:9,color:c.text.primary },
  tabs: { backgroundColor:c.surface.muted,padding:4,borderRadius:13,flexDirection:'row',alignItems:'center',flexWrap:'wrap' },
  tab: { flexGrow:1,alignItems:'center',justifyContent:'center',minHeight:32,paddingHorizontal:4,borderRadius:10 },
  activeTab: { backgroundColor:c.surface.base, ...Theme.shadow.card, shadowRadius:4,shadowOffset:{width:0,height:1},elevation:2 },
  tabText: { fontFamily:font.semibold,fontSize:11.5,color:c.text.secondary },
  activeLabel: { color:c.brand.primaryText },
  scroll: { flexGrow:0,flexShrink:1 },
  detail: { padding:16,gap:14 },
  row: { flexDirection:'row',alignItems:'center',gap:10 },
  listItem: { paddingHorizontal:14,paddingVertical:12,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:c.border.default },
  mark: { width:34,height:34,borderRadius:12,alignItems:'center',justifyContent:'center' },
  subject: { fontSize:13.5,lineHeight:18,fontFamily:font.bold,color:c.text.primary },
  small: { fontSize:12,lineHeight:17,fontFamily:font.regular,color:c.text.secondary,marginTop:2 },
  metadata: { flexDirection:'row',alignItems:'center',gap:8,marginTop:6,flexWrap:'wrap' },
  badge: { borderRadius:18,backgroundColor:c.surface.brandSoft,paddingHorizontal:8,paddingVertical:4,alignSelf:'center' },
  badgeText: { fontFamily:font.semibold,fontSize:10.5,color:c.brand.primaryText },
  date: { fontSize:10.5,fontFamily:font.medium,color:c.text.muted },
  footer: { flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:15,paddingVertical:11,borderTopWidth:1,borderColor:c.border.subtle,backgroundColor:c.surface.subtle },
  page: { fontSize:13,fontFamily:font.semibold,color:c.brand.navySoft,fontVariant:['tabular-nums'],minWidth:36,textAlign:'center' },
  blank: { paddingVertical:40,paddingHorizontal:15,gap:12,alignItems:'center' },
  field: { gap:6 },
  edit: { borderWidth:1,borderColor:c.border.strong,borderRadius:12,fontFamily:font.regular,fontSize:14,color:c.text.primary,backgroundColor:c.surface.base,padding:11 },
  textarea: { minHeight:100,textAlignVertical:'top' },
  limit: { fontSize:11,fontFamily:font.medium,textAlign:'right',color:c.text.muted },
  message: { gap:6,padding:14,borderRadius:16,backgroundColor:c.surface.muted },
  operation: { gap:10,padding:12,borderWidth:1,borderRadius:17 },
  operationHead: { flexDirection:'row',alignItems:'center',gap:8 },
  discard: { flexDirection:'row',alignItems:'center',gap:4,minHeight:33,paddingHorizontal:8,borderRadius:10,backgroundColor:c.surface.base,borderColor:c.border.default,borderWidth:1 },
  discardText: { fontFamily:font.semibold,fontSize:11.5,color:c.brand.navySoft },
  scope: { fontFamily:font.regular,fontSize:12.5,lineHeight:18.5,color:c.brand.navySoft },
  caption: { fontFamily:font.semibold,fontSize:12,color:c.brand.navySoft },
  body: { fontFamily:font.regular,color:c.text.primary,fontSize:13,lineHeight:19 },
  reply: { backgroundColor:c.surface.brandSoft },
  attachment: { borderWidth:1,borderRadius:13,overflow:'hidden',backgroundColor:c.surface.base },
  attachmentRow: { flexDirection:'row',alignItems:'center',gap:8,padding:10 },
  separator: { borderTopWidth:1,borderColor:c.border.subtle },
  effectIcon: { width:28,height:28,borderRadius:10,alignItems:'center',justifyContent:'center' },
  changed: { backgroundColor:c.surface.base,borderRadius:13,borderWidth:1,padding:11 },
  shrink: { flexShrink:1 },
  filename: { fontFamily:font.semibold,color:c.text.primary,fontSize:12.5,lineHeight:17 },
  fileSize: { fontFamily:font.medium,color:c.text.secondary,fontSize:11,lineHeight:16,marginTop:2 },
  chevron: { width:28,height:28,borderRadius:10,alignItems:'center',justifyContent:'center' },
  preview: { maxHeight:218,backgroundColor:c.surface.subtle,borderTopWidth:1,borderColor:c.border.subtle },
  file: { fontFamily:Platform.OS==='ios'?'Menlo':'monospace',fontSize:11.5,lineHeight:17,color:c.brand.navySoft,padding:10 },
  link: { flexDirection:'row',alignItems:'center',paddingVertical:8,gap:7 },
  linkText: { fontSize:12.5,lineHeight:18,fontFamily:font.semibold,color:c.brand.primaryText },
  prepare: { flexDirection:'row',alignItems:'center',gap:9,borderRadius:14,backgroundColor:c.surface.brandSoft,padding:13,borderColor:c.border.brandSoft,borderWidth:1 },
  back: { minHeight:44,justifyContent:'center',paddingHorizontal:6 },
  primary: { flex:1,flexDirection:'row',gap:8,alignItems:'center',justifyContent:'center',backgroundColor:c.brand.primaryAction,borderRadius:14,minHeight:44,padding:10 },
  primaryText: { fontFamily:font.bold,fontSize:12.5,textAlign:'center',color:c.text.onBrand,flexShrink:1 },
  check: { width:23,height:23,alignItems:'center',justifyContent:'center',borderColor:c.border.strong,borderWidth:1,borderRadius:7 },
  checked: { backgroundColor:c.brand.primaryAction,borderColor:c.brand.primaryAction },
  danger: { backgroundColor:c.state.error },
  error: { padding:12,color:c.state.error,backgroundColor:c.state.errorSoft,fontSize:13,fontFamily:font.medium },
});
