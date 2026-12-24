import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ArrowRight, ChevronDown, ChevronRight, Images, GalleryHorizontal, Palette, Truck, PhoneCall } from 'lucide-react-native';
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
  onDelivery: () => void;
  onPhone: () => void;
};

export function BrandingMenu({ expanded, onToggle, onOverview, onLogos, onHero, onWhatsApp, onPhone, onDelivery }: MenuProps) {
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
            <Text style={s.detail}>Logo-uri, bannere, contact și livrare</Text>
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
        inputRange: [0, 1], outputRange: [0, 270],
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
          <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={s.submenu} onPress={onDelivery}>
            <Truck size={18} color={brand.primaryText} />
            <Text style={[s.name, s.copy]}>Livrare și retur</Text>
            <ChevronRight size={17} color={brand.primaryText} />
          </TouchableOpacity>
        </View>
      </Animated.View>
    </View>
  );
}

export function BrandingOverview({ onLogos, onHero, onWhatsApp, onPhone, onDelivery }: Pick<MenuProps, 'onLogos' | 'onHero' | 'onWhatsApp' | 'onPhone' | 'onDelivery'>) {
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
          <Text style={s.linkDetail}>Apel direct și programul de lucru al magazinului.</Text>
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
    </View>
  );
}

const s = StyleSheet.create({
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
