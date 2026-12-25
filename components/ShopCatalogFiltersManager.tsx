import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform } from 'react-native';
import Constants from 'expo-constants';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { SHOP_API_BASE } from '@/services/shopApi';
import { editorHtml, loadPreviewIcons, request } from '@/shared/catalog-filters';
import { categoryIconDraft, type CategoryIconDraft } from '@/shared/catalog';
import { IconLibrary } from './ShopCatalogManager';

type Props = { token: string; onBack: () => void };
type EditorMessage = { source?: string; type?: string; ticket?: number; key?: string; cleared?: boolean };

export default function ShopCatalogFiltersManager({ token, onBack }: Props) {
  const web = useRef<HTMLIFrameElement>(null);
  const native = useRef<WebView<unknown>>(null);
  const [picker, setPicker] = useState<EditorMessage | null>(null);
  const source = useMemo(() => ({ html: editorHtml() }), []);
  const bridge = useRef<(data: EditorMessage) => void>(() => {});
  const preview = __DEV__ ? {
    host: Constants.expoConfig?.hostUri?.split(':')[0] || '127.0.0.1',
    key: process.env.EXPO_PUBLIC_CUBIS_FILTER_PREVIEW_KEY,
  } : undefined;
  const host = preview?.host;
  const loadPage = useMemo(() => host ? (q:string, group:string, page:number) =>
    loadPreviewIcons(host, q, group, page) : undefined, [host]);
  function post(result: Record<string, unknown>) {
    if (Platform.OS === 'web') web.current?.contentWindow?.postMessage(result, '*');
    else native.current?.postMessage(JSON.stringify(result));
  }
  function chooseIcon(symbol: CategoryIconDraft) {
    post({ source:'cubis-filters-app', type:'icon', ticket:picker?.ticket, symbol });
    setPicker(null);
  }
  bridge.current = async data => {
    if (data?.source !== 'cubis-filters') return;
    if (data.type === 'back') { onBack(); return; }
    if (data.type === 'pickIcon') { setPicker(data); return; }
    const result = await request({ base: SHOP_API_BASE, token, preview }, data);
    if (result) post(result);
  };

  useLayoutEffect(() => {
    if (Platform.OS === 'web') {
      const receive = (e: MessageEvent) => {
        if (web.current && e.source === web.current.contentWindow) bridge.current(e.data);
      };
      window.addEventListener('message', receive);
      return () => window.removeEventListener('message', receive);
    }
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      native.current?.postMessage(JSON.stringify({ source: 'cubis-filters-app', type: 'back' }));
      return true;
    });
    return () => back.remove();
  }, []);

  return <SafeAreaView style={{ flex: 1, backgroundColor: '#f5f9fe' }}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      {Platform.OS === 'web'
        ? <iframe ref={web} title="Filtre produse" sandbox="allow-scripts" referrerPolicy="no-referrer"
          srcDoc={source.html} style={{ width:'100%', height:'100%', flex: 1, border: 0 }} />
        : <WebView<unknown> ref={native} source={source} originWhitelist={['*']} allowFileAccess={false}
          onShouldStartLoadWithRequest={navigation => navigation.url === 'about:blank' || navigation.url.startsWith('data:text/html')}
          onMessage={event => {
            try { bridge.current(JSON.parse(event.nativeEvent.data)); } catch { /* Ignore malformed frame messages. */ }
          }} />}
    </KeyboardAvoidingView>
    {picker && <IconLibrary token={token} loadPage={loadPage} hasDefaultIcon
      value={{ ...categoryIconDraft(), key:picker.key || '', cleared:picker.cleared }}
      onChoose={chooseIcon} onClose={() => setPicker(null)} />}
  </SafeAreaView>;
}
