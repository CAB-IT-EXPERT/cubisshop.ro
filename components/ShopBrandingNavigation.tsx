import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { ArrowRight, ArrowLeft, ChevronDown, ChevronRight, Images, GalleryHorizontal, Palette, PanelLeft, Share2, SlidersHorizontal, Truck, PhoneCall, FilePenLine, Monitor, Smartphone, MousePointer2, Image as ImageIcon, Type, AlignLeft } from 'lucide-react-native';
import { BrandImage } from '@/contexts/BrandingContext';
import { Theme } from '@/constants/colors';
import { WhatsAppLogo } from '@/components/ShopWhatsAppManager';

const { brand, border, surface, text } = Theme.colors;

type MenuProps = {
  expanded: boolean;
  onToggle: () => void;
  onOverview: () => void;
  onLogos: () => void;
  onHero: () => void;
  onWhatsApp: () => void;
  onSocial: () => void;
  onFilters: () => void;
  onMegaMenu: () => void;
  onDelivery: () => void;
  onAbout: () => void;
  onPhone: () => void;
};

export function BrandingMenu({ expanded, onToggle, onOverview, onLogos, onHero, onWhatsApp, onPhone, onSocial, onFilters, onMegaMenu, onDelivery, onAbout }: MenuProps) {
  const progress = useRef(new Animated.Value(expanded ? 1 : 0)).current;
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: expanded ? 1 : 0, duration: 230, easing: Easing.inOut(Easing.cubic), useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [expanded, progress]);

  return (
    <View style={s.menu}>
      <View style={s.heading}>
        <TouchableOpacity style={s.main} onPress={onOverview} accessibilityRole="button" activeOpacity={0.75}>
          <View style={s.tile}><Palette size={22} color={brand.primaryText} /></View>
          <View style={s.copy}>
            <Text style={s.name}>Personalizare</Text>
            <Text style={s.detail}>Imagini, filtre, pagini, contact și livrare</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity onPress={onToggle} style={s.toggle} activeOpacity={0.7}
          accessibilityRole="button" accessibilityLabel="Submeniul Personalizare" accessibilityState={{ expanded }}>
          <Animated.View style={[s.toggleIcon, { transform: [{ rotate: progress.interpolate({
            inputRange: [0, 1], outputRange: ['0deg', '180deg'],
          }) }] }]}>
            <ChevronDown size={18} color={brand.primaryText} />
          </Animated.View>
        </TouchableOpacity>
      </View>
      <Animated.View style={{ overflow: 'hidden', opacity: progress, height: progress.interpolate({
        inputRange: [0, 1], outputRange: [0, 486],
      }) }} pointerEvents={expanded ? 'auto' : 'none'} accessibilityElementsHidden={!expanded}
        importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}>
        <View style={s.branch}>
          <View style={s.elbow} />
          <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={s.submenu} onPress={onLogos}>
            <Images size={18} color={brand.primaryText} />
            <Text style={[s.name, s.copy]}>Logo-uri</Text>
            <ChevronRight size={17} color={brand.primaryText} />
          </TouchableOpacity>
        </View>
        <View style={[s.branch, {marginTop: 5}]}>
          <View style={s.elbow} />
          <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={s.submenu} onPress={onHero}>
            <GalleryHorizontal size={18} color={brand.primaryText} />
            <Text style={[s.name, s.copy]}>Bannere</Text>
            <ChevronRight size={17} color={brand.primaryText} />
          </TouchableOpacity>
        </View>
        <View style={[s.branch, {marginTop: 5}]}>
          <View style={s.elbow} />
          <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={s.submenu} onPress={onWhatsApp}>
            <WhatsAppLogo size={19} color="#0b984e" />
            <Text style={[s.name, s.copy]}>Buton de WhatsApp</Text>
            <ChevronRight size={17} color={brand.primaryText} />
          </TouchableOpacity>
        </View>
        <View style={[s.branch, {marginTop: 5}]}>
          <View style={s.elbow} />
          <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={s.submenu} onPress={onPhone}>
            <PhoneCall size={18} color={brand.primaryText} />
            <Text style={[s.name, s.copy]}>Telefon și program</Text>
            <ChevronRight size={17} color={brand.primaryText} />
          </TouchableOpacity>
        </View>
        <View style={[s.branch, {marginTop: 5}]}>
          <View style={s.elbow} />
          <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={s.submenu} onPress={onSocial}>
            <Share2 size={18} color={brand.primaryText} />
            <Text style={[s.name, s.copy]}>Rețele sociale</Text>
            <ChevronRight size={17} color={brand.primaryText} />
          </TouchableOpacity>
        </View>
        <View style={[s.branch, {marginTop: 5}]}>
          <View style={s.elbow} />
          <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={s.submenu} onPress={onFilters}>
            <SlidersHorizontal size={18} color={brand.primaryText} />
            <Text style={[s.name, s.copy]}>Filtre produse</Text>
            <ChevronRight size={17} color={brand.primaryText} />
          </TouchableOpacity>
        </View>
        <View style={[s.branch, {marginTop: 5}]}>
          <View style={s.elbow} />
          <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={s.submenu} onPress={onMegaMenu}>
            <PanelLeft size={18} color={brand.primaryText} />
            <Text style={[s.name, s.copy]}>Mega Menu</Text>
            <ChevronRight size={17} color={brand.primaryText} />
          </TouchableOpacity>
        </View>
        <View style={[s.branch, {marginTop: 5}]}>
          <View style={s.elbow} />
          <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={s.submenu} onPress={onDelivery}>
            <Truck size={18} color={brand.primaryText} />
            <Text style={[s.name, s.copy]}>Livrare și retur</Text>
            <ChevronRight size={17} color={brand.primaryText} />
          </TouchableOpacity>
        </View>
        <View style={[s.branch, {marginTop: 5}]}>
          <View style={s.elbow} />
          <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={s.submenu} onPress={onAbout}>
            <Monitor size={18} color={brand.primaryText} />
            <Text style={[s.name, s.copy]}>Despre noi</Text>
            <Text style={s.desktopLabel}>Doar pe desktop</Text>
            <ChevronRight size={17} color={brand.primaryText} />
          </TouchableOpacity>
        </View>
      </Animated.View>
    </View>
  );
}

