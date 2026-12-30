import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Switch, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LayoutGrid, ArrowRightLeft, AlignLeft, Ban, Check, ChevronLeft, ChevronRight, Factory, FolderTree, Globe,
  Play, MousePointer2, Layers, PanelTop, PanelsTopLeft,
  ImageIcon, LockKeyhole, Pencil, Plus, RefreshCw, Search, Tags, Trash2, Truck, X, type LucideIcon } from 'lucide-react-native';
import { SvgUri, SvgXml } from 'react-native-svg';
import { shopApi, type CategoryIcon, type CategoryIconPage, type ShopCategory } from '@/services/shopApi';
import { definitions, catalogSorts, catalogFilterGroups, indexCatalog, filterCatalog, deletionNote,
  type CatalogView, type CatalogSort, type CatalogFilters, type Entry,
  categoryIconChanges, categoryIconDraft, iconColors, iconGroups, iconLabel, iconName, iconSearchQuery, iconMotions, homeImageChoice, homeImageOptions, menuImageChoice, menuImagePreference, menuImageOptions, menuImageHelp,
  iconMotionTriggers, iconMotionTargets, iconMotionHelp, iconMotionPlacement, iconMotionSaveError,
  type CategoryIconDraft, type HomeImageSource, type MenuImageSource } from '../shared/catalog';
import { ProductInput, ProductLabel } from './ShopProductControls';
import ShopPagination from './ShopPagination';
import ShopCatalogListControls from './ShopCatalogListControls';
import ShopRegistryExportButton from './ShopRegistryExportButton';

const icons = { categories: FolderTree, brands: Tags, manufacturers: Factory };
const blue = '#0865d7';
const red = '#c92e49';
type Action = {mode:'add'; item?:undefined} | {mode:'edit'|'delete'; item:Entry};
type PhotoSlot = 'thumbnail' | 'menu_image' | 'logo';
type CatalogPhoto = {uri:string; upload?:string};

// Read the original bytes so transparent areas and the aspect ratio survive the upload.
async function pickCatalogFile(isIcon=false):Promise<CatalogPhoto | undefined> {
  const result = await DocumentPicker.getDocumentAsync({
    type:isIcon?['image/png','image/webp']:['image/jpeg','image/png','image/webp'], multiple:false, copyToCacheDirectory:true, base64:true,
  });
  if(result.canceled) return;
  const asset = result.assets[0];
  const limit = isIcon ? 512 * 1024 : 2 * 1024 * 1024;
  const limitMessage = isIcon ? 'Iconița poate avea maximum 512 KB.' : 'Logo-ul poate avea maximum 2 MB.';
  try {
    if((asset.size || 0) > limit) throw new Error(limitMessage);
    const mime = asset.mimeType || (/\.png$/i.test(asset.name) ? 'image/png' : /\.webp$/i.test(asset.name) ? 'image/webp' : 'image/jpeg');
    const data = Platform.OS === 'web' ? asset.base64 : 'data:' + mime + ';base64,' + await new File(asset.uri).base64();
    if(isIcon && !/^data:image\/(png|webp);base64,/.test(data||'')) throw new Error('Alege o iconiță PNG sau WebP.');
    if(!data || !/^data:image\/(png|jpeg|webp);base64,/.test(data)) throw new Error('Alege un logo PNG, JPG sau WebP.');
    if(data.length - data.indexOf(',') - 1 > Math.ceil(limit/3)*4) throw new Error(limitMessage);
    const [width,height] = await new Promise<[number,number]>((resolve,reject)=>{
      Image.getSize(data,(w,h)=>resolve([w,h]),()=>reject(new Error('Imaginea nu poate fi citită. Încearcă alt fișier.')));
    });
    if(isIcon && Math.max(width,height)>1024) throw new Error('Iconița poate avea cel mult 1024 × 1024 px.');
    if(width > 4096 || height > 4096 || width * height > 8000000)
      throw new Error('Imaginea este prea mare. Recomandăm 600 × 240 px.');
    return {uri:data,upload:data};
  } finally {
    if(Platform.OS === 'web' && asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri);
  }
}
type Props = { view:CatalogView; token:string; onView:(view:CatalogView)=>void; };

function Tool({ icon: Icon, label, onPress, danger, disabled }: {
  icon:LucideIcon; label:string; onPress?:()=>void; danger?:boolean; disabled?:boolean;
}) {
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
    accessibilityState={{disabled}} onPress={onPress} style={[s.tool, danger && s.dangerTool, disabled && s.disabled]}>
    <Icon color={danger ? red : blue} size={17} />
  </TouchableOpacity>;
}

function Sheet({ title, icon: Icon, onClose, busy, danger, children, footer, compact, subtitle }: {
  title:string; icon:LucideIcon; onClose:()=>void; busy?:boolean; danger?:boolean;
  children:React.ReactNode; footer?:React.ReactNode; compact?:boolean; subtitle?:string;
}) {
  const insets = useSafeAreaInsets();
  return <Modal transparent visible animationType="fade" onRequestClose={()=>{if(!busy) onClose();}}>
    <KeyboardAvoidingView style={[s.backdrop,{paddingTop:insets.top+12}]} behavior={Platform.OS==='ios'?'padding':'height'}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} disabled={busy} accessibilityLabel="Închide dialogul" />
      <View style={[s.sheet,{paddingBottom:Math.max(14,insets.bottom)}, danger && s.confirm]} accessibilityViewIsModal>
        <View style={[s.sheetHead,compact&&s.compactHead]}>
          <View style={[s.tile,compact&&s.compactTile,danger && s.dangerTool]}><Icon size={21} color={danger?red:blue}/></View>
          {subtitle ? <View style={s.flex}>
            <Text style={s.kicker} numberOfLines={1}>{subtitle.toLocaleUpperCase('ro-RO')}</Text>
            <Text style={s.guideHeading}>{title}</Text>
          </View> : <Text style={s.sheetTitle}>{title}</Text>}
          <Tool icon={X} label="Închide" disabled={busy} onPress={onClose}/>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.body,compact&&s.compactBody]}>{children}</ScrollView>
        {footer && <View style={s.footer}>{footer}</View>}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

