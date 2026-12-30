import React, { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { ChevronDown, ChevronUp, Sparkles } from 'lucide-react-native';
import { parseProduct, overview, prompt, type ImportProduct, type Reference } from '@/shared/product-ai';

type Photo = {preview_uri:string; key:string; base64?:string; alt_text:string};
type Props = {
  refs:{categories:Reference[];brands:Reference[];manufacturers:Reference[]};
  pick:(count:number)=>Promise<Photo[]|undefined>;
  apply:(product:ImportProduct, photos:Photo[])=>void;
};

export default function ShopProductAiImport({refs,pick,apply}:Props) {
  const [open,setOpen] = useState(false);
  const [text,setText] = useState('');
  const [error,setError] = useState('');
  const [copied,setCopied] = useState(false);
  const [draft,setDraft] = useState<ImportProduct>();
  const [photos,setPhotos] = useState<Photo[]>([]);
  const [busy,setBusy] = useState(false);
  const ready = draft && !busy && photos.length === draft.images.length;
  const check = () => {
    setError(''); setPhotos([]); setDraft(undefined);
    try { setDraft(parseProduct(text,refs)); }
    catch (err) { setError(err instanceof Error ? err.message : 'Verifică JSON-ul.'); }
  };
  const select = async () => {
    if (!draft || busy) return;
    setBusy(true); setError('');
    try {
      const files = await pick(draft.images.length);
      if (!files) return;
      if (files.length !== draft.images.length) {
        setError('Selectează toate cele ' + draft.images.length + ' fotografii, în ordine.'); setPhotos([]); return;
      }
      setPhotos(files.map((file,i)=>({...file,...draft.images[i]})));
    } catch { setError('Nu am putut citi pozele. Alege-le din nou.'); }
    finally { setBusy(false); }
  };
  return <View style={s.box}>
    <Pressable style={s.line} accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(!open)}>
      <Sparkles color="#0962d9" size={18}/><Text style={s.title}>Importă din răspunsul AI</Text>
      {open?<ChevronUp color="#0962d9" size={16}/>:<ChevronDown color="#0962d9" size={16}/>}
    </Pressable>
    {open && <>
      <Text style={s.note}>1. Trimite în chat instrucțiunile, datele și fotografiile produsului. Nu ai nevoie de cheie.</Text>
      <Pressable style={s.button} accessibilityRole="button" onPress={async()=>{
        try { await Clipboard.setStringAsync(prompt); setCopied(true); }
        catch { Alert.alert('Copiază instrucțiunile',prompt); }
      }}><Text style={s.buttonText}>{copied?'✓ Instrucțiuni copiate':'Copiază instrucțiunile'}</Text></Pressable>
      <Text style={s.note}>2. Lipește răspunsul și verifică fotografiile în ordinea propusă.</Text>
      <TextInput value={text} multiline autoCapitalize="none" autoCorrect={false} editable={!busy} maxLength={200000} style={s.input}
        placeholder="Lipește răspunsul JSON…" placeholderTextColor="#627998" accessibilityLabel="Răspuns AI" onChangeText={value=>{
          setText(value); setError(''); setPhotos([]); setDraft(undefined);
        }}/>
      <Pressable disabled={busy} style={s.button} accessibilityRole="button" onPress={check}><Text style={s.buttonText}>Verifică răspunsul</Text></Pressable>
      {!!error && <Text accessibilityLiveRegion="polite" style={[s.note,{color:'#ac2c25'}]}>{error}</Text>}
      {draft && <>
        <Text style={s.note}>{overview(draft)}</Text>
        {draft.images.map((image,i)=><View key={image.key} style={s.line}>
          {photos[i] && <Image source={{uri:photos[i].preview_uri}} resizeMode="contain" style={s.image}/>}
          <Text style={[s.note,{flex:1}]}>{i+1}. {image.alt_text}</Text>
        </View>)}
        {!!draft.images.length && <Pressable disabled={busy} style={s.button} accessibilityRole="button" onPress={select}><Text style={s.buttonText}>{busy?'Se citesc pozele…':photos.length?'Alege pozele din nou':'Alege fotografiile în ordine'}</Text></Pressable>}
        <Text style={s.note}>3. Formularul curent va fi înlocuit cu o ciornă. Poți modifica datele, pozele și opțiunile înainte de salvare.</Text>
        <Pressable disabled={!ready} style={[s.button,{backgroundColor:'#075bcc',opacity:ready?1:0.5}]} accessibilityRole="button" onPress={()=>{if(ready) { setOpen(false); setText(''); setPhotos([]); setDraft(undefined); apply(draft,photos); }}}>
          <Text style={[s.buttonText,{color:'white'}]}>Completează formularul</Text>
        </Pressable>
      </>}
    </>}
  </View>;
}

const s=StyleSheet.create({
  box:{backgroundColor:'#f2f8ff',borderColor:'#d1e4ff',borderWidth:1,borderRadius:16,padding:14,gap:12,marginBottom:12},
  line:{flexDirection:'row',alignItems:'center',gap:9,minHeight:26},
  title:{color:'#0959be',flex:1,fontSize:15,fontWeight:'600'},
  note:{fontSize:14,lineHeight:21,color:'#264768'},
  button:{backgroundColor:'white',padding:12,borderRadius:12,borderWidth:1,borderColor:'#c4ddff'},
  buttonText:{textAlign:'center',fontSize:14,color:'#055bc7',fontWeight:'600'},
  input:{backgroundColor:'white',color:'#17365a',textAlignVertical:'top',padding:12,borderRadius:12,minHeight:90,maxHeight:170},
  image:{height:58,width:58,borderRadius:8,backgroundColor:'white'},
});
