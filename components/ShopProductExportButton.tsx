import ExcelIcon from './ExcelIcon';
import { BrandImage } from '@/contexts/BrandingContext';
import { Theme } from '@/constants/colors';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Modal, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Barcode, Box, ImageIcon, X } from 'lucide-react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/contexts/AuthContext';
import { shopApi, ShopProductSource } from '@/services/shopApi';

export default function ShopProductExportButton({ sources, total, compact = false }: { sources: ShopProductSource[]; total: number; compact?: boolean }) {
  const { token } = useAuth();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [stage, setStage] = useState('');
  const spin = useRef(new Animated.Value(0)).current;
  const active = useRef(false);
  const count = sources.reduce((sum, source) => sum + (selected.includes(source.id) ? source.product_count : 0), 0)
    + (selected.includes('__unassigned') ? Math.max(0, total - sources.reduce((sum, source) => sum + source.product_count, 0)) : 0);
  const estimate = Math.max(3, Math.ceil(count * 0.014));

  useEffect(() => {
    if (!busy) return;
    spin.setValue(0);
    const animation = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1300, easing: Easing.linear, useNativeDriver: true }));
    animation.start();
    return () => animation.stop();
  }, [busy, spin]);

  const open = () => {
    setSelected([...sources.map(source => source.id), '__unassigned']);
    setVisible(true);
  };
  const exportFile = async () => {
    if (!token || active.current || !selected.length) return;
    active.current = true;
    setBusy(true); setProgress(0); setElapsed(0); setStage('Centralizăm produsele și furnizorii…');
    const started = Date.now();
    const timer = setInterval(() => {
      const seconds = (Date.now() - started) / 1000;
      setElapsed(seconds);
      setProgress(value => Math.max(value, Math.min(92, Math.round(92 * (1 - Math.exp(-seconds / estimate))))));
      setStage('Pregătim catalogul XLSX și imaginile produselor…');
    }, 400);
    let uri: string | null = null;
    try {
      const all = selected.length === sources.length + 1;
      const file = await shopApi.exportProducts(token, all ? null : selected);
      clearInterval(timer);
      setProgress(96); setStage('Salvăm fișierul pe dispozitiv…');
      uri = `${FileSystem.cacheDirectory}${file.file_name.replace(/[\\/:*?"<>|]/g, '-')}`;
      await FileSystem.writeAsStringAsync(uri, file.content_base64, { encoding: FileSystem.EncodingType.Base64 });
      setProgress(100); setStage(`${file.product_count} produse · Export finalizat`);
      await new Promise(resolve => setTimeout(resolve, 200));
      setBusy(false); setVisible(false);
      await Sharing.shareAsync(uri, { mimeType: file.mime_type, UTI: 'org.openxmlformats.spreadsheetml.sheet', dialogTitle: 'Export produse Cubis Shop' });
    } catch (error) {
      Alert.alert('Export nereușit', error instanceof Error ? error.message : 'Încearcă din nou.');
    } finally {
      clearInterval(timer); setBusy(false); active.current = false;
    }
  };

  return <>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Exportă produse în XLSX" style={[styles.trigger, compact && styles.triggerCompact]} onPress={open}>
      <ExcelIcon size={23} />{compact ? null : <Text style={styles.triggerText}>Exportă</Text>}
    </TouchableOpacity>
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={() => { if (!busy) setVisible(false); }}>
      <View style={[styles.overlay, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.panel}>
          {busy ? <View style={styles.progressPanel}>
            <View style={styles.orbit}><Animated.View style={[styles.ring, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]} /><BrandImage style={styles.logo} /></View>
            <Text style={styles.eyebrow}>EXPORT XLSX</Text><Text style={styles.title}>Pregătim catalogul</Text><Text style={styles.description}>{stage}</Text>
            <View style={styles.progressLabels}><Text style={styles.percent}>{progress}%</Text><Text style={styles.eta}>{elapsed < estimate ? `Estimare: ~${Math.max(1, Math.ceil(estimate - elapsed))} secunde` : 'Catalog mare · procesarea continuă…'}</Text></View>
            <View style={styles.track}><View style={[styles.fill, { width: `${progress}%` }]} /></View>
            <Text style={styles.note}>Progres estimat până la primirea fișierului.</Text>
          </View> : <>
            <View style={styles.header}>
              <View style={styles.fileIcon}><ExcelIcon size={30} /></View>
              <View style={{ flex: 1 }}><Text style={styles.title}>Exportă produse</Text><Text style={styles.eyebrow}>Fișier Excel · XLSX</Text></View>
              <TouchableOpacity accessibilityLabel="Închide exportul" onPress={() => setVisible(false)} style={styles.close}><X size={19} color="#37546F" /></TouchableOpacity>
            </View>
            <ScrollView style={styles.sources}>
              <Text style={styles.description}>{sources.length ? 'Alege sursele pe care vrei să le incluzi în fișier.' : 'Fișierul va include toate produsele din catalog.'}</Text>
              <View style={styles.fields}>
                <View style={styles.field}><ImageIcon size={18} color="#116BCE" /><Text style={styles.fieldText}>Produse și fotografii</Text></View>
                <View style={styles.field}><Box size={18} color="#116BCE" /><Text style={styles.fieldText}>Stocuri, vânzări și vizualizări</Text></View>
                <View style={styles.field}><Barcode size={18} color="#116BCE" /><Text style={styles.fieldText}>Coduri și furnizori</Text></View>
              </View>
              {sources.length ? <>
                <View style={styles.selectAll}>
                  <Text style={styles.sourceTitle}>Toate sursele</Text>
                  <Switch accessibilityLabel="Toate sursele" value={selected.length === sources.length + 1}
                    onValueChange={value => setSelected(value ? [...sources.map(source => source.id), '__unassigned'] : [])}
                    trackColor={{ false: '#C7D4E2', true: '#0875E5' }} thumbColor="#FFF" />
                </View>
                {[...sources, { id: '__unassigned', name: 'Fără sursă asociată', domain: 'Produse fără sursă selectată', product_count: null }].map(source =>
                  <View key={source.id} style={styles.source}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sourceTitle}>{source.name}</Text>
                      <Text style={styles.sourceMeta}>{source.product_count !== null ? `${source.product_count} produse · ` : ''}{source.domain}</Text>
                    </View>
                    <Switch accessibilityLabel={`Exportă ${source.name}`} value={selected.includes(source.id)}
                      onValueChange={value => setSelected(current => value ? [...current, source.id] : current.filter(id => id !== source.id))}
                      trackColor={{ false: '#C7D4E2', true: '#0875E5' }} thumbColor="#FFF" />
                  </View>)}
              </> : null}
            </ScrollView>
            <View style={styles.actions}>
              <TouchableOpacity style={styles.cancel} onPress={() => setVisible(false)}><Text style={styles.sourceTitle}>Renunță</Text></TouchableOpacity>
              <TouchableOpacity disabled={!selected.length} style={[styles.submit, !selected.length && { opacity: 0.4 }]} onPress={() => void exportFile()}>
                <View style={styles.submitIcon}><ExcelIcon size={20} /></View><Text style={styles.submitText}>Exportă XLSX</Text>
              </TouchableOpacity>
            </View>
          </>}
        </View>
      </View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  trigger: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 11, borderRadius: 15, borderWidth: 1, borderColor: Theme.colors.border.default, backgroundColor: Theme.colors.state.successSoft }, triggerCompact: { width: 42, minHeight: 42, paddingHorizontal: 0, borderRadius: 13 }, triggerText: { color: Theme.colors.state.success, fontSize: 11, fontFamily: 'Inter-SemiBold' },
  overlay: { flex: 1, backgroundColor: 'rgba(13,38,64,.35)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  panel: { width: '100%', maxWidth: 464, maxHeight: '100%', backgroundColor: '#FFF', borderRadius: 20, padding: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fileIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#EAF8F1', justifyContent: 'center', alignItems: 'center' },
  close: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#DAE5EF', borderRadius: 11 },
  eyebrow: { color: '#587088', fontSize: 12, fontFamily: 'Inter-Medium', marginTop: 3 },
  title: { color: '#152E47', fontSize: 17, fontFamily: 'Inter-Bold' },
  description: { color: '#536C82', fontSize: 13, lineHeight: 19, marginVertical: 14, fontFamily: 'Inter-Regular' },
  fields: { padding: 13, gap: 12, backgroundColor: '#F4F8FC', borderRadius: 13 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fieldText: { flex: 1, color: '#25435F', fontFamily: 'Inter-Medium', fontSize: 13 },
  selectAll: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 50, marginTop: 6 },
  sources: { flexShrink: 1, flexGrow: 0 },
  source: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: '#E4EDF5', paddingVertical: 6 },
  sourceTitle: { color: '#18334D', fontSize: 13, fontFamily: 'Inter-SemiBold' },
  sourceMeta: { color: '#536C82', fontSize: 12, marginTop: 4, fontFamily: 'Inter-Regular' },
  note: { color: '#587088', fontSize: 12, lineHeight: 17, marginTop: 12 },
  actions: { flexDirection: 'row', alignItems: 'stretch', gap: 9, marginTop: 16 },
  cancel: { paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1, borderColor: '#DAE5EF' },
  submit: { flex: 1, minHeight: 46, borderRadius: 11, backgroundColor: '#08744D', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  submitIcon: { backgroundColor: '#FFF', padding: 2, borderRadius: 5 },
  submitText: { color: '#FFF', fontSize: 13, fontFamily: 'Inter-SemiBold' },
  progressPanel: { paddingVertical: 22, alignItems: 'center' }, orbit: { width: 108, height: 108, justifyContent: 'center', alignItems: 'center', marginBottom: 22 }, ring: { position: 'absolute', width: 108, height: 108, borderRadius: 54, borderWidth: 3, borderColor: Theme.colors.border.brandSoft, borderTopColor: '#D8E5EF', borderRightColor: '#09C9E5' }, logo: { width: 66, height: 66, borderRadius: 18 }, progressLabels: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }, percent: { color: Theme.colors.brand.primaryText, fontSize: 23, fontFamily: 'Inter-Bold' }, eta: { color: Theme.colors.text.secondary, fontSize: 10 }, track: { width: '100%', height: 7, borderRadius: 4, backgroundColor: Theme.colors.surface.muted, marginTop: 12, overflow: 'hidden' }, fill: { height: '100%', backgroundColor: '#098758', borderRadius: 4 },
});
