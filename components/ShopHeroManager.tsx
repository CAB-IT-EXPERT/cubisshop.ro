import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Easing, ActivityIndicator, Animated, BackHandler, Image, Keyboard, KeyboardAvoidingView, Modal, Platform,
  Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import { File } from 'expo-file-system';
import Svg, { Path, SvgXml } from 'react-native-svg';
import { WebView } from 'react-native-webview';
import { ChevronUp, Sunrise, MoveVertical, Eye, Image as ImageIcon, Search, ChevronDown, ArrowLeft, Check, ChevronLeft, ChevronRight, Link2, Monitor, Pencil, Plus, RotateCcw, Smartphone, Trash2, X } from 'lucide-react-native';
import { useFormattingGroup, useFormattingTouches, type FormattingTouches } from './useFormattingGroup';
import { Theme } from '@/constants/colors';
import * as model from '@/shared/hero';
import type { Hero, HeroCopy } from '@/shared/hero';

const { brand, border, surface, text, state: tone, background } = Theme.colors;
const photo = model.photoGuide;

async function request(token: string, data?: object) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), data ? 45000 : 12000);
  try {
    const response = await fetch(model.endpoint, {
      signal: controller.signal, cache: 'no-store',
      ...(data ? { method: 'POST', headers: { 'X-Auth-Token': token, 'Content-Type': 'application/json' },
        body: JSON.stringify(data) } : {}),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
      const error = new Error(result?.error || 'Nu am putut contacta magazinul.');
      if (response.status === 409) error.name = 'Conflict';
      throw error;
    }
    return result;
  } finally { clearTimeout(timer); }
}

async function photos(limit:number,replace:boolean) {
  const result = await DocumentPicker.getDocumentAsync({
    type:['image/jpeg','image/png','image/webp'], multiple:!replace,copyToCacheDirectory:true,base64:true,
  });
  if (result.canceled) return;
  if (result.assets.length > limit) throw Error('Poți avea cel mult 5 imagini, inclusiv originalul.');
  return Promise.all(result.assets.map(async asset=>{
  try {
    if ((asset.size || 0) > 4194304) throw Error('Alege o imagine de maximum 4 MB.');
    const mime = asset.mimeType || (/\.png$/i.test(asset.name) ? 'image/png' : /\.webp$/i.test(asset.name) ? 'image/webp' : 'image/jpeg');
    const data = Platform.OS === 'web' ? asset.base64 : 'data:' + mime + ';base64,' + await new File(asset.uri).base64();
    if (!data || !/^data:image\/(png|jpeg|webp);base64,/.test(data)) throw Error('Alege JPG, PNG sau WebP.');
    const [width, height] = await new Promise<[number,number]>((resolve,reject) => {
      Image.getSize(data, (w,h) => resolve([w,h]), () => reject(Error('Imaginea nu poate fi citită.')));
    });
    const error = model.photoError(width, height, asset.size || 0);
    if (error) throw Error(error);
    return data;
  } finally {
    if (Platform.OS === 'web' && asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri);
  }
  }));
}

function Tool({ label, action, children, active, primary, disabled, small }: {
  label: string; action: () => void; children: React.ReactNode; active?: boolean;
  primary?: boolean; disabled?: boolean; small?: boolean;
}) {
  return <Pressable onPress={action} disabled={disabled} accessibilityLabel={label} accessibilityRole="button"
    accessibilityState={{ disabled, selected: active }} hitSlop={3}
    style={({ pressed }) => [s.tool, small && s.compact, active && s.active, primary && s.primary, (pressed || disabled) && s.dim]}>
    {children}
  </Pressable>;
}

// Expo Go and installed apps always open the shop directly. Only a browser
// iframe needs a same-origin view because the public shop disallows framing.
const shopOrigin = new URL(model.endpoint).origin;
const webPreview = Platform.OS === 'web' && __DEV__;
const frameOrigin = webPreview && typeof window !== 'undefined' ? window.location.origin : shopOrigin;

type MotionAction = 'scroll' | 'replay' | 'next' | 'previous';
function ShopViewport({state,index,width,height,scale,inline=false,editing=false,change,command,onReduced,testTransition=false}:{
  editing?:boolean;
  testTransition?:boolean;
  command?: React.RefObject<((action:MotionAction)=>void) | null>; onReduced?:(reduced:boolean)=>void;
  state:Hero; index:number; width:number; height:number; scale:number; inline?:boolean; change:(n:number)=>void;
}) {
  const uri = (webPreview ? '/_cubis-banner/' : shopOrigin + '/') + '?cubisPreview=' + (inline?'hero':'page');
  const source = React.useMemo(()=>({uri}),[uri]);
  const web = useRef<HTMLIFrameElement>(null);
  const native = useRef<WebView<unknown>>(null);
  const post = useCallback((message: object) => {
    if (Platform.OS === 'web') web.current?.contentWindow?.postMessage(message, frameOrigin);
    else native.current?.postMessage(JSON.stringify(message));
  }, []);
  const [ready,setReady] = useState(false);
  const [failed,fail] = useState(false);
  const [measured,measure] = useState(0);
  const last = useRef<{state?:Hero;index:number}>({index:-1});
  const receive = useCallback((data:{source?:string;ready?:boolean;reduced?:boolean;height?:number;index?:number;user?:boolean})=>{
    if (data?.source !== 'cubis-preview') return;
    if (data.reduced !== undefined) onReduced?.(data.reduced);
    if (data.ready) { last.current={index:-1};setReady(true); }
    if (inline && data.height && data.height>0 && data.height<4000) measure(data.height);
    if ((!editing || data.user) && data.index!==undefined && Number.isInteger(data.index) && state.slides[data.index]) {
      last.current.index = data.index;
      change(data.index);
    }
  },[change,inline,state,onReduced,editing]);
  useEffect(()=>{
    if(Platform.OS!=='web')return;
    const listen=(e:MessageEvent)=>{if(e.origin===frameOrigin && e.source===web.current?.contentWindow)receive(e.data);};
    window.addEventListener('message',listen);
    return ()=>window.removeEventListener('message',listen);
  },[receive]);
  useEffect(()=>{
    if (ready || failed) return;
    const timer=setTimeout(()=>fail(true),16000);
    return ()=>clearTimeout(timer);
  },[ready,failed]);
  useEffect(()=>{
    if (!ready || failed || !inline) return;
    post({source:'cubis-editor',action:'editing',value:editing});
  },[ready,failed,inline,editing,post]);
  useEffect(()=>{
    if(!ready || failed) return;
    const timer=setTimeout(()=>{
      if(last.current.state===state && last.current.index===index) return;
      const message = last.current.state===state ? {source:'cubis-editor',index} : model.draftMessage(state,index,inline,testTransition);
      last.current={state,index};
      post(message);
    }, inline?120:0);
    return ()=>clearTimeout(timer);
  },[ready,failed,state,index,inline,testTransition,post]);
  React.useImperativeHandle(command,()=> (action:MotionAction)=>{
    if (!ready || failed) return;
    post({source:'cubis-editor',action});
  },[ready,failed,post]);
  const viewportH = inline ? Math.max(height,measured) : height;
  const clipH = inline ? measured || 570 : height;
  if(failed) return <Tool label="Reîncearcă previzualizarea" action={()=>{setReady(false);fail(false);}}>
    <RotateCcw color={brand.primaryText} size={16}/><Text style={s.action}>Reîncearcă previzualizarea</Text></Tool>;
  return <View style={{width:width*scale,height:Math.ceil(clipH*scale),overflow:'hidden'}} pointerEvents={inline?'none':'auto'}>
    <View style={{width,height:viewportH,transformOrigin:'top left',transform:[{scale}]}}>
      {Platform.OS==='web' ? <iframe ref={web} title="Cubis Shop" src={uri} sandbox={webPreview ? undefined : 'allow-scripts allow-same-origin'}
        referrerPolicy="no-referrer" style={{width:'100%',height:'100%',border:0}}/> :
        <WebView<unknown> ref={native} source={source} originWhitelist={[shopOrigin]} allowFileAccess={false}
          automaticallyAdjustContentInsets={false} scrollEnabled={!inline} incognito setSupportMultipleWindows={false}
          onShouldStartLoadWithRequest={e=>e.url===uri || e.url==='about:blank'} onError={()=>fail(true)}
          onMessage={e=>{try {receive(JSON.parse(e.nativeEvent.data));}catch { /* Ignore unrelated messages. */ }}}/>}
    </View>
  </View>;
}

