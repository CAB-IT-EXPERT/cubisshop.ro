import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Constants from 'expo-constants';
import {
  ArrowDownAZ, AtSign, BriefcaseBusiness, Check, ChevronLeft, ChevronRight, Eye, EyeOff, KeyRound, type LucideIcon,
  Monitor, MonitorSmartphone, Pencil, Plus, RefreshCw, Search, ShieldCheck, Smartphone, Trash2, UserRound, X,
} from 'lucide-react-native';
import { useAuth } from '@/contexts/AuthContext';
import { BrandImage } from '@/contexts/BrandingContext';
import { createAppUser, deleteAppUser, getAppUsers, updateAppUser, type AppUserPayload } from '@/services/api';
import type { AppUser, PlatformAccess, UserRole } from '@/types';
import { canRemove, draftFor, initials, isPrimary, platforms, prepareUser, roles, statuses, userList, type UserStatus } from '@/shared/users';
import { Action, blue, centered, green, ink, muted, panel, Sheet, styles as s, ui } from '@/components/ShopRecordUI';

const roleIcons: Record<UserRole, LucideIcon> = { admin: ShieldCheck, manager: BriefcaseBusiness, user: UserRound };
const deviceIcons: Record<PlatformAccess, LucideIcon> = { desktop: Monitor, mobile: Smartphone, both: MonitorSmartphone };
const version = Constants.expoConfig?.version;
const device = Platform.select({ android: 'Android', ios: 'iOS', web: 'Web', default: 'Mobil' });

function Identity({ row, self }: { row: AppUser; self: boolean }) {
  return <>
    <View style={s.avatar}><Text style={s.initials}>{initials(row)}</Text></View>
    <View style={s.grow}>
      <Text style={s.name}>{row.display_name}</Text>
      <Text style={s.caption}>{'@'}{row.username}{self && <Text style={s.blue}> · Tu</Text>}</Text>
    </View>
  </>;
}

type ChoicesProps<T extends string> = {
  title: string; value: T; labels: Record<T, string>; icons: Record<T, LucideIcon>;
  disabled: (key: T) => boolean; select: (key: T) => void;
};

function Choices<T extends string>({ title, value, labels, icons, disabled, select }: ChoicesProps<T>) {
  return <View style={ui.block}>
    <Text style={s.label}>{title}</Text>
    <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={title}>
      {(Object.keys(labels) as T[]).map(key => {
        const Icon: LucideIcon = icons[key];
        const selected = value === key;
        return <TouchableOpacity key={key} accessibilityRole="radio" accessibilityLabel={labels[key]}
          aria-checked={selected} accessibilityState={{ checked: selected, disabled: disabled(key) }}
          disabled={disabled(key)} onPress={() => select(key)}
          style={[styles.choice, selected && styles.selected, disabled(key) && !selected && styles.disabled]}>
          <Icon size={17} color={selected ? blue : muted} />
          <Text style={[s.filterLabel, styles.choiceLabel, selected && s.blue]}>{labels[key]}</Text>
        </TouchableOpacity>;
      })}
    </View>
  </View>;
}

