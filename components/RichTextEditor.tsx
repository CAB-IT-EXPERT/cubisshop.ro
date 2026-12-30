import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { WebView } from 'react-native-webview';
import * as ImagePicker from 'expo-image-picker';
import { ArrowDown, ArrowUp, Bold, ImagePlus, Info, Italic, List, ListOrdered, Maximize2, Trash2, Underline } from 'lucide-react-native';
import { useFormattingGroup, type FormattingTouches } from './useFormattingGroup';
import { Colors, Theme } from '@/constants/colors';
import { pasteDescription, uniformDescription } from '@/website/cubis-description.mjs';
import descriptionEditor from '@/shared/description-editor.json';

type Props = {
  touches: FormattingTouches;
  value: string;
  onChange: (html: string) => void;
  onUploadImage?: (base64: string) => Promise<string>;
  minHeight?: number;
};

const commands = [
  { command: 'bold', label: 'Aldin', Icon: Bold },
  { command: 'italic', label: 'Cursiv', Icon: Italic },
  { command: 'underline', label: 'Subliniat', Icon: Underline },
  { command: 'insertUnorderedList', label: 'Listă cu marcatori', Icon: List },
  { command: 'insertOrderedList', label: 'Listă numerotată', Icon: ListOrdered },
] as const;

const imageCommands = [
  { command: 'moveUp', label: 'Mută imaginea mai sus', Icon: ArrowUp },
  { command: 'moveDown', label: 'Mută imaginea mai jos', Icon: ArrowDown },
  { command: 'resize', label: 'Schimbă dimensiunea imaginii', Icon: Maximize2 },
  { command: 'delete', label: 'Șterge imaginea', Icon: Trash2 },
] as const;

function readFileAsDataUrl(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Imaginea nu a putut fi citita.'));
    reader.readAsDataURL(file);
  });
}