function ActionIcon({id}:{id?:string}) {
  const {svg}=model.buttonIcon(id);
  return svg?<SvgXml xml={svg} width={18} height={18} color={brand.primaryText}/>:<X color={text.secondary} size={17}/>;
}

function IconChooser({selected,pick,close}:{selected?:string;pick:(id:string)=>void;close:()=>void}) {
  const [query,search]=useState('');
  const options=model.iconOptions(query);
  return <Modal animationType="fade" transparent onRequestClose={close}>
    <KeyboardAvoidingView style={s.dimScreen} behavior={Platform.OS==='ios'?'padding':'height'}>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Închide lista" />
      <View style={s.iconSheet}>
        <View style={s.row}>
          <Text style={[s.title,s.grow]}>Iconiță după text</Text>
          <Tool small label="Închide" action={close}><X size={18} color={text.secondary}/></Tool>
        </View>
        <View style={s.row}>
          <Search size={18} color={text.secondary}/>
          <TextInput autoCorrect={false} autoCapitalize="none" style={[s.input,s.grow]} placeholder="Caută iconițe…"
            accessibilityLabel="Caută iconițe" value={query} onChangeText={search}/>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.iconResults}>
          {options.map(row=><Pressable key={row.id} accessibilityRole="button" accessibilityLabel={row.label}
            accessibilityState={{selected:model.buttonIcon(selected).id===row.id}} onPress={()=>pick(row.id)}
            style={[s.iconChoice,model.buttonIcon(selected).id===row.id && s.active]}>
            <ActionIcon id={row.id}/><Text style={[s.action,s.grow]}>{row.label}</Text>
          </Pressable>)}
          {!options.length && <Text style={s.note}>Nu am găsit iconițe.</Text>}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

