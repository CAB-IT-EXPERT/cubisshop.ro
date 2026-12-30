import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  Easing,
  Keyboard,
  Image,
  Modal,
  PanResponder,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import ShopProductCompliance, { useLegalNotice } from '@/components/ShopProductCompliance';
import ShopCatalogListControls from './ShopCatalogListControls';
import ShopProductAiImport from './ShopProductAiImport';
import { isManufacturerAttribute, productAttributeNames, syncManufacturerAttribute, productFilterGroups, productSorts, type ProductFilters, type ProductSort } from '@/shared/catalog';
import { runWhenIdle } from '@/utils/runWhenIdle';
import * as ImagePicker from 'expo-image-picker';
import {
  AlignLeft, Banknote, Barcode, Bell, Factory, Hash, Layers, Link2, List, MessageCircle,
  MoreVertical, Percent, Ruler, ShieldCheck, Truck, Type, Warehouse, type LucideIcon,
  Check,
  CircleCheck,
  CircleX,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  GripVertical,
  ImagePlus,
  FileText,
  Globe,
  Images,
  Tag,
  Info,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react-native';
import { Colors, Theme } from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { BrandImage } from '@/contexts/BrandingContext';
import { ProductLabel, ProductInput } from '@/components/ShopProductControls';
import { orderStatus } from '@/constants/orderStatus';
import { useFormattingTouches } from './useFormattingGroup';
import RichTextEditor from '@/components/RichTextEditor';
import ShopPagination from '@/components/ShopPagination';
import ShopProductPicture from '@/components/ShopProductPicture';
import VariantEditor, { variantDraft, variantPayload, type VariantDraft } from '@/components/ShopProductVariants';
import ShopProductExportButton from '@/components/ShopProductExportButton';
import { request as requestFilters } from '@/shared/catalog-filters';
import useAndroidSearchBack from '@/hooks/useAndroidSearchBack';
import {
  shopApi,
  SHOP_API_BASE,
  ShopBrand,
  ShopCategory,
  ShopManufacturer,
  ShopProduct,
  ShopProductImage,
  ShopProductManagerBootstrap,
  ShopProductPayload,
  ShopProductQuestion,
  ShopProductReview,
  ShopProductSource,
  ShopProductSpecification,
  ShopProductStats,
  ShopSmartBillSettings,
  ShopSmartBillSkuLookup,
} from '@/services/shopApi';

type EditorImage = ShopProductImage & { key: string; preview_uri: string };
type EditorSpecification = ShopProductSpecification & { key: string };
type EditorQuestion = ShopProductQuestion & { key: string };

const PRODUCT_STEPS = [
  { title: 'Produs', icon: Package },
  { title: 'Preț', icon: Tag },
  { title: 'Imagini', icon: Images },
  { title: 'Detalii', icon: FileText },
  { title: 'Site', icon: Globe },
];

const GALLERY_WIDTH = 164;
const GALLERY_GAP = 10;
const MOBILE_GALLERY_STEP = GALLERY_WIDTH + GALLERY_GAP;
const DETAIL_REVIEWS_PAGE_SIZE = 5;
const smartBillLogo = require('../assets/images/smartbill-logo.png');

function isSmartBillProductLinked(product: Pick<ShopProduct, 'smartbill_link_status' | 'smartbill_product_id'>) {
  return product.smartbill_link_status === 'linked' && Boolean(product.smartbill_product_id);
}

function DraggableGalleryImage({ image, index, total, isMain, onRemove, onMakeMain, onDrop, onDragStateChange }: {
  image: EditorImage;
  index: number;
  total: number;
  isMain: boolean;
  onRemove: () => void;
  onMakeMain: () => void;
  onDrop: (from: number, to: number) => void;
  onDragStateChange: (dragging: boolean) => void;
}) {
  const dragX = useRef(new Animated.Value(0)).current;
  const [dragging, setDragging] = useState(false);
  const indexRef = useRef(index);
  const totalRef = useRef(total);
  const onDropRef = useRef(onDrop);
  const onDragStateRef = useRef(onDragStateChange);
  indexRef.current = index;
  totalRef.current = total;
  onDropRef.current = onDrop;
  onDragStateRef.current = onDragStateChange;

  const finishDrag = (dx: number, shouldReorder: boolean) => {
    const from = indexRef.current;
    const target = shouldReorder ? Math.max(0, Math.min(totalRef.current - 1, from + Math.round(dx / MOBILE_GALLERY_STEP))) : from;
    Animated.spring(dragX, { toValue: 0, useNativeDriver: true, speed: 24, bounciness: 5 }).start(() => {
      setDragging(false);
      onDragStateRef.current(false);
      if (target !== from) onDropRef.current(from, target);
    });
  };

  const panResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) > 6 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
    onMoveShouldSetPanResponderCapture: (_event, gesture) => Math.abs(gesture.dx) > 6 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
    onPanResponderGrant: () => { dragX.stopAnimation(); dragX.setValue(0); setDragging(true); onDragStateRef.current(true); },
    onPanResponderMove: (_event, gesture) => dragX.setValue(gesture.dx),
    onPanResponderRelease: (_event, gesture) => finishDrag(gesture.dx, true),
    onPanResponderTerminate: (_event, gesture) => finishDrag(gesture.dx, false),
    onShouldBlockNativeResponder: () => true,
  })).current;

  return <Animated.View style={[styles.galleryCard, isMain && styles.galleryMain, dragging && styles.galleryDragging, { transform: [{ translateX: dragX }, { scale: dragging ? 1.035 : 1 }] }]}>
    <View style={styles.galleryPhoto}>
      <ShopProductPicture image={image} width={GALLERY_WIDTH - 14} height={134} borderRadius={10} resizeMode="contain" />
      <TouchableOpacity style={styles.galleryRemove} onPress={onRemove} accessibilityRole="button"
        accessibilityLabel={`Șterge fotografia ${index + 1}`} hitSlop={5}>
        <X size={17} color="#485E75" />
      </TouchableOpacity>
    </View>
    <View style={styles.galleryFooter}>
      <View {...panResponder.panHandlers} style={styles.dragHint} accessible accessibilityRole="adjustable"
        accessibilityLabel={`Poziția fotografiei ${index + 1}`} accessibilityValue={{ min: 1, max: total, now: index + 1 }}
        accessibilityActions={[{ name: 'decrement' }, { name: 'increment' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          const target = index + (nativeEvent.actionName === 'increment' ? 1 : -1);
          if (target >= 0 && target < total) onDrop(index, target);
        }}>
        <GripVertical size={17} color="#607995" /><Text style={styles.dragHintText}>{String(index + 1).padStart(2, '0')}</Text>
      </View>
      <TouchableOpacity disabled={isMain} onPress={onMakeMain} style={[styles.makeMain, isMain && styles.makeMainActive]}
        accessibilityRole="button" accessibilityState={{ selected: isMain }}
        accessibilityLabel={isMain ? 'Fotografia principală' : `Alege fotografia ${index + 1} ca principală`}>
        <Star size={15} color={isMain ? '#fff' : '#38536E'} fill={isMain ? '#fff' : 'transparent'} />
        <Text style={[styles.makeMainText, isMain && styles.makeMainTextActive]}>{isMain ? 'Principală' : 'Alege'}</Text>
      </TouchableOpacity>
    </View>
  </Animated.View>;
}

type FormState = {
  id: string | null;
  source_id: string | null;
  source_domain: string;
  name: string;
  slug: string;
  sku: string;
  smartbill_product_id: string;
  smartbill_sku: string;
  smartbill_warehouse_id: string;
  smartbill_warehouse_name: string;
  smartbill_stock_quantity: string;
  smartbill_link_status: 'unlinked' | 'linked' | 'stale' | 'error';
  smartbill_last_synced_at: string;
  smartbill_last_error: string;
  supplier_product_code: string;
  ean: string;
  short_description: string;
  description_title: string;
  description_html: string;
  meta_title: string;
  meta_description: string;
  cost_price: string;
  price: string;
  supplier_base_price: string;
  supplier_price_difference: string;
  discount_type: 'percent' | 'fixed';
  discount_value: string;
  unit_of_measure: string;
  category_id: string | null;
  category_ids: string[];
  manufacturer_id: string | null;
  manufacturer_address: string;
  manufacturer_email: string;
  eu_responsible_person_name: string;
  eu_responsible_person_address: string;
  eu_responsible_person_email: string;
  product_model: string;
  product_identifier: string;
  safety_warnings_ro: string;
  safety_documents: string;
  ce_marking_applicable: boolean | null;
  compliance_documents: string;
  legal_warranty_months: string;
  commercial_warranty_months: string;
  software_updates_until: string;
  repairability_info: string;
  spare_parts_info: string;
  brand_ids: string[];
  stock_mode: 'tracked' | 'unlimited';
  stock_quantity: string;
  supplier_stock_quantity: string;
  accounting_stock_quantity: string;
  low_stock_threshold: string;
  is_active: boolean;
  is_featured: boolean;
  images: EditorImage[];
  options: VariantDraft;
  specifications: EditorSpecification[];
  questions: EditorQuestion[];
};

function emptyForm(): FormState {
  return {
    id: null,
    source_id: null,
    source_domain: 'cubisshop.ro',
    name: '',
    slug: '',
    sku: '',
    smartbill_product_id: '',
    smartbill_sku: '',
    smartbill_warehouse_id: '',
    smartbill_warehouse_name: '',
    smartbill_stock_quantity: '',
    smartbill_link_status: 'unlinked',
    smartbill_last_synced_at: '',
    smartbill_last_error: '',
    supplier_product_code: '',
    ean: '',
    short_description: '',
    description_title: '',
    description_html: '',
    meta_title: '',
    meta_description: '',
    cost_price: '0',
    price: '',
    supplier_base_price: '',
    supplier_price_difference: '',
    discount_type: 'percent',
    discount_value: '',
    unit_of_measure: 'buc',
    category_id: null,
    category_ids: [],
    manufacturer_id: null,
    manufacturer_address: '',
    manufacturer_email: '',
    eu_responsible_person_name: '',
    eu_responsible_person_address: '',
    eu_responsible_person_email: '',
    product_model: '',
    product_identifier: '',
    safety_warnings_ro: '',
    safety_documents: '',
    ce_marking_applicable: null,
    compliance_documents: '',
    legal_warranty_months: '',
    commercial_warranty_months: '',
    software_updates_until: '',
    repairability_info: '',
    spare_parts_info: '',
    brand_ids: [],
    stock_mode: 'tracked',
    stock_quantity: '0',
    supplier_stock_quantity: '0',
    accounting_stock_quantity: '0',
    low_stock_threshold: '3',
    is_active: true,
    is_featured: false,
    images: [],
    options: variantDraft(),
    specifications: [],
    questions: [],
  };
}

function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 200);
}

function generatedMetaTitle(name: string) {
  const cleanName = name.trim().replace(/\s+/g, ' ');
  return cleanName ? `${cleanName} | Cubis Shop`.slice(0, 180) : '';
}

function generatedMetaDescription(name: string, shortDescription = '') {
  const cleanDescription = shortDescription.trim().replace(/\s+/g, ' ');
  if (cleanDescription) return cleanDescription.slice(0, 320);
  const cleanName = name.trim().replace(/\s+/g, ' ');
  return cleanName ? `Descoperă ${cleanName} la Cubis Shop. Vezi detaliile produsului, prețul și disponibilitatea actualizată.`.slice(0, 320) : '';
}

function money(value: number) {
  return new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value) + ' lei';
}

const DETAIL_SALES_PAGE_SIZE = 5;
type ProductManagerSnapshot = { data: ShopProductManagerBootstrap; cachedAt: number };
const PRODUCT_MANAGER_SNAPSHOT_TTL_MS = 30_000;
const PRODUCT_MANAGER_SNAPSHOT_TOKEN_LIMIT = 2;
const productManagerSnapshots = new Map<string, ProductManagerSnapshot>();
const defaultProductUi = { token: '', query: '', page: 1, pageSize: 10, scrollY: 0, sort: 'default' as ProductSort, filters: {} as ProductFilters };
let persistedProductManagerUi = { ...defaultProductUi };

function readProductManagerSnapshot(token: string) {
  if (!token) return undefined;
  const snapshot = productManagerSnapshots.get(token);
  if (!snapshot) return undefined;
  productManagerSnapshots.delete(token);
  productManagerSnapshots.set(token, snapshot);
  return snapshot;
}

function rememberProductManagerSnapshot(token: string, bootstrap: ShopProductManagerBootstrap) {
  if (!token) return;
  productManagerSnapshots.delete(token);
  while (productManagerSnapshots.size >= PRODUCT_MANAGER_SNAPSHOT_TOKEN_LIMIT) {
    const oldestToken = productManagerSnapshots.keys().next().value;
    if (!oldestToken) break;
    productManagerSnapshots.delete(oldestToken);
  }
  productManagerSnapshots.set(token, { data: bootstrap, cachedAt: Date.now() });
}