export default function RichTextEditor({ touches, value, onChange, onUploadImage, minHeight = 300 }: Props) {
  const nativeRef = useRef<WebView<unknown>>(null);
  const webRef = useRef<any>(null);
  const webRangeRef = useRef<any>(null);
  const selectedWebImageRef = useRef<any>(null);
  const nativeLoadedRef = useRef(false);
  const nativeCurrentHtmlRef = useRef(value || '');
  const lastEmittedHtmlRef = useRef(value || '');
  const lastAppliedExternalHtmlRef = useRef(value || '');
  const pendingExternalHtmlRef = useRef(value || '');
  const [uploading, setUploading] = useState(false);
  const [pasteMode, setPasteMode] = useState<'cubis'|'source'>('cubis');
  const pasteModeRef = useRef<'cubis'|'source'>('cubis');
  const [imageSelected, setImageSelected] = useState(false);
  const [activeTools, setActiveTools] = useState('');
  const [message, setMessage] = useState('Poți lipi text și imagini direct în editor.');
  const [nativeEditorHeight, setNativeEditorHeight] = useState(minHeight);

  useEffect(() => {
    setNativeEditorHeight(current => Math.max(minHeight, current));
  }, [minHeight]);

  const cleanWebHtml = () => {
    const editor = webRef.current;
    if (!editor) return '';
    const clone = editor.cloneNode(true);
    clone.querySelectorAll('.rich-image-selected').forEach((node: any) => {
      node.classList.remove('rich-image-selected');
      node.style.removeProperty('outline');
      node.style.removeProperty('outline-offset');
    });
    clone.querySelectorAll('[data-rich-editor-ui]').forEach((node: any) => node.remove());
    clone.querySelectorAll('.rich-image-dragging,.rich-drop-before,.rich-drop-after').forEach((node: any) => node.classList.remove('rich-image-dragging', 'rich-drop-before', 'rich-drop-after'));
    clone.querySelectorAll('figure[data-rich-image]').forEach((node: any) => node.removeAttribute('data-rich-width'));
    clone.querySelectorAll('[contenteditable]').forEach((node: any) => node.removeAttribute('contenteditable'));
    return clone.innerHTML;
  };

  const emitWebChange = () => {
    const html = cleanWebHtml();
    // A parent echo must not replace the live DOM selection or the selected photo.
    lastEmittedHtmlRef.current = html;
    onChange(html);
  };

  const normalizeWebImages = () => {
    const editor = webRef.current;
    const documentRef = editor?.ownerDocument;
    if (!editor || !documentRef) return;
    editor.querySelectorAll('img').forEach((image: any) => {
      let figure = image.closest('figure[data-rich-image]');
      if (!figure) {
        figure = documentRef.createElement('figure');
        figure.setAttribute('data-rich-image', '');
        figure.style.cssText = 'width:100%;max-width:100%;margin:18px auto;';
        image.parentNode?.insertBefore(figure, image);
        figure.appendChild(image);
      }
      figure.contentEditable = 'false';
      image.draggable = false;
      image.loading = 'lazy';
      image.style.cssText += ';width:100%;max-width:100%;height:auto;display:block;object-fit:contain;border-radius:14px';
    });
  };

  const saveWebSelection = () => {
    if (Platform.OS !== 'web' || !webRef.current) return;
    const doc = webRef.current.ownerDocument;
    if (doc.activeElement !== webRef.current) return;
    const selection = doc.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    webRangeRef.current = range && webRef.current.contains(range.commonAncestorContainer) ? range.cloneRange() : null;
    setActiveTools(!webRangeRef.current || range.collapsed ? '' :
      commands.filter(({ command }) => doc.queryCommandState?.(command)).map(item => item.command).join(','));
  };

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const doc = webRef.current.ownerDocument;
    doc.addEventListener('selectionchange', saveWebSelection);
    return () => doc.removeEventListener('selectionchange', saveWebSelection);
  }, []);

  const restoreWebSelection = () => {
    const selection = (globalThis as any).window?.getSelection?.();
    if (!selection || !webRangeRef.current) return;
    selection.removeAllRanges();
    selection.addRange(webRangeRef.current);
  };

  const selectWebImage = (figure: any | null) => {
    if (selectedWebImageRef.current) {
      selectedWebImageRef.current.classList?.remove('rich-image-selected');
      selectedWebImageRef.current.style.removeProperty('outline');
      selectedWebImageRef.current.style.removeProperty('outline-offset');
    }
    selectedWebImageRef.current = figure;
    if (figure) {
      figure.classList?.add('rich-image-selected');
      figure.style.outline = '2px solid #087FF5';
      figure.style.outlineOffset = '2px';
      setMessage('Poți muta, redimensiona sau șterge fotografia.');
    } else {
      setMessage('Poți lipi text și imagini direct în editor.');
    }
    setImageSelected(Boolean(figure));
  };

  const group = useFormattingGroup(touches, () => {
    if (Platform.OS === 'web') {
      const selection = webRef.current?.ownerDocument.getSelection();
      if (selection?.rangeCount && !selection.isCollapsed && webRef.current.contains(selection.anchorNode)) selection.collapseToEnd();
      if (selectedWebImageRef.current) selectWebImage(null);
      webRangeRef.current = null;
    } else {
      nativeRef.current?.postMessage(JSON.stringify({ type: 'deselect' }));
    }
    setActiveTools('');
  });

  const insertWebImage = (url: string) => {
    const editor = webRef.current;
    const documentRef = editor?.ownerDocument;
    if (!editor || !documentRef || !url) return;
    const figure = documentRef.createElement('figure');
    figure.setAttribute('data-rich-image', '');
    figure.style.cssText = 'width:100%;max-width:100%;margin:18px auto;';
    figure.innerHTML = '<img src="' + url.replace(/"/g, '&quot;') + '" alt="Imagine din descriere" loading="lazy" style="width:100%;max-width:100%;height:auto;display:block;object-fit:contain;border-radius:14px">';
    figure.contentEditable = 'false';
    restoreWebSelection();
    const range = webRangeRef.current;
    const anchor = range?.startContainer?.nodeType === 3 ? range.startContainer.parentElement : range?.startContainer;
    const block = anchor?.closest?.('p,div,h2,h3,h4,blockquote,li');
    if (block && block.parentElement === editor) block.insertAdjacentElement('afterend', figure);
    else if (range) range.insertNode(figure);
    else editor.appendChild(figure);
    const paragraph = documentRef.createElement('p');
    paragraph.innerHTML = '<br>';
    figure.insertAdjacentElement('afterend', paragraph);
    selectWebImage(figure);
    emitWebChange();
  };

  const uploadAndInsert = async (base64: string) => {
    if (!onUploadImage || !base64) return;
    setUploading(true);
    setMessage('Imaginea se încarcă…');
    try {
      const url = await onUploadImage(base64);
      if (Platform.OS === 'web') insertWebImage(url);
      else nativeRef.current?.postMessage(JSON.stringify({ type: 'insertImage', url }));
      setMessage('Imagine adăugată. Apasă pe ea pentru mutare, redimensionare sau ștergere.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Imaginea nu a putut fi încărcată.');
    } finally {
      setUploading(false);
    }
  };

  const pickImages = async () => {
    if (!onUploadImage || uploading) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setMessage('Permite accesul la fotografii pentru a adăuga imagini.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      selectionLimit: 6,
      orderedSelection: true,
      quality: 0.82,
      base64: true,
    });
    if (result.canceled) return;
    for (const asset of result.assets) {
      let dataUrl = asset.base64 ? 'data:' + (asset.mimeType || 'image/jpeg') + ';base64,' + asset.base64 : '';
      if (!dataUrl && Platform.OS === 'web' && asset.uri) {
        const blob = await fetch(asset.uri).then(response => response.blob());
        dataUrl = await readFileAsDataUrl(blob);
      }
      if (dataUrl) await uploadAndInsert(dataUrl);
    }
  };

  useEffect(() => {
    if (Platform.OS === 'web') {
      const html = value || '';
      if (webRef.current && (html !== lastEmittedHtmlRef.current || !webRef.current.hasChildNodes()) && cleanWebHtml() !== html) {
        lastEmittedHtmlRef.current = html;
        webRangeRef.current = null;
        selectedWebImageRef.current = null;
        setImageSelected(false);
        setActiveTools('');
        webRef.current.innerHTML = html;
        normalizeWebImages();
      }
      return;
    }
    const incomingHtml = value || '';
    pendingExternalHtmlRef.current = incomingHtml;
    if (incomingHtml === lastEmittedHtmlRef.current || incomingHtml === nativeCurrentHtmlRef.current) return;
    if (!nativeLoadedRef.current) return;
    lastAppliedExternalHtmlRef.current = incomingHtml;
    nativeCurrentHtmlRef.current = incomingHtml;
    nativeRef.current?.postMessage(JSON.stringify({ type: 'value', value: incomingHtml }));
  }, [value]);

  const [initialNativeValue] = useState(value);
  const documentHtml = useMemo(() => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>
    *{box-sizing:border-box}html,body{margin:0;overflow:hidden;background:white;color:#172B40;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px;line-height:1.55}#editor{min-height:${minHeight - 22}px;padding:16px;outline:none;caret-color:#087FF5;cursor:text;user-select:text;-webkit-user-select:text}#editor:focus{box-shadow:inset 0 0 0 1px rgba(8,127,245,.45)}p{margin:.35em 0 .8em}a{color:#087FF5}ul,ol{padding-left:1.4em}figure[data-rich-image]{position:relative;width:100%;max-width:100%;margin:18px auto;border:2px solid transparent;border-radius:16px;padding:4px;background:#F7FAFD;touch-action:pan-y;user-select:none;-webkit-user-select:none;transition:border-color .15s ease,box-shadow .15s ease,opacity .15s ease}figure[data-rich-image].rich-image-selected{border-color:#087FF5;box-shadow:0 0 0 3px rgba(8,127,245,.14);touch-action:pan-y}figure[data-rich-image].rich-image-selected::before{content:attr(data-rich-width);position:absolute;z-index:3;top:10px;left:10px;padding:6px 9px;border:1px solid rgba(8,127,245,.35);border-radius:999px;background:rgba(255,255,255,.94);color:#172B40;font-size:10px;font-weight:900}figure[data-rich-image].rich-image-dragging{opacity:.48;touch-action:none}figure[data-rich-image] img{width:100%;max-width:100%;height:auto;display:block;object-fit:contain;border-radius:12px;pointer-events:none}figure[data-rich-image]::after{content:'Ține și trage pentru mutare';position:absolute;right:50px;bottom:10px;max-width:calc(100% - 70px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:6px 8px;border-radius:999px;background:rgba(255,255,255,.92);color:#087FF5;font-size:9px;font-weight:800}.rich-resize-handle{position:absolute;z-index:4;right:9px;bottom:9px;width:34px;height:34px;display:grid;place-items:center;border:1px solid rgba(9,201,229,.55);border-radius:11px;background:linear-gradient(145deg,#09C9E5,#087FF5);color:#fff;font-size:19px;font-weight:900;box-shadow:0 6px 18px rgba(8,127,245,.25);opacity:0;pointer-events:none;touch-action:none;transform:scale(.82);transition:opacity .15s ease,transform .15s ease}.rich-image-selected>.rich-resize-handle{opacity:1;pointer-events:auto;transform:scale(1)}#editor>.rich-drop-before{box-shadow:0 -4px 0 #087FF5,0 -8px 18px rgba(8,127,245,.2)}#editor>.rich-drop-after{box-shadow:0 4px 0 #087FF5,0 8px 18px rgba(8,127,245,.2)}
  </style></head><body><div id="editor" contenteditable="true">${initialNativeValue || ''}</div><script>
    ${descriptionEditor.source}
    let pasteMode='cubis';
    const editor=document.getElementById('editor');let savedRange=null;let selectedFigure=null;
    const cleanHtml=()=>{const clone=editor.cloneNode(true);clone.querySelectorAll('[data-rich-editor-ui]').forEach(node=>node.remove());clone.querySelectorAll('.rich-image-selected,.rich-image-dragging,.rich-drop-before,.rich-drop-after').forEach(node=>node.classList.remove('rich-image-selected','rich-image-dragging','rich-drop-before','rich-drop-after'));clone.querySelectorAll('figure[data-rich-image]').forEach(node=>node.removeAttribute('data-rich-width'));clone.querySelectorAll('[contenteditable]').forEach(node=>node.removeAttribute('contenteditable'));return clone.innerHTML};
    const post=data=>window.ReactNativeWebView.postMessage(JSON.stringify(data));const minimumEditorHeight=${minHeight};let heightFrame=0,lastHeight=0;
    const reportHeight=()=>{cancelAnimationFrame(heightFrame);heightFrame=requestAnimationFrame(()=>{const height=Math.max(minimumEditorHeight,Math.ceil(Math.max(editor.scrollHeight,editor.getBoundingClientRect().height)));if(Math.abs(height-lastHeight)>1){lastHeight=height;post({type:'height',height})}})};
    const send=()=>{post({type:'change',html:cleanHtml()});reportHeight()};
    const updateWidth=figure=>figure.setAttribute('data-rich-width',(Math.round(parseFloat(figure.style.width||'100'))||100)+'%');
    const ensureImageUi=figure=>{figure.contentEditable='false';let handle=figure.querySelector(':scope>[data-rich-editor-ui="resize"]');if(!handle){handle=document.createElement('span');handle.className='rich-resize-handle';handle.setAttribute('data-rich-editor-ui','resize');handle.setAttribute('aria-label','Redimensionează imaginea');handle.textContent='↘';figure.appendChild(handle)}updateWidth(figure)};
    const normalizeImages=()=>{editor.querySelectorAll('br[data-rich-editor-ui="start"]').forEach(node=>node.remove());editor.querySelectorAll('img').forEach(image=>{let figure=image.closest('figure[data-rich-image]');if(!figure){figure=document.createElement('figure');figure.setAttribute('data-rich-image','');figure.style.cssText='width:100%;max-width:100%;margin:18px auto;';image.parentNode.insertBefore(figure,image);figure.appendChild(image)}ensureImageUi(figure);image.draggable=false;image.loading='lazy';image.style.cssText+=';width:100%;max-width:100%;height:auto;display:block;object-fit:contain;border-radius:12px';if(!image.__richHeightWired){image.__richHeightWired=true;image.addEventListener('load',reportHeight);image.addEventListener('error',reportHeight)}});reportHeight()};
    const tools=${JSON.stringify(commands.map(item => item.command))};
    let activeTools='';
    const saveSelection=()=>{
      const selection=getSelection();
      if(document.activeElement!==editor)return;
      const range=selection?.rangeCount?selection.getRangeAt(0):null;
      savedRange=range && editor.contains(range.commonAncestorContainer)?range.cloneRange():null;
      const names=!savedRange||savedRange.collapsed?'':tools.filter(name=>document.queryCommandState?.(name)).join(',');
      if(names!==activeTools){activeTools=names;post({type:'format',names})}
    };
    const restoreSelection=()=>{if(!savedRange)return;const selection=getSelection();selection.removeAllRanges();selection.addRange(savedRange)};
    const selectImage=figure=>{selectedFigure?.classList.remove('rich-image-selected');selectedFigure=figure;if(figure){ensureImageUi(figure);figure.classList.add('rich-image-selected')}post({type:'imageSelected',selected:Boolean(figure)})};
    const insertImage=url=>{if(!url)return;const figure=document.createElement('figure');figure.setAttribute('data-rich-image','');figure.style.cssText='width:100%;max-width:100%;margin:18px auto;';figure.contentEditable='false';figure.innerHTML='<img src="'+String(url).replace(/"/g,'&quot;')+'" alt="Imagine din descriere" loading="lazy" style="width:100%;max-width:100%;height:auto;display:block;object-fit:contain;border-radius:12px">';ensureImageUi(figure);restoreSelection();const range=savedRange;const anchor=range?.startContainer?.nodeType===3?range.startContainer.parentElement:range?.startContainer;const block=anchor?.closest?.('p,div,h2,h3,h4,blockquote,li');if(block&&block.parentElement===editor)block.insertAdjacentElement('afterend',figure);else if(range)range.insertNode(figure);else editor.appendChild(figure);const paragraph=document.createElement('p');paragraph.innerHTML='<br>';figure.insertAdjacentElement('afterend',paragraph);selectImage(figure);send()};
    const setImageWidth=(figure,width)=>{const safe=Math.max(24,Math.min(100,Math.round(width)));figure.style.width=safe+'%';figure.style.maxWidth='100%';figure.style.marginLeft='auto';figure.style.marginRight='auto';updateWidth(figure);reportHeight()};
    const imageAction=action=>{if(!selectedFigure)return;const figure=selectedFigure;const container=figure.parentElement||editor;if(action==='moveUp'){const previous=figure.previousElementSibling;if(previous)container.insertBefore(figure,previous)}else if(action==='moveDown'){const next=figure.nextElementSibling;if(next)container.insertBefore(figure,next.nextSibling)}else if(action==='resize'){const sizes=[100,75,50,33];const current=parseInt(figure.style.width||'100',10);const index=sizes.indexOf(current);setImageWidth(figure,sizes[(index<0?0:index+1)%sizes.length])}else if(action==='delete'){const next=figure.nextElementSibling||figure.previousElementSibling;figure.remove();selectImage(null);if(!editor.childNodes.length){const paragraph=document.createElement('p');paragraph.innerHTML='<br>';editor.appendChild(paragraph)}if(next?.isConnected){const range=document.createRange();range.selectNodeContents(next);range.collapse(false);savedRange=range}}send()};
    let imagePointer=null;
    const directBlock=target=>{let block=target?.nodeType===3?target.parentElement:target;if(!block||block===editor||!editor.contains(block))return null;while(block.parentElement&&block.parentElement!==editor)block=block.parentElement;return block.parentElement===editor?block:null};
    const clearDrop=()=>editor.querySelectorAll('.rich-drop-before,.rich-drop-after').forEach(node=>node.classList.remove('rich-drop-before','rich-drop-after'));
    const activateTouchDrag=()=>{if(!imagePointer||imagePointer.mode!=='pending')return;imagePointer.mode='drag';imagePointer.figure.classList.add('rich-image-dragging');imagePointer.figure.setPointerCapture?.(imagePointer.pointerId);post({type:'editorMessage',message:'Mutare activă — trage imaginea în poziția dorită.'})};
    const onImagePointerDown=event=>{const handle=event.target.closest?.('[data-rich-editor-ui="resize"]');const figure=event.target.closest?.('figure[data-rich-image]');if(!figure)return;const wasSelected=selectedFigure===figure;selectImage(figure);if(!handle&&event.pointerType==='mouse'&&!wasSelected)return;const editorWidth=Math.max(1,editor.getBoundingClientRect().width-32);imagePointer={pointerId:event.pointerId,figure,mode:handle?'resize':event.pointerType==='mouse'?'drag':'pending',startX:event.clientX,startY:event.clientY,startWidth:figure.getBoundingClientRect().width/editorWidth*100,editorWidth,target:null,after:false,timer:null};if(imagePointer.mode==='pending'){imagePointer.timer=setTimeout(activateTouchDrag,420)}else{event.preventDefault();if(imagePointer.mode==='drag')figure.classList.add('rich-image-dragging');figure.setPointerCapture?.(event.pointerId)}};
    const onImagePointerMove=event=>{const current=imagePointer;if(!current||current.pointerId!==event.pointerId)return;const distance=Math.hypot(event.clientX-current.startX,event.clientY-current.startY);if(current.mode==='pending'){if(distance>9){clearTimeout(current.timer);imagePointer=null}return}event.preventDefault();if(current.mode==='resize'){setImageWidth(current.figure,current.startWidth+(event.clientX-current.startX)/current.editorWidth*100);return}clearDrop();const pointTarget=document.elementFromPoint(event.clientX,event.clientY);const target=directBlock(pointTarget);if(!target||target===current.figure){current.target=null;return}current.target=target;current.after=event.clientY>target.getBoundingClientRect().top+target.getBoundingClientRect().height/2;target.classList.add(current.after?'rich-drop-after':'rich-drop-before')};
    const onImagePointerEnd=event=>{const current=imagePointer;if(!current||current.pointerId!==event.pointerId)return;clearTimeout(current.timer);current.figure.releasePointerCapture?.(event.pointerId);const cancelled=event.type==='pointercancel';if(current.mode==='drag'){const oldParent=current.figure.parentElement;if(!cancelled&&current.target&&current.target!==current.figure)editor.insertBefore(current.figure,current.after?current.target.nextSibling:current.target);if(!cancelled&&oldParent&&oldParent!==editor&&!oldParent.textContent.trim()&&!oldParent.querySelector('img'))oldParent.remove();current.figure.classList.remove('rich-image-dragging');if(!cancelled){send();post({type:'editorMessage',message:'Imagine mutată. O poți ține apăsată pentru a o muta din nou.'})}}else if(current.mode==='resize'&&!cancelled){send();post({type:'editorMessage',message:'Dimensiunea imaginii a fost actualizată.'})}clearDrop();imagePointer=null};
    editor.addEventListener('pointerdown',onImagePointerDown);editor.addEventListener('pointermove',onImagePointerMove,{passive:false});editor.addEventListener('pointerup',onImagePointerEnd);editor.addEventListener('pointercancel',onImagePointerEnd);
    editor.addEventListener('input',()=>{normalizeImages();send()});editor.addEventListener('blur',()=>{saveSelection();send()});editor.addEventListener('keyup',saveSelection);editor.addEventListener('mouseup',saveSelection);editor.addEventListener('dblclick',event=>{event.preventDefault();event.stopPropagation()});editor.addEventListener('contextmenu',event=>{if(event.target.closest?.('figure[data-rich-image]'))event.preventDefault()});editor.addEventListener('click',event=>{const figure=event.target.closest?.('figure[data-rich-image]');selectImage(figure||null);if(!figure)saveSelection()});
    editor.addEventListener('paste',event=>{if(pasteDescription(event,pasteMode)){normalizeImages();saveSelection();send();return}const files=[...(event.clipboardData?.items||[])].filter(item=>item.type.startsWith('image/')).map(item=>item.getAsFile()).filter(Boolean);if(!files.length){setTimeout(()=>{normalizeImages();send()},0);return}event.preventDefault();files.forEach(file=>{const reader=new FileReader();reader.onload=()=>post({type:'pasteImage',base64:String(reader.result||'')});reader.readAsDataURL(file)})});
    document.addEventListener('selectionchange',saveSelection);document.addEventListener('message',handleMessage);window.addEventListener('message',handleMessage);function handleMessage(event){try{const data=JSON.parse(event.data);if(data.type==='deselect'){
      getSelection()?.removeAllRanges();savedRange=null;activeTools='';post({type:'format',names:''});selectImage(null);
    }else if(data.type==='pasteMode'){pasteMode=data.mode==='source'?'source':'cubis'}
    else if(data.type==='uniform'){selectImage(null);uniformDescription(editor,cleanHtml());normalizeImages();saveSelection();send()}
    else if(data.type==='command'){restoreSelection();editor.focus();document.execCommand(data.command,false,null);saveSelection();send()}else if(data.type==='value'&&cleanHtml()!==data.value){savedRange=null;activeTools='';post({type:'format',names:''});selectImage(null);editor.innerHTML=data.value||'';normalizeImages()}else if(data.type==='insertImage')insertImage(data.url);else if(data.type==='imageAction')imageAction(data.action)}catch(error){}}normalizeImages();
    if(typeof ResizeObserver!=='undefined')new ResizeObserver(reportHeight).observe(editor);new MutationObserver(reportHeight).observe(editor,{childList:true,subtree:true,characterData:true});window.addEventListener('resize',reportHeight);document.fonts?.ready?.then(reportHeight);setTimeout(reportHeight,40);setTimeout(reportHeight,240);
  </script></body></html>`, [initialNativeValue, minHeight]);

  const nativeSource = useMemo(() => ({ html: documentHtml }), [documentHtml]);

  const runCommand = (command: string) => {
    if (Platform.OS === 'web') {
      restoreWebSelection();
      webRef.current?.focus?.();
      (globalThis as any).document?.execCommand?.(command, false, null);
      saveWebSelection();
      emitWebChange();
      return;
    }
    nativeRef.current?.postMessage(JSON.stringify({ type: 'command', command }));
  };

  const runImageCommand = (command: string) => {
    if (Platform.OS === 'web') {
      const editor = webRef.current;
      const figure = selectedWebImageRef.current;
      if (!editor || !figure || !editor.contains(figure)) return;
      if (command === 'moveUp') {
        const previous = figure.previousElementSibling;
        if (previous) editor.insertBefore(figure, previous);
      } else if (command === 'moveDown') {
        const next = figure.nextElementSibling;
        if (next) editor.insertBefore(figure, next.nextSibling);
      } else if (command === 'resize') {
        const sizes = [100, 75, 50, 33];
        const current = Number.parseInt(figure.style.width || '100', 10);
        const next = sizes[(Math.max(0, sizes.indexOf(current)) + 1) % sizes.length];
        figure.style.width = String(next) + '%';
        figure.style.maxWidth = '100%';
        figure.style.marginLeft = 'auto';
        figure.style.marginRight = 'auto';
      } else if (command === 'delete') {
        figure.remove();
        selectWebImage(null);
        if (!editor.childNodes.length) {
          const paragraph = editor.ownerDocument.createElement('p');
          paragraph.innerHTML = '<br>';
          editor.appendChild(paragraph);
        }
      }
      emitWebChange();
      return;
    }
    nativeRef.current?.postMessage(JSON.stringify({ type: 'imageAction', action: command }));
  };

  const setPasteStyle = (mode: 'cubis'|'source') => {
    setPasteMode(mode);
    pasteModeRef.current = mode;
    nativeRef.current?.postMessage(JSON.stringify({ type: 'pasteMode', mode }));
    setMessage(mode === 'source' ? 'Păstrezi culorile, mărimea și alinierea. Fontul rămâne cel al magazinului.'
      : 'Se păstrează listele, imaginile, linkurile și evidențierile.');
  };

  const applyCubis = () => {
    if (Platform.OS !== 'web') {
      nativeRef.current?.postMessage(JSON.stringify({ type: 'uniform' }));
      return;
    }
    const editor = webRef.current;
    if (!editor) return;
    selectWebImage(null);
    uniformDescription(editor, cleanWebHtml());
    normalizeWebImages();
    saveWebSelection();
    emitWebChange();
  };

  const onWebPaste = (event: any) => {
    if (pasteDescription(event, pasteMode)) {
      normalizeWebImages();
      saveWebSelection();
      emitWebChange();
      return;
    }
    const files = [...(event.clipboardData?.items || [])]
      .filter((item: any) => String(item.type || '').startsWith('image/'))
      .map((item: any) => item.getAsFile())
      .filter(Boolean);
    if (!files.length) {
      setTimeout(() => { normalizeWebImages(); emitWebChange(); }, 0);
      return;
    }
    event.preventDefault();
    void (async () => {
      for (const file of files) await uploadAndInsert(await readFileAsDataUrl(file));
    })();
  };

  const renderTool = ({ command, label, Icon }: typeof commands[number]) => {
    const isActive = activeTools.split(',').includes(command);
    return <TouchableOpacity key={command} accessibilityRole="button" accessibilityState={{ selected: isActive }}
      style={[styles.tool, isActive && styles.active]} accessibilityLabel={label}
      onPressIn={saveWebSelection} onPress={() => runCommand(command)}>
      <Icon size={18} color={isActive ? '#fff' : '#2f4d6c'} strokeWidth={command === 'bold' ? 2.7 : 2} />
    </TouchableOpacity>;
  };

  return (
    <View {...group} style={styles.shell}>
      <View style={styles.toolbar}>
        <View style={[styles.toolSet, { flex: 3 }]}>{commands.slice(0, 3).map(renderTool)}</View>
        <View style={[styles.toolSet, { flex: 2 }]}>{commands.slice(3).map(renderTool)}</View>
        <TouchableOpacity style={[styles.tool, styles.imageTool, uploading && styles.disabled]} accessibilityLabel="Adaugă imagine" disabled={uploading || !onUploadImage} onPress={() => void pickImages()}>
          <ImagePlus size={19} color="#075abf" />
        </TouchableOpacity>
        {imageSelected && <View style={styles.imageActions}>
          {imageCommands.map(({ command, label, Icon }) => (
            <TouchableOpacity key={command} style={[styles.tool, command === 'delete' && styles.deleteTool]} accessibilityLabel={label} onPress={() => runImageCommand(command)}>
              <Icon size={18} color={command === 'delete' ? '#ba3048' : Colors.textPrimary} />
            </TouchableOpacity>
          ))}
        </View>}
      </View>
      <View style={styles.pasteRow}>
        <Text style={styles.pasteLabel}>La lipire</Text>
        {(['cubis','source'] as const).map(mode => <TouchableOpacity key={mode} accessibilityRole="button"
          accessibilityState={{ selected: pasteMode === mode }} onPress={() => setPasteStyle(mode)}
          style={[styles.pasteButton, pasteMode === mode && styles.active]}>
          <Text style={[styles.pasteAction, pasteMode === mode && styles.activeText]}>{mode === 'cubis' ? 'Stil Cubis' : 'Stil sursă'}</Text>
        </TouchableOpacity>)}
      </View>
      <View style={styles.pasteRow}>
        <TouchableOpacity style={styles.pasteButton} onPress={applyCubis} accessibilityRole="button"
          accessibilityHint="Uniformizează toată descrierea și păstrează listele și imaginile">
          <Text style={styles.pasteAction}>Aplică stilul Cubis</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.pasteButton} onPress={() => runCommand('undo')} accessibilityRole="button" accessibilityLabel="Anulează ultima modificare">
          <Text style={styles.pasteAction}>Anulează</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.tip}>
        <Info size={15} color="#4a729c" />
        <Text style={[styles.pasteHint, uploading && styles.uploading]}>{message}</Text>
      </View>
      {Platform.OS === 'web' ? (
        React.createElement('div', {
          ref: webRef,
          contentEditable: true,
          suppressContentEditableWarning: true,
          onInput: () => {
            webRef.current?.querySelectorAll('br[data-rich-editor-ui="start"]').forEach((node: HTMLElement) => node.remove());
            normalizeWebImages();
            emitWebChange();
          },
          onBlur: emitWebChange,
          onFocus: saveWebSelection,
          onMouseUp: saveWebSelection,
          onKeyUp: saveWebSelection,
          onDoubleClick: (event: any) => { event.preventDefault(); event.stopPropagation(); },
          onClick: (event: any) => {
            const figure = event.target.closest?.('figure[data-rich-image]');
            selectWebImage(figure || null);
            if (!figure) saveWebSelection();
          },
          onPaste: onWebPaste,
          style: {
            minHeight,
            padding: 16,
            outline: 'none',
            caretColor: '#087FF5',
            cursor: 'text',
            userSelect: 'text',
            color: '#172b40',
            background: '#fff',
            fontFamily: 'Inter, Arial, sans-serif',
            fontSize: 14,
            lineHeight: 1.55,
          },
        })
      ) : (
        <WebView<unknown>
          ref={nativeRef}
          source={nativeSource}
          style={{ height: nativeEditorHeight, backgroundColor: Theme.colors.surface.subtle }}
          containerStyle={{ height: nativeEditorHeight }}
          originWhitelist={['*']}
          scrollEnabled={false}
          nestedScrollEnabled={false}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
          keyboardDisplayRequiresUserAction={false}
          hideKeyboardAccessoryView={false}
          onMessage={(event) => {
            try {
              const data = JSON.parse(event.nativeEvent.data);
              if (data.type === 'height') {
                const measured = Math.ceil(Number(data.height || 0));
                if (Number.isFinite(measured) && measured > 0) {
                  const nextHeight = Math.max(minHeight, Math.min(50000, measured));
                  setNativeEditorHeight(current => Math.abs(current - nextHeight) > 1 ? nextHeight : current);
                }
              }
              else if (data.type === 'change') {
                const html = String(data.html || '');
                nativeCurrentHtmlRef.current = html;
                lastEmittedHtmlRef.current = html;
                pendingExternalHtmlRef.current = html;
                onChange(html);
              }
              else if (data.type === 'format') setActiveTools(String(data.names || ''));
              else if (data.type === 'pasteImage') void uploadAndInsert(String(data.base64 || ''));
              else if (data.type === 'imageSelected') {
                const selected = Boolean(data.selected);
                setImageSelected(selected);
                setMessage(selected ? 'Trage de colț pentru a schimba lățimea fotografiei.' : 'Poți lipi text și imagini direct în editor.');
              }
              else if (data.type === 'editorMessage') setMessage(String(data.message || ''));
            } catch {
              onChange(event.nativeEvent.data);
            }
          }}
          onLoadStart={() => { nativeLoadedRef.current = false; }}
          onLoadEnd={() => {
            nativeLoadedRef.current = true;
            nativeRef.current?.postMessage(JSON.stringify({ type: 'pasteMode', mode: pasteModeRef.current }));
            const html = pendingExternalHtmlRef.current;
            lastAppliedExternalHtmlRef.current = html;
            nativeCurrentHtmlRef.current = html;
            nativeRef.current?.postMessage(JSON.stringify({ type: 'value', value: html }));
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { overflow: 'hidden', borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 13, backgroundColor: '#fff' },
  toolbar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7, padding: 8, backgroundColor: '#fff' },
  pasteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 6, paddingHorizontal: 6, paddingBottom: 8 },
  pasteLabel: { fontFamily: 'Inter-Regular', fontSize: 12, color: '#49637e' },
  pasteButton: { backgroundColor: '#edf5ff', borderRadius: 9, paddingHorizontal: 11, minHeight: 36, justifyContent: 'center' },
  pasteAction: { color: '#085ebe', fontFamily: 'Inter-SemiBold', fontSize: 12 },
  activeText: { color: '#fff' },
  toolSet: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 1, padding: 3, borderRadius: 10, backgroundColor: '#f0f5fa' },
  tool: { flex: 1, minWidth: 32, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  active: { backgroundColor: '#0965cf' },
  imageTool: { flex: 0, minWidth: 42, width: 42, height: 44, backgroundColor: '#e9f4ff', borderWidth: 1, borderColor: '#cfdef4' },
  imageActions: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 4, padding: 3, borderRadius: 10, backgroundColor: '#f0f5fa' },
  deleteTool: { backgroundColor: '#ffedf0' },
  disabled: { opacity: 0.4 },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 10, backgroundColor: '#f5f9fe', borderColor: '#e8eef5', borderTopWidth: 1, borderBottomWidth: 1 },
  pasteHint: { flex: 1, color: '#4b6682', fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17 },
  uploading: { color: Colors.orange },
});