function Choice({title,selected,onPress}:{title:string;selected:boolean;onPress:()=>void}) {
  return <TouchableOpacity accessibilityRole="radio" accessibilityState={{checked:selected}} onPress={onPress}
    style={[s.choice,selected&&s.highlight]}>
    <Text style={[s.flex,s.name,selected&&s.blue]}>{title}</Text>
    {selected&&<Check size={18} color={blue}/>}
  </TouchableOpacity>;
}

export function IconPicture({value,size=26,onError}:{value:CategoryIconDraft;size?:number;onError?:()=>void}) {
  const color=iconColors.find(choice=>choice.id===value.color)?.hex ?? '#000000';
  if(value.svg) return <SvgXml xml={value.svg} color={color} width={size} height={size}/>;
  if(!value.uri) return <FolderTree size={size} color={blue}/>;
  if(value.key && Platform.OS!=='web') return <SvgUri uri={value.uri} color={color} width={size} height={size} onError={onError}/>;
  return <Image source={{uri:value.uri}} onError={onError} tintColor={value.key && !value.key.startsWith('shipping:') ? color : undefined} resizeMode="contain" style={{width:size,height:size}}/>;
}

function MotionPreview({value}:{value:CategoryIconDraft}) {
  const phase=useRef(new Animated.Value(0)).current;
  const [reduce,setReduce]=useState(true);
  useEffect(()=>{
    let live=true;
    AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(live)setReduce(v);});
    const listener=AccessibilityInfo.addEventListener('reduceMotionChanged',setReduce);
    return ()=>{live=false;listener.remove();};
  },[]);
  useEffect(()=>{
    phase.setValue(0);
    if(reduce || value.motion==='none') return;
    const run=Animated.loop(Animated.timing(phase,{toValue:1,duration:1400,useNativeDriver:Platform.OS!=='web',isInteraction:false}));
    run.start();
    return ()=>run.stop();
  },[value.motion,phase,reduce]);
  const inputRange=[0,0.5,1];
  return <Animated.View style={{transform:[
    {translateY:value.motion==='float'?phase.interpolate({inputRange,outputRange:[0,-3,0]}):0},
    {scale:value.motion==='pulse'?phase.interpolate({inputRange,outputRange:[1,1.13,1]}):1},
    {rotate:value.motion==='swing'?phase.interpolate({inputRange:[0,0.25,0.75,1],outputRange:['0deg','-12deg','12deg','0deg']}):'0deg'},
  ]}}><IconPicture value={value}/></Animated.View>;
}

const motionSymbols = {auto:Play, hover:MousePointer2, both:Layers, navbar:PanelTop, mega:PanelsTopLeft};
function MotionSetting<T extends keyof typeof motionSymbols>({title, choices, selected, help, onSelect}:{
  title:string; choices:[T,string][]; selected:T; help:string; onSelect:(value:T)=>void;
}) {
  return <View style={s.motionSetting}>
    <Text style={s.motionTitle}>{title}</Text>
    <View style={s.tones} accessibilityRole="radiogroup" accessibilityLabel={title}>
      {choices.map(([id,name])=>{
        const active=selected===id;
        const Glyph:LucideIcon=motionSymbols[id];
        return <TouchableOpacity key={id} accessibilityRole="radio" accessibilityLabel={name}
          aria-checked={active} onPress={()=>onSelect(id)} style={[s.motionChoice,active&&s.selectedTab]}>
          <Glyph size={16} color={active?blue:muted}/>
          <Text style={[s.tabText,s.menuOptionText,active&&s.blue]}>{name}</Text>
        </TouchableOpacity>;
      })}
    </View>
    <Text style={s.motionHelp} accessibilityLiveRegion="polite">{help}</Text>
  </View>;
}