export default function ShopProductsManager({ onOpenOrder, header, bottomInset = 0 }: { onOpenOrder?: (orderId: string) => void; header?: React.ReactNode; bottomInset?: number }) {
  const { token, user } = useAuth();
  const insets = useSafeAreaInsets();
  const { width: viewportWidth } = useWindowDimensions();
  const detailImageWidth = Math.min(420, Math.max(250, viewportWidth - 44));
  const detailImageHeight = Math.min(220, Math.round(detailImageWidth * 0.52));
  const initialUi = useMemo(() => persistedProductManagerUi.token === token ? persistedProductManagerUi : defaultProductUi, [token]);
  const initialSnapshot = useMemo(() => {
    if (initialUi.query.trim() || initialUi.page !== 1 || initialUi.pageSize !== 10 || initialUi.sort !== 'default' || Object.keys(initialUi.filters).length) return;
    return readProductManagerSnapshot(token || '');
  }, [initialUi, token]);
  const initialBootstrap = initialSnapshot?.data;
  const [products, setProducts] = useState<ShopProduct[]>(() => initialBootstrap?.products || []);
  const [categories, setCategories] = useState<ShopCategory[]>(() => initialBootstrap?.categories || []);
  const [brands, setBrands] = useState<ShopBrand[]>(() => initialBootstrap?.brands || []);
  const [manufacturers, setManufacturers] = useState<ShopManufacturer[]>(() => initialBootstrap?.manufacturers || []);
  const [sources, setSources] = useState<ShopProductSource[]>(() => initialBootstrap?.sources || []);
  const [query, setQuery] = useState(initialUi.query);
  const [page, setPage] = useState(initialUi.page);
  const [pageSize, setPageSize] = useState(initialUi.pageSize);
  const [sort, setSort] = useState(initialUi.sort);
  const [filters, setFilters] = useState(initialUi.filters);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const groups = useMemo(() => productFilterGroups({ categories, brands, manufacturers, sources }), [categories, brands, manufacturers, sources]);
  const narrowed = Boolean(query.trim() || Object.keys(filters).length);
  const productList = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const goToPage = (next: number) => {
    setPage(next);
    productList.current?.scrollTo({ y: 0, animated: false });
  };
  const resetList = () => { setFilters({}); setSort('default'); setQuery(''); goToPage(1); };
  const [productTotal, setProductTotal] = useState(initialBootstrap?.total || initialBootstrap?.products.length || 0);
  const [catalogTotal, setCatalogTotal] = useState(initialBootstrap?.catalog_total ?? initialBootstrap?.total ?? 0);
  const [loading, setLoading] = useState(!initialBootstrap);
  const [listRefreshing, setListRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingMode, setSavingMode] = useState<'create' | 'edit'>('create');
  const [error, setError] = useState('');
  const [editorVisible, setEditorVisible] = useState(false);
  const [editorStep, setEditorStep] = useState(0);
  const [attributeNames, setAttributeNames] = useState(() => productAttributeNames());
  const specificationInputs = useRef(new Map<string, React.ComponentRef<typeof TextInput>>());
  const nextSpec = useRef(0);
  useEffect(() => {
    if (!editorVisible || editorStep !== 3 || !token) return;
    let active = true;
    requestFilters({base:SHOP_API_BASE,token},{source:'cubis-filters',type:'names'}).then(reply => {
      if (active) setAttributeNames(productAttributeNames(reply?.names));
    });
    return () => { active = false; };
  }, [editorVisible, editorStep, token]);
  const formattingTouches = useFormattingTouches();
  const editorScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const selectStep = (step: number) => {
    Keyboard.dismiss();
    setEditorStep(step);
    editorScroll.current?.scrollTo({ y: 0, animated: false });
  };
  const [editorLoading, setEditorLoading] = useState(false);
  const [detailTab, setDetailTab] = useState(0);
  const [detailVisible, setDetailVisible] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<ShopProductStats | null>(null);
  const [detailSalesPage, setDetailSalesPage] = useState(1);
  const [detailReviewPage, setDetailReviewPage] = useState(1);
  const [reviewReplies, setReviewReplies] = useState<Record<string, string>>({});
  const [galleryDragging, setGalleryDragging] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);
  const [metaTitleTouched, setMetaTitleTouched] = useState(false);
  const [metaDescriptionTouched, setMetaDescriptionTouched] = useState(false);
  const [slugAvailability, setSlugAvailability] = useState<{ status: 'idle' | 'checking' | 'available' | 'unavailable' | 'error'; slug: string; message: string }>({ status: 'idle', slug: '', message: 'Adresa se verifică automat.' });
  const [form, setForm] = useState<FormState>(emptyForm);
  const notice = useLegalNotice(editorVisible, form.id, token);
  const [smartBillSettings, setSmartBillSettings] = useState<ShopSmartBillSettings | null>(null);
  const [smartBillLookup, setSmartBillLookup] = useState<ShopSmartBillSkuLookup | null>(null);
  const [smartBillLookupBusy, setSmartBillLookupBusy] = useState(false);
  const [smartBillLookupError, setSmartBillLookupError] = useState('');
  const smartBillLookupSequence = useRef(0);
  const slugLookupSequence = useRef(0);
  const requestSequence = useRef(0);
  const metadata = useRef<Pick<ShopProductManagerBootstrap, 'categories' | 'brands' | 'manufacturers' | 'sources'> | undefined>(initialBootstrap);
  const hasLoaded = useRef(Boolean(initialBootstrap));
  const initialLoadEffect = useRef(true);
  const previousQuery = useRef(query);
  const clearSearch = useCallback(() => { setQuery(''); setPage(1); productList.current?.scrollTo({ y: 0, animated: false }); }, []);
  useAndroidSearchBack(query, clearSearch);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const refreshSmartBillSettings = () => shopApi.getSmartBillSettings(token)
      .then((next) => { if (active) setSmartBillSettings(next); })
      .catch(() => undefined);
    void refreshSmartBillSettings();
    const timer = setInterval(() => void refreshSmartBillSettings(), 5 * 60 * 1000);
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void refreshSmartBillSettings();
    });
    return () => {
      active = false;
      clearInterval(timer);
      subscription.remove();
    };
  }, [token]);

  useEffect(() => {
    const sku = form.sku.trim();
    const warehouseId = form.smartbill_warehouse_id;
    const sequence = ++smartBillLookupSequence.current;
    if (!editorVisible || editorLoading || !token || !smartBillSettings?.read_enabled || !sku) {
      setSmartBillLookup(null);
      setSmartBillLookupBusy(false);
      setSmartBillLookupError('');
      return;
    }
    setSmartBillLookupBusy(true);
    setSmartBillLookupError('');
    const timer = setTimeout(() => {
      shopApi.lookupSmartBillSku(token, sku, warehouseId).then((result) => {
        if (sequence !== smartBillLookupSequence.current) return;
        setSmartBillLookup(result);
        setSmartBillLookupError('');
      }).catch(() => {
        if (sequence !== smartBillLookupSequence.current) return;
        setSmartBillLookup(null);
        setSmartBillLookupError('Nu am putut contacta SmartBill. Verifică conexiunea și încearcă din nou.');
      }).finally(() => {
        if (sequence === smartBillLookupSequence.current) setSmartBillLookupBusy(false);
      });
    }, 450);
    return () => clearTimeout(timer);
  }, [editorLoading, editorVisible, form.sku, form.smartbill_warehouse_id, smartBillSettings?.read_enabled, token]);

  useEffect(() => {
    const slug = slugify(form.slug);
    const sequence = ++slugLookupSequence.current;
    if (!editorVisible || editorLoading || !token || !slug) {
      setSlugAvailability({ status: 'idle', slug, message: slug ? 'Adresa se verifică automat.' : 'Scrie numele pentru a genera adresa.' });
      return;
    }
    setSlugAvailability({ status: 'checking', slug, message: `Verificăm „${slug}”…` });
    const timer = setTimeout(() => {
      shopApi.checkProductSlug(token, slug, form.id || '').then((result) => {
        if (sequence !== slugLookupSequence.current) return;
        setSlugAvailability(result.available
          ? { status: 'available', slug: result.slug, message: `Adresa „${result.slug}” este disponibilă.` }
          : { status: 'unavailable', slug: result.slug, message: `Adresa „${result.slug}” este deja folosită de alt produs.` });
      }).catch(() => {
        if (sequence !== slugLookupSequence.current) return;
        setSlugAvailability({ status: 'error', slug, message: 'Nu am putut verifica adresa. Încearcă din nou.' });
      });
    }, 420);
    return () => clearTimeout(timer);
  }, [editorLoading, editorVisible, form.id, form.slug, token]);

  useEffect(() => {
    persistedProductManagerUi = { token: token || '', query, page, pageSize, sort, filters,
      scrollY: persistedProductManagerUi.token === token ? persistedProductManagerUi.scrollY : 0 };
  }, [page, pageSize, query, sort, filters, token]);

  const load = useCallback(async (
    quiet = false,
    request: { page?: number; pageSize?: number; query?: string; includeMetadata?: boolean; silent?: boolean } = {},
  ) => {
    if (!token) return;
    const sequence = ++requestSequence.current;
    if (!quiet) setLoading(true);
    else setListRefreshing(true);
    if (!request.silent) setError('');
    try {
      const requestedPage = request.page ?? 1;
      const requestedPageSize = request.pageSize ?? 10;
      const requestedQuery = request.query?.trim() || '';
      const includeMetadata = request.includeMetadata || !metadata.current;
      const bootstrap = await shopApi.loadProductManager(token, {
        page: requestedPage,
        page_size: requestedPageSize,
        q: requestedQuery, sort, filters, include_metadata: includeMetadata,
      });
      if (sequence !== requestSequence.current) return;
      if (!bootstrap.product_filters_version && (sort !== 'default' || Object.keys(filters).length)) {
        throw new Error('Actualizează API-ul magazinului pentru a folosi filtrele și sortarea.');
      }
      if (includeMetadata) {
        const { categories, brands, manufacturers, sources } = bootstrap;
        metadata.current = { categories, brands, manufacturers, sources };
        setCategories(categories);
        setBrands(brands);
        setManufacturers(manufacturers);
        setSources(sources);
        setCatalogTotal(bootstrap.catalog_total ?? bootstrap.total);
        productManagerSnapshots.delete(token);
      }
      if (!requestedQuery && requestedPage === 1 && requestedPageSize === 10 && sort === 'default' && !Object.keys(filters).length) {
        rememberProductManagerSnapshot(token, { ...bootstrap, ...metadata.current });
      }
      if (bootstrap.page && bootstrap.page !== requestedPage) setPage(bootstrap.page);
      setProducts(bootstrap.products);
      setProductTotal(bootstrap.total ?? bootstrap.products.length);
      setError('');
      return bootstrap;
    } catch (loadError) {
      if (sequence === requestSequence.current && !request.silent) setError(loadError instanceof Error ? loadError.message : 'Produsele nu au putut fi incarcate.');
      return undefined;
    } finally {
      if (sequence === requestSequence.current) {
        hasLoaded.current = true;
        setLoading(false);
        setListRefreshing(false);
      }
    }
  }, [token, sort, filters]);

  useEffect(() => {
    const firstRun = initialLoadEffect.current;
    // Invalidate immediately, even while the next keystroke is still being debounced.
    const invalidateRequest = () => { requestSequence.current += 1; };
    const typing = previousQuery.current !== query && query.trim();
    previousQuery.current = query;
    initialLoadEffect.current = false;
    if (firstRun && initialSnapshot) {
      if (Date.now() - initialSnapshot.cachedAt <= PRODUCT_MANAGER_SNAPSHOT_TTL_MS) return invalidateRequest;
      let interactionTask: ReturnType<typeof runWhenIdle> | null = null;
      const frame = requestAnimationFrame(() => {
        interactionTask = runWhenIdle(() => {
          void load(true, {
            page,
            pageSize,
            query,
            includeMetadata: true,
            silent: true,
          });
        });
      });
      return () => {
        cancelAnimationFrame(frame);
        interactionTask?.cancel();
        invalidateRequest();
      };
    }
    const timeout = setTimeout(() => {
      void load(hasLoaded.current, {
        page,
        pageSize,
        query,
      });
    }, typing ? 220 : 0);
    return () => { clearTimeout(timeout); invalidateRequest(); };
  }, [initialSnapshot, load, page, pageSize, query]);

  const filtered = products;
  const safePage = Math.min(page, Math.max(1, Math.ceil(productTotal / pageSize)));
  const pagedProducts = products;
  const detailSalesTotal = detail?.orders.length || 0;
  const detailSalesSafePage = Math.min(detailSalesPage, Math.max(1, Math.ceil(detailSalesTotal / DETAIL_SALES_PAGE_SIZE)));
  const pagedDetailSales = detail?.orders.slice((detailSalesSafePage - 1) * DETAIL_SALES_PAGE_SIZE, detailSalesSafePage * DETAIL_SALES_PAGE_SIZE) || [];
  const detailReviewTotal = detail?.reviews.length || 0;
  const detailReviewSafePage = Math.min(detailReviewPage, Math.max(1, Math.ceil(detailReviewTotal / DETAIL_REVIEWS_PAGE_SIZE)));
  const pagedDetailReviews = detail?.reviews.slice((detailReviewSafePage - 1) * DETAIL_REVIEWS_PAGE_SIZE, detailReviewSafePage * DETAIL_REVIEWS_PAGE_SIZE) || [];
  const normalizedFormName = form.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ro-RO');
  const duplicateProductName = normalizedFormName
    ? products.find((product) => product.id !== form.id && product.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ro-RO') === normalizedFormName)
    : undefined;

  const patchForm = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };
  const manufacturerName = (id: string | null) => manufacturers.find(row => row.id === id)?.name || '';
  const selectManufacturer = (id: string | null) => {
    setForm(current => ({
      ...current, manufacturer_id: id,
      specifications: syncManufacturerAttribute(current.specifications, manufacturerName(current.manufacturer_id), manufacturerName(id)),
    }));
  };
  const addSpecification = (label: string) => {
    const isMaker = isManufacturerAttribute(label);
    const existing = isMaker && form.specifications.find(row => isManufacturerAttribute(row.label));
    if (existing) {
      specificationInputs.current.get(existing.key)?.focus();
      return;
    }
    if (form.specifications.length >= 60) return Alert.alert('Specificații', 'Ai atins limita de 60 de specificații.');
    const newItem = { key: 'new-spec-' + (++nextSpec.current), group: 'Caracteristici generale', label, value: isMaker ? manufacturerName(form.manufacturer_id) : '' };
    patchForm('specifications', [newItem, ...form.specifications]);
    if (isMaker) requestAnimationFrame(() => specificationInputs.current.get(newItem.key)?.focus());
  };

  const resetEditor = () => {
    setEditorVisible(false);
    setEditorLoading(false);
    setGalleryDragging(false);
    setSlugTouched(false);
    setMetaTitleTouched(false);
    setMetaDescriptionTouched(false);
    setSlugAvailability({ status: 'idle', slug: '', message: 'Adresa se verifică automat.' });
    setSmartBillLookup(null);
    setSmartBillLookupBusy(false);
    setSmartBillLookupError('');
    setForm(emptyForm());
  };

  const openNew = () => {
    setEditorStep(0);
    const next = emptyForm();
    setForm(next);
    setSlugTouched(false);
    setMetaTitleTouched(false);
    setMetaDescriptionTouched(false);
    setEditorLoading(false);
    setEditorVisible(true);
  };

  const openEdit = async (product: ShopProduct) => {
    setEditorStep(0);
    if (!token) return;
    // Open first, then hydrate the large editor payload in the background. A
    // product can contain long HTML, many images, specs and FAQ entries, so
    // waiting before showing the modal made the button look frozen.
    setForm({ ...emptyForm(), id: product.id, name: product.name });
    setEditorLoading(true);
    setEditorVisible(true);
    try {
      const full = await shopApi.getProduct(token, product.id);
      setForm({
        id: full.id,
        source_id: full.source_id,
        source_domain: full.source_domain || 'cubisshop.ro',
        name: full.name,
        slug: full.slug,
        sku: full.sku || '',
        smartbill_product_id: full.smartbill_product_id || '',
        smartbill_sku: full.smartbill_sku || '',
        smartbill_warehouse_id: full.smartbill_warehouse_id || '',
        smartbill_warehouse_name: full.smartbill_warehouse_name || '',
        smartbill_stock_quantity: full.smartbill_stock_quantity == null ? '' : String(full.smartbill_stock_quantity),
        smartbill_link_status: full.smartbill_link_status || 'unlinked',
        smartbill_last_synced_at: full.smartbill_last_synced_at || '',
        smartbill_last_error: full.smartbill_last_error || '',
        supplier_product_code: full.supplier_product_code || '',
        ean: full.ean || '',
        short_description: full.short_description || '',
        description_title: full.description_title || '',
        description_html: full.description_html || '',
        meta_title: full.meta_title || generatedMetaTitle(full.name),
        meta_description: full.meta_description || generatedMetaDescription(full.name, full.short_description || ''),
        cost_price: String(full.cost_price || 0),
        price: String(full.price),
        supplier_base_price: full.supplier_base_price == null ? '' : String(full.supplier_base_price),
        supplier_price_difference: full.supplier_price_difference == null ? '' : String(full.supplier_price_difference),
        discount_type: full.discount_type || 'percent',
        discount_value: full.discount_value ? String(full.discount_value) : '',
        unit_of_measure: full.unit_of_measure || 'buc',
        category_id: full.category_id,
        category_ids: full.category_ids?.length ? full.category_ids : (full.category_id ? [full.category_id] : []),
        manufacturer_id: full.manufacturer_id,
        manufacturer_address: full.manufacturer_address || '',
        manufacturer_email: full.manufacturer_email || '',
        eu_responsible_person_name: full.eu_responsible_person_name || '',
        eu_responsible_person_address: full.eu_responsible_person_address || '',
        eu_responsible_person_email: full.eu_responsible_person_email || '',
        product_model: full.product_model || '',
        product_identifier: full.product_identifier || '',
        safety_warnings_ro: full.safety_warnings_ro || '',
        safety_documents: (full.safety_documents || []).join('\n'),
        ce_marking_applicable: full.ce_marking_applicable ?? null,
        compliance_documents: (full.compliance_documents || []).join('\n'),
        legal_warranty_months: full.legal_warranty_months == null ? '' : String(full.legal_warranty_months),
        commercial_warranty_months: full.commercial_warranty_months == null ? '' : String(full.commercial_warranty_months),
        software_updates_until: full.software_updates_until || '',
        repairability_info: full.repairability_info || '',
        spare_parts_info: full.spare_parts_info || '',
        brand_ids: full.brand_ids || [],
        stock_mode: full.stock_mode,
        stock_quantity: String(full.stock_quantity),
        supplier_stock_quantity: String(full.supplier_stock_quantity || 0),
        accounting_stock_quantity: String(full.accounting_stock_quantity || 0),
        low_stock_threshold: String(full.low_stock_threshold),
        is_active: full.is_active,
        is_featured: full.is_featured,
        options: variantDraft(full.variants),
        images: (full.images || []).map((image, index) => ({ ...image, key: image.id || `existing-${index}`, preview_uri: image.url || '' })),
        specifications: (full.specifications || []).map((item, index) => ({ ...item, key: `spec-${index}-${Date.now()}` })),
        questions: (full.questions || []).map((item, index) => ({ ...item, key: `question-${index}-${Date.now()}` })),
      });
      setSlugTouched(Boolean(full.slug));
      setMetaTitleTouched(Boolean(full.meta_title?.trim()));
      setMetaDescriptionTouched(Boolean(full.meta_description?.trim()));
    } catch (editError) {
      Alert.alert('Produs indisponibil', editError instanceof Error ? editError.message : 'Nu s-a putut deschide produsul.');
      resetEditor();
    } finally {
      setEditorLoading(false);
    }
  };

  const openDetail = async (product: ShopProduct) => {
    if (!token) return;
    setDetailTab(0);
    setDetailVisible(true);
    setDetailLoading(true);
    setDetail(null);
    setDetailSalesPage(1);
    setDetailReviewPage(1);
    try {
      const next = await shopApi.getProductStats(token, product.id);
      setDetail(next);
      setReviewReplies(Object.fromEntries(next.reviews.map((review) => [review.id, review.admin_reply || ''])));
    } catch (detailError) {
      Alert.alert('Fisa indisponibila', detailError instanceof Error ? detailError.message : 'Nu s-a putut deschide fisa produsului.');
      setDetailVisible(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    setDetailVisible(false);
    setTimeout(() => {
      setDetail(null);
      setReviewReplies({});
    }, 40);
  };

  const closeEditor = () => {
    if (saving || editorLoading) return;
    resetEditor();
  };

  const refreshDetail = async () => {
    if (!token || !detail) return;
    const next = await shopApi.getProductStats(token, detail.product.id);
    setDetail(next);
    setReviewReplies(Object.fromEntries(next.reviews.map((review) => [review.id, review.admin_reply || ''])));
  };

  const saveReviewReply = async (review: ShopProductReview) => {
    if (!token) return;
    try {
      await shopApi.replyProductReview(token, review.id, reviewReplies[review.id] || '');
      await refreshDetail();
    } catch (replyError) {
      Alert.alert('Raspuns nesalvat', replyError instanceof Error ? replyError.message : 'Incearca din nou.');
    }
  };

  const removeReview = (review: ShopProductReview) => {
    if (!token) return;
    Alert.alert('Stergi recenzia?', 'Recenzia nu va mai fi vizibila pe site.', [
      { text: 'Renunta', style: 'cancel' },
      { text: 'Sterge', style: 'destructive', onPress: async () => { await shopApi.deleteProductReview(token, review.id); await refreshDetail(); } },
    ]);
  };

  const pickPhotos = async (remaining:number) => {
    if (remaining <= 0) {
      Alert.alert('Limita atinsa', 'Poti incarca maximum 12 imagini pentru un produs.');
      return;
    }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Acces necesar', 'Permite accesul la fotografii pentru a incarca imaginile produsului.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: remaining,
      orderedSelection: true,
      quality: 0.72,
      base64: true,
    });
    if (result.canceled) return;
    const added: EditorImage[] = result.assets
      .filter((asset) => Boolean(asset.base64))
      .slice(0, remaining)
      .map((asset, index) => ({
        key: `new-${Date.now()}-${index}`,
        preview_uri: asset.uri,
        base64: `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`,
        alt_text: form.name || 'Produs Cubis Shop',
      }));
    return added;
  };
  const chooseImages = async () => {
    const added = await pickPhotos(12 - form.images.length);
    if (added) patchForm('images', [...form.images, ...added]);
  };

  const reorderImages = (index: number, nextIndex: number) => {
    if (nextIndex < 0 || nextIndex >= form.images.length || index === nextIndex) return;
    const next = [...form.images];
    const [selected] = next.splice(index, 1);
    next.splice(nextIndex, 0, selected);
    patchForm('images', next);
  };

  const makePrimary = (index: number) => {
    if (index === 0) return;
    const next = [...form.images];
    const [selected] = next.splice(index, 1);
    next.unshift(selected);
    patchForm('images', next);
  };

  const save = async () => {
    if (!token || saving) return;
    if (duplicateProductName) {
      selectStep(0);
      Alert.alert('Produs deja existent', 'Acest nume de produs exista deja. Alege un nume diferit.');
      return;
    }
    if (!form.name.trim() || !form.slug.trim() || !form.price.trim()) {
      const needsName = !form.name.trim() || !form.slug.trim();
      selectStep(needsName ? 0 : 1);
      Alert.alert('Câmp obligatoriu', needsName ? 'Completează numele produsului și adresa paginii.' : 'Completează prețul de vânzare.');
      return;
    }
    try {
      const checkedSlug = await shopApi.checkProductSlug(token, form.slug, form.id || '');
      if (!checkedSlug.available) {
        selectStep(0);
        setSlugAvailability({ status: 'unavailable', slug: checkedSlug.slug, message: `Adresa „${checkedSlug.slug}” este deja folosită de alt produs.` });
        Alert.alert('Adresă indisponibilă', 'Alege o altă adresă pentru produs.');
        return;
      }
      setSlugAvailability({ status: 'available', slug: checkedSlug.slug, message: `Adresa „${checkedSlug.slug}” este disponibilă.` });
    } catch {
      setSlugAvailability({ status: 'error', slug: form.slug, message: 'Nu am putut verifica adresa. Încearcă din nou.' });
      Alert.alert('Verificare indisponibilă', 'Nu am putut confirma disponibilitatea adresei. Încearcă din nou.');
      return;
    }
    const price = Number(form.price.replace(',', '.'));
    const costPrice = Number(form.cost_price.replace(',', '.'));
    const discountText = form.discount_value || '';
    const discount = discountText.trim() ? Number(discountText.replace(',', '.')) : 0;
    const discountType = form.discount_type || 'percent';
    const invalidDiscount = discountType === 'percent' ? discount >= 100 : discount >= price;
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(costPrice) || costPrice < 0 || !Number.isFinite(discount) || discount < 0 || (discount > 0 && invalidDiscount)) {
      selectStep(1);
      Alert.alert('Valori invalide', 'Verifica pretul si reducerea produsului.');
      return;
    }
    const salePrice = discount > 0
      ? Math.round((discountType === 'percent' ? price * (1 - discount / 100) : price - discount) * 100) / 100
      : null;
    const payload: ShopProductPayload = {
      category_id: form.category_id,
      category_ids: form.category_ids,
      manufacturer_id: form.manufacturer_id,
      brand_ids: form.brand_ids,
      sku: form.sku.trim(),
      supplier_product_code: form.supplier_product_code.trim(),
      ean: form.ean.trim(),
      source_domain: form.source_domain,
      source_id: form.source_id,
      source_url: '',
      name: form.name.trim(),
      slug: form.slug.trim(),
      short_description: form.short_description.trim(),
      description_title: form.description_title.trim(),
      description_html: form.description_html,
      meta_title: form.meta_title.trim(),
      meta_description: form.meta_description.trim(),
      cost_price: costPrice,
      price,
      sale_price: salePrice,
      discount_type: discountType,
      discount_value: discount || null,
      discount_percent: discountType === 'percent' ? discount || null : null,
      currency: 'RON',
      unit_of_measure: form.unit_of_measure.trim() || 'buc',
      stock_mode: form.stock_mode,
      stock_quantity: Math.max(0, Number.parseInt(form.stock_quantity || '0', 10) || 0),
      is_accounting_stock_tracked: false,
      low_stock_threshold: Math.max(0, Number.parseInt(form.low_stock_threshold || '0', 10) || 0),
      is_active: form.is_active,
      is_featured: form.is_featured,
      images: form.images.map(({ id, base64, alt_text }, index) => ({ id, base64, alt_text: alt_text || form.name.trim(), sort_order: index })),
      specifications: form.specifications.map(({ group, label, value }) => ({ group: group.trim(), label: label.trim(), value: value.trim() })),
      questions: form.questions.map(({ question, answer }) => ({ question: question.trim(), answer: answer.trim() })),
      manufacturer_address: form.manufacturer_address.trim(),
      manufacturer_email: form.manufacturer_email.trim(),
      eu_responsible_person_name: form.eu_responsible_person_name.trim(),
      eu_responsible_person_address: form.eu_responsible_person_address.trim(),
      eu_responsible_person_email: form.eu_responsible_person_email.trim(),
      product_model: form.product_model.trim(),
      product_identifier: form.product_identifier.trim(),
      safety_warnings_ro: form.safety_warnings_ro.trim(),
      safety_documents: form.safety_documents.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
      ce_marking_applicable: form.ce_marking_applicable,
      compliance_documents: form.compliance_documents.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
      legal_warranty_months: form.legal_warranty_months.trim() ? Math.max(0, Number.parseInt(form.legal_warranty_months, 10) || 0) : null,
      commercial_warranty_months: form.commercial_warranty_months.trim() ? Math.max(0, Number.parseInt(form.commercial_warranty_months, 10) || 0) : null,
      software_updates_until: form.software_updates_until.trim() || null,
      repairability_info: form.repairability_info.trim(),
      spare_parts_info: form.spare_parts_info.trim(),
    };
    setSavingMode(form.id ? 'edit' : 'create');
    setSaving(true);
    try {
      const selectedWarehouseId = form.smartbill_warehouse_id.trim();
      payload.variant_warehouse_id = selectedWarehouseId;
      try {
        payload.variants = variantPayload(form.options, form.images, selectedWarehouseId);
      } catch (error) {
        selectStep(2);
        throw error;
      }
      const smartBillAssociationRequested = Boolean(selectedWarehouseId);
      if (smartBillAssociationRequested && (
        smartBillLookup?.status !== 'verified'
        || !smartBillLookup.match?.id
        || form.sku.trim().toLocaleUpperCase('ro-RO') !== smartBillLookup.sku.trim().toLocaleUpperCase('ro-RO')
      )) {
        selectStep(0);
        throw new Error('Așteaptă verificarea SKU-ului în SmartBill înainte de salvare. Asocierea nu poate rămâne neconfirmată.');
      }
      let saved = form.id
        ? await shopApi.updateProduct(token, form.id, payload)
        : await shopApi.createProduct(token, payload);
      setForm((current) => ({ ...current, id: saved.id }));
      if (smartBillAssociationRequested) {
        try {
          const linkResult = await shopApi.linkProductSmartBill(token, saved.id, saved.sku || smartBillLookup!.sku, selectedWarehouseId);
          if (!linkResult.success || linkResult.status !== 'linked') throw new Error('API-ul nu a confirmat asocierea.');
          saved = await shopApi.getProduct(token, saved.id);
          const associationPersisted = saved.smartbill_link_status === 'linked'
            && Boolean(saved.smartbill_product_id)
            && String(saved.smartbill_sku || '').trim() === String(saved.sku || '').trim()
            && String(saved.smartbill_warehouse_id || '').trim() === selectedWarehouseId;
          if (!associationPersisted) throw new Error('Verificarea finală a produsului nu conține asocierea salvată.');
        } catch (linkError) {
          throw new Error(`Produsul a fost salvat, dar asocierea SmartBill nu a fost confirmată: ${linkError instanceof Error ? linkError.message : 'eroare necunoscută'}`);
        }
      }
      const noticeWarning = await notice.save(saved.id);
      resetEditor();
      productManagerSnapshots.delete(token);
      await load(true, { page, pageSize, query, includeMetadata: true });
      const saveWarnings = noticeWarning ? [noticeWarning] : [];
      if (saved.stripe_sync_status === 'error') {
        saveWarnings.push(`Stripe: ${saved.stripe_sync_error || 'sincronizarea va trebui reincercata.'}`);
      }
      if (saved.seo_page && !saved.seo_page.success) {
        saveWarnings.push(`Pagina Google: ${saved.seo_page.error || 'generarea trebuie reincercata.'}`);
      }
      if (saved.newsletter_notification?.failed) {
        saveWarnings.push(`Newsletter: ${saved.newsletter_notification.failed} ${saved.newsletter_notification.failed === 1 ? 'e-mail nu a putut fi trimis' : 'e-mailuri nu au putut fi trimise'}. Detaliile apar in tabul Abonati newsletter.`);
      }
      if (saveWarnings.length) {
        Alert.alert('Produs salvat in catalog', `Produsul este salvat, dar exista avertizari:\n\n${saveWarnings.join('\n')}`);
      }
    } catch (saveError) {
      Alert.alert('Nu s-a putut salva', saveError instanceof Error ? saveError.message : 'Incearca din nou.');
    } finally {
      setSaving(false);
    }
  };

  const removeProduct = (product: ShopProduct) => {
    if (!token) return;
    Alert.alert('Stergi produsul definitiv?', `„${product.name}” va fi eliminat din catalog, iar toate pozele incarcate pentru el vor fi sterse de pe server.`, [
      { text: 'Renunta', style: 'cancel' },
      {
        text: 'Sterge', style: 'destructive', onPress: async () => {
          try {
            const result = await shopApi.deleteProduct(token, product.id);
            if (!result.success || result.deleted_id !== product.id) throw new Error('Serverul nu a confirmat stergerea produsului.');
            setProducts((current) => current.filter((item) => item.id !== product.id));
            productManagerSnapshots.delete(token);
            const refreshed = await load(true, { page, pageSize, query, includeMetadata: true });
            if (refreshed?.products.some((item) => item.id === product.id)) throw new Error('Produsul apare inca in catalog dupa stergere. Reincarca si incearca din nou.');
          }
          catch (deleteError) { Alert.alert('Nu s-a putut sterge', deleteError instanceof Error ? deleteError.message : 'Incearca din nou.'); }
        },
      },
    ]);
  };

  const priceValue = Number(form.price.replace(',', '.')) || 0;
  const isBoomagProduct = form.source_domain.trim().toLowerCase() === 'boomag.ro';
  const supplierBasePriceValue = form.supplier_base_price.trim() === '' ? null : Number(form.supplier_base_price.replace(',', '.'));
  const commercialDifferenceValue = supplierBasePriceValue === null || !Number.isFinite(supplierBasePriceValue)
    ? null
    : (priceValue <= 0 ? 0 : Math.round((priceValue - supplierBasePriceValue) * 100) / 100);
  const discountType = form.discount_type || 'percent';
  const discountValue = Number((form.discount_value || '').replace(',', '.')) || 0;
  const reducedPrice = discountValue > 0
    ? Math.max(0, discountType === 'percent' ? priceValue * (1 - discountValue / 100) : priceValue - discountValue)
    : null;
  const seoTitle = form.meta_title.trim() || form.name.trim() || 'Titlul produsului';
  const seoDescription = form.meta_description.trim() || form.short_description.trim() || 'Descrierea produsului va apărea aici.';
  const smartBillSku = form.sku.trim();
  const smartBillLookupMatchesSku = Boolean(smartBillSku && smartBillLookup?.sku.trim().toLocaleUpperCase('ro-RO') === smartBillSku.toLocaleUpperCase('ro-RO'));
  const smartBillSkuState: 'idle' | 'checking' | 'verified' | 'not_found' | 'ambiguous' | 'disabled' | 'error' = !smartBillSku
    ? 'idle'
    : smartBillSettings === null || smartBillLookupBusy
      ? 'checking'
      : !smartBillSettings.read_enabled
        ? 'disabled'
        : smartBillLookupError
          ? 'error'
          : smartBillLookupMatchesSku && smartBillLookup?.status === 'verified'
            ? 'verified'
            : smartBillLookupMatchesSku && smartBillLookup?.status === 'ambiguous'
              ? 'ambiguous'
              : smartBillLookupMatchesSku && smartBillLookup?.status === 'not_found'
                ? 'not_found'
                : 'checking';
  const smartBillFeedbackTitle = smartBillSkuState === 'verified'
    ? (form.smartbill_warehouse_id ? 'Produs găsit · salvează asocierea' : 'Produs găsit · alege gestiunea')
    : smartBillSkuState === 'not_found'
      ? 'Produs negăsit în SmartBill'
      : smartBillSkuState === 'ambiguous'
        ? 'SKU neclar în SmartBill'
        : smartBillSkuState === 'checking'
          ? 'Se verifică SKU-ul…'
          : smartBillSkuState === 'error'
            ? 'Verificarea a eșuat'
            : smartBillSkuState === 'disabled'
              ? 'Verificare indisponibilă'
              : 'Verificare SmartBill';
  const smartBillFeedbackText = smartBillSkuState === 'verified'
    ? `${smartBillLookup?.match?.name || `Codul ${smartBillSku} există în nomenclator.`}${form.smartbill_warehouse_id ? ' Asocierea va fi confirmată când salvezi produsul.' : ' Selectează gestiunea înainte de salvare.'}`
    : smartBillSkuState === 'not_found'
      ? `Nu există niciun produs cu codul „${smartBillSku}”.`
      : smartBillSkuState === 'ambiguous'
        ? `Există ${smartBillLookup?.matches || 'mai multe'} potriviri. Introdu codul exact.`
        : smartBillSkuState === 'checking'
          ? `Căutăm exact codul „${smartBillSku}”.`
          : smartBillSkuState === 'error'
            ? smartBillLookupError
            : smartBillSkuState === 'disabled'
              ? 'Citirea SmartBill este oprită în configurația serverului.'
              : 'Scrie codul produsului pentru verificare.';
  const smartBillStatusLabel = form.smartbill_link_status === 'linked' && form.smartbill_sku === form.sku
    ? 'Asociat'
    : smartBillSkuState === 'verified'
      ? (form.smartbill_warehouse_id ? 'Găsit · salvează' : 'Alege gestiunea')
      : smartBillSkuState === 'not_found'
        ? 'Negăsit'
        : smartBillSkuState === 'ambiguous'
          ? 'Cod ambiguu'
          : smartBillSkuState === 'checking'
            ? 'Se verifică'
            : smartBillSkuState === 'error'
              ? 'Eroare verificare'
              : smartBillSkuState === 'disabled'
                ? 'Indisponibil'
                : 'Așteaptă SKU';
  const smartBillStockManaged = form.smartbill_link_status === 'linked'
    && form.smartbill_sku === form.sku
    && Boolean(form.smartbill_product_id)
    && form.stock_mode === 'tracked';

  if (loading) return <ScrollView style={styles.wrap} contentContainerStyle={styles.scrollContent}><View style={styles.pageHeader}>{header}</View><View style={styles.state}><ActivityIndicator color={Colors.orange} /><Text style={styles.stateText}>Se încarcă produsele…</Text></View></ScrollView>;
  return (
    <>
      <ScrollView
        ref={productList}
        style={styles.wrap}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 94 + bottomInset }]}
        stickyHeaderIndices={filtersExpanded ? [] : [1]}
        contentOffset={{ x: 0, y: initialUi.scrollY }}
        onScroll={(event) => { persistedProductManagerUi.scrollY = event.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
      <View style={styles.pageHeader}>{header}</View>
      <View style={styles.stickyToolbar}>
        <View style={styles.toolbarSearchRow}>
          <View style={styles.search}><View style={styles.searchIcon}><Search size={17} color="#087FF5" /></View><TextInput value={query} onChangeText={(value) => { setQuery(value); goToPage(1); }} accessibilityLabel="Caută produse după nume, model sau cod" autoCapitalize="none" autoCorrect={false} returnKeyType="search" placeholder="Nume, SKU, EAN…" placeholderTextColor={Colors.textMuted} style={styles.searchInput} />{query ? <TouchableOpacity accessibilityLabel="Șterge căutarea" style={styles.clearSearch} onPress={clearSearch}><X size={15} color={Colors.textSecondary} /></TouchableOpacity> : null}</View>
          {user?.role === 'admin' && <ShopProductCompliance token={token} />}
          <TouchableOpacity accessibilityLabel="Adaugă produs" activeOpacity={0.78} style={styles.add} onPress={openNew}><Plus size={23} color={Colors.white} /></TouchableOpacity>
        </View>
        <View style={styles.toolbarMetaRow}>
          <View style={styles.summary}>
            <Package size={18} color="#116cd4" />
            <Text style={styles.summaryValue}>{productTotal}</Text>
            <Text numberOfLines={1} style={styles.summaryLabel}>{narrowed ? (productTotal === 1 ? 'rezultat' : 'rezultate') : (productTotal === 1 ? 'produs' : 'produse')}</Text>
          </View>
          <View style={styles.toolbarActions}><ShopProductExportButton sources={sources} total={catalogTotal} compact /><TouchableOpacity accessibilityLabel="Reîmprospătează produsele" activeOpacity={0.72} style={styles.refresh} onPress={() => void load(true, { page, pageSize, query, includeMetadata: true })}>{listRefreshing ? <ActivityIndicator size="small" color="#087FF5" /> : <RefreshCw size={18} color="#536A80" />}</TouchableOpacity></View>
        </View>
        <ShopCatalogListControls groups={groups} sorts={productSorts} sort={sort} filters={filters} searching={Boolean(query.trim())}
          expanded={filtersExpanded} onExpand={open => { setFiltersExpanded(open); productList.current?.scrollTo({ y: 0, animated: false }); }}
          onSort={value => { setSort(value); goToPage(1); }}
          onFilters={values => { setFilters(values); goToPage(1); }} />
      </View>
      <View style={styles.listContent}>
      {error ? <View style={styles.state}>
        <Text style={styles.error}>{error}</Text>
        <TouchableOpacity style={styles.retry} onPress={() => void load(true, { page, pageSize, query, includeMetadata: true })}>
          <Text style={styles.retryText}>Încearcă din nou</Text>
        </TouchableOpacity>
      </View> : filtered.length ? pagedProducts.map((product) => (
        <View key={product.id} style={styles.productCard}>
          <TouchableOpacity style={styles.productMain} accessibilityRole="button" accessibilityLabel={`Fișa produsului ${product.name}`} activeOpacity={0.72} onPress={() => void openDetail(product)}>
            <View style={styles.productImage}>
              {product.images?.[0]?.url ? <ShopProductPicture image={product.images[0]} width={54} height={54} borderRadius={8} resizeMode="contain" /> : <Package size={24} color="#6991b8" />}
            </View>
            <View style={styles.productCopy}>
              <Text style={styles.productName} numberOfLines={2}>{product.name}</Text>
              <View style={styles.productCodeRow}>
                <Text numberOfLines={1} style={styles.productCode}>{product.sku || product.supplier_product_code || 'Fără cod'}</Text>
                <Text numberOfLines={1} style={styles.productSource}>{product.source_domain || 'cubisshop.ro'}</Text>
                {product.is_featured ? <Star size={13} color="#a4690d" fill="#ffda7c" /> : null}
              </View>
              <View style={styles.productSmartBillRow}>
                <View style={[styles.statusDot, product.is_active && styles.onlineDot]} />
                <Text style={[styles.productState, product.is_active && styles.activeText]}>{product.is_active ? 'Activ' : 'Inactiv'}</Text>
                {isSmartBillProductLinked(product) && <>
                  <Image source={smartBillLogo} accessibilityLabel="SmartBill" resizeMode="contain" style={styles.productSmartBillLogo} />
                  <Text numberOfLines={1} style={styles.productSmartBillWarehouse}>{product.smartbill_warehouse_name || 'SmartBill'}</Text>
                </>}
              </View>
            </View>
            <ChevronRight size={18} color="#6684a2" />
          </TouchableOpacity>
          <View style={styles.productCardFooter}>
            <View style={styles.productCommercial}>
              <Text style={styles.productPrice}>{money(product.promotion_price ?? product.sale_price ?? product.price)}</Text>
              <Text style={[styles.stock, product.stock_mode === 'tracked' && product.stock_quantity <= product.low_stock_threshold && styles.stockLow]}>
                {product.stock_mode === 'unlimited' ? 'Stoc nelimitat' : product.stock_quantity <= 0 ? 'Epuizat' : `${product.stock_quantity} ${product.unit_of_measure || 'buc'} în stoc`}
              </Text>
            </View>
            <View style={styles.productActions}><TouchableOpacity accessibilityLabel="Editează produsul" style={styles.iconAction} onPress={() => void openEdit(product)}><Pencil size={17} color="#087FF5" /></TouchableOpacity><TouchableOpacity accessibilityLabel="Șterge produsul" style={[styles.iconAction, styles.deleteAction]} onPress={() => removeProduct(product)}><Trash2 size={17} color={Colors.error} /></TouchableOpacity></View>
          </View>
        </View>
      )) : listRefreshing ? null : narrowed ? <View style={styles.empty}>
        <View style={styles.emptyIcon}><Search size={30} color="#087FF5" /></View>
        <Text style={styles.emptyTitle}>Niciun produs găsit</Text>
        <Text style={styles.emptyText}>Încearcă un alt nume sau cod ori elimină un filtru.</Text>
        <TouchableOpacity style={styles.emptyButton} onPress={resetList}>
          <RefreshCw size={16} color="#fff" /><Text style={styles.emptyButtonText}>Arată toate produsele</Text>
        </TouchableOpacity>
      </View> : <View style={styles.empty}><View style={styles.emptyAura} /><View style={styles.emptyIcon}><Package size={32} color="#087FF5" /></View><Text style={styles.emptyKicker}>CATALOG PRODUSE</Text><Text style={styles.emptyTitle}>Primul produs este la un pas</Text><Text style={styles.emptyText}>Adaugă produsul, imaginile și prețul. Îl vei putea publica imediat în magazin.</Text><TouchableOpacity style={styles.emptyButton} onPress={openNew}><Plus size={17} color="#FFFFFF" /><Text style={styles.emptyButtonText}>Creează produsul</Text></TouchableOpacity></View>}
      {!error && <ShopPagination numbered page={safePage} pageSize={pageSize} total={productTotal} onPageChange={goToPage} onPageSizeChange={(nextSize) => { goToPage(1); setPageSize(nextSize); }} />}
      </View>
      </ScrollView>

      {detailVisible ? <Modal visible animationType="none" onRequestClose={closeDetail}>
        <SafeAreaView style={styles.editorSafe} edges={['top', 'bottom']}>
          <View style={[styles.editorHeader, styles.detailHeader]}>
            <View style={styles.detailHeaderTop}>
              <TouchableOpacity style={styles.close} accessibilityLabel="Închide fișa produsului" onPress={closeDetail}><X size={20} color={Colors.textSecondary} /></TouchableOpacity>
              <View style={styles.editorHeaderCopy}>
                <Text style={styles.editorKicker}>FIȘA PRODUSULUI</Text>
                <Text style={styles.detailHeaderName}>{detail?.product.name || 'Se încarcă produsul…'}</Text>
              </View>
              {detail ? <TouchableOpacity style={[styles.saveTop, viewportWidth < 450 && styles.detailCompactEdit]} accessibilityLabel="Editează produsul" onPress={() => { const product = detail.product; closeDetail(); setTimeout(() => void openEdit(product), 0); }}>
                <Pencil size={18} color={Colors.white} />{viewportWidth >= 450 && <Text style={styles.saveTopText}>Editează</Text>}
              </TouchableOpacity> : null}
            </View>
            <View style={styles.detailHeaderCode}>
              <Hash size={15} color="#0871DB" />
              <Text style={styles.detailHeaderCodeLabel}>COD PRODUS</Text>
              <Text selectable style={styles.productCodeTop}>{detail?.product.sku || detail?.product.supplier_product_code || 'FĂRĂ COD'}</Text>
            </View>
          </View>
          <View style={styles.productSteps} accessibilityRole="tablist">
            {[{ title: 'Sumar', icon: Package }, { title: 'Comenzi', icon: List }, { title: 'Recenzii', icon: MessageSquare }].map(({ title, icon: Icon }, index) => {
              const selected = index === detailTab;
              return <TouchableOpacity key={title} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => setDetailTab(index)}
                style={[styles.productStep, styles.sheetTab, selected && styles.productStepActive]}>
                <Icon size={16} color={selected ? '#0765CE' : '#546F86'} />
                <Text style={[styles.stepLabel, selected && styles.stepLabelActive]}>{title}</Text>
              </TouchableOpacity>;
            })}
          </View>
          {detailLoading || !detail ? <View style={styles.detailLoading}><ActivityIndicator color={Colors.orange} /><Text style={styles.stateText}>Se încarcă fișa produsului...</Text></View> : <ScrollView key={detailTab} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.detailContent, { paddingBottom: Math.max(insets.bottom, 24) + 30 }]} showsVerticalScrollIndicator={false}>
            {detailTab === 0 && <>
              {detail.product.images.length ? <ScrollView horizontal snapToInterval={detailImageWidth + 10} decelerationRate="fast" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.detailGallery}>{detail.product.images.map((image, index) => <View key={image.id || index} style={[styles.detailImage, { width: detailImageWidth, height: detailImageHeight }]}><ShopProductPicture image={image} width={detailImageWidth} height={detailImageHeight} borderRadius={16} resizeMode="contain" />{index === 0 ? <View style={styles.mainBadge}><Text style={styles.mainBadgeText}>Principală</Text></View> : null}<View style={styles.imageIndex}><Text style={styles.imageIndexText}>{index + 1}/{detail.product.images.length}</Text></View></View>)}</ScrollView> : <View style={[styles.detailImageEmpty, { height: detailImageHeight }]}><Package size={34} color="#087FF5" /><Text style={styles.detailImageEmptyTitle}>Fără imagini</Text><Text style={styles.detailImageEmptyText}>Adaugă fotografii din modul de editare.</Text></View>}
              <View style={styles.detailCommerce}><View><Text style={styles.detailCommerceLabel}>Preț pe site</Text><Text style={styles.detailCommercePrice}>{money(detail.product.promotion_price ?? detail.product.sale_price ?? detail.product.price)}</Text>{detail.product.promotion_price || detail.product.sale_price ? <Text style={styles.detailCommerceOldPrice}>{money(detail.product.price)}</Text> : null}</View><View style={styles.detailCommerceRight}><View style={[styles.detailStatePill, detail.product.is_active ? styles.detailStatePillActive : styles.detailStatePillInactive]}><View style={[styles.detailStateDot, { backgroundColor: detail.product.is_active ? '#20BD75' : Theme.colors.text.muted }]} /><Text style={styles.detailStateText}>{detail.product.is_active ? 'Activ' : 'Inactiv'}</Text></View><Text style={[styles.detailStock, detail.product.stock_mode === 'tracked' && detail.product.stock_quantity <= detail.product.low_stock_threshold && styles.stockLow]}>{detail.product.stock_mode === 'unlimited' ? 'Stoc nelimitat' : `${detail.product.stock_quantity} ${detail.product.unit_of_measure || "buc"} în stoc`}</Text></View></View>
              <View style={[styles.detailSmartBillCard, isSmartBillProductLinked(detail.product) ? styles.detailSmartBillCardLinked : styles.detailSmartBillCardUnlinked]}><View style={styles.detailSmartBillLogoWrap}>{isSmartBillProductLinked(detail.product) ? <Image source={smartBillLogo} resizeMode="contain" style={styles.detailSmartBillLogo} /> : <Package size={20} color={Theme.colors.text.muted} />}</View><View style={styles.detailSmartBillCopy}><Text style={styles.detailSmartBillLabel}>Gestiune SmartBill</Text><Text style={styles.detailSmartBillTitle}>{isSmartBillProductLinked(detail.product) ? (detail.product.smartbill_warehouse_name || 'Gestiune asociată') : 'Produs neasociat'}</Text><Text style={styles.detailSmartBillText}>{isSmartBillProductLinked(detail.product) ? `Asociere confirmată pentru SKU ${detail.product.smartbill_sku || detail.product.sku || '—'}` : 'Asociază produsul din modul de editare.'}</Text></View>{isSmartBillProductLinked(detail.product) ? <View style={styles.detailSmartBillCheck}><Check size={16} color="#FFFFFF" /></View> : null}</View>
              {detail.product.ean ? <View style={styles.detailIdentity}>
                <Barcode size={17} color="#526D88" /><Text style={styles.detailIdentityLabel}>EAN</Text>
                <Text selectable style={styles.detailIdentityCode}>{detail.product.ean}</Text>
              </View> : null}
              <View style={styles.metricGrid}>
                <Metric icon={Banknote} label="Total vânzări" value={money(detail.revenue)} />
                <Metric icon={Tag} label="Preț mediu" value={money(detail.units_sold ? detail.revenue / detail.units_sold : 0)} />
                <Metric icon={Package} label="Bucăți vândute" value={String(detail.units_sold)} />
                <Metric icon={Eye} label="Vizualizări" value={String(detail.product.view_count || 0)} />
                <Metric icon={MessageSquare} label="Recenzii" value={String(detail.reviews.length)} />
                <Metric icon={Star} label="Notă medie" value={detail.product.review_average ? `${detail.product.review_average.toFixed(1)} / 5` : '—'} />
              </View>
            </>}
            {detailTab === 1 && <>
              <EditorHeading icon={List} title="Comenzi și vânzări" hint="Atinge o comandă pentru detalii." />
              {detail.orders.length ? pagedDetailSales.map((order) => {
                const salePrice = Number(order.unit_price || 0);
                return <TouchableOpacity key={order.id} activeOpacity={0.76} style={styles.saleCard} onPress={() => { closeDetail(); onOpenOrder?.(order.id); }}>
                  <View style={styles.saleHead}><View><Text style={styles.saleLabel}>Număr comandă</Text><Text style={styles.saleNumber}>{order.order_number}</Text></View><View style={styles.saleStatus}><Text style={styles.saleStatusText}>{orderStatus[order.status] || order.status}</Text></View></View>
                  <Text style={styles.saleMeta}>{order.customer_display_name || order.customer_name} · {order.created_at} · {order.quantity} buc.</Text>
                  <View style={styles.saleStats}><View style={styles.saleStat}><Text style={styles.saleLabel}>Preț pe bucată</Text><Text style={styles.saleValue}>{money(salePrice)}</Text></View></View>
                </TouchableOpacity>;
              }) : <Text style={styles.detailEmpty}>Produsul nu apare în nicio comandă.</Text>}
              <DetailPagination label="comenzi" page={detailSalesSafePage} pageSize={DETAIL_SALES_PAGE_SIZE} total={detailSalesTotal} onPageChange={setDetailSalesPage} />
            </>}
            {detailTab === 2 && <>
              <EditorHeading icon={MessageSquare} title="Recenzii" hint="Citește mesajele și răspunde clienților." />
              {detail.reviews.length ? pagedDetailReviews.map((review) => <View key={review.id} style={styles.reviewCard}><View style={styles.reviewHead}><View><Text style={styles.reviewName}>{review.customer_name}</Text>{review.verified_purchase ? <View style={styles.reviewVerified}><Text style={styles.reviewVerifiedText}>✓ ACHIZIȚIE VERIFICATĂ</Text></View> : review.review_source && review.review_source !== 'cubisshop.ro' ? <Text style={styles.reviewSource}>Sursa: {review.review_source}</Text> : null}<Text style={styles.reviewMeta}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)} · {review.created_at}</Text></View><TouchableOpacity style={styles.reviewDelete} accessibilityLabel="Șterge recenzia" onPress={() => removeReview(review)}><Trash2 size={16} color={Colors.error} /></TouchableOpacity></View><Text style={styles.reviewMessage}>{review.message}</Text><TextInput value={reviewReplies[review.id] || ''} onChangeText={(value) => setReviewReplies((current) => ({ ...current, [review.id]: value }))} placeholder="Scrie răspunsul magazinului..." placeholderTextColor={Colors.textMuted} multiline style={styles.reviewReply} /><TouchableOpacity style={styles.reviewSave} onPress={() => void saveReviewReply(review)}><MessageSquare size={15} color={Colors.white} /><Text style={styles.reviewSaveText}>Salvează răspunsul</Text></TouchableOpacity></View>) : <Text style={styles.detailEmpty}>Produsul nu are încă recenzii.</Text>}
              <DetailPagination label="recenzii" page={detailReviewSafePage} pageSize={DETAIL_REVIEWS_PAGE_SIZE} total={detailReviewTotal} onPageChange={setDetailReviewPage} />
            </>}
          </ScrollView>}
        </SafeAreaView>
      </Modal> : null}

      {editorVisible ? <Modal visible animationType="none" onRequestClose={closeEditor}>
        <SafeAreaView onTouchStart={formattingTouches.onTouchStart} style={styles.editorSafe} edges={['top', 'bottom']}>
          <View style={[styles.editorHeader, styles.productEditorHeader]}>
            <View pointerEvents="none" style={styles.editorHeaderAura} />
            <TouchableOpacity accessibilityLabel="Închide editorul" style={styles.close} onPress={closeEditor} disabled={saving || editorLoading}><X size={21} color={Colors.textSecondary} /></TouchableOpacity>
            <View style={styles.editorHeaderCopy}>{viewportWidth >= 355 && <Text style={styles.editorKicker}>CATALOG PRODUSE</Text>}<Text style={[styles.editorTitle, viewportWidth < 355 && styles.smallTitle]}>{form.id ? 'Editează produsul' : 'Produs nou'}</Text></View>
            <TouchableOpacity style={[styles.saveTop, (saving || editorLoading) && styles.disabled]} onPress={() => void save()} disabled={saving || editorLoading}>{saving ? <ActivityIndicator color={Colors.white} /> : <><Save size={16} color={Colors.white} /><Text style={styles.saveTopText}>Salvează</Text></>}</TouchableOpacity>
          </View>
          {editorLoading ? <View style={styles.editorLoadingState}><View style={styles.editorLoadingIcon}><RefreshCw size={27} color={Colors.orange} /></View><ActivityIndicator size="large" color={Colors.orange} /><Text style={styles.editorLoadingTitle}>Se încarcă produsul</Text><Text style={styles.editorLoadingText}>Pregătim descrierea, imaginile, specificațiile și datele comerciale.</Text></View> : <>
          <View style={styles.productSteps} accessibilityRole="tablist">
            {PRODUCT_STEPS.map(({ title, icon: Icon }, index) => {
              const selected = editorStep === index;
              return <TouchableOpacity key={title} onPress={() => selectStep(index)}
                accessibilityRole="tab" accessibilityState={{ selected }} style={[styles.productStep, selected && styles.productStepActive]}>
                <Icon size={19} color={selected ? '#096ADB' : '#607893'} />
                <Text style={[styles.stepLabel, selected && styles.stepLabelActive]}>{title}</Text>
              </TouchableOpacity>;
            })}
          </View>
          <ScrollView ref={editorScroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={editorStep !== 0 && styles.stepHidden}>
              {editorVisible && !form.id && !form.images.some(image=>image.key.startsWith('ai-photo-')) && (
                <ShopProductAiImport refs={{categories,brands,manufacturers}} pick={pickPhotos} apply={(draft,images)=>{
                  const f = draft.fields;
                  setForm({...emptyForm(),...f,slug:slugify(f.name),images,options:variantDraft(draft.variants),
                    meta_title:f.meta_title || generatedMetaTitle(f.name),
                    meta_description:f.meta_description || generatedMetaDescription(f.name,f.short_description),
                    specifications:draft.specifications.map((spec,i)=>({...spec,key:'ai-spec-'+i})),
                    questions:draft.questions.map((q,i)=>({...q,key:'ai-question-'+i})),
                  });
                  setSlugTouched(false); setMetaTitleTouched(!!f.meta_title); setMetaDescriptionTouched(!!f.meta_description);
                  editorScroll.current?.scrollTo({y:0,animated:true});
                  Alert.alert('Ciornă completată','Verifică datele și opțiunile în formular. Produsul nu a fost salvat.');
                }}/>
              )}
              <EditorHeading icon={Package} title="Datele produsului" hint="Scrie numele din magazin. Adresa se generează automat." />
              <Field icon={Type} label="Numele produsului *" value={form.name} multiline numberOfLines={2} maxLength={180}
                submitBehavior="blurAndSubmit" placeholder="Ex. Încărcător dublu Insta360 X5"
                error={duplicateProductName ? 'Acest nume de produs există deja.' : undefined}
                onChangeText={text => {
                  const name = text.replace(/[\r\n]+/g, ' ');
                  setForm(current => ({
                    ...current, name,
                    slug: slugTouched ? current.slug : slugify(name),
                    meta_title: metaTitleTouched ? current.meta_title : generatedMetaTitle(name),
                    meta_description: metaDescriptionTouched ? current.meta_description : generatedMetaDescription(name, current.short_description),
                  }));
                }} />
              <Field icon={Link2} label="Adresa paginii *" value={form.slug} multiline numberOfLines={2} maxLength={200}
                submitBehavior="blurAndSubmit" placeholder="Se generează din nume" autoCapitalize="none" autoCorrect={false}
                prefix="cubisshop.ro/magazin/produs/" onChangeText={value => { setSlugTouched(true); patchForm('slug', slugify(value)); }} />
              {slugAvailability.status !== 'idle' && <View style={[styles.skuFeedback, slugAvailability.status === 'available' && styles.skuFeedbackSuccess, (slugAvailability.status === 'unavailable' || slugAvailability.status === 'error') && styles.skuFeedbackError]}>
                <View style={[styles.skuFeedbackIcon, slugAvailability.status === 'available' && styles.skuFeedbackIconSuccess, (slugAvailability.status === 'unavailable' || slugAvailability.status === 'error') && styles.skuFeedbackIconError]}>
                  {slugAvailability.status === 'checking' ? <ActivityIndicator size="small" color={Theme.colors.brand.primary} /> : slugAvailability.status === 'available' ? <CircleCheck size={19} color={Theme.colors.state.success} /> : slugAvailability.status === 'unavailable' || slugAvailability.status === 'error' ? <CircleX size={19} color={Theme.colors.state.error} /> : <Info size={19} color={Theme.colors.state.info} />}
                </View>
                <View style={styles.skuFeedbackCopy}><Text style={[styles.skuFeedbackTitle, slugAvailability.status === 'available' && styles.skuFeedbackTitleSuccess, (slugAvailability.status === 'unavailable' || slugAvailability.status === 'error') && styles.skuFeedbackTitleError]}>{slugAvailability.status === 'checking' ? 'Verificăm adresa…' : slugAvailability.status === 'available' ? 'Adresă disponibilă' : slugAvailability.status === 'unavailable' ? 'Adresă indisponibilă' : slugAvailability.status === 'error' ? 'Verificare nereușită' : 'Verificare automată'}</Text>{slugAvailability.status === 'error' && <Text style={styles.skuFeedbackText}>{slugAvailability.message}</Text>}</View>
              </View>}
              <View style={styles.label}><ProductLabel icon={Globe}>Sursa produsului</ProductLabel></View>
              <View style={styles.sourceRow}>
                <Choice label="Cubis Shop" selected={form.source_id === null} onPress={() => { patchForm('source_id', null); patchForm('source_domain', 'cubisshop.ro'); }} />
                {sources.filter((source) => source.is_active || (Boolean(form.id) && source.id === form.source_id)).map((source) => <Choice key={source.id} label={`${source.name} · ${source.domain}${source.is_default ? ' (implicită)' : ''}${!source.is_active ? ' · ascunsă pe site' : ''}`} selected={form.source_id === source.id} onPress={() => { patchForm('source_id', source.id); patchForm('source_domain', source.domain); }} />)}
              </View>
              <Field icon={Hash} label="SKU principal" value={form.sku} onChangeText={(value) => patchForm('sku', value)} placeholder="Codul exact din SmartBill" autoCapitalize="characters" maxLength={80} />
              {!!form.sku.trim() && <View style={[styles.skuFeedback, smartBillSkuState === 'verified' && styles.skuFeedbackSuccess, (smartBillSkuState === 'not_found' || smartBillSkuState === 'ambiguous') && styles.skuFeedbackError]}>
                <View style={[styles.skuFeedbackIcon, smartBillSkuState === 'verified' && styles.skuFeedbackIconSuccess, (smartBillSkuState === 'not_found' || smartBillSkuState === 'ambiguous') && styles.skuFeedbackIconError]}>
                  {smartBillSkuState === 'checking' ? <ActivityIndicator size="small" color={Theme.colors.brand.primary} /> : smartBillSkuState === 'verified' ? <CircleCheck size={19} color={Theme.colors.state.success} /> : smartBillSkuState === 'not_found' || smartBillSkuState === 'ambiguous' ? <CircleX size={19} color={Theme.colors.state.error} /> : <Info size={19} color={Theme.colors.state.info} />}
                </View>
                <View style={styles.skuFeedbackCopy}><Text style={[styles.skuFeedbackTitle, smartBillSkuState === 'verified' && styles.skuFeedbackTitleSuccess, (smartBillSkuState === 'not_found' || smartBillSkuState === 'ambiguous') && styles.skuFeedbackTitleError]}>{smartBillFeedbackTitle}</Text><Text style={styles.skuFeedbackText}>{smartBillFeedbackText}</Text></View>
              </View>}
              <View style={styles.smartBillCard}>
                <View style={styles.smartBillHead}><View style={styles.smartBillHeadCopy}><Image source={smartBillLogo} resizeMode="contain" style={styles.smartBillIcon} /><Text style={styles.smartBillTitle}>Stoc SmartBill</Text></View><View style={[styles.smartBillStatus, form.smartbill_link_status === 'linked' && form.smartbill_sku === form.sku && styles.smartBillStatusOk, smartBillSkuState === 'verified' && !(form.smartbill_link_status === 'linked' && form.smartbill_sku === form.sku) && styles.smartBillStatusPending, (smartBillSkuState === 'not_found' || smartBillSkuState === 'ambiguous') && styles.smartBillStatusError]}><Text style={styles.smartBillStatusText}>{smartBillStatusLabel}</Text></View></View>
                {smartBillLookup?.match ? <View style={styles.smartBillMatch}><Text style={styles.smartBillMatchName}>{smartBillLookup.match.name}</Text><Text style={styles.smartBillHelp}>Unitate SmartBill · {smartBillLookup.match.measuring_unit || form.unit_of_measure}</Text></View> : null}
                {smartBillSettings?.warehouses?.length ? <ProductLabel icon={Warehouse}>Gestiune SmartBill</ProductLabel> :
                  <Text style={styles.smartBillHelp}>{form.sku.trim() ? 'Nicio gestiune disponibilă.' : 'Introdu SKU-ul pentru a verifica produsul în SmartBill.'}</Text>}
                {smartBillSettings?.warehouses?.map((warehouse) => <TouchableOpacity key={warehouse.id} onPress={() => setForm((current) => ({ ...current, smartbill_warehouse_id: warehouse.id, smartbill_warehouse_name: warehouse.name }))} style={[styles.smartBillWarehouse, form.smartbill_warehouse_id === warehouse.id && styles.smartBillWarehouseActive]}><Text style={styles.smartBillWarehouseName}>{warehouse.name}</Text>{form.smartbill_warehouse_id === warehouse.id && <Check size={16} color={Theme.colors.brand.primary} />}</TouchableOpacity>)}
                {smartBillLookup?.stock ? <Text style={styles.smartBillStock}>Stoc SmartBill în {smartBillLookup.stock.warehouse_name}: {smartBillLookup.stock.quantity} {smartBillLookup.match?.measuring_unit || form.unit_of_measure || 'buc'}</Text> : form.smartbill_stock_quantity ? <Text style={styles.smartBillStock}>Ultimul stoc SmartBill salvat: {form.smartbill_stock_quantity} {form.unit_of_measure || 'buc'}</Text> : null}
                {form.smartbill_last_error ? <Text style={styles.smartBillError}>{form.smartbill_last_error}</Text> : null}
              </View>
              <View style={styles.twoColumns}><View style={styles.column}><Field icon={Truck} label="Cod furnizor" value={form.supplier_product_code} onChangeText={(value) => patchForm('supplier_product_code', value)} placeholder="Opțional" maxLength={120} autoCapitalize="characters" /></View><View style={styles.column}><Field icon={Barcode} label="Cod de bare (EAN)" value={form.ean} onChangeText={(value) => patchForm('ean', value)} placeholder="Opțional" maxLength={120} autoCapitalize="characters" /></View></View>
            </View>
            <View style={editorStep !== 1 && styles.stepHidden}>
              <EditorHeading icon={Tag} title="Preț și reducere" hint="Introdu prețul în lei. Lasă reducerea goală pentru preț întreg." />
              {isBoomagProduct ? <View style={styles.supplierPricingCard}>
                <View style={styles.supplierPricingHead}><View><Text style={styles.supplierPricingKicker}>SINCRONIZARE BOOMAG</Text><Text style={styles.supplierPricingTitle}>Prețul public se păstrează automat</Text></View><View style={styles.supplierPricingLive}><View style={styles.supplierPricingLiveDot} /><Text style={styles.supplierPricingLiveText}>FEED ACTIV</Text></View></View>
                <View style={styles.twoColumns}>
                  <View style={styles.column}><Field icon={Truck} label="Preț furnizor" value={form.supplier_base_price} editable={false} placeholder="Nesincronizat" keyboardType="decimal-pad" hint="Se actualizează din Boomag." /></View>
                  <View style={styles.column}><Field icon={Banknote} label="Diferență comercială" value={commercialDifferenceValue === null ? '' : String(commercialDifferenceValue).replace('.', ',')} editable={false} placeholder="Nedisponibilă" keyboardType="decimal-pad" hint="Calculată automat față de prețul Cubis Shop." /></View>
                </View>
              </View> : null}
              <Field icon={Banknote} label="Preț de vânzare (lei) *" value={form.price} onChangeText={(value) => patchForm('price', value)} placeholder="0,00" keyboardType="decimal-pad" hint={isBoomagProduct ? 'Lasă 0 pentru a folosi prețul valabil al furnizorului.' : ''} />
              <View style={styles.label}><ProductLabel icon={Percent}>Tipul reducerii</ProductLabel></View>
              <View style={styles.sourceRow}>
                <Choice label="Procent (%)" selected={discountType === 'percent'} onPress={() => patchForm('discount_type', 'percent')} />
                <Choice label="Sumă fixă (lei)" selected={discountType === 'fixed'} onPress={() => patchForm('discount_type', 'fixed')} />
              </View>
              <Field icon={Tag} label={discountType === 'percent' ? 'Reducere (%)' : 'Reducere (lei)'} value={form.discount_value || ''} onChangeText={(value) => patchForm('discount_value', value)} placeholder="0" keyboardType="decimal-pad" />
              <ProductUnitField value={form.unit_of_measure} onChange={value => patchForm('unit_of_measure', value)}
                price={priceValue} reducedPrice={reducedPrice}
                discountLabel={discountType === 'percent' ? `-${discountValue}%` : `-${money(discountValue)}`}
                smartBillUnit={smartBillSkuState === 'verified' ? smartBillLookup?.match?.measuring_unit?.trim() : undefined} />
              <EditorHeading icon={Warehouse} title="Stoc online" hint="Alege cum urmărești cantitatea disponibilă pentru comenzi." />
              <View style={styles.sourceRow}><Choice label="Stoc limitat" selected={form.stock_mode === 'tracked'} onPress={() => patchForm('stock_mode', 'tracked')} /><Choice label="Stoc nelimitat" selected={form.stock_mode === 'unlimited'} onPress={() => patchForm('stock_mode', 'unlimited')} /></View>
              {smartBillStockManaged
                ? <><View style={styles.nirNote}><Text style={styles.nirNoteTitle}>Stoc SmartBill activ</Text><Text style={styles.nirNoteText}>{form.smartbill_warehouse_name || 'Gestiunea asociată'} · SKU {form.smartbill_sku}. Cantitatea este sincronizată automat și afișată identic în aplicații și pe website.</Text></View><View style={styles.twoColumns}><View style={styles.column}><Field icon={Package} label="Cantitate SmartBill" value={form.stock_quantity} editable={false} placeholder="0" keyboardType="number-pad" hint="Se actualizează din SmartBill." /></View><View style={styles.column}><Field icon={Bell} label="Alertă sub" value={form.low_stock_threshold} onChangeText={(value) => patchForm('low_stock_threshold', value)} placeholder="3" keyboardType="number-pad" /></View></View></>
                : isBoomagProduct
                ? <View style={styles.nirNote}><Text style={styles.nirNoteTitle}>Online: {form.stock_quantity} · Boomag: {form.supplier_stock_quantity} · Fizic NIR: {form.accounting_stock_quantity} buc.</Text><Text style={styles.nirNoteText}>{form.stock_mode === 'unlimited' ? 'Stocul online ramane nelimitat chiar daca Boomag si stocul fizic ajung la zero.' : 'Produsul ramane disponibil automat din Boomag sau din stocul fizic receptionat prin NIR, indiferent de furnizorul NIR.'}</Text></View>
                : form.stock_mode === 'tracked' ? <View style={styles.twoColumns}><View style={styles.column}><Field icon={Package} label="Cantitate" value={form.stock_quantity} onChangeText={(value) => patchForm('stock_quantity', value)} placeholder="0" keyboardType="number-pad" /></View><View style={styles.column}><Field icon={Bell} label="Alertă sub" value={form.low_stock_threshold} onChangeText={(value) => patchForm('low_stock_threshold', value)} placeholder="3" keyboardType="number-pad" /></View></View> : null}
              {isBoomagProduct && form.stock_mode === 'tracked' && !smartBillStockManaged ? <Field icon={Bell} label="Alertă sub" value={form.low_stock_threshold} onChangeText={(value) => patchForm('low_stock_threshold', value)} placeholder="3" keyboardType="number-pad" /> : null}
              <EditorHeading icon={ShieldCheck} title="Garanție" hint="Introdu durata în luni, dacă se aplică." />
              <View style={styles.twoColumns}><View style={styles.column}><Field icon={ShieldCheck} label="Garanție legală" value={form.legal_warranty_months} onChangeText={(value) => patchForm('legal_warranty_months', value)} keyboardType="number-pad" placeholder="Nesetat" /></View><View style={styles.column}><Field icon={ShieldCheck} label="Garanție comercială" value={form.commercial_warranty_months} onChangeText={(value) => patchForm('commercial_warranty_months', value)} keyboardType="number-pad" placeholder="Nesetat" /></View></View>
              <ShopProductCompliance token={token} local={{ product: form, notice, onApply: (values, ce) => {
                setForm(prev => ({ ...prev, ...values, ce_marking_applicable: ce }));
              } }} />
            </View>
            <View style={editorStep !== 2 && styles.stepHidden}>
              <EditorHeading icon={Images} title="Galerie foto" hint="Glisează pentru a vedea fotografiile. Trage de număr ca să le reordonezi." />
              <ScrollView horizontal scrollEnabled={!galleryDragging} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.gallery}>
                {form.images.map((image, index) => <DraggableGalleryImage key={image.key} image={image} index={index} total={form.images.length} isMain={index === 0} onRemove={() => patchForm('images', form.images.filter((_, imageIndex) => imageIndex !== index))} onMakeMain={() => makePrimary(index)} onDrop={reorderImages} onDragStateChange={setGalleryDragging} />)}
                {form.images.length < 12 ? <TouchableOpacity style={styles.imageAdd} onPress={() => void chooseImages()}><View style={styles.imageAddIcon}><ImagePlus size={23} color="#0869D5" /></View><Text style={styles.imageAddText}>Adaugă fotografii</Text><Text style={styles.imageCount}>{form.images.length} din 12</Text></TouchableOpacity> : null}
              </ScrollView>
              <VariantEditor key={form.id || 'new'} token={token} draft={form.options} images={form.images}
                warehouse={form.smartbill_warehouse_id} price={form.price} sku={form.sku}
                onChange={(next) => patchForm('options', next)} />
            </View>
            <View style={editorStep !== 3 && styles.stepHidden}>
              <EditorHeading icon={FileText} title="Descrierea produsului" hint="Rezumatul apare lângă preț. Mai jos poți adăuga detalii și imagini." />
              <Field icon={AlignLeft} label="Descriere scurtă" value={form.short_description} onChangeText={(value) => setForm((current) => ({ ...current, short_description: value, meta_description: metaDescriptionTouched ? current.meta_description : generatedMetaDescription(current.name, value) }))} placeholder="Ce include produsul și pentru ce este util?" multiline />
              <Field icon={Type} label="Titlul descrierii" value={form.description_title} onChangeText={(value) => patchForm('description_title', value)} placeholder="Ex. Energie pentru o zi" maxLength={220} />
              <View style={styles.label}><ProductLabel icon={FileText}>Descriere completă</ProductLabel></View>
              <RichTextEditor
                touches={formattingTouches}
                value={form.description_html}
                onChange={(value) => patchForm('description_html', value)}
                onUploadImage={async (base64) => {
                  if (!token) throw new Error('Sesiunea a expirat. Autentifica-te din nou.');
                  const uploaded = await shopApi.uploadRichDescriptionImage(token, base64);
                  return uploaded.url;
                }}
              />
              <EditorHeading icon={List} title="Specificații" hint="Folosește aceeași denumire la produse similare. Filtrele dinamice preiau automat valorile." />
              {attributeNames.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.attributeList}>
                {attributeNames.map(name => <TouchableOpacity key={name} accessibilityRole="button" accessibilityLabel={'Adaugă atributul ' + name} style={styles.attributeChip} onPress={() => addSpecification(name)}>
                  <Plus size={14} color="#0965cf" /><Text style={styles.inlineAddText}>{name}</Text>
                </TouchableOpacity>)}
              </ScrollView>}
              <TouchableOpacity style={styles.inlineAdd} onPress={() => addSpecification('')}><Plus size={16} color={Colors.orange} /><Text style={styles.inlineAddText}>Adaugă specificație</Text></TouchableOpacity>
              {form.specifications.map((specification, index) => <View key={specification.key} style={styles.subEditorCard}><View style={styles.subEditorHead}><Text style={styles.subEditorTitle}>Specificație {index + 1}</Text><TouchableOpacity accessibilityLabel="Șterge specificația" style={styles.removeRow} onPress={() => patchForm('specifications', form.specifications.filter((item) => item.key !== specification.key))}><Trash2 size={16} color={Colors.error} /></TouchableOpacity></View><Field icon={Layers} label="Grupă" value={specification.group} onChangeText={(value) => patchForm('specifications', form.specifications.map((item) => item.key === specification.key ? { ...item, group: value } : item))} placeholder="Caracteristici generale" /><Field icon={Type} label="Denumire" value={specification.label} onChangeText={(value) => patchForm('specifications', form.specifications.map((item) => item.key === specification.key ? { ...item, label: value } : item))} placeholder="Ex. Greutate" /><Field icon={Ruler} label="Valoare" ref={input => {
                if (input) specificationInputs.current.set(specification.key, input);
                else specificationInputs.current.delete(specification.key);
              }} value={specification.value} onChangeText={(value) => patchForm('specifications', form.specifications.map((item) => item.key === specification.key ? { ...item, value } : item))} placeholder="Ex. 1,2 kg" multiline /></View>)}
              <EditorHeading icon={MessageCircle} title="Întrebări și răspunsuri" />
              <TouchableOpacity style={styles.inlineAdd} onPress={() => patchForm('questions', [...form.questions, { key: `question-${Date.now()}`, question: '', answer: '' }])}><Plus size={16} color={Colors.orange} /><Text style={styles.inlineAddText}>Adaugă întrebare</Text></TouchableOpacity>
              {form.questions.map((question, index) => <View key={question.key} style={styles.subEditorCard}><View style={styles.subEditorHead}><Text style={styles.subEditorTitle}>Întrebare {index + 1}</Text><TouchableOpacity accessibilityLabel="Șterge întrebarea" style={styles.removeRow} onPress={() => patchForm('questions', form.questions.filter((item) => item.key !== question.key))}><Trash2 size={16} color={Colors.error} /></TouchableOpacity></View><Field icon={MessageCircle} label="Întrebare" value={question.question} onChangeText={(value) => patchForm('questions', form.questions.map((item) => item.key === question.key ? { ...item, question: value } : item))} placeholder="Întrebarea clientului" multiline /><Field icon={MessageSquare} label="Răspuns" value={question.answer} onChangeText={(value) => patchForm('questions', form.questions.map((item) => item.key === question.key ? { ...item, answer: value } : item))} placeholder="Răspunsul magazinului" multiline /></View>)}
            </View>
            <View style={editorStep !== 4 && styles.stepHidden}>
              <EditorHeading icon={Globe} title="În magazin" hint="Alege categoria, producătorul și modelele compatibile." />
              <View style={styles.label}><ProductLabel icon={Layers}>Categorie</ProductLabel></View>
              <CategoryTreeDropdown items={categories} selectedIds={form.category_ids} onChange={(ids) => setForm((current) => ({ ...current, category_ids: ids, category_id: preferredCategoryId(categories, ids) }))} />
              <View style={styles.label}><ProductLabel icon={Factory}>Producător</ProductLabel></View>
              <SearchableSingleDropdown items={manufacturers} selectedId={form.manufacturer_id} onChange={selectManufacturer} placeholder="Alege producătorul" />
              <View style={styles.label}><ProductLabel icon={Link2}>Compatibilități</ProductLabel></View>
              <MultiSelectDropdown items={brands} selectedIds={form.brand_ids} onChange={(ids) => patchForm('brand_ids', ids)} />
              <View style={styles.toggleCard}><Eye size={19} color="#4376ab"/><View style={styles.toggleCopy}><Text style={styles.toggleTitle}>Produs activ</Text><Text style={styles.toggleText}>Este vizibil și poate fi comandat.</Text></View><Switch accessibilityLabel="Produs activ" value={form.is_active} onValueChange={(value) => patchForm('is_active', value)} trackColor={{ false: '#DEE8F0', true: Colors.orangeMid }} thumbColor={form.is_active ? Colors.orange : '#8A8A8A'} /></View>
              <View style={styles.toggleCard}><Star size={19} color="#4376ab"/><View style={styles.toggleCopy}><Text style={styles.toggleTitle}>Produs recomandat</Text><Text style={styles.toggleText}>Apare prioritar în magazin.</Text></View><Switch accessibilityLabel="Produs recomandat" value={form.is_featured} onValueChange={(value) => patchForm('is_featured', value)} trackColor={{ false: '#DEE8F0', true: '#F59E0B55' }} thumbColor={form.is_featured ? '#F59E0B' : '#8A8A8A'} /></View>
              <EditorHeading icon={Search} title="Afișare în Google" hint="Poți edita textele generate automat. Google poate afișa un rezultat diferit." />
              <Field icon={Type} label="Titlu în Google" multiline numberOfLines={2} submitBehavior="blurAndSubmit" value={form.meta_title} onChangeText={(value) => { setMetaTitleTouched(true); patchForm('meta_title', value.replace(/[\r\n]+/g, ' ')); }} placeholder={form.name || 'Titlul produsului'} />
              <Field icon={AlignLeft} label="Descriere în Google" value={form.meta_description} onChangeText={(value) => { setMetaDescriptionTouched(true); patchForm('meta_description', value); }} placeholder="Descriere pentru Google" multiline />
              <View style={styles.googlePreview}>
                <View style={styles.googleHead}><ProductLabel icon={Search}>Previzualizare Google</ProductLabel></View>
                <View style={styles.googleResult}>
                  <View style={styles.googleSource}>
                    <View style={styles.googleLogo}><BrandImage style={styles.googleIcon} /></View>
                    <View style={styles.googleCopy}>
                      <Text style={styles.googleSite}>Cubis Shop</Text>
                      <Text style={styles.googleUrl} numberOfLines={1}>https://cubisshop.ro › magazin › produs{form.slug ? ' › ' + form.slug : ''}</Text>
                    </View>
                    <MoreVertical size={18} color="#4d5156" />
                  </View>
                  <View style={styles.googleBody}>
                    <View style={styles.googleCopy}>
                      <Text numberOfLines={2} style={styles.googleTitle}>{seoTitle}</Text>
                      <Text numberOfLines={3} style={styles.googleDescription}>{seoDescription}</Text>
                    </View>
                    {form.images[0]?.preview_uri ? <ShopProductPicture image={form.images[0]} width={76} height={76} borderRadius={10} resizeMode="contain" /> : null}
                  </View>
                </View>
              </View>
            </View>
          </ScrollView>
          <View style={styles.stepFooter}>
            <TouchableOpacity accessibilityLabel="Pasul anterior" style={[styles.stepBack, editorStep === 0 && styles.disabled]}
              disabled={!editorStep} onPress={() => selectStep(editorStep - 1)}>
              <ChevronLeft size={20} color="#274866" />
            </TouchableOpacity>
            <Text style={styles.stepIndex}>Pasul {editorStep + 1} din {PRODUCT_STEPS.length}</Text>
            {editorStep < PRODUCT_STEPS.length - 1
              ? <TouchableOpacity style={styles.stepNext} onPress={() => selectStep(editorStep + 1)}>
                  <Text style={styles.stepNextText}>{['Preț și stoc', 'Imagini și opțiuni', 'Descriere', 'Publicare'][editorStep]}</Text>
                  <ChevronRight size={17} color="#0760BF" />
                </TouchableOpacity>
              : <TouchableOpacity style={styles.stepSave} disabled={saving} onPress={() => void save()}>
                  <Save size={16} color="#fff" /><Text style={styles.saveTopText}>Salvează</Text>
                </TouchableOpacity>}
          </View>
          </>}
        </SafeAreaView>
      </Modal> : null}
      {saving ? <ProductSaveProgress mode={savingMode} /> : null}
    </>
  );
}