function UserFields({ form, editing, change }: {
  form: AppUserPayload; editing: AppUser | null; change: (patch: Partial<AppUserPayload>) => void;
}) {
  const [visible, setVisible] = useState(false);
  const [focus, setFocus] = useState('');
  const primary = isPrimary(editing);
  const admin = form.role === 'admin';
  const Reveal = visible ? EyeOff : Eye;
  const field = (key: 'display_name' | 'username' | 'password', title: string, placeholder: string, Icon: LucideIcon) => {
    const password = key === 'password';
    const locked = primary && key === 'username';
    return <View style={ui.block}>
      <Text style={s.label}>{title}</Text>
      <View style={[styles.input, locked && styles.locked, focus === key && s.focused]}>
        <Icon size={17} color={focus === key ? blue : muted} />
        <TextInput style={s.input} accessibilityLabel={title} editable={!locked} value={form[key]}
          onChangeText={value => change({ [key]: value })} placeholder={placeholder} placeholderTextColor={muted}
          secureTextEntry={password && !visible} autoCapitalize={key === 'display_name' ? 'words' : 'none'} autoCorrect={false}
          autoComplete={password ? 'new-password' : 'off'} maxLength={key === 'username' ? 80 : undefined}
          onFocus={() => setFocus(key)} onBlur={() => setFocus('')} />
        {password && <TouchableOpacity style={styles.reveal} accessibilityRole="button"
          accessibilityLabel={visible ? 'Ascunde parola' : 'Arată parola'} onPress={() => setVisible(!visible)}>
          <Reveal size={18} color={muted} />
        </TouchableOpacity>}
      </View>
    </View>;
  };
  return <>
    {field('display_name', 'Nume afișat', 'Ex. Ana Ionescu', UserRound)}
    {field('username', 'Nume de utilizator', 'Ex. ana.ionescu', AtSign)}
    {field('password', editing ? 'Parolă nouă (opțional)' : 'Parolă', editing ? 'Lasă gol pentru a păstra parola' : 'Cel puțin 6 caractere', KeyRound)}
    <Choices title="Rol în echipă" value={form.role} labels={roles} icons={roleIcons}
      disabled={() => primary} select={role => change({
        role, platform_access: role === 'admin' && form.platform_access === 'mobile' ? 'both' : form.platform_access,
      })} />
    <Choices title="Acces la aplicație" value={form.platform_access} labels={{ ...platforms, both: 'Ambele' }} icons={deviceIcons}
      disabled={key => primary || (admin && key === 'mobile')} select={platform_access => change({ platform_access })} />
    {admin && <Text style={s.caption}>{primary
      ? 'Contul principal rămâne activ pe ambele dispozitive. Poți modifica numele afișat și parola.'
      : 'Administratorii au nevoie de acces pe desktop.'}</Text>}
    <View style={s.stateRow}>
      <View style={s.grow}>
        <Text style={s.name}>Cont activ</Text>
        <Text style={s.caption}>{form.is_active ? 'Autentificare permisă' : 'Autentificare blocată'}</Text>
      </View>
      <Switch accessibilityLabel="Cont activ" value={form.is_active} disabled={primary} onValueChange={is_active => change({ is_active })}
        trackColor={{ true: blue, false: '#a7b9cc' }} thumbColor="#fff" {...(Platform.OS === 'web' ? { activeThumbColor: '#fff' } : {})} />
    </View>
  </>;
}

type Editor = { deleting: false; row: AppUser | null } | { deleting: true; row: AppUser };