export function IconLibrary({token,value,onChoose,onClose,guideTitle,hasDefaultIcon,shipping}:{
  token:string; value:CategoryIconDraft; onChoose:(next:CategoryIconDraft)=>void; onClose:()=>void; guideTitle?:string;
  hasDefaultIcon?:boolean; shipping?:boolean;
}) {
  const tint = guideTitle ? '#006ae6' : 'black';
  const [q,setQ]=useState('');
  const [searchFocused,setSearchFocused]=useState(false);
  const [group,setGroup]=useState(shipping ? 'shipping' : '');
  const groups = shipping ? [['shipping','Livrare și curieri'], ...iconGroups] : iconGroups;
  const carriers = group === 'shipping';
  const [page,setPage]=useState(1);
  const [data,setData]=useState<CategoryIconPage>();
  const [picked,setPicked]=useState<CategoryIcon>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let live=true;
    setError('');setData(undefined);setPicked(undefined);
    const timer=setTimeout(()=>{
      const query=carriers ? q.trim() : iconSearchQuery(q, !!guideTitle);
      shopApi.listCategoryIcons(token,query,group,page).then(result=>{
        if(!live) return;
        setData(result);
        setPicked(result.items.find(x=>x.key===value.key) || (shipping ? undefined : result.items[0]));
      }).catch(()=>{if(live)setError('Biblioteca nu a putut fi încărcată.');});
    },q ? 200 : 0);
    return ()=>{live=false;clearTimeout(timer);};
  },[token,q,group,page,value.key,attempt,guideTitle,carriers,shipping]);
  const upload=async()=>{
    setBusy(true);setError('');
    try {
      const file=await pickCatalogFile(true);
      if(file) onChoose({key:'',uri:file.uri,motion:value.motion,trigger:value.trigger,target:value.target,color:value.color});
    } catch(e) {setError(e instanceof Error?e.message:'Nu am putut citi iconița.');}
    finally{setBusy(false);}
  };
  const reset = <TouchableOpacity disabled={busy} accessibilityRole="button" accessibilityLabel={shipping?'Iconița implicită':'Fără iconiță'} style={[s.line,s.compactUpload]}
    onPress={()=>onChoose({...categoryIconDraft(),cleared:true})}>
    {shipping ? <Truck size={20} color={blue}/> : <Ban size={18} color={muted}/>}
    <Text style={[s.name,s.flex]}>{shipping?'Camioneta implicită':'Fără iconiță'}</Text>
    {value.key || value.uri || (shipping ? picked : (guideTitle || hasDefaultIcon) && !value.cleared)
      ? <ChevronRight size={17} color={muted}/> : <Check size={17} color={blue}/>}
  </TouchableOpacity>;
  return <Sheet compact title="Alege o iconiță" subtitle={guideTitle} icon={LayoutGrid} onClose={onClose} busy={busy} footer={<>
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {picked && <View style={s.line}>
      <View style={s.tile}><SvgXml xml={picked.svg} color={tint} width={30} height={30}/></View>
      <View style={s.flex}><Text style={s.name} numberOfLines={1}>{iconName(picked)}</Text>
        <Text style={s.meta} numberOfLines={1}>{carriers ? 'Livrare și curieri' : guideTitle ? 'Colecția ' + picked.key.split(':')[0] : picked.key.replace(':',' / ').replace(/-/g,' ')}</Text></View>
      <TouchableOpacity accessibilityRole="button" disabled={busy} style={s.primary} onPress={()=>onChoose({key:picked.key,label:iconName(picked),uri:'',motion:value.motion,trigger:value.trigger,target:value.target,svg:picked.svg,color:value.color})}>
        <Check size={17} color="white"/><Text style={s.white}>Alege</Text>
      </TouchableOpacity>
    </View>}
  </>}>
    <View style={[s.searchBox,searchFocused&&s.searchFocused]}>
      <Search size={17} color={blue}/>
      <ProductInput accessibilityLabel="Caută iconițe" style={[s.search,s.iconSearch]} value={q} maxLength={100}
        onFocus={()=>setSearchFocused(true)} onBlur={()=>setSearchFocused(false)} onChangeText={text=>{setQ(text);setPage(1);}}
        placeholder={carriers ? 'Caută curier, locker, colet…' : guideTitle ? 'Caută colet, camion, card…' : 'Ceasuri, camere foto, baterii…'} autoCorrect={false} autoCapitalize="none"/>
      {!!q && <TouchableOpacity accessibilityLabel="Golește căutarea" onPress={()=>{setQ('');setPage(1);}}><X size={17} color={blue}/></TouchableOpacity>}
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.line}>
      {groups.map(([key,label])=><TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{selected:group===key}}
        style={[s.control,group===key&&s.activeGroup]} onPress={()=>{setGroup(key);setPage(1);}}>
        <Text style={[s.link,group===key&&s.white]}>{label}</Text></TouchableOpacity>)}
    </ScrollView>
    {shipping && reset}
    <View style={s.line}>
      {data ? <Text style={s.count}>{data.total.toLocaleString('ro-RO')} {data.total===1?'iconiță':'iconițe'}</Text> : <View style={s.flex}/>}
      <Tool label="Pagina anterioară" icon={ChevronLeft} disabled={!data||page<=1} onPress={()=>setPage(page-1)}/>
      <Text style={s.link}>{data?.pages?page+' / '+data.pages:'—'}</Text>
      <Tool label="Pagina următoare" icon={ChevronRight} disabled={!data||page>=data.pages} onPress={()=>setPage(page+1)}/>
    </View>
    <View style={[s.iconGrid,carriers&&s.carrierGrid]}>
      {!data ? error?<TouchableOpacity style={s.control} onPress={()=>setAttempt(a=>a+1)}><Text style={s.link}>Încearcă din nou</Text></TouchableOpacity>
        : <ActivityIndicator color={blue}/> : !data.total?<Text style={s.note}>Încearcă alt cuvânt sau alege „Toate”.</Text>
        : data.items.map(entry=><TouchableOpacity accessibilityRole="radio" accessibilityLabel={iconLabel(entry)}
          key={entry.key} aria-checked={picked?.key===entry.key} style={[s.iconButton,carriers&&s.carrierButton,picked?.key===entry.key&&s.picked]}
          onPress={()=>setPicked(entry)}>
          <SvgXml xml={entry.svg} color={tint} width={carriers?44:25} height={carriers?36:25}/>
          {carriers && <Text style={s.carrierName} numberOfLines={2}>{entry.label}</Text>}
          {!!guideTitle && picked?.key===entry.key && <View style={s.iconCheck}><Check size={10} strokeWidth={3} color="white"/></View>}
        </TouchableOpacity>)}
    </View>
    {!shipping && reset}
    <TouchableOpacity disabled={busy} accessibilityRole="button" accessibilityLabel="Încarcă iconiță" style={[s.line,s.compactUpload]} onPress={upload}>
      <ImageIcon size={20} color={blue}/>
      <View style={s.flex}><Text style={s.link}>Încarcă iconița ta</Text><Text style={s.uploadInfo}>PNG / WebP transparent · max. 512 KB{'\n'}Culori originale · ideal 256 × 256 px</Text></View>
      {busy?<ActivityIndicator color={blue}/>:<ChevronRight size={17} color={blue}/>}
    </TouchableOpacity>
  </Sheet>;
}