function ProductSaveProgress({ mode }: { mode: 'create' | 'edit' }) {
  const [elapsed, setElapsed] = useState(0);
  const [spin] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));
  const estimatedSeconds = mode === 'create' ? 24 : 17;

  useEffect(() => {
    const startedAt = Date.now();
    const timer = setInterval(() => setElapsed(Date.now() - startedAt), 300);
    const spinLoop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1500, easing: Easing.linear, useNativeDriver: true }));
    const pulseLoop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    spinLoop.start();
    pulseLoop.start();
    return () => { clearInterval(timer); spinLoop.stop(); pulseLoop.stop(); };
  }, [pulse, spin]);

  const seconds = elapsed / 1000;
  const progress = Math.min(94, Math.max(5, Math.round((1 - Math.exp(-seconds / (estimatedSeconds * .48))) * 100)));
  const remaining = Math.max(0, Math.ceil(estimatedSeconds - seconds));
  const stages = mode === 'create'
    ? ['Validăm datele și imaginile', 'Salvăm produsul în catalog', 'Sincronizăm canalele de vânzare', 'Generăm pagina publică și SEO', 'Pregătim noutatea pentru abonați']
    : ['Validăm modificările', 'Actualizăm produsul în catalog', 'Sincronizăm prețul și stocul', 'Regenerăm pagina publică', 'Reîmprospătăm lista de produse'];
  const stageIndex = Math.min(stages.length - 1, Math.floor(progress / 20));
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const pulseScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });

  return <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={() => undefined}>
    <View style={styles.saveProgressBackdrop}>
      <View style={styles.saveProgressCard}>
        <View style={styles.saveGlowA} /><View style={styles.saveGlowB} />
        <View style={styles.saveVisual}>
          <Animated.View style={[styles.saveOrbit, { transform: [{ rotate }] }]}><View style={styles.saveOrbitDot} /></Animated.View>
          <Animated.View style={[styles.saveCore, { transform: [{ scale: pulseScale }] }]}><Save size={28} color="#FFF" /></Animated.View>
        </View>
        <Text style={styles.saveProgressKicker}>{mode === 'create' ? 'PRODUS NOU' : 'ACTUALIZARE PRODUS'}</Text>
        <Text style={styles.saveProgressTitle}>{mode === 'create' ? 'Îl pregătim pentru magazin.' : 'Salvăm toate modificările.'}</Text>
        <Text style={styles.saveProgressText}>{stages[stageIndex]}</Text>
        <View style={styles.saveTrack}><View style={[styles.saveTrackFill, { width: `${progress}%` as `${number}%` }]}><View style={styles.saveTrackShine} /></View></View>
        <View style={styles.saveProgressMeta}><Text style={styles.saveProgressPercent}>{progress}%</Text><Text style={styles.saveProgressEta}>{remaining > 0 ? `aprox. ${remaining} sec.` : 'ultimele verificări…'}</Text></View>
        <View style={styles.saveSteps}>{stages.map((stage, index) => <View key={stage} style={[styles.saveStep, index <= stageIndex && styles.saveStepActive]}>{index < stageIndex ? <Check size={12} color="#FFFFFF" /> : <Text style={[styles.saveStepNumber, index <= stageIndex && styles.saveStepNumberActive]}>{index + 1}</Text>}</View>)}</View>
        <Text style={styles.saveProgressNote}>Poți lăsa ecranul deschis. Se închide automat când produsul este salvat complet.</Text>
      </View>
    </View>
  </Modal>;
}

