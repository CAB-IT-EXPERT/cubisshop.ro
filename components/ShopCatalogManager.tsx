import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Switch, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlignLeft, ArrowUpDown, Check, ChevronDown, ChevronRight, Factory, FolderTree, Globe,
  ImageIcon, LockKeyhole, Pencil, Plus, RefreshCw, Search, Tags, Trash2, X, type LucideIcon } from 'lucide-react-native';
import { shopApi, type ShopCategory } from '@/services/shopApi';
import { definitions, sorting, statuses, indexCatalog, filterCatalog, deletionNote, type CatalogView, type Entry } from '../shared/catalog';
import { ProductInput, ProductLabel } from './ShopProductControls';
import ShopPagination from './ShopPagination';
import ShopRegistryExportButton from './ShopRegistryExportButton';

const icons = { categories: FolderTree, brands: Tags, manufacturers: Factory };
const blue = '#0865d7';
const red = '#c92e49';
type Action = {mode:'add'; item?:undefined} | {mode:'edit'|'delete'; item:Entry};
type PhotoSlot = 'thumbnail' | 'menu_image';
type CategoryPhoto = {uri:string; upload?:string};
type Props = { view:CatalogView; token:string; onView:(view:CatalogView)=>void; };

function Tool({ icon: Icon, label, onPress, danger, disabled }: {
  icon:LucideIcon; label:string; onPress?:()=>void; danger?:boolean; disabled?:boolean;
}) {
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
    accessibilityState={{disabled}} onPress={onPress} style={[s.tool, danger && s.dangerTool, disabled && s.disabled]}>
    <Icon color={danger ? red : blue} size={17} />
  </TouchableOpacity>;
}