export function BrandingOverview({ onLogos, onHero, onWhatsApp, onPhone, onSocial, onFilters, onMegaMenu, onDelivery, onAbout }: Pick<MenuProps, 'onLogos' | 'onHero' | 'onWhatsApp' | 'onPhone' | 'onSocial' | 'onFilters' | 'onMegaMenu' | 'onDelivery' | 'onAbout'>) {
  return (
    <View style={s.layout}>
      <View style={s.banner}>
        <View style={s.halo} />
        <View style={s.copy}>
          <Palette size={22} color={brand.primaryText} />
          <Text style={s.title}>Identitate vizuală</Text>
        </View>
        <View style={s.stack} accessible={false} importantForAccessibility="no-hide-descendants">
          <View style={s.paper}><BrandImage kind="logo" style={s.art} /></View>
          <View style={[s.paper, s.square]}><BrandImage style={s.art} /></View>
        </View>
      </View>
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.76} style={s.link} onPress={onLogos}>
        <View style={s.tile}><Images size={23} color={brand.primaryText} /></View>
        <View style={s.copy}>
          <Text style={s.linkTitle}>Logo-uri</Text>
          <Text style={s.linkDetail}>Sigla și logo-ul pentru site, aplicații și e-mailuri.</Text>
        </View>
        <View style={s.next}><ArrowRight color={text.onBrand} size={19} /></View>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.76} style={s.link} onPress={onHero}>
        <View style={s.tile}><GalleryHorizontal size={23} color={brand.primaryText} /></View>
        <View style={s.copy}>
          <Text style={s.linkTitle}>Bannere</Text>
          <Text style={s.linkDetail}>Imagini, texte și butoane pentru prima pagină.</Text>
        </View>
        <View style={s.next}><ArrowRight color={text.onBrand} size={19} /></View>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.76} style={s.link} onPress={onWhatsApp}>
        <View style={[s.tile, {backgroundColor: '#16b960'}]}><WhatsAppLogo size={26} /></View>
        <View style={s.copy}>
          <Text style={s.linkTitle}>Buton de WhatsApp</Text>
          <Text style={s.linkDetail}>Afișare pe site și număr de contact.</Text>
        </View>
        <View style={s.next}><ArrowRight color={text.onBrand} size={19} /></View>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.76} style={s.link} onPress={onPhone}>
        <View style={s.tile}><PhoneCall size={23} color={brand.primaryText} /></View>
        <View style={s.copy}>
          <Text style={s.linkTitle}>Telefon și program</Text>
          <Text style={s.linkDetail}>Apeluri, program de lucru, sărbători și concedii.</Text>
        </View>
        <View style={s.next}><ArrowRight color={text.onBrand} size={19} /></View>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.76} style={s.link} onPress={onSocial}>
        <View style={s.tile}><Share2 size={23} color={brand.primaryText} /></View>
        <View style={s.copy}>
          <Text style={s.linkTitle}>Rețele sociale</Text>
          <Text style={s.linkDetail}>Profilurile afișate în subsolul magazinului.</Text>
        </View>
        <View style={s.next}><ArrowRight color={text.onBrand} size={19} /></View>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.76} style={s.link} onPress={onFilters}>
        <View style={s.tile}><SlidersHorizontal size={23} color={brand.primaryText} /></View>
        <View style={s.copy}>
          <Text style={s.linkTitle}>Filtre produse</Text>
          <Text style={s.linkDetail}>Ordinea, vizibilitatea și regulile filtrelor din magazin.</Text>
        </View>
        <View style={s.next}><ArrowRight color={text.onBrand} size={19} /></View>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.76} style={s.link} onPress={onMegaMenu}>
        <View style={s.tile}><PanelLeft size={23} color={brand.primaryText} /></View>
        <View style={s.copy}>
          <Text style={s.linkTitle}>Mega Menu</Text>
          <Text style={s.linkDetail}>Mărimea textului din lista de categorii pe calculator.</Text>
        </View>
        <View style={s.next}><ArrowRight color={text.onBrand} size={19} /></View>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.76} style={s.link} onPress={onDelivery}>
        <View style={s.tile}><Truck size={23} color={brand.primaryText} /></View>
        <View style={s.copy}>
          <Text style={s.linkTitle}>Livrare și retur</Text>
          <Text style={s.linkDetail}>Textele despre livrare, retur și plată de pe paginile produselor.</Text>
        </View>
        <View style={s.next}><ArrowRight color={text.onBrand} size={19} /></View>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.76} style={s.link} onPress={onAbout}>
        <View style={s.tile}><Monitor size={23} color={brand.primaryText} /></View>
        <View style={s.copy}>
          <Text style={s.linkTitle}>Despre noi</Text>
          <Text style={s.linkDetail}>Editor disponibil doar în aplicația desktop.</Text>
        </View>
        <View style={s.next}><ArrowRight color={text.onBrand} size={19} /></View>
      </TouchableOpacity>
    </View>
  );
}

