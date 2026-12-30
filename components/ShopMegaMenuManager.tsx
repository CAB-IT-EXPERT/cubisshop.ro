import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { shopApi } from '@/services/shopApi';
import { editorHtml, reply, type MegaMenuMessage } from '@/shared/mega-menu';

type Props = { token: string; onBack: () => void };

export default function ShopMegaMenuManager({ token, onBack }: Props) {
  const web = useRef<HTMLIFrameElement>(null);
  const native = useRef<WebView<unknown>>(null);
  const source = useMemo(() => ({ html: editorHtml() }), []);
  const bridge = useRef<(data: MegaMenuMessage) => void>(() => {});
  bridge.current = async data => {
    if (data?.source !== 'cubis-mega') return;
    if (data.type === 'back') { onBack(); return; }
    const result = await reply(data, {
      getMegaMenu: () => shopApi.getMegaMenu(token),
      saveMegaMenuSettings: settings => shopApi.saveMegaMenuSettings(token, settings),
    });
    if (!result) return;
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
      native.current?.postMessage(JSON.stringify({ source: 'cubis-mega-app', type: 'back' }));
      return true;
    });
    return () => back.remove();
  }, []);

  return <SafeAreaView style={{ flex: 1, backgroundColor: '#f4f8fd' }}>
    {Platform.OS === 'web'
      ? <iframe ref={web} title="Mega Menu" sandbox="allow-scripts" referrerPolicy="no-referrer"
          srcDoc={source.html} style={{ width:'100%', height:'100%', flex: 1, border: 0 }} />
      : <WebView<unknown> ref={native} source={source} originWhitelist={['*']} allowFileAccess={false}
          onShouldStartLoadWithRequest={navigation => navigation.url === 'about:blank' || navigation.url.startsWith('data:text/html')}
          onMessage={event => {
            try { bridge.current(JSON.parse(event.nativeEvent.data)); } catch { /* Ignore malformed frame messages. */ }
          }} />}
  </SafeAreaView>;
}