function Sheet({ title, icon: Icon, onClose, busy, danger, children, footer }: {
  title:string; icon:LucideIcon; onClose:()=>void; busy?:boolean; danger?:boolean;
  children:React.ReactNode; footer?:React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return <Modal transparent visible animationType="fade" onRequestClose={()=>{if(!busy) onClose();}}>
    <KeyboardAvoidingView style={[s.backdrop,{paddingTop:insets.top+12}]} behavior={Platform.OS==='ios'?'padding':'height'}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} disabled={busy} accessibilityLabel="Închide dialogul" />
      <View style={[s.sheet,{paddingBottom:Math.max(14,insets.bottom)}, danger && s.confirm]} accessibilityViewIsModal>
        <View style={s.sheetHead}>
          <View style={[s.tile,danger && s.dangerTool]}><Icon size={21} color={danger?red:blue}/></View>
          <Text style={s.sheetTitle}>{title}</Text>
          <Tool icon={X} label="Închide" disabled={busy} onPress={onClose}/>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>{children}</ScrollView>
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

export default function ShopCatalogManager({view,token,onView}:Props) {
  const meta = definitions[view], Icon = icons[view];
  const insets = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= 720;
  const scroll = useRef<React.ElementRef<typeof ScrollView>>(null);
  const [items,setItems] = useState<Entry[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [query,setQuery] = useState('');
  const [status,setStatus] = useState('all');
  const [order,setOrder] = useState('default');
  const [page,setPage] = useState(1);
  const [size,setSize] = useState(10);
  const [picker,setPicker] = useState<'order'|'status'|null>(null);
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
  const results = useMemo(()=>filterCatalog(rows,query,status,order),[rows,query,status,order]);
  const currentPage = Math.max(1,Math.min(page,Math.ceil(results.length/size)));
  const start = (currentPage-1)*size;
  const go = (n:number) => {setPage(n);scroll.current?.scrollTo({y:0,animated:false});};
  const search = (value:string) => {setQuery(value);setPage(1);};
  const reset = () => {search('');setStatus('all');};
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
            <ProductInput accessibilityLabel={`Caută în ${meta.title}`} placeholder={meta.search} value={query} onChangeText={search}
              returnKeyType="search" autoCorrect={false} style={s.search}/>
            {!!query && <TouchableOpacity accessibilityLabel="Șterge căutarea" hitSlop={9} onPress={()=>search('')}><X size={17} color={blue}/></TouchableOpacity>}
          </View>
          <View style={s.line}>
            <Text accessibilityLiveRegion="polite" style={s.count}>{results.length}{results.length!==items.length?` din ${items.length}`:results.length===1?' rezultat':' rezultate'}</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Filtrează după stare" style={s.control} onPress={()=>setPicker('status')}>
              <Text style={s.link}>{status==='all'?'Stare':statuses.find(([id])=>id===status)?.[1]}</Text><ChevronDown size={14} color={blue}/>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Sortează" style={s.control} onPress={()=>setPicker('order')}>
              <ArrowUpDown size={15} color={blue}/><Text style={s.link}>Sortare</Text>
            </TouchableOpacity>
          </View>
          {order!=='default'&&<TouchableOpacity style={s.sortTag} onPress={()=>setOrder('default')} accessibilityLabel="Restabilește ordinea din catalog">
            <Text style={s.link}>{sorting.find(([id])=>id===order)?.[1]}</Text><X size={15} color={blue}/>
          </TouchableOpacity>}
        </View>
        {loading ? <ActivityIndicator style={s.empty} color={blue}/> : error ? <View style={s.empty}>
          <Text style={s.note}>{error}</Text><TouchableOpacity onPress={refresh}><Text style={s.link}>Încearcă din nou</Text></TouchableOpacity>
        </View> : !results.length ? <View style={s.empty}>
          <Icon color={blue} size={32}/><Text style={s.name}>{items.length?'Niciun rezultat':'Lista este goală'}</Text>
          {items.length ? <TouchableOpacity onPress={reset}><Text style={s.link}>Resetează filtrele</Text></TouchableOpacity>
            : <Text style={s.note}>Apasă „Adaugă {meta.noun}” pentru a începe.</Text>}
        </View> : results.slice(start,start+size).map(({item,path})=>{
          const category = 'parent_id' in item ? item : null;
          const protectedItem = category && category.is_protected;
          const edit = ()=>setAction({mode:'edit',item});
          return <View key={item.id} style={[s.row,wide&&s.wide]}>
            <TouchableOpacity accessibilityRole="button" style={[s.line,wide&&s.flex]} onPress={edit}>
              <View style={s.tile}>{category?.thumbnail_url ? <Image source={{uri:category.thumbnail_url}} resizeMode="contain" style={s.thumbnail}/>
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
    {picker && <Sheet title={picker==='status'?'Filtrează după stare':'Sortează'} icon={ArrowUpDown} onClose={()=>setPicker(null)}>
      <View>{(picker==='order'?sorting:statuses).map(([id,label])=><Choice key={id} title={label} selected={(picker==='order'?order:status)===id}
        onPress={()=>{if(picker==='order') setOrder(id);else setStatus(id);setPage(1);setPicker(null);}}/>)}</View>
    </Sheet>}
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
  const [query,setQuery]=useState('');
  const [photos,setPhotos]=useState<Record<PhotoSlot,CategoryPhoto>>({
    thumbnail:{uri:category?.thumbnail_url || ''},
    menu_image:{uri:category?.menu_image_url || ''},
  });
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
          ...(photos.thumbnail.upload ? {thumbnail_base64:photos.thumbnail.upload}
            : !photos.thumbnail.uri && category?.thumbnail_url ? {thumbnail_remove:true} : {}),
          ...(photos.menu_image.upload ? {menu_image_base64:photos.menu_image.upload}
            : !photos.menu_image.uri && category?.menu_image_url ? {menu_image_remove:true} : {})};
        if(item) await shopApi.updateCategory(token,item.id,data);
        else await shopApi.createCategory(token,data);
      }else{
        const data = {name:name.trim(),is_active:active,website_url:site.trim()};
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
      {view==='categories' && <View style={s.photos}>
        {(['thumbnail','menu_image'] as const).map(slot=>{
          const {uri}=photos[slot];
          const menu=slot==='menu_image';
          const title=menu?'Imagine meniu':'Miniatură';
          const choose=()=>pick(slot);
          return <View style={[s.line,s.soft]} key={slot}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={menu?'Alege imaginea pentru Mega Menu':'Alege miniatura'} onPress={choose} style={[s.photo,menu&&s.menuPhoto]}>
              {uri?<Image source={{uri}} style={s.thumbnail} resizeMode="contain"/>:<ImageIcon color={blue} size={24}/>}
            </TouchableOpacity>
            <View style={s.flex}>
              <Text style={s.name}>{title}</Text>
              <Text style={s.meta}>{menu?'Recomandat 800 × 600 px':'Imagine pătrată · 1:1'}</Text>
              <TouchableOpacity accessibilityRole="button" onPress={choose} style={s.photoAction}>
                <Text style={s.link}>{uri?'Schimbă':'Alege imagine'}</Text>
              </TouchableOpacity>
            </View>
            {!!uri&&<Tool icon={Trash2} label={'Elimină · '+title} danger onPress={()=>setPhotos(current=>({...current,[slot]:{uri:''}}))}/>}
          </View>;
        })}
        <Text style={s.meta}>Dacă nu alegi o imagine pentru Mega Menu, se folosește miniatura. JPG, PNG sau WebP · max. 5 MB per imagine.</Text>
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
  filter:{padding:12,gap:11},
  searchBox:{...line,...box,paddingHorizontal:11,borderRadius:13,backgroundColor:'#f7fafe',gap:7},
  search:{flex:1,paddingHorizontal:0,minHeight:43,backgroundColor:'transparent',borderWidth:0,fontSize:13},
  count:{...label,flex:1,fontSize:12,color:muted},
  control:{...line,gap:4,paddingHorizontal:8,minHeight:36,borderRadius:10,backgroundColor:soft},
  link:{...label,color:blue,fontSize:12},sortTag:{...line,alignSelf:'flex-end'},
  row:{padding:13,gap:10,borderTopWidth:1,borderColor:'#e6eef7'},
  wide:{...line,paddingHorizontal:18},tile:{...center,width:44,height:44,borderRadius:13,backgroundColor:soft,overflow:'hidden'},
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
  field:{gap:6},
  select:{...box,...line,minHeight:46,padding:11,borderRadius:12},textarea:{minHeight:80},
});