export function AboutDesktopNotice({ onBack }: { onBack: () => void }) {
  const { height } = useWindowDimensions();
  const compact = height < 750;
  return (
    <View style={[s.notice, compact && { marginVertical: 12 }]}>
      <View style={[s.artboard, compact && { height: 145 }]} accessible={false} importantForAccessibility="no-hide-descendants">
        <View style={s.glow} />
        <View style={s.monitorFrame}>
          <View style={s.display}>
            <View style={s.displayTop}>
              <View style={s.dot} /><View style={s.dot} /><View style={s.dot} />
            </View>
            <View style={s.mockPage}>
              <View style={{ flex: 1, gap: 5 }}>
                <View style={s.mockHeading} />
                <View style={s.mockLine} />
                <View style={[s.mockLine, { width: '78%' }]} />
                <View style={s.mockAction} />
              </View>
              <View style={s.mockPicture}><ImageIcon size={25} color={brand.primaryText} /></View>
            </View>
          </View>
          <View style={s.stand} /><View style={s.foot} />
          <View style={s.mockTools}>
            <Type size={14} color={brand.primaryText} />
            <AlignLeft size={14} color={brand.primaryText} />
            <Palette size={14} color={brand.primaryText} />
          </View>
          <MousePointer2 size={29} fill={brand.primaryAction} color={surface.base} strokeWidth={1.6} style={s.cursor} />
        </View>
      </View>
      <View style={[s.noticeCopy, compact && { padding: 14, gap: 10 }]}>
        <Text accessibilityRole="header" style={s.noticeTitle}>Editare doar pe desktop</Text>
        <Text style={s.noticeBody}>Editorul paginii „Despre noi” are multe opțiuni de formatare și aranjare. Pe ecranul telefonului nu le poți vedea și folosi pe toate.</Text>
        <View style={s.instructions}>
          <Text style={s.instructionsTitle}>În aplicația Cubis Shop de pe calculator</Text>
          <View style={s.route}>
            <Palette color={brand.primaryText} size={17} />
            <Text style={s.routeText}>Personalizare</Text>
            <ChevronRight color={text.secondary} size={16} />
            <FilePenLine color={brand.primaryText} size={17} />
            <Text style={s.routeText}>Despre noi</Text>
          </View>
        </View>
        <View style={s.note}>
          <Smartphone size={19} color={brand.primaryText} />
          <Text style={s.noteText}>Tot de acolo poți previzualiza și ajusta pagina pentru telefon.</Text>
        </View>
        <TouchableOpacity style={s.returnButton} accessibilityRole="button" onPress={onBack} activeOpacity={0.78}>
          <ArrowLeft size={18} color={text.onBrand} />
          <Text style={s.returnText}>Înapoi la Personalizare</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  desktopLabel: { fontSize: 10, fontFamily: 'Inter-Medium', color: brand.primaryText },
  notice: { alignSelf: 'center', width: '92%', maxWidth: 480, marginVertical: 20, backgroundColor: surface.base,
    borderRadius: 23, borderWidth: 1, borderColor: border.default, overflow: 'hidden' },
  artboard: { backgroundColor: surface.brandSoft, height: 180, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  glow: { position: 'absolute', width: 255, height: 255, backgroundColor: surface.cyanSoft, borderRadius: 140, top: 16 },
  monitorFrame: { alignItems: 'center', marginTop: 7 },
  display: { width: 168, height: 105, backgroundColor: surface.base, borderWidth: 5, borderColor: '#133a6d', borderRadius: 13, overflow: 'hidden' },
  displayTop: { height: 15, paddingLeft: 8, flexDirection: 'row', alignItems: 'center', backgroundColor: '#eaf2fe', gap: 3 },
  dot: { width: 4, height: 4, backgroundColor: '#a2bee2', borderRadius: 3 },
  mockPage: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, paddingHorizontal: 13 },
  mockHeading: { height: 5, width: '87%', backgroundColor: '#143b6a', borderRadius: 4, marginBottom: 3 },
  mockLine: { height: 3, backgroundColor: '#c4d6ef', borderRadius: 4 },
  mockAction: { height: 9, width: 36, borderRadius: 4, marginTop: 4, backgroundColor: brand.primaryAction },
  mockPicture: { width: 58, height: 54, borderRadius: 9, backgroundColor: surface.brandSoft, alignItems: 'center', justifyContent: 'center' },
  stand: { width: 19, height: 12, backgroundColor: '#4779ac' },
  foot: { width: 68, height: 5, borderRadius: 6, backgroundColor: '#133a6d' },
  mockTools: { position: 'absolute', top: -9, right: -17, flexDirection: 'row', gap: 9, padding: 8, borderRadius: 10,
    backgroundColor: surface.base, borderWidth: 1, borderColor: border.brandSoft, transform: [{rotate:'5deg'}] },
  cursor: { position: 'absolute', left: 47, bottom: 21 },
  noticeCopy: { padding: 19, gap: 14 },
  noticeTitle: { fontSize: 22, lineHeight: 28, textAlign: 'center', letterSpacing: -0.65, fontFamily: 'Inter-SemiBold', color: text.primary },
  noticeBody: { fontSize: 14, lineHeight: 22, textAlign: 'center', color: text.secondary, fontFamily: 'Inter-Regular' },
  instructions: { alignItems: 'center', backgroundColor: surface.brandSoft, borderRadius: 15, paddingVertical: 14, gap: 10, paddingHorizontal: 5 },
  instructionsTitle: { textAlign: 'center', fontSize: 12, lineHeight: 18, fontFamily: 'Inter-Regular', color: text.secondary },
  route: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap' },
  routeText: { fontSize: 13, fontFamily: 'Inter-SemiBold', color: brand.primaryText },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 3 },
  noteText: { flex: 1, color: text.secondary, fontSize: 13, lineHeight: 19, fontFamily: 'Inter-Regular' },
  returnButton: { backgroundColor: brand.primaryAction, borderRadius: 14, gap: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 14 },
  returnText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: text.onBrand },
  menu: { backgroundColor: surface.base, borderRadius: 20 },
  heading: { flexDirection: 'row', alignItems: 'center', paddingRight: 8 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 78, gap: 13, padding: 13 },
  copy: { flex: 1, minWidth: 0 },
  name: { color: text.primary, fontFamily: 'Inter-SemiBold', fontSize: 13 },
  detail: { color: text.secondary, fontFamily: 'Inter-Regular', fontSize: 10, lineHeight: 15, marginTop: 3 },
  tile: { width: 46, height: 46, borderRadius: 15, backgroundColor: surface.brandSoft, alignItems: 'center', justifyContent: 'center' },
  toggle: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  toggleIcon: { backgroundColor: surface.brandSoft, borderRadius: 18, padding: 8 },
  branch: { flexDirection: 'row', alignItems: 'flex-start', marginLeft: 35, marginRight: 13 },
  elbow: { height: 23, width: 18, borderLeftWidth: 1.5, borderBottomWidth: 1.5, borderColor: border.brandSoft, borderBottomLeftRadius: 11 },
  submenu: { flexDirection: 'row', alignItems: 'center', flex: 1, marginLeft: 7, minHeight: 47, backgroundColor: surface.brandSoft, paddingHorizontal: 13, borderRadius: 14, gap: 10 },
  layout: { margin: 14, marginTop: 18, gap: 12, maxWidth: 620 },
  banner: { flexDirection: 'row', alignItems: 'center', borderRadius: 21, paddingHorizontal: 18, paddingVertical: 19, minHeight: 126, backgroundColor: surface.brandSoft, borderWidth: 1, borderColor: border.brandSoft, overflow: 'hidden', gap: 10 },
  title: { color: text.primary, fontFamily: 'Inter-Bold', fontSize: 22, lineHeight: 27, marginTop: 8, letterSpacing: -0.75 },
  halo: { position: 'absolute', backgroundColor: surface.cyanSoft, width: 210, height: 210, right: -54, top: -50, borderRadius: 110 },
  stack: { width: 116, height: 84 },
  paper: { position: 'absolute', top: 4, right: 3, width: 78, height: 62, borderRadius: 12, padding: 5, transform: [{ rotate: '7deg' }], backgroundColor: surface.base, borderWidth: 1, borderColor: border.default },
  square: { top: 38, right: 73, width: 46, height: 46, transform: [{ rotate: '-9deg' }] },
  art: { width: '100%', height: '100%' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 19, borderWidth: 1, borderColor: border.default, padding: 12, backgroundColor: surface.base },
  linkTitle: { fontSize: 16, color: text.primary, fontFamily: 'Inter-Bold', letterSpacing: -0.25 },
  linkDetail: { marginTop: 2, fontSize: 12, lineHeight: 16, color: text.secondary, fontFamily: 'Inter-Regular' },
  next: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: brand.primaryAction, borderRadius: 17 },
});