function EditorHeading({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint?: string }) {
  return <View style={styles.editorHeading}>
    <View style={styles.headingIcon}><Icon size={20} color="#0965cf" /></View>
    <View style={styles.column}>
      <Text accessibilityRole="header" style={styles.headingTitle}>{title}</Text>
      {hint ? <Text style={styles.headingHint}>{hint}</Text> : null}
    </View>
  </View>;
}

function DetailPagination({ label, page, pageSize, total, onPageChange }: { label: string; page: number; pageSize: number; total: number; onPageChange: (page: number) => void }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  if (totalPages <= 1) return null;
  const first = Math.max(1, Math.min(safePage - 1, totalPages - 2));
  const pages = Array.from({ length: Math.min(totalPages, 3) }, (_, index) => first + index);
  return <View><View style={styles.detailPagination}>
    <TouchableOpacity accessibilityLabel="Pagina anterioară" disabled={safePage === 1} style={[styles.detailPageDirection, safePage === 1 && styles.detailPageDisabled]} onPress={() => onPageChange(safePage - 1)}><ChevronLeft size={18} color="#087FF5" /></TouchableOpacity>
    {pages.map(item => <TouchableOpacity key={item} accessibilityLabel={`Pagina ${item}`} accessibilityState={{ selected: item === safePage }}
      style={[styles.detailPageButton, item === safePage && styles.detailPageButtonActive]} onPress={() => onPageChange(item)}>
      <Text style={[styles.detailPageText, item === safePage && styles.detailPageTextActive]}>{item}</Text>
    </TouchableOpacity>)}
    <TouchableOpacity accessibilityLabel="Pagina următoare" disabled={safePage === totalPages} style={[styles.detailPageDirection, safePage === totalPages && styles.detailPageDisabled]} onPress={() => onPageChange(safePage + 1)}><ChevronRight size={18} color="#087FF5" /></TouchableOpacity>
    </View><Text style={styles.detailPageTotal}>{total} {label} · Pagina {safePage} din {totalPages}</Text>
  </View>;
}