export default function ShopCatalogManager({view,token,onView}:Props) {
  const meta = definitions[view], Icon = icons[view];
  const insets = useSafeAreaInsets();
  const {width} = useWindowDimensions();
  const wide = width >= 720;
  const searchHint = width < 370 ? (view === 'categories' ? 'Nume sau părinte' : 'Nume sau site web') : meta.search;
  const scroll = useRef<React.ElementRef<typeof ScrollView>>(null);
  const [items,setItems] = useState<Entry[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [query,setQuery] = useState('');
  const [filters,setFilters] = useState<CatalogFilters>({});
  const [expanded,setExpanded] = useState(false);
  const [order,setOrder] = useState<CatalogSort>('default');
  const [page,setPage] = useState(1);
  const [size,setSize] = useState(10);
  const [action,setAction] = useState<Action|null>(null);
  const request = useRef(0);
  const refresh = useCallback(async () => {
    const current = ++request.current;
    setLoading(true); setError('');
    try {
      const result = await (view==='categories' ? shopApi.listCategories(token)
        : view==='brands' ? shopApi.listBrands(token) : shopApi.listManufacturers(token));
      if(current===request.current) setItems(result);
    } catch (e) {
      if(current===request.current) setError(e instanceof Error ? e.message : 'Lista nu s-a putut încărca.');
    } finally { if(current===request.current) setLoading(false); }
  },[token,view]);
  useEffect(() => { void refresh(); }, [refresh]);
  const rows = useMemo(()=>indexCatalog(items),[items]);
  const sorts = useMemo(()=>catalogSorts(view),[view]);
  const groups = useMemo(()=>catalogFilterGroups(view,rows,filters.domain),[rows,view,filters.domain]);
  const results = useMemo(()=>filterCatalog(rows,query,filters,order),[rows,query,filters,order]);
  const currentPage = Math.max(1,Math.min(page,Math.ceil(results.length/size)));
  const start = (currentPage-1)*size;
  const go = (n:number) => {setPage(n);scroll.current?.scrollTo({y:0,animated:false});};
  const search = (value:string) => {setQuery(value);setPage(1);};
  const reset = () => {search('');setFilters({});};
  return <View style={s.page}>
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content,{paddingBottom:112+insets.bottom}]}>
      <View style={s.tabs}>
        {(Object.keys(icons) as CatalogView[]).map(key=><TouchableOpacity accessibilityRole="tab"
          accessibilityState={{selected:view===key}} key={key} style={[s.tab,view===key && s.selectedTab]} onPress={()=>onView(key)}>
          <Text style={[s.tabText,view===key&&s.blue]}>{definitions[key].title}</Text>
        </TouchableOpacity>)}
      </View>
      <View style={s.hero}>
        <View style={s.line}>
          <View style={s.tile}><Icon size={23} color={blue}/></View>
          <View style={s.flex}><Text style={s.kicker}>CATALOG PRODUSE</Text><Text style={s.title}>{meta.title}</Text></View>
          <Tool icon={RefreshCw} label="Reîncarcă" onPress={refresh} disabled={loading}/>
        </View>
        <Text style={s.note}>{meta.hint}</Text>
        <View style={s.line}>
          <TouchableOpacity accessibilityRole="button" onPress={()=>setAction({mode:'add'})} disabled={loading||!!error}
            style={[s.primary,s.flex,(loading||!!error)&&s.disabled]}>
            <Plus color="#fff" size={18}/><Text style={s.white}>Adaugă {meta.noun}</Text>
          </TouchableOpacity>
          <ShopRegistryExportButton kind={view} total={items.length}/>
        </View>
      </View>
      <View style={s.panel}>
        <View style={s.filter}>
          <View style={s.searchBox}>
            <Search size={18} color={blue}/>
            <ProductInput accessibilityLabel={`Caută în ${meta.title}`} placeholder={searchHint} value={query} onChangeText={search}
              returnKeyType="search" autoCapitalize="none" autoCorrect={false} style={s.search}/>
            {!!query && <TouchableOpacity accessibilityLabel="Șterge căutarea" hitSlop={9} onPress={()=>search('')}><X size={17} color={blue}/></TouchableOpacity>}
          </View>
          <ShopCatalogListControls groups={groups} sorts={sorts} sort={order} filters={filters} searching={!!query.trim()}
            expanded={expanded} onExpand={setExpanded}
            onSort={value=>{setOrder(value);setPage(1);}}
            onFilters={values=>{setFilters(values);setPage(1);}}/>
          {!loading && !error && <Text accessibilityLiveRegion="polite" style={s.resultCount}>
            {results.length}{results.length!==items.length?` din ${items.length}`:results.length===1?' rezultat':' rezultate'}
          </Text>}
        </View>
        {loading ? <ActivityIndicator style={s.empty} color={blue}/> : error ? <View style={s.empty}>
          <Text style={s.note}>{error}</Text><TouchableOpacity onPress={refresh}><Text style={s.link}>Încearcă din nou</Text></TouchableOpacity>
        </View> : !results.length ? <View style={s.empty}>
          <Icon color={blue} size={32}/><Text style={s.name}>{items.length?'Niciun rezultat':'Lista este goală'}</Text>
          {items.length ? <TouchableOpacity onPress={reset}><Text style={s.link}>Resetează căutarea și filtrele</Text></TouchableOpacity>
            : <Text style={s.note}>Apasă „Adaugă {meta.noun}” pentru a începe.</Text>}
        </View> : results.slice(start,start+size).map(({item,path})=>{
          const category = 'parent_id' in item ? item : null;
          const photo = 'logo_url' in item ? item.logo_url : category?.thumbnail_url;
          const protectedItem = category && category.is_protected;
          const edit = ()=>setAction({mode:'edit',item});
          return <View key={item.id} style={[s.row,wide&&s.wide]}>
            <TouchableOpacity accessibilityRole="button" style={[s.line,wide&&s.flex]} onPress={edit}>
              <View style={[s.tile,view==='manufacturers'&&s.logoTile]}>{category?.icon_url ? <IconPicture value={categoryIconDraft(category)}/> : photo ? <Image source={{uri:photo}} resizeMode="contain" style={s.thumbnail}/>
                : <Icon size={20} color={blue}/>}</View>
              <View style={s.flex}>
                <Text style={s.name}>{item.name}</Text>
                <Text style={s.meta} numberOfLines={2}>{'website_url' in item ? item.website_url||'/'+item.slug : path||'Categorie principală'}</Text>
                {!!category?.description && <Text style={s.meta} numberOfLines={1}>{category.description}</Text>}
              </View>
            </TouchableOpacity>
            <View style={s.line}>
              <View style={[s.badge,item.is_active&&s.active]}>
                <Text style={[s.badgeText,item.is_active&&s.green]}>{item.is_active?'Activ':'Inactiv'}</Text>
              </View>
              {!wide && <View style={s.flex}/>}
              <Tool icon={Pencil} label={`Editează ${item.name}`} onPress={edit}/>
              {protectedItem ? <Tool icon={LockKeyhole} label="Categorie protejată" disabled/> :
                <Tool icon={Trash2} danger label={`Șterge ${item.name}`} onPress={()=>setAction({mode:'delete',item})}/>}
            </View>
          </View>;
        })}
      </View>
      {!loading&&!error&&results.length>0&&<ShopPagination numbered page={currentPage} pageSize={size} total={results.length}
        onPageChange={go} onPageSizeChange={n=>{setSize(n);go(1);}}/>}
    </ScrollView>
    {action && <Editor action={action} view={view} token={token} categories={view==='categories'?items as ShopCategory[]:[]}
      onClose={()=>setAction(null)} onDone={()=>{
        if(action.mode==='add'){reset();setOrder('recent');go(1);}
        setAction(null);void refresh();
      }}/>}
  </View>;
}