export default function ShopUsersManager({ onPage }: { onPage?: () => void }) {
  const { token, user } = useAuth();
  const [rows, setRows] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [focused, setFocused] = useState(false);
  const [status, setStatus] = useState<UserStatus>('all');
  const [alphabetical, setAlphabetical] = useState(false);
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [form, setForm] = useState<AppUserPayload>(() => draftFor());
  const [issue, setIssue] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const request = useRef(0);
  const saving = useRef(false);
  const admin = user?.role === 'admin';

  const load = useCallback(async () => {
    if (!token || !admin) return;
    const seq = ++request.current;
    setLoading(true);
    setError('');
    try {
      const result = await getAppUsers(token);
      if (request.current === seq) {
        setRows(result);
        setPage(old => Math.min(old, Math.max(1, Math.ceil(result.length / 5))));
      }
    } catch (e) {
      if (seq === request.current) setError(e instanceof Error ? e.message : 'Lista nu a putut fi încărcată.');
    } finally {
      if (seq === request.current) setLoading(false);
    }
  }, [admin, token]);

  useEffect(() => {
    void load();
    return () => { request.current += 1; };
  }, [load]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(id);
  }, [notice]);

  function open(next: Editor) {
    if (next.deleting && !canRemove(next.row, user?.id)) return;
    setForm(draftFor(next.row));
    setIssue('');
    setNotice('');
    setEditor(next);
  }
  function close() {
    setEditor(null);
    setForm(draftFor());
    setIssue('');
  }
  function reset() {
    setPage(1);
    setSearch('');
    setStatus('all');
  }
  async function save() {
    if (!token || !admin || !editor || saving.current) return;
    saving.current = true;
    setBusy(true);
    setIssue('');
    try {
      if (editor.deleting) {
        if (!canRemove(editor.row, user.id)) return;
        await deleteAppUser(token, editor.row.id);
      } else {
        const data = prepareUser(form, Boolean(editor.row));
        if (editor.row) await updateAppUser(token, editor.row.id, data);
        else {
          await createAppUser(token, data);
          reset();
        }
      }
      close();
      setNotice(editor.deleting ? 'Contul a fost șters.' : editor.row ? 'Modificările au fost salvate.' : 'Contul a fost creat.');
      void load();
    } catch (e) {
      setIssue(e instanceof Error ? e.message : 'Operația nu a reușit. Încearcă din nou.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  if (!token || !admin) return null;
  const result = userList(rows, search, status, alphabetical, page, 5);
  const filters = Object.keys(statuses) as UserStatus[];
  const move = (value: number) => { setPage(value); onPage?.(); };
  return <View style={s.content}>
    <View style={s.toolbar}>
      <View style={s.searchRow}>
        <View style={[s.search, focused && s.focused]}>
          <Search size={17} color={blue} />
          <TextInput style={s.input} placeholder="Caută utilizatori…" placeholderTextColor={muted} accessibilityLabel="Caută utilizatori"
            value={search} onChangeText={value => { setSearch(value); setPage(1); }} onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)} autoCapitalize="none" autoCorrect={false} returnKeyType="search" />
          {!!search && <TouchableOpacity style={s.clear} accessibilityRole="button" accessibilityLabel="Șterge căutarea"
            onPress={() => { setSearch(''); setPage(1); }}><X size={17} color={muted} /></TouchableOpacity>}
        </View>
        <Action compact label="Reîncarcă utilizatorii" Icon={RefreshCw} onPress={load} busy={loading} />
      </View>
      <View style={s.filters}>
        {filters.map(key => <TouchableOpacity accessibilityRole="button" key={key} accessibilityLabel={statuses[key]}
          aria-selected={key === status} accessibilityState={{ selected: key === status }} style={[s.filter, status === key && s.chosen]}
          onPress={() => { setStatus(key); setPage(1); }}>
          <Text style={[s.filterLabel, status === key && s.blue]}>{statuses[key]} · {result.totals[key]}</Text>
        </TouchableOpacity>)}
      </View>
    </View>
    <View style={s.results}>
      <TouchableOpacity accessibilityRole="button" aria-selected={alphabetical} accessibilityState={{ selected: alphabetical }} accessibilityLabel="Sortează alfabetic"
        style={[styles.sort, alphabetical && styles.selected]} onPress={() => { setAlphabetical(!alphabetical); setPage(1); }}>
        <ArrowDownAZ size={18} color={alphabetical ? blue : muted} />
        <Text style={[s.filterLabel, alphabetical && s.blue]}>A–Z</Text>
      </TouchableOpacity>
      <Action label="Adaugă utilizator" Icon={Plus} primary onPress={() => open({ row: null, deleting: false })} />
    </View>
    {!!notice && <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
    {error ? <View style={s.state}>
      <Text style={s.error}>{error}</Text>
      <Action label="Încearcă din nou" Icon={RefreshCw} onPress={load} />
    </View> : loading && !rows.length ? <View style={s.state}><ActivityIndicator color={blue} /><Text style={s.caption}>Se încarcă utilizatorii…</Text></View>
      : result.items.length === 0 ? <View style={s.state}>
        <UserRound color={blue} size={26} />
        <Text style={s.name}>{rows.length ? 'Nu am găsit utilizatori.' : 'Nu există încă utilizatori.'}</Text>
        {!!rows.length && <Action label="Șterge filtrele" onPress={reset} />}
      </View> : <>
        {result.items.map(row => {
          const Role = roleIcons[row.role];
          const Device = deviceIcons[row.platform_access];
          const color = row.is_active ? green : '#815961';
          return <View key={row.id} style={s.card}>
            <View style={s.row}>
              <Identity row={row} self={row.id === user.id} />
              <View style={[s.status, { backgroundColor: row.is_active ? '#eaf8f1' : '#f8f2f4' }]}>
                <View style={[s.dot, { backgroundColor: color }]} />
                <Text style={[s.statusLabel, { color }]}>{row.is_active ? 'Activ' : 'Inactiv'}</Text>
              </View>
            </View>
            <View style={[s.row, s.cardBottom]}>
              <View style={s.grow}>
                <View style={styles.detail}><Role size={15} color={muted} /><Text style={s.label}>{roles[row.role]}</Text></View>
                <View style={styles.detail}><Device size={15} color={muted} /><Text style={s.caption}>{platforms[row.platform_access]}</Text></View>
              </View>
              <Action compact Icon={Pencil} label={`Editează ${row.display_name}`} onPress={() => open({ row, deleting: false })} />
              <Action compact danger Icon={Trash2} label={`Șterge ${row.display_name}`} disabled={!canRemove(row, user.id)}
                onPress={() => open({ row, deleting: true })} />
            </View>
          </View>;
        })}
        {result.pages > 1 && <View style={[s.results, styles.pagination]}>
          <Action compact label="Pagina anterioară" Icon={ChevronLeft} disabled={result.current <= 1} onPress={() => move(result.current - 1)} />
          <Text style={s.label}>Pagina {result.current} din {result.pages}</Text>
          <Action compact label="Pagina următoare" Icon={ChevronRight} disabled={result.current >= result.pages} onPress={() => move(result.current + 1)} />
        </View>}
      </>}
    <View style={[s.card, s.row]}>
      <BrandImage style={styles.brand} />
      <View style={s.grow}>
        <Text style={s.name}>Cubis Shop CRM</Text>
        <Text style={s.caption}>{device}{version ? ` · Versiunea ${version}` : ''}{__DEV__ ? ' · Test local' : ''}</Text>
      </View>
    </View>
    {editor && <Sheet Icon={editor.deleting ? Trash2 : editor.row ? Pencil : UserRound} danger={editor.deleting}
      title={editor.deleting ? 'Ștergi acest cont?' : editor.row ? 'Editează utilizatorul' : 'Adaugă utilizator'}
      onClose={close} busy={busy} editing error={issue}
      footer={<View style={styles.footer}>
        <View style={styles.cancel}><Action label="Renunță" disabled={busy} onPress={close} /></View>
        <View style={styles.submit}><Action primary label={editor.deleting ? 'Șterge contul' : editor.row ? 'Salvează' : 'Creează contul'}
          danger={editor.deleting} busy={busy} Icon={editor.deleting ? Trash2 : Check} onPress={save} /></View>
      </View>}>
      {editor.deleting ? <>
        <View style={s.row}><Identity row={editor.row} self={false} /></View>
        <Text style={styles.confirm}>Contul va fi șters definitiv. Pentru a opri accesul temporar, dezactivează contul din „Editează”.</Text>
      </> : <UserFields form={form} editing={editor.row} change={patch => { setIssue(''); setForm(old => ({ ...old, ...patch })); }} />}
    </Sheet>}
  </View>;
}

const styles = StyleSheet.create({
  brand: { width: 37, height: 37 },
  sort: { ...centered, ...panel, flexDirection: 'row', borderRadius: 12, minHeight: 44, paddingHorizontal: 13, gap: 7 },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  notice: { ...s.label, color: green, textAlign: 'center', paddingVertical: 5 },
  pagination: { ...panel, padding: 8 },
  choices: { flexDirection: 'row', gap: 6 },
  choice: { ...panel, ...centered, flex: 1, minHeight: 58, gap: 4, paddingVertical: 7, borderRadius: 12 },
  choiceLabel: { textAlign: 'center', fontSize: 11 },
  selected: { backgroundColor: '#edf6ff', borderColor: '#73b5ff' },
  disabled: { opacity: 0.46 },
  input: { ...panel, flexDirection: 'row', alignItems: 'center', borderRadius: 12, minHeight: 46, paddingHorizontal: 11, gap: 8 },
  locked: { backgroundColor: '#f4f8fc' },
  reveal: { ...centered, width: 42, height: 42, marginRight: -8 },
  confirm: { ...s.caption, fontSize: 14, lineHeight: 21, color: ink },
  footer: { width: '100%', flexDirection: 'row', gap: 8 },
  cancel: { flex: 1 },
  submit: { flex: 1.65 },
});