function ProductUnitField({ value, onChange, smartBillUnit, price, reducedPrice, discountLabel }: {
  value: string; onChange: (value: string) => void; smartBillUnit?: string;
  price: number; reducedPrice: number | null; discountLabel: string;
}) {
  const current = value.trim() || 'buc';
  return <View style={styles.field}>
    <View style={styles.unitFields}>
      <View style={styles.unitMode}>
        <ProductLabel icon={Tag}>Mod de vânzare</ProductLabel>
        <View style={styles.unitControls}>
          {['buc', 'SET'].map(unit => {
            const selected = current === unit;
            const Icon = unit === 'SET' ? Layers : Package;
            return <TouchableOpacity key={unit} accessibilityRole="button" accessibilityState={{ selected }}
              style={[styles.unitButton, selected && styles.unitButtonActive]} onPress={() => onChange(unit)}>
              <Icon size={16} color={selected ? '#fff' : '#48637f'} />
              <Text style={[styles.unitButtonText, selected && styles.unitButtonTextActive]}>{unit === 'SET' ? 'Set' : 'Bucată'}</Text>
            </TouchableOpacity>;
          })}
        </View>
      </View>
      <View style={styles.unitCode}>
        <ProductLabel icon={Ruler}>Cod UM</ProductLabel>
        <ProductInput accessibilityLabel="Unitate de măsură" value={value}
          onChangeText={onChange} autoCorrect={false} autoCapitalize="none" maxLength={20} placeholder="buc" />
      </View>
    </View>
    <View style={styles.unitNotice}>
      <View style={styles.pricePreview}>
        <ProductLabel icon={Eye}>Preț pe site</ProductLabel>
        <View style={styles.unitAmounts}>
          {reducedPrice !== null && <View style={styles.unitDiscount}>
            <Text style={styles.oldPrice}>{money(price)}</Text>
            <Text style={styles.discountBadge}>{discountLabel}</Text>
          </View>}
          <Text style={styles.newPrice}>{money(reducedPrice ?? price)}<Text style={styles.priceSuffix}> / {current}</Text></Text>
        </View>
      </View>
      <View style={styles.unitGuide}>
        <View style={styles.unitIcon}><Layers size={19} color="#0965cf" /></View>
        <View style={styles.unitGuideText}>
          <Text style={styles.unitNoticeTitle}>{current === 'SET' ? 'Prețul se aplică întregului set' : 'Alege SET dacă vinzi un pachet'}</Text>
          <Text style={styles.unitNoticeBody}>De exemplu, un încărcător cu doi acumulatori formează 1 SET.</Text>
        </View>
      </View>
      <View style={[styles.unitGuide, styles.unitDivider]}>
        <Image source={smartBillLogo} style={styles.unitIcon} resizeMode="contain" />
        <View style={styles.unitGuideText}>
          <Text style={styles.unitNoticeTitle}>Unitatea de pe factură</Text>
          <Text style={styles.unitNoticeBody}>SmartBill folosește unitatea SKU-ului comandat.</Text>
        </View>
      </View>
      {smartBillUnit && smartBillUnit !== current ? <View style={styles.unitMismatch}>
        <Text accessibilityLiveRegion="polite" style={styles.unitWarning}>În SmartBill, UM pentru acest SKU este „{smartBillUnit}”.</Text>
        {smartBillUnit.length <= 20 && <TouchableOpacity accessibilityRole="button" style={styles.unitImport}
          onPress={() => onChange(smartBillUnit)}>
          <Text style={styles.unitWarning}>Preia UM din SmartBill</Text>
        </TouchableOpacity>}
      </View> : null}
    </View>
  </View>;
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <TouchableOpacity accessibilityRole="radio" accessibilityState={{checked: selected}} style={[styles.choice, selected && styles.choiceActive]} onPress={onPress}><View style={[styles.choiceMark, selected && styles.choiceMarkOn]}>{selected && <Check size={12} color="#fff" strokeWidth={3} />}</View><Text style={[styles.choiceText, selected && styles.choiceTextActive]}>{label}</Text></TouchableOpacity>;
}

