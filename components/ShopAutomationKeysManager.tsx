import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import * as Clipboard from 'expo-clipboard';
import { shopApi } from '@/services/shopApi';
import { editorHtml, reply, type AutomationMessage } from '@/shared/automation-keys';

type Props = { token: string; onBack: () => void };

export default function ShopAutomationKeysManager({ token, onBack }: Props) {
  const web = useRef<HTMLIFrameElement>(null);
  const native = useRef<WebView<unknown>>(null);
  const session = useRef(token);
  useLayoutEffect(() => {
    session.current = token;
    return () => { session.current = ''; };
  }, [token]);
  const source = useMemo(() => ({ html: editorHtml() }), []);
  const bridge = useRef<(data: AutomationMessage) => void>(() => {});
  bridge.current = async data => {
    if (data?.source !== 'cubis-keys') return;
    if (data.type === 'back') { onBack(); return; }
    const result = await reply(data, {
      automationKeys: body => shopApi.automationKeys(token, body),
      copy: async text => {
        if (session.current !== token) throw new Error('Sesiunea s-a încheiat.');
        if (Platform.OS === 'web') await navigator.clipboard.writeText(text);
        else if (!await Clipboard.setStringAsync(text)) throw new Error('Nu am putut copia cheia. Folosește „Arată cheia”.');
      },
    });
    if (!result || session.current !== token) return;
    if (Platform.OS === 'web') web.current?.contentWindow?.postMessage(result, '*');
    else native.current?.postMessage(JSON.stringify(result));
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
      native.current?.postMessage(JSON.stringify({ source: 'cubis-keys-app', type: 'back' }));
      return true;
    });
    return () => back.remove();
  }, []);

  return <SafeAreaView style={{ flex: 1, backgroundColor: '#f4f8fd' }}>
    {Platform.OS === 'web'
      ? <iframe ref={web} title="API și chei" sandbox="allow-scripts" referrerPolicy="no-referrer"
          srcDoc={source.html} style={{ width:'100%', height:'100%', flex: 1, border: 0 }} />
      : <WebView<unknown> ref={native} source={source} originWhitelist={['*']} allowFileAccess={false}
          onShouldStartLoadWithRequest={navigation => navigation.url === 'about:blank' || navigation.url.startsWith('data:text/html')}
          onMessage={event => {
            try { bridge.current(JSON.parse(event.nativeEvent.data)); } catch { /* Ignore malformed frame messages. */ }
          }} />}
  </SafeAreaView>;
}