function Editor({view,token,action,categories,onClose,onDone}:Omit<Props,'onView'> & {
  action:Action; categories:ShopCategory[]; onClose:()=>void; onDone:()=>void;
}) {
  const {item,mode}=action;
  const category = item && 'parent_id' in item ? item : undefined;
  const deleting=mode==='delete', meta=definitions[view], Icon=icons[view];
  const [name,setName]=useState(item?.name||'');
  const [active,setActive]=useState(item?.is_active??true);
  const [site,setSite]=useState(item && 'website_url' in item ? item.website_url||'' : '');
  const [description,setDescription]=useState(category?.description||'');
  const [parent,setParent]=useState(category?.parent_id||'');
  const [choosing,setChoosing]=useState(false);
  const [browsing,setBrowsing]=useState(false);
  const [symbol,setSymbol]=useState(()=>categoryIconDraft(category));
  const [homeSource,setHomeSource]=useState<HomeImageSource>(category?.home_image_source || 'icon');
  const [menuPreference,setMenuSource]=useState<MenuImageSource|null>(category?.menu_icon_source ?? null);
  const menuSource=menuImagePreference(menuPreference,symbol);
  const [query,setQuery]=useState('');
  const currentLogo = item && 'logo_url' in item ? item.logo_url : null;
  const slots:PhotoSlot[] = view==='categories' ? ['thumbnail','menu_image'] : view==='manufacturers' ? ['logo'] : [];
  const [photos,setPhotos]=useState<Record<PhotoSlot,CatalogPhoto>>({
    logo:{uri:currentLogo||''},
    thumbnail:{uri:category?.thumbnail_url || ''},
    menu_image:{uri:category?.menu_image_url || ''},
  });
  const hasIcon=!!(symbol.key || symbol.uri);
  const cardImage=homeImageChoice(homeSource,!!photos.thumbnail.uri,hasIcon);
  const menuMark=menuImageChoice(menuSource,!!photos.thumbnail.uri,hasIcon);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const parents=useMemo(()=>{
    const byId = new Map(categories.map(c=>[c.id,c]));
    return indexCatalog(categories).filter(({item:c})=>{
      const seen = new Set<string>();
      let entry:ShopCategory|undefined=c;
      while(entry && !seen.has(entry.id)){
        if(entry.id===item?.id) return false;
        seen.add(entry.id);
        entry=byId.get(entry.parent_id||'');
      }
      return true;
    });
  },[categories,item]);
  const pick=async(slot:PhotoSlot)=>{
    setError('');setBusy(true);
    try {
      if(slot==='logo'){
        const logo = await pickCatalogFile();
        if(logo) setPhotos(current=>({...current,logo}));
        return;
      }
      if(!(await ImagePicker.requestMediaLibraryPermissionsAsync()).granted) throw new Error('Permite accesul la fotografii pentru a alege imaginea.');
      const result=await ImagePicker.launchImageLibraryAsync({
        mediaTypes:['images'], allowsEditing:slot==='thumbnail', aspect:[1,1], quality:0.82, base64:true,
      });
      const photo=result.assets?.[0];
      if(!photo?.base64) return;
      if(photo.base64.length>Math.ceil(5242880/3)*4) throw new Error('Alege o imagine de maximum 5 MB.');
      const selected={uri:photo.uri,upload:'data:'+(photo.mimeType||'image/jpeg')+';base64,'+photo.base64};
      setPhotos(current=>({...current,[slot]:selected}));
    }catch(e){setError(e instanceof Error?e.message:'Imaginea nu a putut fi citită.');}
    finally{setBusy(false);}
  };
  const submit=async()=>{
    if(busy|| (deleting && category?.is_protected)) return;
    if(!deleting&&!name.trim()) return setError('Completează denumirea.');
    if(!deleting&&site.trim()&&!/^https?:\/\/[^\s/]+(?:[/?#]\S*)?$/i.test(site.trim())) return setError('Introdu adresa completă, de exemplu https://exemplu.ro.');
    setBusy(true);setError('');
    try {
      if(deleting&&item){
        if(view==='categories') await shopApi.deleteCategory(token,item.id);
        else if(view==='brands') await shopApi.deleteBrand(token,item.id);
        else await shopApi.deleteManufacturer(token,item.id);
      }else if(view==='categories'){
        const data = {name:name.trim(),is_active:active,parent_id:parent||null,description:description.trim(),
          ...categoryIconChanges(category,symbol),
          ...(homeSource !== (category?.home_image_source || 'icon') ? {home_image_source:homeSource} : {}),
          ...(menuSource && menuSource !== category?.menu_icon_source ? {menu_icon_source:menuSource} : {}),
          ...(photos.thumbnail.upload ? {thumbnail_base64:photos.thumbnail.upload}
            : !photos.thumbnail.uri && category?.thumbnail_url ? {thumbnail_remove:true} : {}),
          ...(photos.menu_image.upload ? {menu_image_base64:photos.menu_image.upload}
            : !photos.menu_image.uri && category?.menu_image_url ? {menu_image_remove:true} : {})};
        const motionError = iconMotionSaveError(category ?? categories[0], data);
        if (motionError) throw new Error(motionError);
        if(item) await shopApi.updateCategory(token,item.id,data);
        else await shopApi.createCategory(token,data);
      }else{
        const data = {name:name.trim(),is_active:active,website_url:site.trim(),
          ...(photos.logo.upload ? {logo_base64:photos.logo.upload} : !photos.logo.uri && currentLogo ? {logo_remove:true} : {})};
        if(view==='brands'){
          if(item) await shopApi.updateBrand(token,item.id,data);
          else await shopApi.createBrand(token,data);
        }else if(item) await shopApi.updateManufacturer(token,item.id,data);
        else await shopApi.createManufacturer(token,data);
      }
      onDone();
    }catch(e){setError(e instanceof Error?e.message:'Operațiunea nu a reușit. Încearcă din nou.');setBusy(false);}
  };
  const title=deleting?'Ștergi '+meta.edit+'?':item?'Editează '+meta.edit:'Adaugă '+meta.noun;
  const selectParent=(id:string)=>{setParent(id);setChoosing(false);setQuery('');};
  if(browsing) return <IconLibrary token={token} value={symbol} onChoose={next=>{setSymbol(next);setError('');setBrowsing(false);}} onClose={()=>setBrowsing(false)}/>;
  if(choosing) return <Sheet title="Categorie părinte" icon={FolderTree} onClose={()=>selectParent(parent)}>
    <ProductInput placeholder="Caută o categorie" accessibilityLabel="Caută o categorie" value={query} onChangeText={setQuery}/>
    <View>
      <Choice title="Fără părinte · categorie principală" selected={!parent} onPress={()=>selectParent('')}/>
      {filterCatalog(parents,query).map(({item:c,path})=><Choice key={c.id} title={[path,c.name].filter(Boolean).join(' › ')} selected={parent===c.id} onPress={()=>selectParent(c.id)}/>)}
    </View>
  </Sheet>;
  return <Sheet title={title} icon={deleting?Trash2:Icon} danger={deleting} busy={busy} onClose={onClose} footer={<>
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    <View style={s.line}>
      <TouchableOpacity style={s.cancel} onPress={onClose} disabled={busy}><Text style={s.link}>Renunță</Text></TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" onPress={submit} disabled={busy} style={[s.primary,s.flex,deleting&&s.danger,busy&&s.disabled]}>
        {busy?<ActivityIndicator color="white"/>:deleting?<Trash2 color="white" size={17}/>:<Check color="white" size={18}/>}
        <Text style={s.white}>{deleting?'Șterge':'Salvează'}</Text>
      </TouchableOpacity>
    </View>
  </>}>
    {deleting ? <>
      <Text style={s.name}>{name}</Text>
      <Text style={s.note}>{deletionNote(categories.filter(c=>c.parent_id===item?.id).length)}</Text>
    </> : <View style={s.bodyFields} pointerEvents={busy?'none':'auto'}>
      {category?.is_protected && <Text style={s.note}>Categorie permanentă a magazinului. Poate fi redenumită sau dezactivată, dar nu poate fi ștearsă.</Text>}
      {slots.length>0 && <View style={s.photos}>
        {slots.map(slot=>{
          const {uri}=photos[slot];
          const menu=slot==='menu_image';
          const logo=slot==='logo';
          const title=logo?'Logo producător':menu?'Imagine meniu':'Miniatură';
          const choose=()=>pick(slot);
          return <View style={[s.line,s.soft]} key={slot}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={logo?'Alege logo-ul producătorului':menu?'Alege imaginea pentru Mega Menu':'Alege miniatura'} onPress={choose} style={[s.photo,menu&&s.menuPhoto,logo&&s.logoPhoto]}>
              {uri?<Image source={{uri}} style={s.thumbnail} resizeMode="contain"/>:<ImageIcon color={blue} size={24}/>}
            </TouchableOpacity>
            <View style={s.flex}>
              <Text style={s.name}>{title}</Text>
              <Text style={s.meta}>{logo?'Recomandat 600 × 240 px':menu?'Recomandat 800 × 600 px':'Imagine pătrată · 1:1'}</Text>
              <TouchableOpacity accessibilityRole="button" onPress={choose} style={s.photoAction}>
                <Text style={s.link}>{uri?'Schimbă':logo?'Încarcă logo':'Alege imagine'}</Text>
              </TouchableOpacity>
            </View>
            {!!uri&&<Tool icon={Trash2} label={'Elimină · '+title} danger onPress={()=>{setError('');setPhotos(current=>({...current,[slot]:{uri:''}}));}}/>}
          </View>;
        })}
        <Text style={s.meta}>{view==='manufacturers'
          ? 'PNG, JPG sau WebP · maximum 2 MB. Logo-ul apare pe prima pagină, în filtre și pe pagina produsului.'
          : 'În dreapta meniului apare imaginea mare sau, dacă lipsește, miniatura. JPG, PNG sau WebP · max. 5 MB per imagine.'}</Text>
      </View>}
      {view==='categories' && <View style={[s.soft,s.iconField]}>
        <View style={s.line}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Alege iconița categoriei" style={[s.line,s.flex]} onPress={()=>setBrowsing(true)}>
            <View style={[s.tile,s.symbolTile]}><MotionPreview value={symbol}/></View>
            <View style={s.flex}><Text style={s.name}>Iconiță</Text>
              <Text style={s.meta}>{symbol.label || (symbol.key?'Din bibliotecă':symbol.uri?'Fișier propriu':'Fără iconiță')}</Text></View>
            <View style={s.iconChange}>{hasIcon?<ArrowRightLeft size={14} color={blue}/>:<LayoutGrid size={14} color={blue}/>}<Text style={s.link}>{hasIcon?'Schimbă':'Alege'}</Text></View>
          </TouchableOpacity>
          {hasIcon && <Tool icon={Trash2} label="Elimină iconița" danger onPress={()=>setSymbol({...categoryIconDraft(),cleared:true})}/>}
        </View>
        {hasIcon && <>
          {!!symbol.key && <View style={s.tones} accessibilityRole="radiogroup" accessibilityLabel="Culoarea iconiței">
            {iconColors.map(({id,name,hex})=>
              <TouchableOpacity key={id} accessibilityRole="radio" accessibilityLabel={name}
                aria-checked={symbol.color===id} style={[s.tone,symbol.color===id&&s.selectedTab]}
                onPress={()=>setSymbol({...symbol,color:id})}>
                <View style={[s.swatch,{backgroundColor:hex}]}>{symbol.color===id&&<Check size={12} strokeWidth={3} color="white"/>}</View>
                <Text style={[s.tabText,symbol.color===id&&s.selectedTone]}>{name}</Text>
              </TouchableOpacity>)}
          </View>}
          <Text style={s.motionTitle}>Animație</Text>
          <View style={s.tabs} accessibilityRole="radiogroup" accessibilityLabel="Animație iconiță">
            {iconMotions.map(([effect,label])=>
              <TouchableOpacity key={effect} style={[s.tab,symbol.motion===effect&&s.selectedTab]} accessibilityRole="radio"
                aria-checked={symbol.motion===effect} onPress={()=>setSymbol({...symbol,motion:effect})}>
                <Text style={[s.tabText,symbol.motion===effect&&s.blue]}>{label}</Text>
              </TouchableOpacity>)}
          </View>
          {symbol.motion!=='none' && <View style={s.motionOptions}>
            <MotionSetting title="Când pornește?" choices={iconMotionTriggers} selected={symbol.trigger}
              onSelect={trigger=>setSymbol({...symbol,trigger})} help={iconMotionHelp(symbol.trigger)}/>
            <MotionSetting title="Unde se animă?" choices={iconMotionTargets} selected={symbol.target}
              onSelect={target=>setSymbol({...symbol,target})} help={iconMotionPlacement(symbol.target,!!parent,menuMark)}/>
          </View>}
        </>}
        {(['menu','home'] as const).map(place=>{
          const menu=place==='menu';
          const selected=menu?menuMark:cardImage;
          if (!menu && !selected) return null;
          const help=menu
            ? menuImageHelp(menuMark)
            : parent ? 'Dacă devine categorie principală.' : 'Pe cardul din secțiunea „Categorii”.';
          return <View style={s.cardImage} key={place}>
              <Text style={s.name}>{menu?'Mega Menu':'Pagina principală'}</Text>
              <Text style={s.uploadInfo}>{help}</Text>
              <View style={[s.line,s.cardChoices]} accessibilityRole="radiogroup" accessibilityLabel={menu?'Lângă denumire în Mega Menu':'Imagine pe cardul categoriei'}>
                {(menu?menuImageOptions:homeImageOptions).map(([source,title])=>{
                  const isIcon=source==='icon', active=selected===source, enabled=source==='none'||(isIcon?hasIcon:!!photos.thumbnail.uri);
                  return <TouchableOpacity key={source} accessibilityRole="radio" accessibilityLabel={title+(menu?' în Mega Menu':' pe card')}
                    aria-checked={active} disabled={!enabled} style={[s.cardOption,menu&&s.menuOption,active&&s.activeCard,!enabled&&s.disabled]}
                    onPress={()=>{if (menu) setMenuSource(source); else if(source!=='none') setHomeSource(source);}}>
                    <View style={s.choicePreview}>
                      {source==='none' ? <Ban size={19} color={active?blue:muted}/>
                        : isIcon ? hasIcon ? <IconPicture value={symbol} size={21}/> : <LayoutGrid size={18} color={muted}/>
                        : photos.thumbnail.uri ? <Image source={{uri:photos.thumbnail.uri}} resizeMode="contain" style={s.cardThumbnail}/>
                        : <ImageIcon size={18} color={muted}/>}
                    </View>
                    <Text style={[s.tabText,menu?s.menuOptionText:s.flex,active&&s.blue]}>{title}</Text>
                    {(!menu||active)&&<View style={[s.radio,menu&&s.menuCheck,active&&s.checkedRadio]}>{active&&<Check size={11} color="white" strokeWidth={3}/>}</View>}
                  </TouchableOpacity>;
                })}
              </View>
          </View>;
        })}
      </View>}
      <View style={s.field}><ProductLabel icon={Icon} required>Denumire</ProductLabel>
        <ProductInput accessibilityLabel="Denumire" value={name} onChangeText={setName} placeholder={'Ex. '+meta.example} maxLength={120}/></View>
      {view==='categories'?<>
        <View style={s.field}><ProductLabel icon={FolderTree}>Categorie părinte</ProductLabel>
          <TouchableOpacity accessibilityLabel="Categorie părinte" style={s.select} onPress={()=>setChoosing(true)}>
            <Text style={[s.flex,s.note]}>{categories.find(c=>c.id===parent)?.name||'Fără părinte · categorie principală'}</Text><ChevronRight size={17} color={blue}/>
          </TouchableOpacity></View>
        <View style={s.field}><ProductLabel icon={AlignLeft}>Descriere (opțional)</ProductLabel>
          <ProductInput accessibilityLabel="Descriere" style={s.textarea} multiline textAlignVertical="top" value={description} onChangeText={setDescription}
            placeholder="Ce produse se găsesc aici?"/></View>
      </>:<View style={s.field}><ProductLabel icon={Globe}>Site web (opțional)</ProductLabel>
        <ProductInput accessibilityLabel="Site web" value={site} onChangeText={setSite} keyboardType="url" autoCapitalize="none" autoCorrect={false} maxLength={255} placeholder="https://exemplu.ro"/></View>}
      <View style={[s.line,s.soft]}><View style={s.flex}><Text style={s.name}>Activ în catalog</Text><Text style={s.meta}>Poți modifica oricând această stare.</Text></View>
        <Switch accessibilityLabel="Activ în catalog" value={active} onValueChange={setActive} trackColor={{false:'#bacada',true:blue}} thumbColor="#fff"/></View>
    </View>}
  </Sheet>;
}

const edge='#d7e5f2', ink='#142e4b', soft='#edf5ff', muted='#526b86';
const box={backgroundColor:'#fff',borderColor:edge,borderWidth:1,borderRadius:18};
const line={flexDirection:'row',alignItems:'center',gap:9} as const;
const center={alignItems:'center',justifyContent:'center'} as const;
const label={fontFamily:'Inter-SemiBold',color:ink,fontSize:14,lineHeight:20};
const s=StyleSheet.create({
  page:{flex:1,backgroundColor:'#f5f9fd'},flex:{flex:1,minWidth:0},line,
  content:{padding:12,width:'100%',maxWidth:960,alignSelf:'center',gap:12},
  tabs:{...line,backgroundColor:'#e6eff9',padding:4,borderRadius:15,gap:0},
  tab:{...center,flexGrow:1,flexShrink:1,minHeight:39,borderRadius:12,paddingHorizontal:3},
  selectedTab:{backgroundColor:'#fff'},tabText:{...label,fontSize:12,color:muted,textAlign:'center'},
  blue:{color:blue},green:{color:'#06754a'},
  hero:{...box,padding:14,gap:11},
  kicker:{...label,fontSize:10,lineHeight:15,letterSpacing:1.1,color:blue},
  title:{fontFamily:'Inter-Bold',fontSize:21,letterSpacing:-.6,color:ink},
  note:{color:muted,fontFamily:'Inter-Regular',fontSize:13,lineHeight:19},
  primary:{...line,...center,backgroundColor:blue,borderRadius:14,minHeight:46,paddingHorizontal:8,gap:6},
  white:{...label,color:'white',fontSize:13,flexShrink:1,textAlign:'center'},
  tool:{...center,width:39,height:39,backgroundColor:soft,borderRadius:12,borderWidth:1,borderColor:'#d6e8fe'},
  dangerTool:{backgroundColor:'#fff3f5',borderColor:'#f9dbe1'},disabled:{opacity:.5},
  panel:{...box,overflow:'hidden'},
  filter:{padding:12,gap:8},
  resultCount:{...label,fontSize:12,color:muted,paddingLeft:3},
  searchBox:{...line,...box,paddingHorizontal:11,borderRadius:13,backgroundColor:'#f7fafe',gap:7},
  searchFocused:{borderColor:blue,backgroundColor:'#fcfdff'},
  iconSearch:{outlineColor:'transparent',outlineWidth:0,paddingHorizontal:3},
  search:{flex:1,paddingHorizontal:0,minHeight:43,backgroundColor:'transparent',borderWidth:0,fontSize:13},
  count:{...label,flex:1,fontSize:12,color:muted},
  control:{...line,gap:4,paddingHorizontal:8,minHeight:36,borderRadius:10,backgroundColor:soft},
  link:{...label,color:blue,fontSize:12},
  row:{padding:13,gap:10,borderTopWidth:1,borderColor:'#e6eef7'},
  wide:{...line,paddingHorizontal:18},tile:{...center,width:44,height:44,borderRadius:13,backgroundColor:soft,overflow:'hidden'},
  logoTile:{...box,width:66,height:42,padding:4}, logoPhoto:{width:96,height:62,backgroundColor:'white',padding:5},
  thumbnail:{width:'100%',height:'100%',backgroundColor:'white'},name:label,
  meta:{fontFamily:'Inter-Regular',fontSize:12,lineHeight:17,marginTop:2,color:muted},
  badge:{paddingVertical:4,paddingHorizontal:11,backgroundColor:'#eff3f8',borderRadius:18},active:{backgroundColor:'#e8f8ef'},
  badgeText:{...label,color:muted,fontSize:12,lineHeight:17},
  empty:{...center,paddingVertical:32,paddingHorizontal:14,gap:9},
  backdrop:{flex:1,backgroundColor:'#09213d66',alignItems:'center',justifyContent:'flex-end'},
  sheet:{backgroundColor:'white',borderTopLeftRadius:24,borderTopRightRadius:24,width:'100%',maxWidth:550,maxHeight:'97%',overflow:'hidden'},
  confirm:{width:'92%',maxWidth:420,borderRadius:21,marginVertical:'auto'},
  sheetHead:{...line,padding:16,backgroundColor:'#f5faff',borderBottomWidth:1,borderColor:edge},
  sheetTitle:{flex:1,fontFamily:'Inter-Bold',fontSize:18,letterSpacing:-.4,color:ink},
  footer:{paddingTop:13,paddingHorizontal:16,gap:9,borderTopWidth:1,borderColor:edge},
  body:{padding:16,gap:10},bodyFields:{gap:14},
  cancel:{...center,...box,flex:1,minHeight:46,borderRadius:13},
  choice:{...line,minHeight:48,paddingHorizontal:12,paddingVertical:8,borderRadius:12},highlight:{backgroundColor:soft},
  danger:{backgroundColor:red},error:{...label,fontSize:13,color:red},
  soft:{padding:12,backgroundColor:'#f4f8fd',borderRadius:14},
  photo:{...box,...center,width:68,height:68,borderRadius:12,overflow:'hidden'},
  photos:{gap:8},menuPhoto:{width:80,height:60},photoAction:{alignSelf:'flex-start',paddingVertical:6},
  compactHead:{paddingHorizontal:16,paddingVertical:11,backgroundColor:'white',borderBottomWidth:0},
  compactTile:{width:36,height:36,borderRadius:10},
  guideHeading:{fontFamily:'Inter-Bold',fontSize:18,letterSpacing:-.4,color:ink},
  iconCheck:{...center,position:'absolute',top:-4,right:-4,width:15,height:15,borderRadius:8,backgroundColor:blue},
  compactBody:{paddingTop:2,paddingBottom:11,gap:8},
  compactUpload:{paddingHorizontal:11,paddingVertical:9,borderRadius:12,backgroundColor:'#f6f9fd'},
  uploadInfo:{fontFamily:'Inter-Regular',fontSize:11,lineHeight:16,color:muted},
  iconChange:{...box,...line,...center,paddingHorizontal:9,minHeight:35,gap:5,borderRadius:10},
  iconField:{gap:10,borderWidth:1,borderColor:edge},
  motionOptions:{...box,backgroundColor:'white',gap:13,padding:10,borderRadius:14},
  motionSetting:{gap:6},
  motionTitle:{fontFamily:'Inter-SemiBold',fontSize:13,color:ink},
  motionChoice:{...center,flex:1,minHeight:48,gap:3,paddingVertical:5,borderRadius:11},
  motionHelp:{fontFamily:'Inter-Regular',fontSize:12,lineHeight:17,color:muted},
  tones:{...line,padding:3,borderRadius:14,backgroundColor:'#e6eff9',gap:2},
  tone:{...line,...center,flexGrow:1,flexShrink:1,minHeight:38,borderRadius:11,gap:6,paddingHorizontal:3},
  swatch:{...center,width:17,height:17,borderRadius:9},selectedTone:{color:ink},
  cardImage:{paddingTop:9,borderTopWidth:1,borderTopColor:'#dfe9f3'},
  cardChoices:{marginTop:8,gap:7},
  cardOption:{...box,...line,flex:1,gap:4,paddingHorizontal:7,minHeight:44,borderRadius:11},
  choicePreview:{...center,width:24,height:26},
  menuOption:{flexDirection:'column',paddingHorizontal:2,paddingVertical:6,gap:2},
  menuOptionText:{fontSize:11,lineHeight:16},
  menuCheck:{position:'absolute',top:5,right:5},
  cardThumbnail:{width:24,height:26,borderRadius:5},activeCard:{borderColor:'#6eaffc'},
  radio:{...center,width:15,height:15,borderRadius:8,borderColor:'#c9daeb',borderWidth:1},
  checkedRadio:{backgroundColor:blue,borderColor:blue},
  symbolTile:{backgroundColor:'white'},activeGroup:{backgroundColor:blue,paddingHorizontal:12},
  iconGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:6,minHeight:194,alignContent:'flex-start'},
  carrierGrid:{justifyContent:'flex-start',gap:8,minHeight:90},
  carrierButton:{width:'31%',height:86,paddingHorizontal:3,gap:5,backgroundColor:'#f6faff'},
  carrierName:{fontSize:12,lineHeight:15,fontWeight:'500',textAlign:'center',color:'#173753'},
  iconButton:{...center,width:'15.1%',height:44,borderWidth:1,borderRadius:11,borderColor:"#ebf2fc",backgroundColor:"#f5f9fe"},
  picked:{borderWidth:2,borderColor:blue,backgroundColor:soft},
  field:{gap:6},
  select:{...box,...line,minHeight:46,padding:11,borderRadius:12},textarea:{minHeight:80},
});