function categoryDepth(items: ShopCategory[], id: string) {
  const byId = new Map(items.map((item) => [item.id, item]));
  let depth = 0;
  let current = byId.get(id);
  const seen = new Set<string>();
  while (current?.parent_id && !seen.has(current.parent_id)) {
    seen.add(current.parent_id);
    depth += 1;
    current = byId.get(current.parent_id);
  }
  return depth;
}

function preferredCategoryId(items: ShopCategory[], ids: string[]) {
  return [...ids].sort((left, right) => categoryDepth(items, right) - categoryDepth(items, left))[0] || null;
}

function EditorDropdown({ label, summary, placeholder, query, onSearch, children, empty, disabled, open, onToggle }: {
  label: string; summary?: string; placeholder: string; query: string; onSearch: (value: string) => void;
  children: React.ReactNode; empty: boolean; disabled?: boolean; open: boolean; onToggle: () => void;
}) {
  return <View style={styles.multiSelect}>
    <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open, disabled }}
      style={[styles.multiSelectButton, open && styles.multiSelectButtonOpen]} onPress={onToggle} disabled={disabled}>
      <Text numberOfLines={2} style={[styles.multiSelectValue, !summary && styles.multiSelectPlaceholder]}>{summary || label}</Text>
      <View style={[styles.dropdownArrow, open && styles.arrowOpen]}>
        <ChevronDown size={17} color="#396391" />
      </View>
    </TouchableOpacity>
    {open && <View style={styles.multiSelectOptions}>
      <View style={styles.dropdownSearch}>
        <Search size={16} color="#51789c" />
        <TextInput value={query} onChangeText={onSearch} accessibilityLabel={placeholder} placeholder={placeholder}
          placeholderTextColor="#607893" style={styles.dropdownSearchInput} />
        {query ? <TouchableOpacity accessibilityLabel="Șterge căutarea" style={styles.dropdownClear} onPress={() => onSearch('')}>
          <X size={15} color="#516884" />
        </TouchableOpacity> : null}
      </View>
      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={styles.dropdownList}>
        {children}
        {empty && <Text style={styles.dropdownEmpty}>Nu am găsit rezultate.</Text>}
      </ScrollView>
    </View>}
  </View>;
}

function DropdownRow({ name, selected, onPress, depth = 0, single = false }: {
  name: string; selected: boolean; onPress: () => void; depth?: number; single?: boolean;
}) {
  return <TouchableOpacity accessibilityRole={single ? 'radio' : 'checkbox'} accessibilityState={{ checked: selected }}
    style={[styles.multiSelectOption, { paddingLeft: 10 + Math.min(depth, 4) * 15 }, selected && styles.dropdownSelected]} onPress={onPress}>
    <View style={[styles.multiSelectCheck, single && styles.radio, selected && styles.multiSelectCheckActive]}>
      {selected && <Check size={14} color="#fff" strokeWidth={2.5} />}
    </View>
    <Text style={[styles.multiSelectOptionText, selected && styles.multiSelectOptionTextActive]}>{name}</Text>
  </TouchableOpacity>;
}

function CategoryTreeDropdown({ items, selectedIds, onChange }: { items: ShopCategory[]; selectedIds: string[]; onChange: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const ordered = useMemo(() => {
    const children = new Map<string | null, ShopCategory[]>();
    items.forEach((item) => children.set(item.parent_id, [...(children.get(item.parent_id) || []), item]));
    children.forEach((list) => list.sort((a, b) => a.name.localeCompare(b.name, 'ro')));
    const result: ShopCategory[] = [];
    const visit = (parent: string | null) => (children.get(parent) || []).forEach((item) => { result.push(item); visit(item.id); });
    visit(null);
    items.filter((item) => !result.includes(item)).forEach((item) => result.push(item));
    return result;
  }, [items]);
  const visible = ordered.filter((item) => !query.trim() || item.name.toLocaleLowerCase('ro').includes(query.trim().toLocaleLowerCase('ro')) || (item.parent_name || '').toLocaleLowerCase('ro').includes(query.trim().toLocaleLowerCase('ro')));
  const toggle = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      const removeBranch = (parentId: string) => items.filter((item) => item.parent_id === parentId).forEach((child) => { next.delete(child.id); removeBranch(child.id); });
      next.delete(id);
      removeBranch(id);
      let parentId = byId.get(id)?.parent_id || null;
      while (parentId) {
        const hasSelectedChild = items.some((item) => item.parent_id === parentId && next.has(item.id));
        if (hasSelectedChild) break;
        next.delete(parentId);
        parentId = byId.get(parentId)?.parent_id || null;
      }
    } else {
      next.add(id);
      let parentId = byId.get(id)?.parent_id || null;
      while (parentId) { next.add(parentId); parentId = byId.get(parentId)?.parent_id || null; }
    }
    onChange([...next]);
  };
  const selectedNames = ordered.filter((item) => selectedIds.includes(item.id)).map((item) => item.name);
  return <EditorDropdown label="Alege categorii și subcategorii" summary={selectedNames.join(', ')}
    open={open} onToggle={() => setOpen(!open)} query={query} onSearch={setQuery} placeholder="Caută în categorii" empty={!visible.length}>
    {visible.map(item => <DropdownRow key={item.id} name={item.name} selected={selectedIds.includes(item.id)}
      depth={categoryDepth(items, item.id)} onPress={() => toggle(item.id)} />)}
  </EditorDropdown>;
}