function Simulator({ state, current, preset, close, testTransition }: { testTransition:boolean; state: Hero; current: number; preset: number; close: () => void }) {
  const [selected, setSelected] = useState(preset);
  const [w, setW] = useState(String(model.devices[preset][1]));
  const [h, setH] = useState(String(model.devices[preset][2]));
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [idx, setIdx] = useState(current);
  const command = useRef<((action:MotionAction)=>void) | null>(null);
  const [reduced,setReduced] = useState<boolean>();
  const zoom = state.effects.enter !== 'none', depth = state.effects.scroll !== 'none';
  const [list, setList] = useState(false);
  const chooseSize = (i: number) => {
    setSelected(i);
    if (i !== -1) { setW(String(model.devices[i][1])); setH(String(model.devices[i][2])); }
    setList(false);
  };
  const n = state.slides.length || 1;
  const maxW = Math.max(frame.width - 24, 1), maxH = Math.max(frame.height - 24, 1);
  const scale = Math.min(1, maxW / +w, maxH / +h);
  return <Modal visible animationType="slide" onRequestClose={close}>
    <SafeAreaView style={s.root}>
      <KeyboardAvoidingView style={s.grow} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={s.header}><Text style={s.title}>Previzualizare</Text>
          <Tool small label="Închide" action={close}><X size={20} color={text.primary} /></Tool></View>
        <View style={s.options}>
          <Tool label="Model dispozitiv" action={() => { Keyboard.dismiss(); setList(!list); }}>
            {selected === 0 || selected === 1 ? <Monitor color={brand.primaryText} size={17} /> : <Smartphone color={brand.primaryText} size={17} />}
            <Text style={s.action}>{model.devices[selected]?.[0] || 'Personalizat'}</Text>
            <ChevronRight size={17} color={brand.primaryText} />
          </Tool>
          <View style={s.row}>
            <TextInput value={w} onChangeText={v => { setW(v.replace(/\D/g,'')); setSelected(-1); }}
              accessibilityLabel="Lățime" keyboardType="number-pad" maxLength={4} style={[s.input,s.number]} />
            <Text style={s.label}>×</Text>
            <TextInput value={h} onChangeText={v => { setH(v.replace(/\D/g,'')); setSelected(-1); }}
              accessibilityLabel="Înălțime" keyboardType="number-pad" maxLength={4} style={[s.input,s.number]} />
            <Text style={s.note}>px</Text>
            <Tool small label="Rotește ecranul" action={() => { setW(h); setH(w); }}><RotateCcw size={17} color={brand.primaryText}/></Tool>
          </View>
        </View>
        {list ? <ScrollView style={s.grow} contentContainerStyle={s.list}>
          {[...model.devices, ['Personalizat', w, h]].map(([name,width,height],i) =>
            <Pressable key={name} accessibilityRole="button" onPress={() => chooseSize(i === model.devices.length ? -1 : i)} style={s.deviceRow}>
              <Text style={s.label}>{name}</Text><Text style={s.note}>{width} × {height}</Text>
            </Pressable>)}
        </ScrollView> :
        <View style={s.canvas} onLayout={e => setFrame(e.nativeEvent.layout)}>
          {model.dimensions(w,h) && frame.width > 0 ?
            <View style={[s.frame,{width:+w*scale+10,height:+h*scale+10}]}>
              <ShopViewport state={state} index={idx} width={+w} height={+h} scale={scale} change={setIdx} testTransition={testTransition} command={command} onReduced={setReduced}/>
            </View> : <Text style={s.note}>Alege între 240 și 3840 px pe fiecare latură.</Text>}
        </View>}
        {!list && (zoom || depth || (reduced && n>1 && state.transition.type!=='none')) && reduced !== undefined && model.dimensions(w,h) && <View style={[s.row,s.demo]}>
          {reduced ? <Text style={s.note}>Mișcarea este redusă în setările dispozitivului.</Text> : <>
            {zoom && <Tool label="Reia zoomul" action={()=>command.current?.('replay')}>
              <RotateCcw color={brand.primaryText} size={16}/><Text style={s.action}>Reia zoomul</Text>
            </Tool>}
            {depth && <Tool label="Simulează derularea" action={()=>command.current?.('scroll')}>
              <MoveVertical color={brand.primaryText} size={16}/><Text style={s.action}>Simulează derularea</Text>
            </Tool>}
          </>}
        </View>}
        {!list && n > 1 && <View style={[s.row,s.simNav]}>
          <Tool label="Anterior" disabled={n===1} action={()=>command.current?.('previous')}><ChevronLeft size={18} color={brand.primaryText} /></Tool>
          <Text style={s.label}>{idx+1} / {n}</Text>
          <Tool label="Următor" disabled={n===1} action={()=>command.current?.('next')}><ChevronRight size={18} color={brand.primaryText} /></Tool>
        </View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

function EffectSlider({label,max,unit,value,change,min=1,step=1,format}:{
  min?:number;step?:number;format?:(value:number)=>string;
  label:string;max:number;unit:string;value:number;change:(n:number)=>void;
}) {
  const [width,resize] = useState(0);
  const [drag,move] = useState<number>();
  const current = drag ?? value;
  const percent = (current-min)/(max-min)*100;
  const display = format?format(current):current+unit;
  const at = (x:number)=>Math.round(Math.max(0,Math.min(1,(x-9)/Math.max(1,width-18)))*(max-min)/step)*step+min;
  const pan = Gesture.Pan().activeOffsetX([-4,4]).failOffsetY([-10,10]).runOnJS(true)
    .onUpdate(e=>move(at(e.x))).onEnd((e,ok)=>{ if(ok) change(at(e.x)); }).onFinalize(()=>move(undefined));
  const tap = Gesture.Tap().runOnJS(true).onEnd((e,ok)=>{ if(ok) change(at(e.x)); });
  return <View style={s.row}>
    <Text style={s.label}>{label}</Text>
    <GestureDetector gesture={Gesture.Race(pan,tap)}>
      <View style={s.slider} onLayout={e=>resize(e.nativeEvent.layout.width)}
        accessible accessibilityLabel={label} accessibilityRole="adjustable"
        accessibilityValue={{min,max,now:current,text:display}}
        accessibilityActions={[{name:'increment'},{name:'decrement'}]}
        onAccessibilityAction={e=>change(Math.max(min,Math.min(max,value+(e.nativeEvent.actionName==='increment'?step:-step))))}>
        <View pointerEvents="none" style={s.track}>
          <View style={[s.fill,{width:`${percent}%`}]}/>
          <View style={[s.handle,{left:`${percent}%`}]}/>
        </View>
      </View>
    </GestureDetector>
    <Text style={s.fxValue}>{display}</Text>
  </View>;
}

const EffectArt = React.memo(function EffectArt({group,id}:{
  group:'scroll'|'enter'; id:Hero['effects']['scroll'|'enter'];
}) {
  return <View style={s.fxArt} pointerEvents="none">
    <SvgXml xml={model.effectArt(group,id)} width="100%" height="100%"/>
  </View>;
});
function EffectSettings({effects,change,test}:{
  effects:Hero['effects']; change:(next:Hero['effects'])=>void; test:()=>void;
}) {
  const [open,expand] = useState(true);
  const Chevron = open ? ChevronUp : ChevronDown;
  const summary = [
    effects.scroll==='parallax' ? 'Parallax '+effects.intensity+'%' : effects.scroll==='fixed' ? 'Fundal fix' : '',
    effects.enter==='none' ? '' : (effects.enter==='zoom-in'?'Zoom in ':'Zoom out ')+effects.duration+' s',
  ].filter(Boolean).join(' · ');
  return <View style={s.fxBox}>
    <View style={[s.row,s.fxHeader]}>
      <Pressable style={[s.grow,s.row]} hitSlop={6} accessibilityRole="button" accessibilityState={{expanded:open}}
        accessibilityLabel="Efecte" onPress={()=>expand(!open)}>
        <Chevron size={17} color={text.secondary}/><Text style={s.label}>Efecte</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Testează pe site" onPress={test}
        style={({pressed})=>[s.tool,s.fxTest,pressed && s.dim]}>
        <Eye color={brand.navySoft} size={16}/><Text style={[s.action,{color:brand.navySoft}]}>Testează pe site</Text>
      </Pressable>
    </View>
    {!open && !!summary && <Text style={s.fxSummary}>{summary}</Text>}
    {open && <View style={s.fxFields}>
      {(['scroll','enter'] as const).map(key=>{
        const title = key==='scroll'?'La derulare':'La intrarea pe site';
        const options = model.motionOptions[key];
        return <React.Fragment key={key}>
          {key==='enter' && <View style={s.line}/>}
          <View style={s.row}>
            {key==='scroll' ? <MoveVertical color={brand.primaryText} size={16}/> : <Sunrise color={brand.primaryText} size={17}/>}
            <Text style={s.label}>{title}</Text>
          </View>
          <View style={s.row}>
            {options.map(([id,name])=>{
              const selected = id===effects[key];
              return <Pressable key={id} accessibilityRole="button" accessibilityLabel={id==='none'?title+' fără efect':name}
                accessibilityState={{selected}} onPress={()=>{if(!selected)change({...effects,[key]:id});}}
                style={({pressed})=>[s.fxChoice,selected && s.active,pressed && s.dim]}>
                <EffectArt group={key} id={id}/>
                {selected && <View style={s.fxCheck}><Check color={text.onBrand} size={11} strokeWidth={3}/></View>}
                <Text style={[s.fxName,selected && {color:brand.primaryText}]}>{name}</Text>
              </Pressable>;
            })}
          </View>
          {key==='scroll' && effects.scroll==='parallax' &&
            <EffectSlider label="Intensitate" unit="%" max={100} value={effects.intensity} change={intensity=>change({...effects,intensity})}/>}
          {key==='enter' && effects.enter!=='none' &&
            <EffectSlider label="Durată" unit=" s" max={30} value={effects.duration} change={duration=>change({...effects,duration})}/>}
          <Text style={s.note}>{options.find(([id])=>id===effects[key])?.[2]}</Text>
        </React.Fragment>;
      })}
    </View>}
  </View>;
}

type Transition = Hero['transition'];
function TransitionSample({value,from,to,done}:{
  value:Transition;from:string;to:string;done:()=>void;
}) {
  const phase = useRef(new Animated.Value(0)).current;
  const [box,measure] = useState({width:0,height:0});
  const [loaded,load] = useState(0);
  const {type,durationMs} = value;
  useEffect(()=>{
    const timer=setTimeout(done,8000);
    return ()=>clearTimeout(timer);
  },[done]);
  useEffect(()=>{
    if (!box.width || loaded<2) return;
    let active=true;
    const animation=Animated.sequence([
      Animated.delay(type==='none'?480:270),
      Animated.timing(phase,{toValue:1,duration:type==='none'?0:durationMs,easing:Easing.bezier(.42,0,.2,1),useNativeDriver:false}),
      Animated.delay(650)
    ]);
    void AccessibilityInfo.isReduceMotionEnabled().then(reduce=>{
      if (!active) return;
      if (reduce) done();
      else animation.start(({finished})=>{ if(finished)done(); });
    });
    return ()=>{active=false;animation.stop();};
  },[box.width,phase,loaded,type,durationMs,done]);
  const tween=(a:number,b:number)=>phase.interpolate({inputRange:[0,1],outputRange:[a,b]});
  const slide=type==='slide',vertical=type==='vertical',wipe=type==='wipe';
  const size={width:box.width,height:box.height};
  const imageReady=()=>load(n=>Math.min(n+1,2));
  return <View style={[StyleSheet.absoluteFill,s.sample]} onLayout={e=>measure(e.nativeEvent.layout)} pointerEvents="none">
    {!!box.width && <>
      <Animated.Image source={{uri:from}} onLoad={imageReady} onError={done} fadeDuration={0} style={[size,{transform:[
        {translateX:slide?tween(0,-box.width):0},{translateY:vertical?tween(0,-box.height):0}]}]}/>
      <Animated.View style={[StyleSheet.absoluteFill,{overflow:'hidden',left:wipe?tween(box.width,0):0}]}>
        <Animated.Image source={{uri:to}} onLoad={imageReady} onError={done} fadeDuration={0} style={[size,{
          opacity:slide||vertical||wipe?1:phase,transform:[
            {translateX:slide?tween(box.width,0):wipe?tween(-box.width,0):0},
            {translateY:vertical?tween(box.height,0):0},{scale:type==='zoom'?tween(1.13,1):1}
          ]}]}/>
      </Animated.View>
    </>}
  </View>;
}

function TransitionSettings({value,change,test,from,to}:{
  value:Transition;change:(value:Transition)=>void;test:()=>void;from:string;to:string;
}) {
  const [open,expand] = useState(true);
  const [sample,show] = useState(0);
  const stop = useCallback(()=>show(0),[]);
  const choose=(next:Transition)=>{
    show(n=>n+1);
    if(next.type!==value.type || next.durationMs!==value.durationMs) change(next);
  };
  const Chevron=open?ChevronUp:ChevronDown;
  const selected=model.transitions.find(([type])=>type===value.type)!;
  return <View style={s.fxBox}>
    <View style={[s.row,s.fxHeader]}>
      <Pressable style={[s.grow,s.row]} accessibilityLabel="Între bannere" accessibilityRole="button"
        accessibilityState={{expanded:open}} hitSlop={5} onPress={()=>expand(!open)}>
        <Chevron size={17} color={text.secondary}/><Text style={[s.label,s.grow]}>Între bannere</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Vezi tranziția" onPress={test} style={[s.tool,s.fxTest]}>
        <Eye color={brand.navySoft} size={16}/><Text style={[s.action,{color:brand.navySoft}]}>Vezi tranziția</Text>
      </Pressable>
    </View>
    {open ? <View style={s.fxFields}>
      {[0,3].map(offset=><View key={offset} style={s.row}>
        {model.transitions.slice(offset,offset+3).map(([type,name])=>{
          const active=type===value.type;
          return <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityState={{selected:active}}
            key={type} onPress={()=>choose({...value,type})} style={[s.fxChoice,active&&s.active]}>
            <View style={s.fxArt}>
              <SvgXml xml={model.transitionArt(type)} width="100%" height="100%"/>
              {!!sample && active && <TransitionSample key={sample} value={value}
                from={model.url(from)} to={model.url(to)} done={stop}/>}
            </View>
            {active && <View style={s.fxCheck}><Check color={text.onBrand} size={11} strokeWidth={3}/></View>}
            <Text style={[s.fxName,active&&{color:brand.primaryText}]}>{name}</Text>
          </Pressable>;
        })}
      </View>)}
      {value.type!=='none' && <EffectSlider label="Durata tranziției" unit="" min={100} max={3000} step={50}
        format={model.seconds} value={value.durationMs} change={durationMs=>choose({...value,durationMs})}/>}
      <Text style={s.note}>{selected[2]}</Text>
    </View> : <Text style={s.fxSummary}>{selected[1]}{value.type!=='none'?' · '+model.seconds(value.durationMs):''}</Text>}
  </View>;
}

function RichField({field,copy,edit,touches}:{touches:FormattingTouches;field:model.TextField;copy:HeroCopy;edit:(patch:Partial<HeroCopy>)=>void}) {
  const title=field==='title';
  const label=title?'Titlu':'Descriere';
  const inputRef=useRef<React.ComponentRef<typeof TextInput>>(null);
  const [range,select]=useState({start:0,end:0});
  const live=useRef(range);
  type Tap={range:typeof range;x:number;y:number;time:number};
  const press=useRef<Tap|null>(null);
  const lastEndTap=useRef<Tap|null>(null);
  const remember=useCallback((next:typeof range)=>{
    if (live.current.start===next.start && live.current.end===next.end) return;
    live.current=next;
    select(next);
  },[]);
  const clear=()=>{
    press.current=null;
    lastEndTap.current=null;
    let {start,end}=live.current;
    if (Platform.OS==='web') {
      const input=inputRef.current as unknown as HTMLInputElement | HTMLTextAreaElement;
      if (!input) return;
      end=input.selectionEnd??end;
      if (input.selectionStart!==end) input.setSelectionRange(end,end);
    } else if (start!==end) {
      inputRef.current?.setSelection(end,end);
    }
    remember({start:end,end});
  };
  const {ref:groupRef,onTouchStart}=useFormattingGroup(touches,clear,'input,textarea,[role="button"]');
  useEffect(()=>{
    if (Platform.OS!=='web') return;
    const input=inputRef.current as unknown as HTMLInputElement | HTMLTextAreaElement;
    return model.observeTextSelection(input,()=>remember({start:input.selectionStart??0,end:input.selectionEnd??0}));
  },[remember]);
  const [hex,setHex]=useState('');
  const [custom,show]=useState(false);
  const a=Math.min(range.start,copy[field].length), b=Math.min(range.end,copy[field].length);
  const {color,size=100}=model.styleAt(copy,field,a===b?0:a);
  const selected=a===b?(title?'Tot titlul':'Toată descrierea'):'„'+copy[field].slice(a,b)+'”';
  const apply=(patch:model.TextFormat)=>{
    if (copy[field]) edit({styles:model.formatText(copy,field,a,b,patch)});
  };
  return <View ref={groupRef} style={s.rich}>
    <Text style={s.label}>{label}</Text>
    <TextInput ref={inputRef} onTouchStart={onTouchStart} style={[s.input,!title&&s.multiline]} accessibilityLabel={label} maxLength={title?90:220}
      selectionColor={brand.primary} multiline={!title} value={copy[field]}
      onSelectionChange={Platform.OS==='web'?undefined:e=>remember(e.nativeEvent.selection)}
      onPressIn={Platform.OS==='web'?undefined:e=>{
        const {pageX:x,pageY:y}=e.nativeEvent;
        press.current={range:live.current,x,y,time:e.timeStamp};
      }}
      onPress={Platform.OS==='web'?undefined:e=>{
        const before=press.current;
        const last=lastEndTap.current;
        press.current=null;
        lastEndTap.current=null;
        if (!before || e.timeStamp-before.time>400 ||
            Math.hypot(e.nativeEvent.pageX-before.x,e.nativeEvent.pageY-before.y)>5) return;
        const repeated=last && before.time-last.time<400 && Math.hypot(before.x-last.x,before.y-last.y)<8;
        // Native may move the caret after onPress. Keep that move or any new
        // word selection, unless a repeated tap at the end selected it again.
        requestAnimationFrame(()=>{
          if (!inputRef.current || press.current) return;
          const current=live.current;
          if (current.start!==current.end &&
              (current===before.range || (repeated && current.end===copy[field].length))) clear();
          if (live.current.start===copy[field].length) lastEndTap.current=before;
        });
      }}
      onBlur={Platform.OS==='web'||custom?undefined:clear}
      onChangeText={value=>edit({[field]:value})}/>
    <View onTouchStart={onTouchStart} style={[s.row,{flexWrap:'wrap'}]}>
      {model.colors.map(c=><Pressable key={c} accessibilityLabel={label+' '+c} accessibilityRole="button"
        accessibilityState={{selected:color===c}} hitSlop={3} onPress={()=>apply({color:c})}
        style={[s.swatch,color===c&&s.active]}><View style={[s.pigment,{backgroundColor:c}]}/></Pressable>)}
      <Pressable hitSlop={3} onPress={()=>{setHex(color||brand.primary);show(!custom);}}
        accessibilityRole="button" accessibilityLabel={'Culoare personalizată '+label} style={s.swatch}>
        <Plus size={16} color={brand.primaryText}/>
      </Pressable>
    </View>
    {custom && <View onTouchStart={onTouchStart} style={s.row}>
      <TextInput style={[s.input,s.grow]} value={hex} accessibilityLabel={'Cod culoare '+label} placeholder="#087FF5"
        autoCapitalize="characters" maxLength={7} onChangeText={v=>setHex('#'+v.replace(/[^a-f0-9]/gi,'').slice(0,6).toUpperCase())}/>
      <Tool label="Aplică" disabled={!/^#[0-9A-F]{6}$/i.test(hex)} action={()=>{apply({color:hex});show(false);}}>
        <Text style={s.action}>Aplică</Text>
      </Tool>
    </View>}
    <View style={s.row}>
      <Text style={[s.note,s.grow]} numberOfLines={1}>{selected}</Text>
      <View onTouchStart={onTouchStart} style={s.row}>
        <Tool small disabled={size<=60} label={'Micșorează '+label} action={()=>apply({size:Math.max(60,size-5)})}><Text style={s.action}>A−</Text></Tool>
        <Text style={s.label}>{size}%</Text>
        <Tool small disabled={size>=200} label={'Mărește '+label} action={()=>apply({size:Math.min(200,size+5)})}><Text style={s.action}>A+</Text></Tool>
        <Tool small label={'Elimină formatarea '+label} action={()=>apply({color:undefined,size:undefined})}>
          <RotateCcw size={15} color={text.secondary}/>
        </Tool>
      </View>
    </View>
  </View>;
}

function Timing({value,change}:{value:number;change:(n:number)=>void}) {
  const [raw,setRaw]=useState<string>();
  const valid=value>=1 && value<=3600;
  return <>
    <View style={s.row}>
      <Text style={[s.label,s.grow]}>Afișează fiecare banner</Text>
      <TextInput value={raw??(value?String(value).replace('.',','):'')} keyboardType="decimal-pad"
        accessibilityLabel="Interval în secunde" style={[s.input,s.number]} maxLength={6} selectTextOnFocus placeholder="3,4"
        onChangeText={v=>{ setRaw(v);change(model.parseSeconds(v)); }} onBlur={()=>{if(valid)setRaw(undefined);}}/>
      <Text style={s.note}>secunde</Text>
    </View>
    {!valid && <Text style={[s.note,{color:tone.error}]}>Alege între 1 și 3600 de secunde, cu cel mult o zecimală.</Text>}
  </>;
}

function DestinationField({button,index,change}:{button:model.HeroButton;index:number;change:(b:model.HeroButton)=>void}) {
  const d=model.describe(button);
  const input=useRef<React.ComponentRef<typeof TextInput>>(null);
  return <>
    <Text style={s.label}>Ce se întâmplă la apăsare?</Text>
    <View style={s.kindGrid}>
      {(Object.keys(model.destinations) as model.DestinationKind[]).map(kind=>{
        const option=model.destinations[kind];
        return <Pressable key={kind} accessibilityRole="button" accessibilityLabel={option.label}
          accessibilityState={{selected:kind===d.kind}} style={[s.tool,s.kind,kind===d.kind&&s.active]}
          onPress={()=>{
            change(model.switchKind(button,kind));
            requestAnimationFrame(()=>input.current?.focus());
          }}>
          <ActionIcon id={option.icon}/><Text style={kind===d.kind?s.action:s.note}>{option.label}</Text>
        </Pressable>;
      })}
    </View>
    <Text style={s.label}>{d.title}</Text>
    <TextInput ref={input} style={s.input} value={d.value} maxLength={512} placeholder={d.placeholder} autoCapitalize="none"
      autoCorrect={false} keyboardType={d.kind==='link'?'url':d.kind==='mail'?'email-address':'phone-pad'}
      accessibilityLabel={'Destinație '+(index+1)} onChangeText={value=>change(model.editDestination(button,value))}/>
    <Text style={s.note}>{d.hint}</Text>
    {d.kind==='link' && <View style={s.kindGrid}>{model.shortcuts.map(([name,url])=>
      <Pressable key={url} accessibilityRole="button" onPress={()=>change({...button,url})} style={s.shortcut}>
        <Text style={s.action}>{name}</Text>
      </Pressable>)}</View>}
    {!!d.status && <View style={s.row}>
      {d.url?<Check color={tone.success} size={16}/>:<X color={tone.error} size={16}/>}
      <Text accessibilityLiveRegion="polite" style={[s.note,s.grow,{color:d.url?tone.success:tone.error}]}>{d.status}</Text>
    </View>}
  </>;
}

function PhoneLayout({slide,edit,preview}:{slide:model.HeroSlide;edit:(layout:'above'|'overlay')=>void;preview:()=>void}) {
  const layout=model.mobileLayout(slide);
  return <>
    <View style={s.row}>
      <Smartphone size={16} color={brand.primaryText}/>
      <Text style={[s.label,s.grow]}>Poziție pe telefon</Text>
      <Tool label="Vezi pe telefon" action={preview}><Eye color={brand.primaryText} size={15}/><Text style={s.action}>Vezi</Text></Tool>
    </View>
    <View style={s.row}>
      {(['above','overlay'] as const).map(key=>{
        const above=key==='above';
        const label=above?'Deasupra imaginii':'Jos, peste imagine';
        return <Pressable key={key} style={[s.row,s.layoutChoice,layout===key&&s.active]} accessibilityRole="button"
          accessibilityLabel={label} accessibilityState={{selected:layout===key}} onPress={()=>edit(key)}>
          <View style={[s.layoutArt,!above&&{backgroundColor:brand.navy,justifyContent:'flex-end'}]}>
            <View style={{height:2,backgroundColor:above?brand.navy:text.onBrand}}/>
            <View style={{height:4,backgroundColor:brand.primary}}/>
            {above&&<View style={{flex:1,backgroundColor:border.brandSoft}}/>}
          </View>
          <Text style={[s.fxName,s.grow,layout===key&&{color:brand.primaryText}]}>{label}</Text>
        </Pressable>;
      })}
    </View>
  </>;
}

function Strip({slides, current, select, move, add, remove, onDrag}: {
  slides: Hero['slides']; current: number; select: (i:number) => void; move: (from:number,to:number) => void;
  add: () => void; remove: (i:number) => void; onDrag: (active:boolean) => void;
}) {
  const [width, setWidth] = useState(0);
  const [lifted, setLifted] = useState(-1);
  const positions = useRef(Array.from({ length:5 },()=>new Animated.Value(0))).current;
  const target = useRef(0);
  const count = slides.length, cells = Math.min(count + 1, 5);
  const step = Math.min(108, (width + 7) / cells);
  const shift = (from:number, to:number) => {
    if (target.current === to) return;
    target.current = to;
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(()=>{});
    positions.forEach((value,i) => {
      if (from !== i) Animated.spring(value, {toValue:i>from && i<=to ? -step : i<from && i>=to ? step : 0,
        useNativeDriver:Platform.OS !== 'web',speed:22,bounciness:3}).start();
    });
  };
  const gesture = (i:number) => Gesture.Pan().enabled(count>1).activateAfterLongPress(230).runOnJS(true)
    .onStart(()=>{
      target.current=i;
      setLifted(i);
      onDrag(true);
      if (Platform.OS !== 'web') Haptics.selectionAsync().catch(()=>{});
    }).onUpdate(e=>{
      const dx=Math.max(-i*step,Math.min(e.translationX,(count-1-i)*step));
      positions[i].setValue(dx);
      shift(i, i + Math.round(dx/step));
    }).onEnd((_,success)=>{ if (success) move(i,target.current); })
    .onFinalize(()=>{
      positions.forEach(v=>v.setValue(0));
      setLifted(-1);
      onDrag(false);
    });
  return <View style={s.row} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
    {slides.map(({ image },i) => <GestureDetector gesture={gesture(i)} key={i}>
      <Animated.View style={{width:Math.max(1,step-7),zIndex:lifted===i?2:1,transform:[{translateX:positions[i]},{scale:lifted===i?1.08:1},{translateY:lifted===i?-4:0}]}}>
        <Pressable accessibilityLabel={'Imaginea '+(i+1)} accessibilityRole="button"
          accessibilityActions={[{name:'decrement',label:'Mută la stânga'},{name:'increment',label:'Mută la dreapta'}]}
          onAccessibilityAction={e=>move(i,i+(e.nativeEvent.actionName==='increment'?1:-1))}
          onPress={()=>select(i)} style={[s.thumb,(i===current||i===lifted) && s.selected]}>
          <Image source={{uri:model.url(image)}} style={s.thumbImg}/><Text style={s.badge}>{i+1}</Text>
        </Pressable>
        {(count>1 || image!=='original') && <Pressable hitSlop={3} accessibilityRole="button" accessibilityLabel={'Șterge imaginea '+(i+1)}
          onPress={()=>remove(i)} style={s.remove}><Trash2 size={14} color={tone.error}/></Pressable>}
      </Animated.View>
    </GestureDetector>)}
    {count < 5 && <Pressable accessibilityRole="button" accessibilityLabel="Adaugă imagine" style={[s.plus,{width:count ? Math.max(1,step-7) : '100%'}]} onPress={add}>
      <Plus size={19} color={brand.primaryText}/>{!count && <Text style={s.action}>Adaugă imagine</Text>}
    </Pressable>}
  </View>;
}
export default function ShopHeroManager({token,onBack}:{token:string;onBack:()=>void}) {
  const touches=useFormattingTouches();
  const [state, set] = useState<Hero>();
  const [saved, remember] = useState<Hero>();
  const [current, select] = useState(0);
  const [busy, lock] = useState(true);
  const [dragging, onDrag] = useState(false);
  const inlineCommand = useRef<((action:MotionAction)=>void) | null>(null);
  const [posterWidth,resizePoster]=useState(0);
  const [awayFromPreview,setAwayFromPreview]=useState(false);
  const [typing,setTyping]=useState(false);
  useEffect(()=>{
    if (Platform.OS==='web') {
      const focus = () => setTyping(document.activeElement?.matches('input,textarea') ?? false);
      document.addEventListener('focusin',focus);
      document.addEventListener('focusout',focus);
      return () => { document.removeEventListener('focusin',focus); document.removeEventListener('focusout',focus); };
    }
    const show = Keyboard.addListener('keyboardDidShow',()=>setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide',()=>setTyping(false));
    return () => { show.remove(); hide.remove(); };
  },[]);
  const [iconTarget,chooseIcon]=useState<number>();
  const [sim, setSim] = useState<number>();
  const [testTransition, setTestTransition] = useState(false);
  const [deleting, remove] = useState(0);
  const [dialog, ask] = useState<'leave'|'undo'|'delete'|'reload'>();
  const [status, say] = useState('');
  const [conflict, setConflict] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const dirty = state !== saved;
  const load = useCallback(async () => {
    lock(true); say('');
    try {
      const result = model.check(await request(token));
      set(result); remember(result); select(0); setConflict(false);
    } catch { say('Nu am putut încărca bannerele. Verifică rețeaua.'); }
    finally { lock(false); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);
  const back = useCallback(() => {
    if (!busy || !state) { if (dirty) ask('leave'); else onBack(); }
    return true;
  }, [busy, dirty, onBack, state]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', back);
    return () => sub.remove();
  }, [back]);

  const update = (next:Hero) => { set(next); say(''); };
  const error = (e:unknown) => {
    if (e instanceof Error && e.name === 'Conflict') setConflict(true);
    say(e instanceof Error && ['Error','Conflict'].includes(e.name) ? e.message : 'Verifică rețeaua și încearcă din nou.');
  };
  const pick = async (replace=false) => {
    if (!state || busy || (!replace && state.slides.length>=5)) return;
    lock(true); Keyboard.dismiss();
    try {
      const images = await photos(replace?1:5-state.slides.length,replace);
      if (!images?.length) return;
      if (replace) update(model.editSlide(state,current,{image:images[0]}));
      else {
        update({...state,slides:[...state.slides,...images.map(image=>({image,copy:null}))]});
        select(state.slides.length);
      }
    } catch(e) { error(e); }
    finally { lock(false); }
  };
  const save = async () => {
    if (!state || !dirty || busy) return;
    lock(true); Keyboard.dismiss(); say('');
    try {
      const result = await model.save(state,body=>request(token,body));
      set(result); remember(result); say('Bannerele au fost salvate.');
      if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(()=>{});
    } catch(e) { error(e); }
    finally { lock(false); scroll.current?.scrollTo({y:0}); }
  };
  const confirm = () => {
    if (dialog==='leave') onBack();
    if (dialog==='undo' && saved) { update(saved); select(0); }
    if (dialog==='delete' && state) {
      const slides = state.slides.filter((_,i)=>i!==deleting);
      update(model.withSlides(state,slides)); select(Math.max(0,Math.min(current-Number(deleting < current),slides.length-1)));
    }
    if (dialog==='reload') void load();
    ask(undefined);
  };
  const slide = state?.slides[current], count = state?.slides.length || 0;
  const copy = state && model.copyFor(state,current);
  const edit = (value:Partial<HeroCopy>) => state && update(model.editCopy(state,current,value));
  const controls = <View style={s.header}>
    <Tool label="Înapoi" action={back} small><ArrowLeft size={19} color={brand.primaryText}/></Tool>
    <Text style={s.title}>Bannere</Text>
    <Tool label="Salvează" disabled={!dirty||busy} primary action={save}>
      {busy ? <ActivityIndicator size="small" color={surface.base}/> : <Check size={16} color={surface.base}/>}
      <Text style={s.white}>Salvează</Text></Tool>
  </View>;
  return <SafeAreaView onTouchStart={touches.onTouchStart} style={s.root}>
    {controls}
    {!!status && <Text accessibilityLiveRegion="polite" style={[s.message,{color: !dirty && state ? tone.success : tone.error}]}>{status}</Text>}
    {(!state || conflict) && !busy && <Tool action={()=>dirty ? ask('reload') : load()} label="Reîncarcă"><Text style={s.action}>Reîncarcă</Text></Tool>}
    {state && copy && <KeyboardAvoidingView style={s.grow} behavior={Platform.OS==='ios'?'padding':'height'}>
      <ScrollView ref={scroll} scrollEnabled={!dragging} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        scrollEventThrottle={80} onScroll={e=>setAwayFromPreview(e.nativeEvent.contentOffset.y>posterWidth/2)}>
        <View style={s.card} pointerEvents={busy?'none':'auto'}>
          <View style={s.row}>
            <Eye size={17} color={brand.primaryText}/><Text style={[s.label,s.grow]}>Previzualizare</Text>
            <Tool label="Desktop" small action={()=>setSim(0)}><Monitor size={17} color={brand.primaryText}/></Tool>
            <Tool label="Telefon" action={()=>setSim(4)}><Smartphone size={16} color={brand.primaryText}/><Text style={s.action}>Telefon</Text></Tool>
          </View>
          <View style={s.poster} onLayout={e=>resizePoster(e.nativeEvent.layout.width)}>
            {posterWidth>0 && <ShopViewport state={state} index={current} width={1100} height={720} scale={posterWidth/1100} inline
              editing={awayFromPreview || typing || dragging || busy || !!dialog || sim!==undefined || iconTarget!==undefined}
              change={select} command={inlineCommand}/>}
          </View>
          {(count>1 || state.effects.enter!=='none' || state.effects.scroll!=='none') &&
          <View style={[s.row,{justifyContent:'center',flexWrap:'wrap'}]}>
            {count>1 && <Tool small label="Imaginea anterioară" action={()=>inlineCommand.current?.('previous')}><ChevronLeft color={brand.primaryText} size={16}/></Tool>}
            {state.effects.enter!=='none' && <Tool label="Reia zoomul" action={()=>inlineCommand.current?.('replay')}><RotateCcw color={brand.primaryText} size={15}/><Text style={s.action}>Zoom</Text></Tool>}
            {state.effects.scroll!=='none' && <Tool label="Simulează derularea" action={()=>inlineCommand.current?.('scroll')}><MoveVertical color={brand.primaryText} size={15}/><Text style={s.action}>Derulare</Text></Tool>}
            {count>1 && <Tool small label="Imaginea următoare" action={()=>inlineCommand.current?.('next')}><ChevronRight color={brand.primaryText} size={16}/></Tool>}
          </View>}
          <Strip slides={state.slides} current={current} select={select} add={()=>pick()} remove={i=>{ remove(i); ask('delete'); }} onDrag={onDrag}
            move={(from,to)=>{ if(state.slides[to]) {update(model.move(state,from,to)); select(to);} }}/>
          <View style={s.row}>
            <Text style={[s.label,s.grow]}>{count ? count+' / 5 imagini' : 'Bannerul original'}</Text>
            {!!slide && <>
              <Tool action={()=>pick(true)} label="Schimbă imaginea">
                <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                  <Path stroke={tone.success} d="M3 14A9 9 0 0 1 17 5l-1-3m1 3-4 1"/>
                  <Path stroke={tone.error} d="M21 10A9 9 0 0 1 7 19l1 3m-1-3 4-1"/>
                </Svg><Text style={s.action}>Schimbă</Text>
              </Tool>
            </>}
            {count<5 && !state.slides.some(s=>s.image==='original') &&
              <Tool label="Adaugă originalul" action={()=>{
                update({...state,slides:[...state.slides,{image:'original',copy:null}]});select(count);
              }}><Text style={s.action}>+ Original</Text></Tool>}
          </View>
          <Text style={s.note}>{count>1?'Ține apăsat și trage pentru a schimba ordinea.':'Apasă + pentru a adăuga imagini și a alege tranziția.'}</Text>
          <View style={s.photoGuide}>
            <View style={s.row}>
              <ImageIcon size={17} color={brand.primaryText}/>
              <Text style={[s.label,s.grow,{color:brand.primaryText}]}>Recomandat {photo.recommended}</Text>
            </View>
            <Text style={s.note}>Minim {photo.minimum} · max. {photo.resolution}{'\n'}{photo.formats} · max. {photo.size}</Text>
          </View>
          <PhoneLayout slide={state.slides[current]} preview={()=>setSim(4)} edit={mobileLayout=>update(model.editSlide(state,current,{mobileLayout}))}/>
          {count > 1 && <>
          <View style={s.line}/>
          <View style={s.row}>
            <Text style={[s.label,s.grow]}>Schimbare automată</Text>
            <Switch value={state.autoplay} accessibilityLabel="Schimbare automată" trackColor={{true:brand.primaryAction,false:border.strong}}
              onValueChange={autoplay=>update({...state,autoplay,interval:state.interval||7})} />
          </View>
          {state.autoplay && <Timing value={state.interval} change={interval=>update({...state,interval})}/>}
          </>}
          <View style={s.line}/>
          {count > 1 && <TransitionSettings value={state.transition}
            from={state.slides[current].image} to={state.slides[(current+1)%count].image} change={transition=>update({...state,transition})}
            test={()=>{setTestTransition(true);setSim(4);}}/>}
          <EffectSettings effects={state.effects} change={effects=>update({...state,effects})} test={()=>setSim(4)}/>
          <View style={s.line}/>
          {!!slide && <View style={s.row}>
            <View style={s.grow}><Tool label="Texte comune" active={!slide.copy} action={()=>update(model.personalize(state,current,false))}>
              <Link2 size={16} color={brand.primaryText}/><Text style={s.action}>Texte comune</Text></Tool></View>
            <View style={s.grow}><Tool label="Personalizate" active={!!slide.copy} action={()=>update(model.personalize(state,current,true))}>
              <Pencil size={15} color={brand.primaryText}/><Text style={s.action}>Personalizate</Text></Tool></View>
          </View>}
          {!!count && <Text style={s.note}>{slide?.copy ? 'Doar pentru imaginea selectată.' : 'Se aplică tuturor bannerelor cu texte comune.'}</Text>}
          <Text style={s.note}>Selectează textul pentru a-i schimba culoarea sau mărimea. Fără selecție, se modifică tot câmpul.</Text>
          <RichField touches={touches} key={'title'+current+!!slide?.copy} field="title" copy={copy} edit={edit}/>
          <RichField touches={touches} key={'description'+current+!!slide?.copy} field="description" copy={copy} edit={edit}/>
          <Text style={s.label}>Butoane</Text>
          {copy.buttons.map((button,i)=><View style={s.actionCard} key={i}>
            <View style={s.row}>
              <TextInput style={[s.input,s.grow]} accessibilityLabel={'Text buton '+(i+1)} value={button.label} maxLength={32}
                placeholder="Text buton" onChangeText={label=>edit({buttons:copy.buttons.map((b,j)=>i===j?{...b,label}:b)})}/>
              <Tool label={'Iconiță buton '+(i+1)} action={()=>{Keyboard.dismiss();chooseIcon(i);}}>
                <ActionIcon id={button.icon}/><ChevronDown size={13} color={brand.primaryText}/>
              </Tool>
              <Tool small label={'Elimină butonul '+(i+1)} action={()=>edit({buttons:copy.buttons.filter((_,n)=>n!==i)})}><X size={15} color={tone.error}/></Tool>
            </View>
            {button.icon!=='none' && <View style={s.iconPosition}>
              {(['start','end'] as const).map(iconPosition=>{
                const before=iconPosition==='start';
                const selected=(button.iconPosition ?? 'end')===iconPosition;
                const label=before?'Înainte de text':'După text';
                return <Pressable key={iconPosition} accessibilityRole="button"
                  accessibilityLabel={`Iconița butonului ${i+1} ${label.toLowerCase()}`} accessibilityState={{selected}}
                  onPress={()=>{if(!selected) edit({buttons:copy.buttons.map((b,j)=>i===j?{...b,iconPosition}:b)});}}
                  style={({pressed})=>[s.side,selected && s.sideSelected,pressed && s.dim]}>
                  {before && <ActionIcon id={button.icon}/>}
                  <Text style={selected?s.action:s.note}>{label}</Text>
                  {!before && <ActionIcon id={button.icon}/>}
                </Pressable>;
              })}
            </View>}
            <DestinationField button={button} index={i} change={next=>edit({buttons:copy.buttons.map((b,j)=>i===j?next:b)})}/>
          </View>)}
          {copy.buttons.length<2 && <Tool label="Adaugă buton" action={()=>edit({buttons:[...copy.buttons,{label:'',url:'/magazin'}]})}><Plus size={16} color={brand.primaryText}/><Text style={s.action}>Adaugă buton</Text></Tool>}
          {dirty && <Tool label="Anulează modificările" action={()=>ask('undo')}><RotateCcw size={15} color={brand.primaryText}/><Text style={s.action}>Anulează modificările</Text></Tool>}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>}
    {copy && iconTarget!==undefined && <IconChooser selected={copy.buttons[iconTarget]?.icon} close={()=>chooseIcon(undefined)}
      pick={icon=>{edit({buttons:copy.buttons.map((b,i)=>i===iconTarget?{...b,icon}:b)});chooseIcon(undefined);}}/>}
    {state && sim!==undefined && <Simulator state={state} current={current} preset={sim} testTransition={testTransition} close={()=>{setTestTransition(false);setSim(undefined);}}/>}
    <Modal animationType="fade" transparent visible={!!dialog} onRequestClose={()=>ask(undefined)}>
      <View style={s.dimScreen}><View style={s.question}>
        <Text style={s.title}>{dialog==='delete'?'Ștergi imaginea '+(deleting+1)+'?':dialog==='reload'?'Reîncarci bannerele?':'Renunți la modificări?'}</Text>
        <Text style={s.note}>{dialog==='delete'?(count===1?'După salvare, site-ul revine la imaginea originală și textele comune.':'Imaginea va fi eliminată la salvare.'):'Modificările nesalvate vor fi pierdute.'}</Text>
        <View style={s.row}>
          <Tool label="Renunță" action={()=>ask(undefined)}><Text style={s.action}>Renunță</Text></Tool>
          <Tool label="Confirmă" action={confirm} primary><Text style={s.white}>{dialog==='delete'?'Șterge':'Confirmă'}</Text></Tool>
        </View>
      </View></View>
    </Modal>
  </SafeAreaView>;
}
const s=StyleSheet.create({
  root:{flex:1,backgroundColor:background.canvas},grow:{flex:1,minWidth:0},
  header:{backgroundColor:surface.base,paddingHorizontal:14,paddingVertical:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,borderBottomWidth:1,borderColor:border.default},
  title:{fontFamily:'Inter-Bold',fontSize:18,color:text.primary,letterSpacing:-.4},
  tool:{minHeight:39,borderRadius:11,borderColor:border.default,borderWidth:1,backgroundColor:surface.base,paddingHorizontal:9,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5},
  compact:{width:39,paddingHorizontal:0},active:{backgroundColor:surface.brandSoft,borderColor:border.focus},
  primary:{backgroundColor:brand.primaryAction,borderColor:brand.primaryAction},dim:{opacity:.5},
  action:{fontFamily:'Inter-SemiBold',fontSize:12,color:brand.primaryText,flexShrink:1},
  white:{fontFamily:'Inter-Bold',fontSize:12,color:text.onBrand},note:{fontFamily:'Inter-Regular',fontSize:12,lineHeight:17,color:text.secondary},
  message:{fontFamily:'Inter-SemiBold',fontSize:13,padding:12,textAlign:'center'},
  label:{fontFamily:'Inter-SemiBold',fontSize:13,color:text.primary},row:{flexDirection:'row',alignItems:'center',gap:7},
  content:{padding:10,paddingBottom:48,alignItems:'center'},
  card:{width:'100%',maxWidth:650,backgroundColor:surface.base,borderColor:border.default,borderWidth:1,borderRadius:18,padding:12,gap:11},
  poster:{borderRadius:13,minHeight:110,overflow:'hidden',backgroundColor:surface.brandSoft},
  photoGuide:{padding:11,gap:5,borderRadius:11,backgroundColor:surface.brandSoft},
  iconSheet:{width:'100%',maxWidth:470,maxHeight:'78%',padding:14,borderRadius:20,backgroundColor:surface.base,gap:12},
  iconResults:{flexDirection:'row',flexWrap:'wrap',gap:4,paddingBottom:8},
  iconChoice:{width:'49%',minHeight:48,paddingHorizontal:7,paddingVertical:8,flexDirection:'row',alignItems:'center',gap:7,borderWidth:1,borderRadius:11,borderColor:'transparent'},
  kindGrid:{flexDirection:'row',flexWrap:'wrap',gap:6},
  kind:{width:'48%'},
  shortcut:{paddingHorizontal:9,paddingVertical:8,backgroundColor:surface.base,borderRadius:8,borderColor:border.default,borderWidth:1},
  layoutChoice:{flex:1,borderRadius:10,borderWidth:1,borderColor:border.default,padding:8},
  layoutArt:{width:20,height:30,borderWidth:1,borderColor:border.strong,borderRadius:4,padding:2,gap:2,backgroundColor:surface.base},
  actionCard:{backgroundColor:background.canvasAlt,borderRadius:13,padding:8,gap:8},
  iconPosition:{flexDirection:'row',borderRadius:11,backgroundColor:surface.brandSoft,padding:3,gap:3},
  side:{flex:1,minHeight:38,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,paddingHorizontal:4,borderRadius:9,borderColor:'transparent',borderWidth:1},
  sideSelected:{backgroundColor:surface.base,borderColor:border.strong},
  plus:{flexDirection:'row',alignItems:'center',justifyContent:'center',height:49,gap:6,borderWidth:1,borderStyle:'dashed',borderColor:border.focus,backgroundColor:surface.brandSoft,borderRadius:10},
  thumb:{height:53,borderRadius:11,borderWidth:2,borderColor:'transparent',padding:2,backgroundColor:surface.base},
  remove:{position:'absolute',right:0,top:0,backgroundColor:surface.base,width:25,height:25,borderRadius:14,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:border.subtle},
  selected:{borderColor:border.focus},thumbImg:{width:'100%',height:'100%',borderRadius:7},badge:{position:'absolute',top:6,left:6,paddingHorizontal:5,paddingVertical:1,fontSize:10,borderRadius:10,overflow:'hidden',backgroundColor:surface.base,color:text.primary,fontFamily:'Inter-Bold'},
  line:{height:1,backgroundColor:border.subtle},
  input:{paddingVertical:9,paddingHorizontal:10,minHeight:40,fontFamily:'Inter-Regular',fontSize:13,lineHeight:19,borderWidth:1,borderRadius:10,borderColor:border.strong,backgroundColor:surface.base,color:text.primary},
  multiline:{minHeight:75,textAlignVertical:'top'},number:{width:64,textAlign:'center'},
  dimScreen:{flex:1,backgroundColor:brand.navy+'88',padding:20,justifyContent:'center',alignItems:'center'},
  question:{gap:14,backgroundColor:surface.base,padding:20,borderRadius:20,maxWidth:350,width:'100%'},
  options:{alignItems:'center',flexDirection:'row',justifyContent:'space-around',padding:10,gap:9,flexWrap:'wrap'},
  list:{paddingHorizontal:16},deviceRow:{flexDirection:'row',paddingVertical:16,justifyContent:'space-between',borderBottomWidth:1,borderColor:border.default},
  canvas:{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:background.canvasAlt},
  frame:{borderWidth:5,borderColor:brand.navy,borderRadius:18,overflow:'hidden',backgroundColor:surface.base},
  demo:{justifyContent:'center', flexWrap:'wrap',paddingHorizontal:6,paddingVertical:8},
  sample:{backgroundColor:surface.brandSoft,overflow:'hidden'},
  rich:{gap:8},
  swatch:{width:25,height:25,alignItems:'center',justifyContent:'center',borderRadius:13,borderWidth:1,borderColor:border.subtle},
  pigment:{width:19,height:19,borderRadius:10,borderWidth:1,borderColor:brand.navy+'19'},
  fxBox:{borderWidth:1,borderColor:border.default,borderRadius:14,overflow:'hidden'},
  fxTest:{backgroundColor:surface.subtle,borderColor:border.strong,borderRadius:9},
  fxHeader:{paddingHorizontal:10,paddingVertical:7},
  fxSummary:{fontFamily:'Inter-Regular',fontSize:12,color:text.secondary,paddingLeft:34,paddingBottom:11},
  fxFields:{paddingHorizontal:10,paddingVertical:12,gap:9,borderTopWidth:1,borderColor:border.subtle},
  fxChoice:{flex:1,minHeight:63,alignItems:'center',justifyContent:'center',borderRadius:11,borderWidth:1,borderColor:border.default,gap:5,padding:3,paddingBottom:7},
  fxArt:{width:'100%',aspectRatio:2.25,borderRadius:7,overflow:'hidden'},
  fxCheck:{position:'absolute',right:5,top:5,width:16,height:16,borderRadius:8,borderWidth:1.5,borderColor:surface.base,backgroundColor:brand.primaryAction,alignItems:'center',justifyContent:'center'},
  fxName:{fontFamily:'Inter-SemiBold',fontSize:11,color:text.secondary,textAlign:'center'},
  fxValue:{minWidth:54,paddingVertical:5,borderRadius:7,backgroundColor:surface.brandSoft,color:brand.primaryText,textAlign:'center',fontFamily:'Inter-SemiBold',fontSize:12},
  slider:{height:38,flex:1,justifyContent:'center',paddingHorizontal:9},
  track:{backgroundColor:border.default,borderRadius:5,height:6,justifyContent:'center'},
  fill:{backgroundColor:brand.primaryAction,height:6,borderRadius:5},
  handle:{position:'absolute',width:18,height:18,marginLeft:-9,borderRadius:9,borderWidth:4,borderColor:brand.primaryAction,backgroundColor:surface.base},
  simNav:{justifyContent:'center',gap:18,paddingVertical:12},
});