function SearchableSingleDropdown({ items, selectedId, onChange, placeholder }: { items: ShopManufacturer[]; selectedId: string | null; onChange: (id: string | null) => void; placeholder: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = items.find((item) => item.id === selectedId);
  const visible = items.filter((item) => item.name.toLocaleLowerCase('ro').includes(query.trim().toLocaleLowerCase('ro')));
  function choose(id: string | null) {
    onChange(id);
    setOpen(false);
    setQuery('');
  }
  return <EditorDropdown label={placeholder} summary={selected?.name} open={open} onToggle={() => setOpen(!open)}
    query={query} onSearch={setQuery} placeholder="Caută producătorul" empty={!!query && !visible.length}>
    {!query && <DropdownRow name="Fără producător" selected={!selectedId} single onPress={() => choose(null)} />}
    {visible.map(item => <DropdownRow key={item.id} name={item.name} selected={item.id === selectedId} single onPress={() => choose(item.id)} />)}
  </EditorDropdown>;
}

function MultiSelectDropdown({ items, selectedIds, onChange }: { items: ShopBrand[]; selectedIds: string[]; onChange: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selectedNames = items.filter((item) => selectedIds.includes(item.id)).map((item) => item.name);
  const toggle = (id: string) => onChange(selectedIds.includes(id) ? selectedIds.filter((selectedId) => selectedId !== id) : [...selectedIds, id]);
  const visible = items.filter(item => item.name.toLocaleLowerCase('ro').includes(query.trim().toLocaleLowerCase('ro')));
  return <EditorDropdown label={items.length ? 'Alege modelele compatibile' : 'Nu există modele disponibile'}
    summary={selectedNames.join(', ')} open={open} onToggle={() => setOpen(!open)} disabled={!items.length}
    query={query} onSearch={setQuery} placeholder="Caută un model" empty={!visible.length}>
    {visible.map(item => <DropdownRow key={item.id} name={item.name} selected={selectedIds.includes(item.id)} onPress={() => toggle(item.id)} />)}
  </EditorDropdown>;
}

function Field({ icon, label, prefix, multiline, error, hint, ...props }: React.ComponentProps<typeof TextInput> & {
  icon: LucideIcon; label: string; prefix?: string; error?: string; hint?: string;
}) {
  const [focused, setFocused] = useState(false);
  const { width } = useWindowDimensions();
  return <View style={styles.field}>
    <ProductLabel icon={icon} focused={focused} required={label.endsWith(' *')}>{label.replace(/ \*$/, '')}</ProductLabel>
    {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
    <ProductInput {...props} accessibilityLabel={label} multiline={multiline} placeholderTextColor="#687e95"
      invalid={!!error} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={multiline ? (props.numberOfLines === 2 ? [styles.wrappedField, width < 360 && styles.narrowInput] : styles.textarea) : undefined} />
    {error || hint ? <View style={styles.fieldHelp}>
      {error ? <CircleX size={14} color={Theme.colors.state.error} /> : <Info size={14} color="#617b97" />}
      <Text style={[styles.fieldHint, !!error && styles.fieldError]}>{error || hint}</Text>
    </View> : null}
  </View>;
}

function Metric({ label, value, icon: Icon }: { label: string; value: string; icon: LucideIcon }) {
  return <View style={styles.metricCard}>
    <View style={styles.metricLabelRow}><Icon size={16} color="#0869D9" /><Text style={styles.metricLabel}>{label}</Text></View>
    <Text adjustsFontSizeToFit numberOfLines={1} style={styles.metricValue}>{value}</Text>
  </View>;
}

const styles = StyleSheet.create({
  attributeList: { gap: 7, paddingBottom: 10 },
  attributeChip: { minHeight: 40, flexDirection:'row', alignItems:'center', paddingHorizontal: 11, gap: 4, backgroundColor:Theme.colors.surface.base, borderWidth: 1, borderColor:Theme.colors.border.brandSoft, borderRadius: 12 },
  wrap: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  pageHeader: { paddingHorizontal: 16 },
  listContent: { paddingHorizontal: 12, paddingTop: 11 },
  state: { minHeight: 260, alignItems: 'center', justifyContent: 'center', gap: 12, borderRadius: 24, backgroundColor: Theme.colors.surface.base, marginTop: 16 },
  stateText: { color: Colors.textSecondary, fontFamily: 'Inter-Regular', fontSize: 11 },
  error: { color: Theme.colors.state.error, fontFamily: 'Inter-Regular', fontSize: 11, textAlign: 'center', paddingHorizontal: 22 },
  retry: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: Colors.orangeDim }, retryText: { color: Colors.orange, fontFamily: 'Inter-SemiBold', fontSize: 10 },
  stickyToolbar: { marginHorizontal: 12, marginTop: 8, gap: 7, padding: 10, borderWidth: 1, borderColor: '#d7e4f0', borderRadius: 16, backgroundColor: '#fff' },
  toolbarSearchRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  toolbarMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  search: { flex: 1, minWidth: 0, height: 46, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#cfdeee', borderRadius: 12, paddingHorizontal: 10, backgroundColor: '#f7fafd' },
  searchIcon: { alignItems: 'center', justifyContent: 'center' },
  searchInput: { minWidth: 0, minHeight: 40, flex: 1, color: '#14324e', fontFamily: 'Inter-Regular', fontSize: 13 },
  clearSearch: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  toolbarActions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  refresh: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#dae5f0', borderRadius: 12, backgroundColor: '#fff' },
  add: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#0965cf' },
  summary: { minWidth: 0, flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 3 },
  summaryValue: { color: '#14324e', fontFamily: 'Inter-Bold', fontSize: 17 },
  summaryLabel: { flexShrink: 1, color: '#526a84', fontFamily: 'Inter-Medium', fontSize: 13 },
  productCard: { gap: 10, borderWidth: 1, borderColor: '#d7e4f0', borderRadius: 16, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8, backgroundColor: '#fff', marginBottom: 9 },
  productMain: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  productImage: { width: 62, height: 62, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#dee8f2', borderRadius: 12 },
  productCopy: { flex: 1, minWidth: 0 },
  productName: { fontSize: 14, fontFamily: 'Inter-SemiBold', lineHeight: 19, color: '#14324e' },
  productCodeRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 5 },
  productCode: { flexShrink: 1, fontSize: 12, color: '#365e87', fontFamily: 'Inter-SemiBold' },
  productSource: { flexShrink: 1, borderLeftWidth: 1, paddingLeft: 7, borderColor: '#cee0ef', fontSize: 12, color: '#58708a', fontFamily: 'Inter-Regular' },
  productSmartBillRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  productSmartBillLogo: { width: 26, height: 26, marginLeft: 5 },
  productSmartBillWarehouse: { flex: 1, color: '#425c76', fontFamily: 'Inter-Medium', fontSize: 12 },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#8297ad' },
  onlineDot: { backgroundColor: '#16a372' },
  productState: { color: '#526a84', fontSize: 12, fontFamily: 'Inter-SemiBold' },
  activeText: { color: '#087650' },
  productCardFooter: { flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: 1, borderColor: '#e8eef5', paddingTop: 8 },
  productCommercial: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', columnGap: 10, rowGap: 2, flexWrap: 'wrap' },
  productPrice: { color: '#133557', fontFamily: 'Inter-Bold', fontSize: 16 },
  stock: { color: '#45647e', fontFamily: 'Inter-Medium', fontSize: 12 },
  stockLow: { color: '#b42c47' },
  productActions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  iconAction: { width: 41, height: 41, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#edf5ff' },
  deleteAction: { backgroundColor: '#fff1f4' },
  empty: { minHeight: 330, position: 'relative', overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: 23, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 27, backgroundColor: Theme.colors.surface.base }, emptyAura: { width: 240, height: 240, position: 'absolute', left: -145, bottom: -145, borderRadius: 120, backgroundColor: Theme.colors.surface.brandSoft }, emptyIcon: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: Theme.colors.surface.brandSoft, transform: [{ rotate: '-4deg' }] }, emptyKicker: { marginTop: 12, color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 8, letterSpacing: 1.1 }, emptyTitle: { maxWidth: 290, color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 18, lineHeight: 23, textAlign: 'center', marginTop: 7 }, emptyText: { maxWidth: 290, color: Colors.textSecondary, fontFamily: 'Inter-Regular', fontSize: 10.5, lineHeight: 16, textAlign: 'center', marginTop: 7 }, emptyButton: { minHeight: 46, marginTop: 15, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 15, backgroundColor: Theme.colors.brand.primaryAction }, emptyButtonText: { color: Theme.colors.text.onBrand, fontFamily: 'Inter-Bold', fontSize: 11 },
  editorSafe: { flex: 1, backgroundColor: Colors.bg }, editorHeader: { minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: 1, borderBottomColor: '#D8E5EF', paddingHorizontal: 11, backgroundColor: Theme.colors.surface.base }, productEditorHeader: { minHeight: 66, borderBottomWidth: 0, position: 'relative', overflow: 'hidden', backgroundColor: Theme.colors.surface.base }, editorHeaderAura: { width: 150, height: 150, position: 'absolute', right: -82, top: -94, borderRadius: 75, backgroundColor: Theme.colors.surface.brandSoft },
  detailHeader: { flexDirection: 'column', alignItems: 'stretch', justifyContent: 'center', paddingVertical: 11 },
  detailHeaderTop: { width: '100%', minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  detailHeaderName: { marginTop: 3, color: '#152E47', fontFamily: 'Inter-Bold', fontSize: 14, lineHeight: 19 },
  detailHeaderCode: { flexDirection: 'row', alignItems: 'center', gap: 5, marginLeft: 50 },
  detailHeaderCodeLabel: { color: '#546F86', fontFamily: 'Inter-SemiBold', fontSize: 10 },
  detailCompactEdit: { minWidth: 40, width: 40, minHeight: 40, borderRadius: 12, backgroundColor: '#0965CF' },
  sheetTab: { minHeight: 46, flexDirection: 'row', gap: 5 },
  close: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Theme.colors.border.default, backgroundColor: Theme.colors.surface.muted }, editorHeaderCopy: { flex: 1, minWidth: 0 }, editorKicker: { fontFamily: 'Inter-Bold', color: '#436a95', fontSize: 9, letterSpacing: .6 }, editorTitle: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 17, lineHeight: 21, marginTop: 2 }, productCodeTop: { flexShrink: 1, color: '#233F56', fontFamily: 'Inter-SemiBold', fontSize: 12 }, editorProductName: { color: Colors.textMuted, fontFamily: 'Inter-SemiBold', fontSize: 12, lineHeight: 17, marginTop: 2 }, saveTop: { minWidth: 88, minHeight: 42, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 13, backgroundColor: Theme.colors.brand.primaryAction }, saveTopText: { fontFamily: 'Inter-Bold', fontSize: 12, color: '#fff', lineHeight: 17, includeFontPadding: false }, disabled: { opacity: 0.55 }, editorLoadingState: { flex: 1, paddingHorizontal: 32, alignItems: 'center', justifyContent: 'center' }, editorLoadingIcon: { width: 62, height: 62, marginBottom: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 21, backgroundColor: Theme.colors.surface.brandSoft }, editorLoadingTitle: { marginTop: 15, color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 18 }, editorLoadingText: { maxWidth: 330, marginTop: 7, color: Colors.textMuted, fontFamily: 'Inter-Regular', fontSize: 11, lineHeight: 17, textAlign: 'center' },
  productSteps: { flexDirection: 'row', backgroundColor: '#fff', borderBottomWidth: 1, borderColor: '#DBE7F1', paddingHorizontal: 6 },
  smallTitle: { fontSize: 14, lineHeight: 18, marginTop: 0 },
  productStep: { flex: 1, minHeight: 60, justifyContent: 'center', alignItems: 'center', gap: 4, paddingVertical: 6, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  productStepActive: { backgroundColor: '#F0F7FF', borderBottomColor: '#0879ED', borderTopLeftRadius: 10, borderTopRightRadius: 10 },
  stepLabel: { fontFamily: 'Inter-SemiBold', fontSize: 11, color: '#526D88', textAlign: 'center' },
  stepLabelActive: { color: '#096ADB' },
  stepHidden: { display: 'none' },
  narrowInput: { minHeight: 84 },
  wrappedField: { minHeight: 62, maxHeight: 120, lineHeight: 20, textAlignVertical: 'top' },
  editorHeading: { marginVertical: 15, flexDirection: 'row', alignItems: 'center', gap: 10 },
  headingIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e5f1ff' },
  headingTitle: { fontFamily: 'Inter-Bold', fontSize: 17, color: Colors.textPrimary, letterSpacing: -0.3 },
  headingHint: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17, marginTop: 3, color: '#526a84' },
  stepFooter: { backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', padding: 10, gap: 10, borderTopWidth: 1, borderColor: '#DBE7F1' },
  stepBack: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: '#D5E4F1' },
  stepIndex: { color: '#526D88', fontSize: 12, fontFamily: 'Inter-Medium', flex: 1 },
  stepNext: { minHeight: 44, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, backgroundColor: '#EBF4FF', borderRadius: 12, flexShrink: 1 },
  stepNextText: { color: '#0760BF', fontFamily: 'Inter-SemiBold', fontSize: 13, flexShrink: 1 },
  stepSave: { minHeight: 44, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: '#0768D6', borderRadius: 12 },
  form: { width: '100%', maxWidth: 920, alignSelf: 'center', paddingHorizontal: 15, paddingBottom: 28 },
  detailLoading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }, detailContent: { width: '100%', maxWidth: 920, alignSelf: 'center', padding: 12 }, detailGallery: { gap: 10, paddingBottom: 11, paddingRight: 10 }, detailImage: { overflow: 'hidden', borderWidth: 1, borderColor: '#DBE6F1', borderRadius: 16, backgroundColor: '#FFF' },
  imageIndex: { position: 'absolute', right: 10, bottom: 10, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 9, backgroundColor: '#10243CC8' }, imageIndexText: { color: '#FFFFFF', fontFamily: 'Inter-Bold', fontSize: 11 },
  detailImageEmpty: { alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderStyle: 'dashed', borderColor: Theme.colors.border.brandSoft, borderRadius: 24, backgroundColor: Theme.colors.surface.brandSoft, marginBottom: 11 }, detailImageEmptyTitle: { color: Theme.colors.text.primary, fontFamily: 'Inter-Bold', fontSize: 13 }, detailImageEmptyText: { color: Theme.colors.text.muted, fontFamily: 'Inter-Regular', fontSize: 12 },
  detailCommerce: { minHeight: 78, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 14, paddingVertical: 11, borderWidth: 1, borderColor: '#DBE6F1', borderRadius: 15, backgroundColor: '#fff', marginBottom: 9 }, detailCommerceLabel: { color: '#546F86', fontFamily: 'Inter-Medium', fontSize: 12 }, detailCommercePrice: { marginTop: 4, color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 21 }, detailCommerceOldPrice: { marginTop: 2, color: Theme.colors.text.muted, fontFamily: 'Inter-Regular', fontSize: 12, textDecorationLine: 'line-through' }, detailCommerceRight: { alignItems: 'flex-end', gap: 7 }, detailStatePill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 10 }, detailStatePillActive: { backgroundColor: Theme.colors.state.successSoft }, detailStatePillInactive: { backgroundColor: Theme.colors.surface.muted }, detailStateDot: { width: 6, height: 6, borderRadius: 3 }, detailStateText: { color: Theme.colors.text.secondary, fontFamily: 'Inter-Bold', fontSize: 11 }, detailStock: { color: Theme.colors.state.success, fontFamily: 'Inter-SemiBold', fontSize: 12 },
  detailSmartBillCard: { minHeight: 74, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 9, borderWidth: 1, borderRadius: 15, padding: 11 }, detailSmartBillCardLinked: { backgroundColor: '#FFF', borderColor: '#DBE6F1' }, detailSmartBillCardUnlinked: { borderColor: Theme.colors.border.default, backgroundColor: Theme.colors.surface.muted }, detailSmartBillLogoWrap: { width: 48, height: 48, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: '#FFFFFF' }, detailSmartBillLogo: { width: 44, height: 44 }, detailSmartBillCopy: { minWidth: 0, flex: 1 }, detailSmartBillLabel: { color: '#546F86', fontFamily: 'Inter-Medium', fontSize: 12 }, detailSmartBillTitle: { marginTop: 3, color: Theme.colors.text.primary, fontFamily: 'Inter-Bold', fontSize: 13, lineHeight: 17 }, detailSmartBillText: { marginTop: 3, color: '#556C82', fontFamily: 'Inter-Regular', fontSize: 11, lineHeight: 15 }, detailSmartBillCheck: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#07835B' },
  detailIdentity: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingHorizontal: 6, marginBottom: 8 }, detailIdentityLabel: { color: '#526D88', fontFamily: 'Inter-SemiBold', fontSize: 12 }, detailIdentityCode: { color: '#203D55', fontFamily: 'Inter-SemiBold', fontSize: 13 }, detailIdentityValue: { color: Theme.colors.state.info, fontFamily: 'Inter-SemiBold', fontSize: 10, marginTop: 5, textAlign: 'right' },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, metricCard: { flexBasis: '47%', flexGrow: 1, minHeight: 67, justifyContent: 'center', borderWidth: 1, borderColor: '#DBE6F1', borderRadius: 14, padding: 11, backgroundColor: '#FFF' }, metricLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 }, metricLabel: { color: '#526D88', flex: 1, fontFamily: 'Inter-Medium', fontSize: 12 }, metricValue: { color: '#18334D', fontFamily: 'Inter-Bold', fontSize: 16, marginTop: 6 }, metricValueAccent: { color: Theme.colors.state.success },
  saleCard: { marginTop: 10, padding: 14, borderRadius: 16, backgroundColor: Theme.colors.surface.muted, borderWidth: 1, borderColor: Theme.colors.border.subtle }, saleHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, saleLabel: { color: Colors.textMuted, fontFamily: 'Inter-Bold', fontSize: 11, letterSpacing: 0.6 }, saleNumber: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 15, marginTop: 3 }, saleMeta: { color: '#496683', fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 19, marginTop: 8 }, saleStatus: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5, backgroundColor: Theme.colors.surface.brandSoft }, saleStatusText: { color: '#0965CF', fontFamily: 'Inter-SemiBold', fontSize: 12 }, saleStats: { flexDirection: 'row', gap: 7, marginTop: 12 }, saleStat: { flex: 1, minWidth: 0, padding: 9, borderRadius: 11, backgroundColor: Theme.colors.surface.base }, saleValue: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 15, marginTop: 5 }, saleProfit: { color: '#28D16F', fontFamily: 'Inter-Bold', fontSize: 10, marginTop: 5 }, detailEmpty: { color: '#526D88', textAlign: 'center', fontFamily: 'Inter-Medium', fontSize: 13, padding: 20, backgroundColor: '#FFF', borderRadius: 14 },
  reviewCard: { borderWidth: 1, borderColor: Theme.colors.border.subtle, borderRadius: 18, padding: 14, backgroundColor: Theme.colors.surface.base, marginBottom: 10 }, reviewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, reviewName: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 15 }, reviewVerified: { alignSelf: 'flex-start', marginTop: 5, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(45,212,191,0.32)', backgroundColor: 'rgba(45,212,191,0.1)' }, reviewVerifiedText: { color: Theme.colors.brand.cyanStrong, fontFamily: 'Inter-Bold', fontSize: 10 }, reviewSource: { color: Colors.textMuted, fontFamily: 'Inter-SemiBold', fontSize: 12, marginTop: 5 }, reviewMeta: { color: '#496683', fontFamily: 'Inter-Regular', fontSize: 12, marginTop: 6 }, reviewDelete: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#FFF1F2' }, reviewMessage: { color: '#425B72', fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 21, marginVertical: 12 }, reviewReply: { minHeight: 74, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 13, padding: 11, color: Colors.textPrimary, backgroundColor: Theme.colors.surface.subtle, fontFamily: 'Inter-Regular', fontSize: 13, textAlignVertical: 'top' }, reviewSave: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 13, backgroundColor: Colors.orange, marginTop: 8 }, reviewSaveText: { color: Colors.white, fontFamily: 'Inter-Bold', fontSize: 13 },
  detailPagination: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 10, marginBottom: 4 }, detailPageDirection: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: Theme.colors.surface.cyanSoft }, detailPageDisabled: { opacity: 0.28 }, detailPageButton: { minWidth: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent', borderRadius: 11, backgroundColor: Theme.colors.surface.muted }, detailPageButtonActive: { borderColor: '#09BFD950', backgroundColor: Theme.colors.brand.primaryAction }, detailPageText: { color: Theme.colors.text.muted, fontFamily: 'Inter-Bold', fontSize: 12 }, detailPageTextActive: { color: Theme.colors.text.onBrand }, detailPageTotal: { color: '#526D88', fontFamily: 'Inter-Medium', fontSize: 12, textAlign: 'center' },
  inlineAdd: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderColor: Theme.colors.border.brandSoft, borderRadius: 15, backgroundColor: Theme.colors.surface.brandSoft, marginBottom: 10 }, inlineAddText: { color: '#0965cf', fontFamily: 'Inter-SemiBold', fontSize: 13 }, subEditorCard: { borderWidth: 1, borderColor: Theme.colors.border.subtle, borderRadius: 18, padding: 12, backgroundColor: Theme.colors.surface.base, marginBottom: 10 }, subEditorHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }, subEditorTitle: { color: '#193650', fontFamily: 'Inter-Bold', fontSize: 14 },
  label: { marginBottom: 7 },
  sourceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  choice: { flexGrow: 1, flexShrink: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderColor: '#cedeed', borderRadius: 11, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: '#fff' },
  choiceMark: { width: 17, height: 17, alignItems: 'center', justifyContent: 'center', borderRadius: 9, borderWidth: 1, borderColor: '#aec4dc' },
  choiceMarkOn: { backgroundColor: '#0965cf', borderColor: '#0965cf' },
  choiceActive: { borderColor: '#599ae8', backgroundColor: '#eef6ff' },
  choiceText: { flexShrink: 1, color: '#425e7a', fontFamily: 'Inter-SemiBold', textAlign: 'center', fontSize: 12, lineHeight: 17, includeFontPadding: false },
  choiceTextActive: { color: '#0759b9' },
  field: { marginBottom: 14, gap: 6 },
  unitFields: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  unitMode: { flex: 1, gap: 6 },
  unitCode: { width: '29%', minWidth: 75, gap: 6 },
  unitControls: { flexDirection: 'row', gap: 3, padding: 3, borderWidth: 1, borderColor: '#d6e3f0', borderRadius: 12, backgroundColor: '#f0f5fa' },
  unitButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 38, borderRadius: 9 },
  unitButtonActive: { backgroundColor: '#0965cf' },
  unitButtonText: { flexShrink: 1, color: '#48637f', fontSize: 13, textAlign: 'center', fontFamily: 'Inter-SemiBold' },
  unitButtonTextActive: { color: '#fff' },
  unitNotice: { marginTop: 5, overflow: 'hidden', borderWidth: 1, borderColor: '#d9e5f1', backgroundColor: '#f7fafd', borderRadius: 14 },
  pricePreview: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6, backgroundColor: '#eef6ff', borderBottomWidth: 1, borderColor: '#d9e5f1', paddingVertical: 11, paddingHorizontal: 13 },
  unitAmounts: { alignItems: 'flex-end', maxWidth: '100%', marginLeft: 'auto', gap: 3 },
  unitDiscount: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 7 },
  oldPrice: { color: '#506b86', fontFamily: 'Inter-Regular', fontSize: 13, textDecorationLine: 'line-through' },
  discountBadge: { color: '#087953', fontFamily: 'Inter-Bold', fontSize: 12 },
  newPrice: { textAlign: 'right', color: '#075abf', fontFamily: 'Inter-Bold', fontSize: 18 },
  priceSuffix: { color: '#426487', fontFamily: 'Inter-Medium', fontSize: 13 },
  unitGuide: { flexDirection: 'row', alignItems: 'center', gap: 11, marginHorizontal: 12, paddingVertical: 12 },
  unitDivider: { borderTopWidth: 1, borderColor: '#d9e5f1' },
  unitIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#e4f0ff' },
  unitGuideText: { flex: 1, gap: 3 },
  unitNoticeTitle: { color: '#163651', fontFamily: 'Inter-SemiBold', fontSize: 14, lineHeight: 19 },
  unitNoticeBody: { color: '#4c6681', fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  unitMismatch: { padding: 10, gap: 8, marginHorizontal: 10, marginBottom: 10, borderWidth: 1, borderRadius: 10, borderColor: '#f4dfbb', backgroundColor: '#fff6e8' },
  unitWarning: { color: '#82440b', fontFamily: 'Inter-SemiBold', fontSize: 13, lineHeight: 19 },
  unitImport: { alignItems: 'center', justifyContent: 'center', minHeight: 42, borderRadius: 9, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e8c691' },
  fieldHelp: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  fieldHint: { flex: 1, color: '#526a84', fontSize: 12, fontFamily: 'Inter-Regular', lineHeight: 17 },
  fieldError: { color: '#b52741' },
  textarea: { minHeight: 94, textAlignVertical: 'top', lineHeight: 20 },
  prefix: { color: '#526a84', fontFamily: 'Inter-Regular', fontSize: 11 },
  removeRow: { alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#fff2f4', width: 38, height: 38 },
  mainBadge: { position: 'absolute', left: 10, bottom: 10, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#086EE2' },
  mainBadgeText: { color: '#fff', fontFamily: 'Inter-SemiBold', fontSize: 11 },
  gallery: { gap: GALLERY_GAP, paddingBottom: 8, paddingRight: 16 },
  galleryCard: { width: GALLERY_WIDTH, padding: 6, borderWidth: 1, borderColor: '#D7E4F0', borderRadius: 16, backgroundColor: '#fff' },
  galleryMain: { borderColor: '#1683F6' },
  galleryDragging: { zIndex: 20, elevation: 5, opacity: 0.94, shadowColor: Theme.colors.shadow.color, shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
  galleryPhoto: { overflow: 'hidden', borderRadius: 11, backgroundColor: '#fff' },
  galleryRemove: { position: 'absolute', top: 3, right: 3, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFFF5', borderWidth: 1, borderColor: '#DCE5EE' },
  galleryFooter: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 4 },
  dragHint: { height: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 1, width: 40 },
  dragHintText: { color: '#526D88', fontFamily: 'Inter-SemiBold', fontSize: 11, fontVariant: ['tabular-nums'] },
  makeMain: { flex: 1, minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 10, paddingHorizontal: 3, backgroundColor: '#F0F5FA' },
  makeMainActive: { backgroundColor: '#086EE2' },
  makeMainText: { flexShrink: 1, color: '#38536E', fontFamily: 'Inter-SemiBold', fontSize: 12 },
  makeMainTextActive: { color: '#fff' },
  imageAdd: { width: GALLERY_WIDTH, minHeight: 196, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#AECBEC', borderStyle: 'dashed', borderRadius: 16, backgroundColor: '#F4F9FF' },
  imageAddIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#DFEDFF' },
  imageAddText: { color: '#0869D5', fontFamily: 'Inter-SemiBold', fontSize: 12, marginTop: 10 },
  imageCount: { color: '#617C98', fontFamily: 'Inter-Regular', fontSize: 11, marginTop: 4 },
  twoColumns: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 }, column: { flexGrow: 1, flexBasis: 150 },
  nirNote: { marginBottom: 12, borderWidth: 1, borderColor: 'rgba(56,189,248,0.18)', borderRadius: 15, padding: 14, backgroundColor: 'rgba(56,189,248,0.055)' }, nirNoteTitle: { color: Theme.colors.brand.primaryText, fontFamily: 'Inter-Bold', fontSize: 14, lineHeight: 19 }, nirNoteText: { color: Colors.textSecondary, fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 19, marginTop: 5 },
  supplierPricingCard: { marginBottom: 16, borderWidth: 1, borderColor: 'rgba(255,138,39,0.28)', borderRadius: 20, padding: 14, backgroundColor: 'rgba(255,138,39,0.055)' }, supplierPricingHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }, supplierPricingKicker: { color: Colors.orange, fontFamily: 'Inter-Bold', fontSize: 10, letterSpacing: 0.8 }, supplierPricingTitle: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 16, lineHeight: 21, marginTop: 3 }, supplierPricingLive: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 7, backgroundColor: 'rgba(34,197,94,0.1)' }, supplierPricingLiveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#2DD881' }, supplierPricingLiveText: { color: Theme.colors.state.success, fontFamily: 'Inter-Bold', fontSize: 10, letterSpacing: 0.4 },
  referenceCard: { minHeight: 112, flexDirection: 'row', alignItems: 'center', gap: 13, borderWidth: 1, borderColor: 'rgba(94,234,212,0.22)', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 14, backgroundColor: Theme.colors.state.successSoft, marginBottom: 10 }, referenceInactive: { opacity: 0.5 }, referenceIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: 'rgba(94,234,212,0.11)', borderWidth: 1, borderColor: 'rgba(94,234,212,0.18)' }, referenceCopy: { flex: 1, minWidth: 0 }, referenceHeading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }, referenceSupplier: { flexGrow: 1, minWidth: 120, color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 14, lineHeight: 19 }, referenceDataRow: { marginTop: 5, flexDirection: 'row', alignItems: 'center', gap: 7 }, referenceCodeChip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(45,212,191,0.11)' }, referenceCode: { color: Theme.colors.brand.cyanStrong, fontFamily: 'Inter-Bold', fontSize: 10 }, referenceMeta: { color: '#AAA4AC', fontFamily: 'Inter-Regular', fontSize: 10.5, lineHeight: 15, marginTop: 2 }, referenceAliases: { color: Theme.colors.brand.cyanStrong, fontFamily: 'Inter-SemiBold', fontSize: 10, lineHeight: 15, marginTop: 4 }, referenceCost: { color: Colors.textSecondary, fontFamily: 'Inter-SemiBold', fontSize: 10.5, lineHeight: 15, marginTop: 5 }, referenceAction: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Theme.colors.surface.muted, borderWidth: 1, borderColor: Theme.colors.border.default }, referencePrimary: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5, backgroundColor: 'rgba(34,197,94,0.12)' }, referencePrimaryText: { color: Theme.colors.state.success, fontFamily: 'Inter-Bold', fontSize: 8, letterSpacing: 0.5 },
  purchaseCard: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: Theme.colors.border.subtle, borderRadius: 16, padding: 12, backgroundColor: Theme.colors.surface.base, marginBottom: 8 }, purchaseNir: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 10 }, purchaseMeta: { color: Colors.textMuted, fontFamily: 'Inter-Regular', fontSize: 8, marginTop: 4 }, purchaseRight: { alignItems: 'flex-end' }, purchaseCost: { color: Colors.orange, fontFamily: 'Inter-Bold', fontSize: 11 },
  multiSelect: { marginBottom: 14 },
  multiSelectButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#cfdeee', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: '#fff' },
  multiSelectButtonOpen: { borderColor: '#237ede' },
  multiSelectValue: { flex: 1, color: '#162f4b', fontFamily: 'Inter-Medium', fontSize: 14 },
  multiSelectPlaceholder: { color: '#566f89', fontFamily: 'Inter-Regular' },
  dropdownArrow: { alignItems: 'center', justifyContent: 'center', width: 24, height: 24 },
  arrowOpen: { transform: [{rotate:'180deg'}] },
  multiSelectOptions: { marginTop: 6, borderWidth: 1, borderColor: '#cfdeee', borderRadius: 14, padding: 6, backgroundColor: '#fff' },
  dropdownSearch: { flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 9, paddingHorizontal: 11, marginBottom: 5, backgroundColor: '#f1f6fc' },
  dropdownSearchInput: { flex: 1, minHeight: 42, minWidth: 0, color: '#162f4b', fontFamily: 'Inter-Regular', fontSize: 14 },
  dropdownClear: { alignItems: 'center', justifyContent: 'center', width: 36, height: 36 },
  dropdownList: { maxHeight: 208 },
  dropdownSelected: { backgroundColor: '#edf5ff' },
  dropdownEmpty: { padding: 12, fontSize: 13, color: '#526a84', fontFamily: 'Inter-Regular' },
  multiSelectOption: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 10, paddingRight: 10, paddingVertical: 7 },
  multiSelectCheck: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#c2d4e7', borderRadius: 6, backgroundColor: '#fff' },
  multiSelectCheckActive: { borderColor: '#0965cf', backgroundColor: '#0965cf' },
  radio: { borderRadius: 10 },
  multiSelectOptionText: { flex: 1, color: '#294662', fontFamily: 'Inter-Medium', fontSize: 13 },
  multiSelectOptionTextActive: { color: '#075ebf' },
  googlePreview: { borderWidth: 1, borderColor: '#d6e3f0', borderRadius: 15, backgroundColor: '#fff', marginBottom: 14 },
  googleHead: { borderBottomWidth: 1, borderColor: '#e7edf5', paddingVertical: 12, paddingHorizontal: 14 },
  googleResult: { padding: 14 },
  googleSource: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 7 },
  googleLogo: { width: 29, height: 29, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: '#f1f3f4' },
  googleIcon: { width: 21, height: 21 },
  googleBody: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  googleCopy: { flex: 1, minWidth: 0 },
  googleSite: { fontSize: 14, color: '#202124', lineHeight: 18 },
  googleUrl: { color: '#4d5156', fontSize: 12, lineHeight: 18 },
  googleTitle: { color: '#1a0dab', fontSize: 20, lineHeight: 26 },
  googleDescription: { color: '#4d5156', fontSize: 14, lineHeight: 20, marginTop: 4 },
  toggleCard: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 13, borderWidth: 1, borderColor: '#dae5f0', backgroundColor: '#fff', marginBottom: 9 }, toggleCopy: { flex: 1, minWidth: 0 }, toggleTitle: { fontSize: 14, fontFamily: 'Inter-SemiBold', color: '#193650' }, toggleText: { fontSize: 12, fontFamily: 'Inter-Regular', color: '#526a84', lineHeight: 17, marginTop: 2 },
  skuFeedback: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: -3, marginBottom: 14, padding: 7, borderWidth: 1, borderColor: Theme.colors.border.brandSoft, borderRadius: 12, backgroundColor: Theme.colors.surface.brandSoft }, skuFeedbackSuccess: { borderColor: '#9EDCC2', backgroundColor: Theme.colors.state.successSoft }, skuFeedbackError: { borderColor: '#F1B7C1', backgroundColor: Theme.colors.state.errorSoft }, skuFeedbackIcon: { width: 25, height: 25, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: Theme.colors.surface.base }, skuFeedbackIconSuccess: { backgroundColor: '#DDF5E9' }, skuFeedbackIconError: { backgroundColor: '#FFE2E7' }, skuFeedbackCopy: { flex: 1, minWidth: 0 }, skuFeedbackTitle: { color: Theme.colors.state.info, fontFamily: 'Inter-Bold', fontSize: 12, lineHeight: 17 }, skuFeedbackTitleSuccess: { color: Theme.colors.state.success }, skuFeedbackTitleError: { color: Theme.colors.state.error }, skuFeedbackText: { marginTop: 3, color: Theme.colors.text.secondary, fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17 },
  smartBillIcon: { width: 26, height: 26 },
  smartBillCard: { marginBottom: 15, gap: 10, borderWidth: 1, borderColor: '#d3e2f1', borderRadius: 15, padding: 13, backgroundColor: '#fff' }, smartBillHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 }, smartBillHeadCopy: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', minWidth: 0 }, smartBillKicker: { color: Theme.colors.brand.cyanStrong, fontFamily: 'Inter-Bold', fontSize: 7.5, letterSpacing: .9 }, smartBillTitle: { color: '#193650', fontFamily: 'Inter-Bold', fontSize: 14, lineHeight: 19, flexShrink: 1 }, smartBillStatus: { flexShrink: 0, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 6, backgroundColor: Theme.colors.surface.brandSoft }, smartBillStatusOk: { backgroundColor: Theme.colors.state.successSoft }, smartBillStatusPending: { backgroundColor: Theme.colors.surface.brandSoft }, smartBillStatusError: { backgroundColor: Theme.colors.state.errorSoft }, smartBillStatusIdle: { backgroundColor: Theme.colors.surface.brandSoft }, smartBillStatusText: { color: '#193650', fontFamily: 'Inter-SemiBold', fontSize: 11, lineHeight: 15 }, smartBillMatch: { borderRadius: 14, padding: 10, backgroundColor: Theme.colors.surface.brandSoft }, smartBillMatchName: { fontFamily: 'Inter-Bold', color: '#14477c', fontSize: 13, marginBottom: 3 }, smartBillHelp: { color: Theme.colors.text.secondary, fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17 }, smartBillWarehouses: { gap: 7 }, smartBillWarehouse: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 7, justifyContent: 'center', borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 14, paddingHorizontal: 11, backgroundColor: Theme.colors.surface.subtle }, smartBillWarehouseActive: { borderColor: Theme.colors.border.focus, backgroundColor: Theme.colors.surface.brandSoft }, smartBillWarehouseName: { flexShrink: 1, textAlign: 'center', color: '#193650', fontSize: 13, fontFamily: 'Inter-SemiBold' }, smartBillWarehouseId: { marginTop: 2, color: Theme.colors.text.muted, fontFamily: 'Inter-Regular', fontSize: 7.5 }, smartBillStock: { color: Theme.colors.state.success, fontFamily: 'Inter-Bold', fontSize: 12 }, smartBillError: { fontFamily: 'Inter-SemiBold', color: '#ae2943', fontSize: 12, lineHeight: 17 },
  saveBottom: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 17, backgroundColor: Theme.colors.brand.primaryAction, marginTop: 16 }, saveBottomText: { color: Colors.white, fontFamily: 'Inter-Bold', fontSize: 12 },
  saveProgressBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: Theme.colors.overlay.scrim },
  saveProgressCard: { width: '100%', maxWidth: 570, minHeight: 510, paddingHorizontal: 24, paddingVertical: 34, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 34, backgroundColor: Theme.colors.surface.base, shadowColor: Theme.colors.shadow.color, shadowOpacity: .55, shadowRadius: 35, shadowOffset: { width: 0, height: 20 }, elevation: 22 },
  saveGlowA: { width: 260, height: 260, position: 'absolute', top: -170, right: -80, borderRadius: 130, backgroundColor: Theme.colors.surface.brandSoft }, saveGlowB: { width: 210, height: 210, position: 'absolute', bottom: -150, left: -100, borderRadius: 105, backgroundColor: '#FFAA3312' },
  saveVisual: { width: 112, height: 112, alignItems: 'center', justifyContent: 'center' }, saveOrbit: { width: 106, height: 106, position: 'absolute', borderWidth: 1, borderColor: Theme.colors.border.brandSoft, borderRadius: 53 }, saveOrbitDot: { width: 13, height: 13, position: 'absolute', top: -6, left: 46, borderWidth: 3, borderColor: '#A8EAF4', borderRadius: 7, backgroundColor: Theme.colors.brand.primaryAction }, saveCore: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: Theme.colors.brand.primaryAction, shadowColor: Theme.colors.brand.primary, shadowOpacity: .5, shadowRadius: 22, shadowOffset: { width: 0, height: 8 }, elevation: 12 },
  saveProgressKicker: { marginTop: 22, color: Theme.colors.brand.secondary, fontFamily: 'Inter-Bold', fontSize: 9, letterSpacing: 1.6 }, saveProgressTitle: { maxWidth: 430, marginTop: 8, color: Theme.colors.text.primary, fontFamily: 'Inter-Bold', fontSize: 26, lineHeight: 32, letterSpacing: -.7, textAlign: 'center' }, saveProgressText: { minHeight: 19, marginTop: 10, color: '#B5AAA3', fontFamily: 'Inter-SemiBold', fontSize: 11, textAlign: 'center' },
  saveTrack: { width: '100%', height: 12, marginTop: 26, overflow: 'hidden', borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 99, backgroundColor: Theme.colors.surface.base }, saveTrackFill: { height: '100%', minWidth: 12, overflow: 'hidden', borderRadius: 99, backgroundColor: Theme.colors.brand.primaryAction }, saveTrackShine: { width: '35%', height: '100%', alignSelf: 'flex-end', backgroundColor: '#09C9E5AA' }, saveProgressMeta: { width: '100%', marginTop: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, saveProgressPercent: { color: Theme.colors.text.primary, fontFamily: 'Inter-Bold', fontSize: 11 }, saveProgressEta: { color: Theme.colors.text.muted, fontFamily: 'Inter-SemiBold', fontSize: 9 },
  saveSteps: { marginTop: 23, flexDirection: 'row', alignItems: 'center', gap: 8 }, saveStep: { width: 27, height: 27, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 9, backgroundColor: Theme.colors.surface.muted }, saveStepActive: { borderColor: Theme.colors.brand.secondary, backgroundColor: Theme.colors.brand.primaryAction }, saveStepNumber: { color: Theme.colors.text.muted, fontFamily: 'Inter-Bold', fontSize: 8 }, saveStepNumberActive: { color: Theme.colors.text.onBrand }, saveProgressNote: { maxWidth: 420, marginTop: 23, color: '#746C68', fontFamily: 'Inter-Regular', fontSize: 9, lineHeight: 14, textAlign: 'center' },
});
