import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  Download,
  Eye,
  EyeOff,
  FileText,
  Gift,
  Film,
  Image as ImageIcon,
  Loader2,
  Lock,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  Unlock,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import { fetchAnimationsList, type AnimationMetaItem } from '../lib/animationsApi';
import {
  ACCOUNT_TYPE_LABELS,
  DEFAULT_STORE_CONFIG,
  PAYMENT_METHOD_META,
  STORE_TOPIC_SUGGESTIONS,
  approveStoreOrder,
  checkGithubPdfStatus,
  compressStoreCover,
  createBulkGiftCoupons,
  deletePdfFromGithub,
  deleteStoreCoupon,
  deleteStoreOrder,
  deleteStoreProduct,
  fetchAdminPdfBlob,
  fetchAllStoreOrdersAdmin,
  fetchStoreConfig,
  fetchStoreCouponsAdmin,
  fetchStoreDelivery,
  fetchStoreProducts,
  formatFileSizeLabel,
  formatStoreError,
  getBangladeshWhatsAppUrl,
  getStoreProductTotalLessons,
  getTelHref,
  grantFreeOrManualPurchase,
  isValidHttpsUrl,
  normalizeHttpsUrlInput,
  quickUpdateStoreProductFields,
  rejectStoreOrder,
  sanitizeCouponCode,
  saveStoreConfig,
  setStoreVisibility,
  syncAllAnimationLocksAdmin,
  toggleOrderAccessRevoked,
  toggleStoreCouponActive,
  triggerPdfBlobDownload,
  uploadPdfToGithub,
  upsertStoreCoupon,
  upsertStoreProduct,
  type GithubPdfStatus,
  type PaymentAccountType,
  type StoreConfig,
  type StoreCoupon,
  type StoreOrder,
  type StoreProduct,
  type StoreProductStatus,
  type StoreProductType,
} from '../lib/storeApi';
import type { Question } from '../types';
import { ProductPosterCover } from './DigitalStoreView';
import { AdminStoreLessonsModal } from './AdminStoreLessonsModal';
import {
  AdminStorePdfGeneratorModal,
  type GeneratedStorePdfPayload,
} from './AdminStorePdfGeneratorModal';

interface AdminStoreSectionProps {
  questions?: Question[];
  onToast: (msg: string) => void;
  onPendingCountChange?: (count: number) => void;
  onStoreVisibilityChange?: (visible: boolean) => void;
  onOpenStorePreview?: () => void;
}

type AdminStoreSubTab = 'orders' | 'buyers' | 'products' | 'reports' | 'settings';

interface ProductDraft {
  id?: string;
  title: string;
  type: StoreProductType;
  topic: string;
  description: string;
  highlightsText: string;
  priceBdt: string;
  originalPriceBdt: string;
  coverUrl: string;
  coverMode: 'auto' | 'upload' | 'url';
  animationIds: string[];
  pageCount: string;
  fileSizeLabel: string;
  previewUrl: string;
  storageType: 'github' | 'link';
  githubPdfPath: string;
  pdfFileName: string;
  pdfSizeBytes: number;
  originalGithubPdfPath: string;
  deliveryUrl: string;
  deliveryNote: string;
  featured: boolean;
  status: StoreProductStatus;
  sortOrder: string;
  durationDays: string;
}

function emptyDraft(type: StoreProductType = 'animation_bundle'): ProductDraft {
  return {
    title: type === 'combo_pass' ? 'অল-ইন-ওয়ান মাস্টার কমবো পাস' : '',
    type,
    topic:
      type === 'combo_pass'
        ? 'অল-ইন-ওয়ান কমবো পাস'
        : type === 'animation_bundle'
          ? 'গণিত শর্টকাট'
          : 'কারেন্ট অ্যাফেয়ার্স',
    description:
      type === 'combo_pass'
        ? 'একবার নিলেই স্টোরের সব PDF নোট, অ্যানিমেশন প্যাক ও প্রিমিয়াম কোর্স নির্ধারিত মেয়াদে আনলক থাকবে।'
        : '',
    highlightsText: '',
    priceBdt: type === 'combo_pass' ? '299' : type === 'animation_bundle' ? '149' : '99',
    originalPriceBdt:
      type === 'combo_pass' ? '999' : type === 'animation_bundle' ? '299' : '199',
    coverUrl: '',
    coverMode: 'auto',
    animationIds: [],
    pageCount: '',
    fileSizeLabel: '',
    previewUrl: '',
    storageType: 'github',
    githubPdfPath: '',
    pdfFileName: '',
    pdfSizeBytes: 0,
    originalGithubPdfPath: '',
    deliveryUrl: '',
    deliveryNote: '',
    featured: false,
    status: 'published',
    sortOrder: '10',
    durationDays: '365',
  };
}

export const AdminStoreSection: React.FC<AdminStoreSectionProps> = ({
  questions = [],
  onToast,
  onPendingCountChange,
  onStoreVisibilityChange,
  onOpenStorePreview,
}) => {
  const [subTab, setSubTab] = useState<AdminStoreSubTab>(() => {
    try {
      const saved = sessionStorage.getItem('prg_admin_store_tab');
      if (
        saved === 'orders' ||
        saved === 'buyers' ||
        saved === 'products' ||
        saved === 'reports' ||
        saved === 'settings'
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'orders';
  });
  useEffect(() => {
    try {
      sessionStorage.setItem('prg_admin_store_tab', subTab);
    } catch {
      // ignore
    }
  }, [subTab]);
  const [showExtraSettings, setShowExtraSettings] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [animations, setAnimations] = useState<AnimationMetaItem[]>([]);
  const [config, setConfig] = useState<Omit<StoreConfig, 'updatedBy' | 'updatedAt'>>({
    storeEnabled: DEFAULT_STORE_CONFIG.storeEnabled,
    storeVisible: DEFAULT_STORE_CONFIG.storeVisible,
    bkashNumber: '',
    bkashType: 'personal',
    nagadNumber: '',
    nagadType: 'personal',
    rocketNumber: '',
    rocketType: 'personal',
    paymentInstructions: DEFAULT_STORE_CONFIG.paymentInstructions,
    supportContact: '',
    promoEnabled: false,
    promoText: '',
    promoCode: '',
  });
  const [togglingVisibility, setTogglingVisibility] = useState(false);

  const [orderFilter, setOrderFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [orderQuery, setOrderQuery] = useState('');
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<StoreOrder | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<{
    title: string;
    message: string;
    downloadLabel?: string;
    onDownloadBeforeDelete?: () => Promise<void>;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmDownloading, setConfirmDownloading] = useState(false);

  const [manualUid, setManualUid] = useState('');
  const [manualProductId, setManualProductId] = useState('');
  const [grantingManual, setGrantingManual] = useState(false);
  const [showManualUnlock, setShowManualUnlock] = useState(false);
  const [syncingLocks, setSyncingLocks] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [pdfGenOpen, setPdfGenOpen] = useState(false);
  const [pdfGenSource, setPdfGenSource] = useState<'toolbar' | 'editor'>('toolbar');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showLegacyAnimPicker, setShowLegacyAnimPicker] = useState(false);
  const [lessonsProduct, setLessonsProduct] = useState<StoreProduct | null>(null);
  const [draft, setDraft] = useState<ProductDraft>(emptyDraft('animation_bundle'));
  const [editorError, setEditorError] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [githubPdfStatus, setGithubPdfStatus] = useState<GithubPdfStatus | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadPdfProgress, setUploadPdfProgress] = useState(0);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [showPdfLinkFallback, setShowPdfLinkFallback] = useState(false);
  const [pendingPdfDeletePaths, setPendingPdfDeletePaths] = useState<string[]>([]);
  const [animPickerQuery, setAnimPickerQuery] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  const [buyerQuery, setBuyerQuery] = useState('');
  const [busyProductId, setBusyProductId] = useState<string | null>(null);

  const [coupons, setCoupons] = useState<StoreCoupon[]>([]);
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [couponMode, setCouponMode] = useState<'amount' | 'free' | 'bulk'>('amount');
  const [couponDiscountInput, setCouponDiscountInput] = useState('50');
  const [couponProductId, setCouponProductId] = useState('');
  const [couponMaxUsesInput, setCouponMaxUsesInput] = useState('');
  const [bulkCountInput, setBulkCountInput] = useState('5');
  const [couponExpiresInput, setCouponExpiresInput] = useState('');
  const [lastGeneratedCodes, setLastGeneratedCodes] = useState<string[]>([]);
  const [savingCoupon, setSavingCoupon] = useState(false);
  const [busyCouponCode, setBusyCouponCode] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const errors: string[] = [];
      const [ordList, prodList, cfg, animList, couponList] = await Promise.all([
        fetchAllStoreOrdersAdmin().catch((err) => {
          errors.push(formatStoreError(err, 'অর্ডার তালিকা লোড হয়নি।'));
          return [] as StoreOrder[];
        }),
        fetchStoreProducts(true).catch((err) => {
          errors.push(formatStoreError(err, 'প্রোডাক্ট তালিকা লোড হয়নি।'));
          return [] as StoreProduct[];
        }),
        fetchStoreConfig().catch((err) => {
          errors.push(formatStoreError(err, 'স্টোর সেটিংস লোড হয়নি।'));
          return { ...DEFAULT_STORE_CONFIG };
        }),
        fetchAnimationsList().catch(() => [] as AnimationMetaItem[]),
        fetchStoreCouponsAdmin().catch(() => [] as StoreCoupon[]),
      ]);
      if (errors.length) {
        setLoadError(errors[0]);
      }
      setOrders(ordList);
      setProducts(prodList);
      setAnimations(animList);
      setCoupons(couponList);
      if (prodList.length > 0) {
        setManualProductId((prev) => prev || prodList[0].id);
      }
      setConfig({
        storeEnabled: cfg.storeEnabled,
        storeVisible: cfg.storeVisible,
        bkashNumber: cfg.bkashNumber,
        bkashType: cfg.bkashType,
        nagadNumber: cfg.nagadNumber,
        nagadType: cfg.nagadType,
        rocketNumber: cfg.rocketNumber,
        rocketType: cfg.rocketType,
        paymentInstructions: cfg.paymentInstructions,
        supportContact: cfg.supportContact,
        promoEnabled: Boolean(cfg.promoEnabled),
        promoText: cfg.promoText || '',
        promoCode: cfg.promoCode || '',
      });
      onStoreVisibilityChange?.(cfg.storeVisible);
      onPendingCountChange?.(ordList.filter((o) => o.status === 'pending').length);
    } finally {
      setLoading(false);
    }
  }, [onPendingCountChange, onStoreVisibilityChange]);

  useEffect(() => {
    void loadAll();
    void checkGithubPdfStatus().then((st) => setGithubPdfStatus(st));
  }, [loadAll]);

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders],
  );

  const approvedBuyers = useMemo(
    () => orders.filter((o) => o.status === 'approved'),
    [orders],
  );

  const filteredBuyers = useMemo(() => {
    const q = buyerQuery.trim().toLowerCase();
    if (!q) return approvedBuyers;
    return approvedBuyers.filter(
      (o) =>
        o.buyerName.toLowerCase().includes(q) ||
        o.buyerEmail.toLowerCase().includes(q) ||
        o.productTitle.toLowerCase().includes(q) ||
        o.trxId.toLowerCase().includes(q) ||
        (o.couponCode || '').toLowerCase().includes(q),
    );
  }, [approvedBuyers, buyerQuery]);

  const totalApprovedRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'approved')
        .reduce((sum, o) => sum + (o.amountBdt || 0), 0),
    [orders],
  );

  const salesReport = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const approved = orders.filter((o) => o.status === 'approved');
    let monthRevenue = 0;
    let monthOrders = 0;
    let couponUnlocks = 0;
    let totalDiscountGiven = 0;

    const byProduct = new Map<string, { id: string; title: string; count: number; revenue: number }>();
    const byCouponOrders = new Map<string, { count: number; discount: number }>();

    for (const o of approved) {
      const ts = o.reviewedAt?.getTime() || o.createdAt?.getTime() || 0;
      if (ts >= monthStart) {
        monthRevenue += o.amountBdt || 0;
        monthOrders += 1;
      }
      if (o.couponCode) {
        couponUnlocks += 1;
        totalDiscountGiven += o.discountBdt || 0;
        const ce = byCouponOrders.get(o.couponCode) || { count: 0, discount: 0 };
        ce.count += 1;
        ce.discount += o.discountBdt || 0;
        byCouponOrders.set(o.couponCode, ce);
      }
      const pe = byProduct.get(o.productId) || {
        id: o.productId,
        title: o.productTitle || 'পণ্য',
        count: 0,
        revenue: 0,
      };
      pe.count += 1;
      pe.revenue += o.amountBdt || 0;
      byProduct.set(o.productId, pe);
    }

    const topProducts = Array.from(byProduct.values()).sort(
      (a, b) => b.revenue - a.revenue || b.count - a.count,
    );
    const maxProductRevenue = Math.max(1, topProducts[0]?.revenue || 1);
    const couponStats = coupons.map((c) => {
      const agg = byCouponOrders.get(c.code);
      return {
        ...c,
        orderCount: Math.max(c.usedCount || 0, agg?.count || 0),
        discountTotal: agg?.discount || 0,
      };
    });
    const usedGiftCount = coupons.filter((c) => c.oneTime && (c.usedCount || 0) >= 1).length;
    const totalGiftCount = coupons.filter((c) => c.oneTime).length;

    return {
      monthRevenue,
      monthOrders,
      totalSales: approved.length,
      couponUnlocks,
      totalDiscountGiven,
      topProducts,
      maxProductRevenue,
      couponStats,
      usedGiftCount,
      totalGiftCount,
    };
  }, [coupons, orders]);

  const filteredOrders = useMemo(() => {
    const q = orderQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter !== 'all' && o.status !== orderFilter) return false;
      if (!q) return true;
      return (
        o.trxId.toLowerCase().includes(q) ||
        o.senderNumber.toLowerCase().includes(q) ||
        o.buyerName.toLowerCase().includes(q) ||
        o.buyerEmail.toLowerCase().includes(q) ||
        o.productTitle.toLowerCase().includes(q) ||
        (o.couponCode || '').toLowerCase().includes(q)
      );
    });
  }, [orderFilter, orderQuery, orders]);

  const filteredAnimPicker = useMemo(() => {
    const q = animPickerQuery.trim().toLowerCase();
    if (!q) return animations;
    return animations.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.topic.toLowerCase().includes(q),
    );
  }, [animPickerQuery, animations]);

  const handleApprove = async (order: StoreOrder) => {
    setBusyOrderId(order.id);
    try {
      const matchedProduct = products.find((p) => p.id === order.productId);
      await approveStoreOrder(
        order,
        'পেমেন্ট যাচাই সম্পন্ন, আনলক করা হয়েছে।',
        matchedProduct?.durationDays,
      );
      onToast(`${order.buyerName}-এর জন্য "${order.productTitle}" আনলক হয়েছে!`);
      await loadAll();
    } catch {
      onToast('অর্ডার অনুমোদন করা যায়নি।');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusyOrderId(rejectTarget.id);
    try {
      await rejectStoreOrder(
        rejectTarget,
        rejectNote.trim() || 'TrxID বা পরিমাণ মিলেনি। অনুগ্রহ করে আবার যাচাই করুন।',
      );
      onToast('অর্ডার বাতিল করা হয়েছে।');
      setRejectTarget(null);
      setRejectNote('');
      await loadAll();
    } catch {
      onToast('অর্ডার বাতিল করা যায়নি।');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDeleteOrder = (order: StoreOrder) => {
    setConfirmDelete({
      title: 'অর্ডার মুছে ফেলুন',
      message: `${order.buyerName}-এর (${order.trxId}) অর্ডারটি স্থায়ীভাবে মুছে ফেলবেন?`,
      onConfirm: async () => {
        setBusyOrderId(order.id);
        try {
          await deleteStoreOrder(order.id);
          onToast('অর্ডার মুছে ফেলা হয়েছে।');
          await loadAll();
        } catch {
          onToast('অর্ডার মোছা যায়নি।');
        } finally {
          setBusyOrderId(null);
        }
      },
    });
  };

  const handleOpenNewProduct = (type: StoreProductType) => {
    setDraft(emptyDraft(type));
    setPendingPdfDeletePaths([]);
    setShowPdfLinkFallback(false);
    setAnimPickerQuery('');
    setEditorOpen(true);
  };

  const handleEditProduct = async (product: StoreProduct) => {
    let deliveryUrl = '';
    let deliveryNote = '';
    let storageType: 'github' | 'link' = 'github';
    let githubPdfPath = '';
    let pdfFileName = '';
    let pdfSizeBytes = 0;
    if (product.type === 'pdf') {
      try {
        const d = await fetchStoreDelivery(product.id);
        deliveryUrl = d?.downloadUrl || '';
        deliveryNote = d?.accessNote || '';
        githubPdfPath = d?.githubPdfPath || '';
        pdfFileName = d?.pdfFileName || '';
        pdfSizeBytes = d?.pdfSizeBytes || 0;
        storageType = githubPdfPath
          ? 'github'
          : deliveryUrl
            ? 'link'
            : 'github';
      } catch {
        // ignore
      }
    }
    setDraft({
      id: product.id,
      title: product.title,
      type: product.type,
      topic: product.topic,
      description: product.description,
      highlightsText: product.highlights.join('\n'),
      priceBdt: String(product.priceBdt),
      originalPriceBdt: String(product.originalPriceBdt),
      coverUrl: product.coverUrl,
      coverMode: !product.coverUrl
        ? 'auto'
        : product.coverUrl.startsWith('data:')
          ? 'upload'
          : 'url',
      animationIds: [...product.animationIds],
      pageCount: product.pageCount ? String(product.pageCount) : '',
      fileSizeLabel: product.fileSizeLabel,
      previewUrl: product.previewUrl,
      storageType,
      githubPdfPath,
      pdfFileName,
      pdfSizeBytes,
      originalGithubPdfPath: githubPdfPath,
      deliveryUrl,
      deliveryNote,
      featured: product.featured,
      status: product.status,
      sortOrder: String(product.sortOrder),
      durationDays: String(product.durationDays ?? 365),
    });
    setPendingPdfDeletePaths([]);
    setShowPdfLinkFallback(Boolean(deliveryUrl && !githubPdfPath));
    setAnimPickerQuery('');
    setEditorOpen(true);
  };

  const getPdfRefDisplayName = (ref: string, fallback = 'note.pdf'): string => {
    const m = /^release:\d+:(.+)$/i.exec(ref);
    if (m) return m[1];
    return ref.split('/').pop() || fallback;
  };

  const handleDownloadAdminPdf = async (pathOrFilename: string, fallbackName?: string) => {
    if (!pathOrFilename) return;
    setDownloadingPdf(true);
    try {
      const blob = await fetchAdminPdfBlob(pathOrFilename);
      const name = fallbackName || getPdfRefDisplayName(pathOrFilename, 'note.pdf');
      triggerPdfBlobDownload(blob, name);
      onToast('PDF ডাউনলোড শুরু হয়েছে');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'PDF ডাউনলোড করা যায়নি');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePdfFileUpload = async (file?: File) => {
    if (!file) return;
    setEditorError('');
    setUploadPdfProgress(0);
    setUploadingPdf(true);
    try {
      const uploaded = await uploadPdfToGithub({
        file,
        title: draft.title || undefined,
        onProgress: (pct) => setUploadPdfProgress(pct),
      });
      const prevPath = draft.githubPdfPath;
      if (prevPath && prevPath !== uploaded.path) {
        setPendingPdfDeletePaths((prev) =>
          prev.includes(prevPath) ? prev : [...prev, prevPath],
        );
      }
      setDraft((prev) => ({
        ...prev,
        storageType: 'github',
        githubPdfPath: uploaded.path,
        pdfFileName: uploaded.filename,
        pdfSizeBytes: uploaded.sizeBytes,
        fileSizeLabel: formatFileSizeLabel(uploaded.sizeBytes) || prev.fileSizeLabel,
        pageCount: uploaded.pageCount > 0 ? String(uploaded.pageCount) : prev.pageCount,
      }));
      onToast(
        prevPath
          ? 'নতুন PDF আপলোড হয়েছে! সেভ করলেই আপডেট হবে।'
          : 'PDF ফাইল GitHub-এ আপলোড হয়েছে!',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF আপলোড করা যায়নি।';
      setEditorError(msg);
      onToast(msg);
    } finally {
      setUploadingPdf(false);
      setUploadPdfProgress(0);
    }
  };

  const handleApplyGeneratedPdf = async (payload: GeneratedStorePdfPayload) => {
    setPdfGenOpen(false);
    setEditorError('');
    setShowAdvanced(true);

    const hasAutoPricing =
      typeof payload.priceBdt === 'number' && Number.isFinite(payload.priceBdt);
    const safeDurationDays =
      typeof payload.durationDays === 'number' && Number.isFinite(payload.durationDays)
        ? Math.max(0, Math.min(3650, Math.round(payload.durationDays)))
        : 365;
    const safePrice = hasAutoPricing ? Math.max(0, Math.round(payload.priceBdt!)) : 0;
    const safeOriginal =
      typeof payload.originalPriceBdt === 'number' && Number.isFinite(payload.originalPriceBdt)
        ? Math.max(0, Math.round(payload.originalPriceBdt))
        : 0;

    if (pdfGenSource === 'toolbar') {
      const fresh = emptyDraft('pdf');
      fresh.title = payload.title;
      fresh.topic = payload.topic || fresh.topic;
      fresh.description = payload.description;
      fresh.highlightsText = payload.highlights.join('\n');
      fresh.pageCount = payload.pageCount > 0 ? String(payload.pageCount) : '';
      fresh.fileSizeLabel = formatFileSizeLabel(payload.file.size);
      fresh.pdfFileName = payload.file.name;
      fresh.pdfSizeBytes = payload.file.size;
      if (hasAutoPricing) fresh.priceBdt = String(safePrice);
      if (safeOriginal > 0) fresh.originalPriceBdt = String(safeOriginal);
      if (typeof payload.durationDays === 'number') fresh.durationDays = String(safeDurationDays);
      setDraft(fresh);
      setPendingPdfDeletePaths([]);
      setShowPdfLinkFallback(!githubPdfStatus?.configured);
      setAnimPickerQuery('');
      // Open editor right away only if we won't auto-publish directly
      if (!(payload.autoPublish && githubPdfStatus?.configured)) {
        setEditorOpen(true);
      }
    } else {
      setDraft((prev) => ({
        ...prev,
        type: 'pdf',
        title: payload.autoPublish || !prev.title.trim() ? payload.title : prev.title,
        topic: payload.autoPublish || !prev.topic.trim() ? payload.topic : prev.topic,
        description:
          payload.autoPublish || !prev.description.trim() ? payload.description : prev.description,
        highlightsText:
          payload.autoPublish || !prev.highlightsText.trim()
            ? payload.highlights.join('\n')
            : prev.highlightsText,
        pageCount: payload.pageCount > 0 ? String(payload.pageCount) : prev.pageCount,
        fileSizeLabel: formatFileSizeLabel(payload.file.size) || prev.fileSizeLabel,
        priceBdt: hasAutoPricing ? String(safePrice) : prev.priceBdt,
        originalPriceBdt: safeOriginal > 0 ? String(safeOriginal) : prev.originalPriceBdt,
        durationDays:
          typeof payload.durationDays === 'number' ? String(safeDurationDays) : prev.durationDays,
      }));
    }

    if (githubPdfStatus?.configured) {
      setUploadPdfProgress(0);
      setUploadingPdf(true);
      try {
        const uploaded = await uploadPdfToGithub({
          file: payload.file,
          title: payload.title,
          onProgress: (pct) => setUploadPdfProgress(pct),
        });

        // Direct 1-click publish when approved from the Auto-Fill & Approval Studio toolbar flow
        if (payload.autoPublish && pdfGenSource === 'toolbar') {
          await upsertStoreProduct({
            title: payload.title,
            type: 'pdf',
            topic: payload.topic || 'পূর্ণাঙ্গ সাজেশন',
            description: payload.description,
            highlights: payload.highlights,
            priceBdt: safePrice,
            originalPriceBdt: safeOriginal,
            coverUrl: '',
            animationIds: [],
            pageCount: payload.pageCount > 0 ? payload.pageCount : uploaded.pageCount || 0,
            fileSizeLabel: formatFileSizeLabel(uploaded.sizeBytes || payload.file.size),
            previewUrl: '',
            featured: false,
            status: 'published',
            sortOrder: 10,
            durationDays: safeDurationDays,
            storageType: 'github',
            githubPdfPath: uploaded.path,
            pdfFileName: uploaded.filename,
            pdfSizeBytes: uploaded.sizeBytes,
            deliveryUrl: '',
            deliveryNote: '',
          });
          setEditorOpen(false);
          setSubTab('products');
          onToast(`"${payload.title}" তৈরি হয়ে সরাসরি স্টোরে পাবলিশ হয়েছে!`);
          await loadAll();
          return;
        }

        setDraft((prev) => {
          const prevPath = prev.githubPdfPath;
          if (prevPath && prevPath !== uploaded.path) {
            setPendingPdfDeletePaths((paths) =>
              paths.includes(prevPath) ? paths : [...paths, prevPath],
            );
          }
          return {
            ...prev,
            storageType: 'github',
            githubPdfPath: uploaded.path,
            pdfFileName: uploaded.filename,
            pdfSizeBytes: uploaded.sizeBytes,
            fileSizeLabel: formatFileSizeLabel(uploaded.sizeBytes) || prev.fileSizeLabel,
            pageCount:
              payload.pageCount > 0
                ? String(payload.pageCount)
                : uploaded.pageCount > 0
                  ? String(uploaded.pageCount)
                  : prev.pageCount,
          };
        });
        onToast('অটো PDF তৈরি হয়ে GitHub-এ আপলোড হয়েছে! এবার দাম দেখে সেভ করুন।');
      } catch (err) {
        triggerPdfBlobDownload(payload.file, payload.file.name);
        const msg = err instanceof Error ? err.message : 'GitHub-এ আপলোড করা যায়নি।';
        setEditorOpen(true);
        setEditorError(`${msg} (তৈরি হওয়া PDF-টি ডাউনলোড করে দেওয়া হয়েছে)`);
        onToast('PDF ডাউনলোড হয়েছে — GitHub-এ আপলোড করতে পারেননি, লিংক বা পুনরায় আপলোড করুন।');
      } finally {
        setUploadingPdf(false);
        setUploadPdfProgress(0);
      }
    } else {
      triggerPdfBlobDownload(payload.file, payload.file.name);
      onToast(
        'PDF তৈরি ও ডাউনলোড হয়েছে এবং সব তথ্য অটো-ফিল করা আছে! ফাইল/লিংক দিয়ে পাবলিশ করুন।',
      );
    }
  };

  const handleRequestRemoveDraftPdf = () => {
    const pathToRemove = draft.githubPdfPath;
    const nameToRemove = draft.pdfFileName || `${draft.title || 'note'}.pdf`;
    if (!pathToRemove) return;
    setConfirmDelete({
      title: 'PDF ফাইলটি সরিয়ে ফেলবেন?',
      message: `"${nameToRemove}" ফাইলটি মুছার আগে চাইলে ডাউনলোড করে ব্যাকআপ রাখতে পারেন। সেভ করার পর এটি GitHub থেকেও স্থায়ীভাবে মুছে যাবে।`,
      downloadLabel: 'মুছার আগে ডাউনলোড করুন',
      onDownloadBeforeDelete: async () => {
        await handleDownloadAdminPdf(pathToRemove, nameToRemove);
      },
      onConfirm: async () => {
        setPendingPdfDeletePaths((prev) =>
          prev.includes(pathToRemove) ? prev : [...prev, pathToRemove],
        );
        setDraft((prev) => ({
          ...prev,
          githubPdfPath: '',
          pdfFileName: '',
          pdfSizeBytes: 0,
          storageType: prev.deliveryUrl ? 'link' : 'github',
        }));
        onToast('PDF সরানো হয়েছে — সংরক্ষণ করতে "আপডেট সংরক্ষণ" চাপুন।');
      },
    });
  };

  const handleCoverUpload = async (file?: File) => {
    if (!file) return;
    setUploadingCover(true);
    try {
      const dataUrl = await compressStoreCover(file);
      setDraft((prev) => ({ ...prev, coverUrl: dataUrl, coverMode: 'upload' }));
      onToast('কভার ছবি প্রস্তুত হয়েছে');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleToggleAnimId = (id: string) => {
    setDraft((prev) => {
      const has = prev.animationIds.includes(id);
      return {
        ...prev,
        animationIds: has
          ? prev.animationIds.filter((x) => x !== id)
          : [...prev.animationIds, id],
      };
    });
  };

  const handleToggleStoreVisible = async () => {
    const nextVisible = !config.storeVisible;
    setTogglingVisibility(true);
    try {
      const saved = await setStoreVisibility(nextVisible);
      setConfig((prev) => ({ ...prev, storeVisible: saved.storeVisible }));
      onStoreVisibilityChange?.(saved.storeVisible);
      onToast(
        saved.storeVisible
          ? 'ডিজিটাল স্টোর এখন সবাই দেখতে পাবে (ON)'
          : 'ডিজিটাল স্টোর লুকানো হয়েছে (OFF)',
      );
    } catch (err) {
      onToast(formatStoreError(err, 'দৃশ্যমানতা পরিবর্তন করা যায়নি'));
    } finally {
      setTogglingVisibility(false);
    }
  };

  const handleManualGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = manualUid.trim();
    const product = products.find((p) => p.id === manualProductId);
    if (!uid || uid.length < 6) {
      onToast('সঠিক ইউজার UID লিখুন');
      return;
    }
    if (!product) {
      onToast('আগে একটি প্যাক বা PDF বান্ডেল নির্বাচন করুন');
      return;
    }
    setGrantingManual(true);
    try {
      await grantFreeOrManualPurchase({
        targetUid: uid,
        product,
        orderId: 'manual_admin_unlock',
      });
      onToast(`"${product.title}" পেমেন্ট ছাড়াই আনলক করে দেওয়া হয়েছে!`);
      setManualUid('');
    } catch (err) {
      onToast(formatStoreError(err, 'আনলক করা যায়নি। UID ও অনুমতি যাচাই করুন।'));
    } finally {
      setGrantingManual(false);
    }
  };

  const handleSyncLocks = async () => {
    setSyncingLocks(true);
    try {
      const { lockedCount, unlockedCount } = await syncAllAnimationLocksAdmin();
      onToast(
        `লক সিঙ্ক সম্পন্ন: ${toBanglaDigits(lockedCount)}টি অ্যানিমেশন লকড` +
          (unlockedCount > 0 ? `, ${toBanglaDigits(unlockedCount)}টি আনলকড` : ''),
      );
    } catch (err) {
      onToast(formatStoreError(err, 'লক সিঙ্ক করা যায়নি।'));
    } finally {
      setSyncingLocks(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditorError('');
    if (!draft.title.trim()) {
      setEditorError('প্যাক বা PDF-এর নাম লিখুন।');
      return;
    }
    const normPreview = normalizeHttpsUrlInput(draft.previewUrl);
    if (normPreview && !isValidHttpsUrl(normPreview)) {
      setEditorError('নমুনা লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে।');
      return;
    }
    const normDelivery = normalizeHttpsUrlInput(draft.deliveryUrl);
    if (draft.type === 'pdf' && normDelivery && !isValidHttpsUrl(normDelivery)) {
      setEditorError('PDF ডাউনলোড লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে।');
      return;
    }
    const normCover =
      draft.coverMode === 'url' ? normalizeHttpsUrlInput(draft.coverUrl) : draft.coverUrl;
    if (draft.coverMode === 'url' && normCover && !isValidHttpsUrl(normCover)) {
      setEditorError('কভার ছবির লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে।');
      return;
    }

    setSavingProduct(true);
    try {
      const hasGithubPdf = draft.type === 'pdf' && Boolean(draft.githubPdfPath);
      const parsedDuration = Number(draft.durationDays);
      const safeDurationDays =
        Number.isFinite(parsedDuration) && parsedDuration >= 0
          ? Math.min(3650, Math.round(parsedDuration))
          : 365;
      await upsertStoreProduct({
        id: draft.id,
        title: draft.title,
        type: draft.type,
        topic: draft.topic,
        description: draft.description,
        highlights: draft.highlightsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        priceBdt: Number(draft.priceBdt) || 0,
        originalPriceBdt: Number(draft.originalPriceBdt) || 0,
        coverUrl: draft.coverMode === 'auto' ? '' : normCover,
        animationIds: draft.animationIds,
        pageCount: Number(draft.pageCount) || 0,
        fileSizeLabel: draft.fileSizeLabel,
        previewUrl: normPreview,
        featured: draft.featured,
        status: draft.status,
        sortOrder: Number(draft.sortOrder) || 10,
        durationDays: safeDurationDays,
        storageType: hasGithubPdf ? 'github' : 'link',
        githubPdfPath: hasGithubPdf ? draft.githubPdfPath : '',
        pdfFileName: hasGithubPdf ? draft.pdfFileName : '',
        pdfSizeBytes: hasGithubPdf ? draft.pdfSizeBytes : 0,
        deliveryUrl: normDelivery,
        deliveryNote: draft.deliveryNote,
      });

      // Clean up any replaced or removed old GitHub PDF files only after save succeeds
      const toDelete = pendingPdfDeletePaths.filter(
        (p) => p && p !== draft.githubPdfPath,
      );
      if (toDelete.length > 0) {
        await Promise.all(
          toDelete.map((oldPath) => deletePdfFromGithub(oldPath).catch(() => {})),
        );
      }

      setPendingPdfDeletePaths([]);
      onToast(draft.id ? 'পণ্য আপডেট হয়েছে' : 'নতুন পণ্য সফলভাবে যোগ হয়েছে!');
      setEditorOpen(false);
      setSubTab('products');
      await loadAll();
    } catch (err) {
      const msg = formatStoreError(err, 'সংরক্ষণ করা যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।');
      setEditorError(msg);
      onToast(msg);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (product: StoreProduct) => {
    let githubPdfPath = '';
    let pdfFileName = '';
    if (product.type === 'pdf') {
      try {
        const d = await fetchStoreDelivery(product.id);
        githubPdfPath = d?.githubPdfPath || '';
        pdfFileName = d?.pdfFileName || `${product.title}.pdf`;
      } catch {
        // ignore
      }
    }

    setConfirmDelete({
      title: 'প্রোডাক্ট মুছে ফেলুন',
      message: githubPdfPath
        ? `"${product.title}" ও এর সাথে যুক্ত PDF ফাইল (${pdfFileName}) স্থায়ীভাবে মুছে যাবে। মুছার আগে চাইলে নিচের বাটনে ডাউনলোড করে রাখুন।`
        : `"${product.title}" স্টোর থেকে স্থায়ীভাবে মুছে ফেলবেন?`,
      downloadLabel: githubPdfPath ? 'আগে PDF ডাউনলোড করুন' : undefined,
      onDownloadBeforeDelete: githubPdfPath
        ? async () => {
            await handleDownloadAdminPdf(githubPdfPath, pdfFileName);
          }
        : undefined,
      onConfirm: async () => {
        try {
          await deleteStoreProduct(product.id);
          if (githubPdfPath) {
            await deletePdfFromGithub(githubPdfPath).catch(() => {});
          }
          onToast('পণ্য মুছে ফেলা হয়েছে');
          await loadAll();
        } catch (err) {
          onToast(formatStoreError(err, 'মোছা যায়নি'));
        }
      },
    });
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      await saveStoreConfig(config);
      onStoreVisibilityChange?.(config.storeVisible);
      onToast('পেমেন্ট সেটিংস সংরক্ষিত হয়েছে');
    } catch (err) {
      onToast(formatStoreError(err, 'সেটিংস সেভ করা যায়নি'));
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleBuyerAccess = async (order: StoreOrder) => {
    const nextRevoke = !order.accessRevoked;
    setBusyOrderId(order.id);
    try {
      const matchedProduct = products.find((p) => p.id === order.productId);
      await toggleOrderAccessRevoked(order, nextRevoke, matchedProduct?.durationDays);
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, accessRevoked: nextRevoke } : o)),
      );
      onToast(
        nextRevoke
          ? `${order.buyerName}-এর অ্যাক্সেস বন্ধ করা হয়েছে।`
          : `${order.buyerName}-এর অ্যাক্সেস আবার চালু করা হয়েছে!`,
      );
    } catch (err) {
      onToast(formatStoreError(err, 'অ্যাক্সেস পরিবর্তন করা যায়নি।'));
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleQuickToggleStatus = async (product: StoreProduct) => {
    const nextStatus: StoreProductStatus = product.status === 'published' ? 'draft' : 'published';
    setBusyProductId(product.id);
    try {
      await quickUpdateStoreProductFields(product, { status: nextStatus });
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, status: nextStatus } : p)),
      );
      onToast(nextStatus === 'published' ? 'পণ্য লাইভ হয়েছে!' : 'পণ্য ড্রাফটে নেওয়া হয়েছে।');
    } catch (err) {
      onToast(formatStoreError(err, 'স্ট্যাটাস পরিবর্তন করা যায়নি।'));
    } finally {
      setBusyProductId(null);
    }
  };

  const handleQuickTogglePrice = async (product: StoreProduct) => {
    const isFree = product.priceBdt <= 0;
    const nextPrice = isFree
      ? product.originalPriceBdt > 0
        ? product.originalPriceBdt
        : product.type === 'animation_bundle'
          ? 149
          : 99
      : 0;
    setBusyProductId(product.id);
    try {
      await quickUpdateStoreProductFields(product, { priceBdt: nextPrice });
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, priceBdt: nextPrice } : p)),
      );
      onToast(
        nextPrice === 0
          ? 'পণ্য এখন ফ্রি!'
          : `পণ্য এখন পেইড (৳${toBanglaDigits(nextPrice)})`,
      );
    } catch (err) {
      onToast(formatStoreError(err, 'মূল্য পরিবর্তন করা যায়নি।'));
    } finally {
      setBusyProductId(null);
    }
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCoupon(true);
    try {
      if (couponMode === 'bulk') {
        const prefix = sanitizeCouponCode(couponCodeInput || 'GIFT').slice(0, 12) || 'GIFT';
        const count = Math.max(1, Math.min(25, Math.round(Number(bulkCountInput) || 5)));
        const created = await createBulkGiftCoupons({
          prefix,
          count,
          productId: couponProductId,
          expiresDate: couponExpiresInput.trim() || undefined,
        });
        setLastGeneratedCodes(created);
        setCouponCodeInput('');
        setCouponExpiresInput('');
        setCouponProductId('');
        const refreshed = await fetchStoreCouponsAdmin();
        setCoupons(refreshed);
        onToast(`${toBanglaDigits(created.length)}টি একবার ব্যবহার্য গিফট কোড তৈরি হয়েছে!`);
        return;
      }

      const cleanCode = sanitizeCouponCode(couponCodeInput);
      const isFree = couponMode === 'free';
      const discountNum = isFree ? 0 : Math.round(Number(couponDiscountInput) || 0);
      const maxUsesNum = Math.max(0, Math.min(10000, Math.round(Number(couponMaxUsesInput) || 0)));
      if (cleanCode.length < 3) {
        onToast('কুপন কোড কমপক্ষে ৩ অক্ষরের দিন (যেমন: FREEBCS)');
        return;
      }
      if (!isFree && discountNum < 1) {
        onToast('ছাড়ের পরিমাণ কমপক্ষে ৳১ দিন');
        return;
      }
      await upsertStoreCoupon({
        code: cleanCode,
        discountBdt: discountNum,
        freeUnlock: isFree,
        productId: couponProductId,
        maxUses: maxUsesNum,
        active: true,
        expiresDate: couponExpiresInput.trim() || undefined,
      });
      setCouponCodeInput('');
      setCouponExpiresInput('');
      setCouponProductId('');
      setCouponMaxUsesInput('');
      const refreshed = await fetchStoreCouponsAdmin();
      setCoupons(refreshed);
      onToast(
        isFree
          ? `১০০% ফ্রি কুপন "${cleanCode}" চালু হয়েছে!`
          : `কুপন "${cleanCode}" (৳${toBanglaDigits(discountNum)} ছাড়) চালু হয়েছে!`,
      );
    } catch (err) {
      onToast(formatStoreError(err, 'কুপন সেভ করা যায়নি।'));
    } finally {
      setSavingCoupon(false);
    }
  };

  const handleCopyText = async (text: string, toastMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(toastMsg);
    } catch {
      onToast('কপি করা যায়নি, হাতে সিলেক্ট করে কপি করুন।');
    }
  };

  const handleToggleCoupon = async (coupon: StoreCoupon) => {
    setBusyCouponCode(coupon.code);
    try {
      await toggleStoreCouponActive(coupon.code, !coupon.active);
      setCoupons((prev) =>
        prev.map((c) => (c.code === coupon.code ? { ...c, active: !coupon.active } : c)),
      );
      onToast(coupon.active ? 'কুপন বন্ধ করা হয়েছে' : 'কুপন চালু করা হয়েছে');
    } catch (err) {
      onToast(formatStoreError(err, 'কুপন পরিবর্তন করা যায়নি'));
    } finally {
      setBusyCouponCode(null);
    }
  };

  const handleDeleteCoupon = async (coupon: StoreCoupon) => {
    setBusyCouponCode(coupon.code);
    try {
      await deleteStoreCoupon(coupon.code);
      setCoupons((prev) => prev.filter((c) => c.code !== coupon.code));
      onToast(`কুপন "${coupon.code}" মুছে ফেলা হয়েছে`);
    } catch (err) {
      onToast(formatStoreError(err, 'কুপন মোছা যায়নি'));
    } finally {
      setBusyCouponCode(null);
    }
  };

  const previewProduct: StoreProduct = useMemo(
    () => ({
      id: draft.id || 'preview',
      title: draft.title || 'প্যাকেজের শিরোনাম এখানে দেখাবে',
      type: draft.type,
      topic: draft.topic || 'গণিত শর্টকাট',
      description: draft.description,
      highlights: draft.highlightsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      priceBdt: Number(draft.priceBdt) || 0,
      originalPriceBdt: Number(draft.originalPriceBdt) || 0,
      coverUrl: draft.coverMode === 'auto' ? '' : draft.coverUrl,
      animationIds: draft.animationIds,
      pageCount: Number(draft.pageCount) || 0,
      fileSizeLabel: draft.fileSizeLabel,
      previewUrl: draft.previewUrl,
      featured: draft.featured,
      status: draft.status,
      sortOrder: Number(draft.sortOrder) || 10,
      durationDays:
        Number.isFinite(Number(draft.durationDays)) && Number(draft.durationDays) >= 0
          ? Math.min(3650, Math.round(Number(draft.durationDays)))
          : 365,
    }),
    [draft],
  );

  return (
    <div className="space-y-4">
      {/* Refined Editorial Header + Quiet KPIs + 4-Tab Bar */}
      <div className="surface-card overflow-hidden rounded-3xl">
        <div className="hero-surface px-5 py-4 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[17px] font-extrabold tracking-tight leading-snug">
              ডিজিটাল স্টোর
            </h2>
            <p className="mt-0.5 text-[12px] text-white/78 tabular-nums">
              {toBanglaDigits(pendingOrdersCount)} পেন্ডিং
              <span className="mx-1.5 opacity-45">·</span>
              {toBanglaDigits(approvedBuyers.length)} ক্রেতা
              <span className="mx-1.5 opacity-45">·</span>
              ৳{toBanglaDigits(totalApprovedRevenue)} আয়
              <span className="mx-1.5 opacity-45">·</span>
              {toBanglaDigits(products.length)} আইটেম
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenStorePreview && (
              <button
                type="button"
                onClick={onOpenStorePreview}
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-[11.5px] font-bold text-white hover:bg-white/18 transition-colors cursor-pointer"
                title="স্টোর প্রিভিউ"
              >
                <Eye className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">প্রিভিউ</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-white/18 transition-colors cursor-pointer"
              aria-label="রিফ্রেশ"
              title="রিফ্রেশ"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              disabled={togglingVisibility}
              onClick={() => void handleToggleStoreVisible()}
              className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3.5 text-[11.5px] font-extrabold transition-all cursor-pointer disabled:opacity-60 ${
                config.storeVisible
                  ? 'bg-[#f0d07a] text-[#11221c] hover:brightness-95'
                  : 'border border-white/25 bg-black/20 text-white/90 hover:bg-black/30'
              }`}
              title="অ্যাপে স্টোর অপশন দেখাবেন নাকি লুকাবেন"
            >
              {togglingVisibility ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : config.storeVisible ? (
                <Eye className="h-3.5 w-3.5" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" />
              )}
              <span>{config.storeVisible ? 'স্টোর চালু' : 'লুকানো'}</span>
            </button>
          </div>
        </div>

        {/* Clean Underline-Style 5-Tab Bar */}
        <div className="grid grid-cols-5 border-t border-line/60 bg-surface px-1 sm:px-2">
          {(
            [
              { id: 'orders', label: 'অর্ডার', count: pendingOrdersCount, highlight: true },
              { id: 'buyers', label: 'ক্রেতা', count: approvedBuyers.length, highlight: false },
              { id: 'products', label: 'প্রোডাক্ট', count: products.length, highlight: false },
              { id: 'reports', label: 'রিপোর্ট', count: 0, highlight: false },
              { id: 'settings', label: 'সেটিংস', count: 0, highlight: false },
            ] as const
          ).map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`relative flex items-center justify-center gap-1 py-3 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'text-emerald-deep dark:text-[#f0d07a]'
                    : 'text-ink-soft hover:text-ink'
                }`}
              >
                <span>{t.label}</span>
                {t.count > 0 && (
                  <span
                    className={`hidden sm:inline tabular-nums text-[11px] ${
                      t.highlight
                        ? 'font-extrabold text-amber-700 dark:text-[#f0d07a]'
                        : 'opacity-70'
                    }`}
                  >
                    ({toBanglaDigits(t.count)})
                  </span>
                )}
                {t.highlight && t.count > 0 && (
                  <span className="sm:hidden h-1.5 w-1.5 rounded-full bg-amber-500" />
                )}
                {active && (
                  <span className="absolute bottom-0 left-2 right-2 h-[2.5px] rounded-full bg-emerald-brand dark:bg-[#f0d07a]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {loadError && (
        <div className="rounded-2xl border border-bad-line bg-bad-bg px-4 py-2.5 text-xs font-semibold text-bad">
          {loadError}
        </div>
      )}

      {/* Sub-tab 1: Orders Verification */}
      {subTab === 'orders' && (
        <div className="space-y-3">
          <div className="surface-card rounded-2xl p-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'pending', label: 'পেন্ডিং' },
                  { id: 'approved', label: 'অনুমোদিত' },
                  { id: 'rejected', label: 'বাতিল' },
                  { id: 'all', label: 'সব' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOrderFilter(f.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    orderFilter === f.id
                      ? 'bg-emerald-deep text-white'
                      : 'text-ink-muted hover:bg-canvas hover:text-ink'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 sm:max-w-sm flex-1 justify-end">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft" />
                <input
                  type="text"
                  value={orderQuery}
                  onChange={(e) => setOrderQuery(e.target.value)}
                  placeholder="নাম বা TrxID খুঁজুন..."
                  className="w-full rounded-xl border border-line bg-canvas/60 pl-8 pr-3 py-1.5 text-xs text-ink outline-none focus:border-emerald-brand"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowManualUnlock((v) => !v)}
                title="পেমেন্ট ছাড়া আনলক দিন"
                className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[11px] font-bold transition-colors cursor-pointer ${
                  showManualUnlock
                    ? 'bg-emerald-tint text-emerald-deep'
                    : 'text-ink-soft hover:bg-canvas hover:text-ink'
                }`}
              >
                <Unlock className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">ম্যানুয়াল</span>
              </button>
            </div>
          </div>

          {showManualUnlock && (
            <form
              onSubmit={(e) => void handleManualGrant(e)}
              className="surface-card rounded-2xl border border-brass-line/70 bg-brass-tint/15 p-3.5 space-y-2"
            >
              <p className="text-xs font-bold text-ink">
                পেমেন্ট ছাড়া নির্দিষ্ট শিক্ষার্থীকে আনলক দিন
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <input
                  type="text"
                  value={manualUid}
                  onChange={(e) => setManualUid(e.target.value)}
                  placeholder="ইউজারের UID"
                  className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink outline-none focus:border-emerald-brand"
                />
                <select
                  value={manualProductId}
                  onChange={(e) => setManualProductId(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink outline-none focus:border-emerald-brand"
                >
                  <option value="">প্যাক / PDF বাছাই করুন</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.priceBdt <= 0 ? 'ফ্রি' : `৳${toBanglaDigits(p.priceBdt)}`})
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={grantingManual || products.length === 0}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-deep px-4 py-2 text-xs font-extrabold text-[#f0d07a] hover:brightness-110 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {grantingManual ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5" />
                  )}
                  আনলক দিন
                </button>
              </div>
            </form>
          )}



          {filteredOrders.length === 0 ? (
            <div className="surface-card rounded-3xl px-6 py-10 text-center space-y-1">
              <p className="text-sm font-bold text-ink">এই তালিকায় কোনো অর্ডার নেই</p>
              <p className="text-xs text-ink-soft">নতুন অর্ডার জমা পড়লে এখানেই সাথে সাথে দেখাবে।</p>
            </div>
          ) : (
            <div className="surface-card overflow-hidden rounded-3xl divide-y divide-line/80">
              {filteredOrders.map((order) => {
                const pm = PAYMENT_METHOD_META[order.paymentMethod];
                const isBusy = busyOrderId === order.id;
                const statusLabel =
                  order.status === 'approved'
                    ? 'অনুমোদিত'
                    : order.status === 'rejected'
                      ? 'বাতিল'
                      : 'যাচাই বাকি';
                const statusCls =
                  order.status === 'approved'
                    ? 'text-ok'
                    : order.status === 'rejected'
                      ? 'text-bad'
                      : 'text-warn';
                return (
                  <article
                    key={order.id}
                    className="px-4 py-4 sm:px-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between transition-colors hover:bg-canvas/40"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px]">
                        <span className={`font-bold ${statusCls}`}>{statusLabel}</span>
                        <span className="text-ink-soft" aria-hidden="true">·</span>
                        <span className="font-semibold text-ink-muted">{pm.bn}</span>
                        <span className="text-ink-soft" aria-hidden="true">·</span>
                        <span className="font-mono font-bold text-ink">{order.trxId}</span>
                        {order.couponCode && (
                          <>
                            <span className="text-ink-soft" aria-hidden="true">·</span>
                            <span className="font-semibold text-emerald-brand">
                              কুপন {order.couponCode}
                              {order.discountBdt ? ` (-৳${toBanglaDigits(order.discountBdt)})` : ''}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <p className="text-[14.5px] font-bold text-ink leading-snug">
                          {order.productTitle}
                        </p>
                        <span className="text-sm font-extrabold text-emerald-deep dark:text-[#f0d07a] tabular-nums">
                          {order.amountBdt <= 0 ? 'ফ্রি' : `৳${toBanglaDigits(order.amountBdt)}`}
                        </span>
                      </div>

                      <p className="text-xs text-ink-soft">
                        <span className="font-semibold text-ink-muted">{order.buyerName}</span>
                        {order.buyerEmail ? ` · ${order.buyerEmail}` : ''}
                        {order.paymentMethod !== 'coupon' && order.senderNumber && (
                          <>
                            {' · '}
                            <span className="tabular-nums">{order.senderNumber}</span>
                          </>
                        )}
                      </p>

                      {order.paymentMethod !== 'coupon' && (() => {
                        const waUrl = getBangladeshWhatsAppUrl(
                          order.senderNumber,
                          `আসসালামু আলাইকুম ${order.buyerName}, "${order.productTitle}" (TrxID: ${order.trxId}) অর্ডারের বিষয়ে যোগাযোগ করছি।`,
                        );
                        const telUrl = getTelHref(order.senderNumber);
                        if (!waUrl && !telUrl) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-brand/30 bg-emerald-tint/50 px-2.5 py-1 text-[11px] font-bold text-emerald-deep hover:bg-emerald-tint transition-colors dark:text-[#9ef0c8]"
                              >
                                <MessageCircle className="h-3 w-3" />
                                WhatsApp
                              </a>
                            )}
                            {telUrl && (
                              <a
                                href={telUrl}
                                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-bold text-ink-muted hover:text-ink transition-colors"
                              >
                                <Phone className="h-3 w-3" />
                                কল
                              </a>
                            )}
                          </div>
                        );
                      })()}
                      {showManualUnlock && (
                        <button
                          type="button"
                          onClick={() => {
                            setManualUid(order.uid);
                            setManualProductId(order.productId);
                            onToast('ম্যানুয়াল আনলক বক্সে বসানো হয়েছে');
                          }}
                          className="text-[11px] font-bold text-emerald-brand hover:underline cursor-pointer"
                        >
                          ম্যানুয়াল আনলক বক্সে বসান
                        </button>
                      )}
                      {order.adminNote && (
                        <p className="text-[11.5px] text-ink-muted">নোট: {order.adminNote}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {order.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleApprove(order)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-deep px-4 text-xs font-bold text-white hover:brightness-110 transition-all cursor-pointer disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5 text-[#f0d07a]" />
                            )}
                            অনুমোদন
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setRejectTarget(order);
                              setRejectNote('');
                            }}
                            className="inline-flex h-9 items-center gap-1 rounded-xl border border-line bg-surface px-3.5 text-xs font-bold text-ink-muted hover:border-bad-line hover:text-bad transition-colors cursor-pointer disabled:opacity-50"
                          >
                            বাতিল
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 2: Buyers List with Monogram Rows & 1-Click Access Switch */}
      {subTab === 'buyers' && (
        <div className="space-y-3">
          <div className="surface-card rounded-2xl px-4 py-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-ink-muted">
              মোট ক্রেতা{' '}
              <strong className="text-ink tabular-nums">{toBanglaDigits(approvedBuyers.length)}</strong>
              <span className="mx-1.5 text-ink-soft" aria-hidden="true">·</span>
              এক ক্লিকে অ্যাক্সেস চালু বা বন্ধ করুন
            </p>
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft" />
              <input
                type="text"
                value={buyerQuery}
                onChange={(e) => setBuyerQuery(e.target.value)}
                placeholder="নাম, ইমেইল বা প্যাক খুঁজুন..."
                className="w-full rounded-xl border border-line bg-canvas/60 pl-8 pr-3 py-1.5 text-xs text-ink outline-none focus:border-emerald-brand"
              />
            </div>
          </div>

          {filteredBuyers.length === 0 ? (
            <div className="surface-card rounded-3xl px-6 py-10 text-center space-y-1">
              <p className="text-sm font-bold text-ink">কোনো অনুমোদিত ক্রেতা নেই</p>
              <p className="text-xs text-ink-soft">অর্ডার অনুমোদন করলেই ক্রেতা এখানে যুক্ত হবেন।</p>
            </div>
          ) : (
            <div className="surface-card overflow-hidden rounded-3xl divide-y divide-line/80">
              {filteredBuyers.map((buyer) => {
                const isBusy = busyOrderId === buyer.id;
                const isRevoked = Boolean(buyer.accessRevoked);
                const initial = (buyer.buyerName.trim()[0] || 'U').toUpperCase();
                return (
                  <article
                    key={buyer.id}
                    className="px-4 py-3.5 sm:px-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between transition-colors hover:bg-canvas/40"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                          isRevoked
                            ? 'bg-bad-bg text-bad'
                            : 'bg-emerald-tint text-emerald-deep dark:bg-emerald-deep/40 dark:text-[#f0d07a]'
                        }`}
                      >
                        {initial}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-[13.5px] font-bold text-ink truncate">
                            {buyer.buyerName}
                          </span>
                          <span
                            className={`text-[11px] font-bold ${
                              isRevoked ? 'text-bad' : 'text-ok'
                            }`}
                          >
                            {isRevoked ? 'বন্ধ' : 'সক্রিয়'}
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted truncate">
                          {buyer.productTitle}
                          <span className="mx-1.5 text-ink-soft" aria-hidden="true">·</span>
                          <span className="font-bold text-ink tabular-nums">
                            {buyer.amountBdt <= 0 ? 'ফ্রি' : `৳${toBanglaDigits(buyer.amountBdt)}`}
                          </span>
                          {buyer.couponCode ? (
                            <span className="text-emerald-brand font-semibold">
                              {' '}
                              ({buyer.couponCode})
                            </span>
                          ) : null}
                          <span className="mx-1.5 text-ink-soft" aria-hidden="true">·</span>
                          <span className="text-ink-soft">
                            {(() => {
                              const d =
                                typeof buyer.durationDays === 'number'
                                  ? buyer.durationDays
                                  : products.find((p) => p.id === buyer.productId)?.durationDays ?? 365;
                              if (d === 0) return 'আজীবন';
                              const startMs = buyer.reviewedAt?.getTime() || buyer.createdAt?.getTime();
                              if (startMs) {
                                const expDate = new Date(startMs + d * 86400000);
                                const expiredNow = expDate.getTime() < Date.now();
                                return expiredNow
                                  ? 'মেয়াদ শেষ'
                                  : `মেয়াদ ${expDate.toLocaleDateString('bn-BD')}`;
                              }
                              return `${toBanglaDigits(d)} দিন`;
                            })()}
                          </span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleBuyerAccess(buyer)}
                      className={`inline-flex h-8.5 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-all cursor-pointer disabled:opacity-50 shrink-0 ${
                        isRevoked
                          ? 'bg-emerald-deep text-[#f0d07a] hover:brightness-110'
                          : 'border border-line bg-surface text-ink-muted hover:border-bad-line hover:bg-bad-bg hover:text-bad'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : isRevoked ? (
                        <Unlock className="h-3.5 w-3.5" />
                      ) : (
                        <Lock className="h-3.5 w-3.5" />
                      )}
                      {isRevoked ? 'চালু করুন' : 'বন্ধ করুন'}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 3: Products & Bundles */}
      {subTab === 'products' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditorError('');
                  setShowAdvanced(false);
                  handleOpenNewProduct('animation_bundle');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-deep px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-[#f0d07a]" />
                কোর্স / HTML প্যাক
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditorError('');
                  setShowAdvanced(false);
                  handleOpenNewProduct('pdf');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-brass-line bg-brass-tint px-3.5 py-2 text-xs font-bold text-[#6b4d12] dark:text-[#f0d07a] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                PDF নোট
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditorError('');
                  setShowAdvanced(false);
                  handleOpenNewProduct('combo_pass');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-brass-line bg-gradient-to-r from-[#2c2107] to-[#113d2d] px-3.5 py-2 text-xs font-extrabold text-[#fde68a] shadow-xs hover:brightness-110 cursor-pointer"
              >
                <Crown className="h-3.5 w-3.5" />
                কমবো পাস
              </button>
              <button
                type="button"
                onClick={() => {
                  setPdfGenSource('toolbar');
                  setPdfGenOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#c3922e] to-[#dfaf4d] px-3.5 py-2 text-xs font-extrabold text-[#11221c] shadow-xs hover:brightness-105 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                অটো PDF তৈরি করুন
              </button>
            </div>
            {products.some((p) => p.type === 'animation_bundle' && p.animationIds.length > 0) && (
              <button
                type="button"
                disabled={syncingLocks}
                onClick={() => void handleSyncLocks()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-[11.5px] font-bold text-ink-muted hover:border-emerald-brand/50 hover:text-ink cursor-pointer disabled:opacity-60"
              >
                {syncingLocks ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                পুরোনো লক সিঙ্ক
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.length === 0 ? (
            <div className="surface-card sm:col-span-2 lg:col-span-3 rounded-3xl p-8 text-center">
              <ShoppingBag className="mx-auto h-9 w-9 text-brass/80" />
              <p className="mt-2 text-sm font-bold text-ink">কোনো প্যাক বা PDF বান্ডেল তৈরি হয়নি</p>
              <p className="mt-1 text-xs text-ink-soft">
                উপরের "+ অ্যানিমেশন প্যাক" অথবা "+ PDF বান্ডেল" বাটনে ক্লিক করে প্রথম আইটেম যোগ করুন।
              </p>
            </div>
          ) : (
            products.map((product) => (
              <article
                key={product.id}
                className="surface-card group flex flex-col overflow-hidden rounded-3xl"
              >
                <div className="relative">
                  <ProductPosterCover product={product} compact />
                  <button
                    type="button"
                    disabled={busyProductId === product.id}
                    onClick={() => void handleQuickToggleStatus(product)}
                    title="ক্লিক করে লাইভ ↔ ড্রাফট পরিবর্তন করুন"
                    className={`absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-extrabold shadow-xs transition-all cursor-pointer disabled:opacity-60 ${
                      product.status === 'published'
                        ? 'bg-emerald-deep text-[#f0d07a] hover:brightness-110'
                        : 'bg-black/75 text-white hover:bg-black/90'
                    }`}
                  >
                    {busyProductId === product.id && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                    {product.status === 'published' ? 'লাইভ' : 'ড্রাফট'}
                  </button>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <p className="text-[11px] font-semibold text-emerald-brand">
                    {product.topic} ·{' '}
                    {product.type === 'combo_pass'
                      ? 'অল-ইন-ওয়ান কমবো'
                      : product.type === 'animation_bundle'
                        ? `${toBanglaDigits(getStoreProductTotalLessons(product))}টি লেসন`
                        : product.pageCount
                          ? `${toBanglaDigits(product.pageCount)} পৃষ্ঠা`
                          : 'PDF নোট'}
                    {' · '}
                    <span className="text-ink-soft">
                      {product.durationDays === 0
                        ? 'আজীবন'
                        : `${toBanglaDigits(product.durationDays)} দিন`}
                    </span>
                  </p>
                  <h4 className="mt-1 text-sm font-extrabold text-ink line-clamp-2">
                    {product.title}
                  </h4>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2">
                      <span className="text-base font-extrabold text-emerald-deep dark:text-[#f0d07a] tabular-nums">
                        {product.priceBdt <= 0 ? 'ফ্রি' : `৳${toBanglaDigits(product.priceBdt)}`}
                      </span>
                      {product.originalPriceBdt > product.priceBdt && (
                        <span className="text-[11px] text-ink-soft line-through tabular-nums">
                          ৳{toBanglaDigits(product.originalPriceBdt)}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={busyProductId === product.id}
                      onClick={() => void handleQuickTogglePrice(product)}
                      title="ক্লিক করে ফ্রি ↔ পেইড পরিবর্তন করুন"
                      className={`rounded-lg border px-2 py-0.5 text-[10.5px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                        product.priceBdt <= 0
                          ? 'border-ok-line bg-ok-bg text-ok'
                          : 'border-brass-line bg-brass-tint/60 text-[#6b4d12] dark:text-[#f0d07a]'
                      }`}
                    >
                      {product.priceBdt <= 0 ? 'ফ্রি → পেইড' : 'পেইড → ফ্রি'}
                    </button>
                  </div>
                  <div className="mt-auto flex items-center gap-1.5 pt-3 border-t border-line">
                    {product.type === 'animation_bundle' && (
                      <button
                        type="button"
                        onClick={() => setLessonsProduct(product)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-deep py-2 text-xs font-bold text-[#f0d07a] hover:brightness-110 cursor-pointer"
                      >
                        <Film className="h-3.5 w-3.5" /> HTML লেসন
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleEditProduct(product)}
                      className={`inline-flex items-center justify-center gap-1 rounded-xl border border-line bg-canvas/70 py-2 text-xs font-bold text-ink hover:border-emerald-brand/50 cursor-pointer ${
                        product.type === 'animation_bundle' ? 'px-3' : 'flex-1'
                      }`}
                    >
                      <Pencil className="h-3.5 w-3.5" /> {product.type === 'animation_bundle' ? '' : 'সম্পাদনা'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteProduct(product)}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line text-ink-soft hover:border-bad-line hover:text-bad cursor-pointer"
                      aria-label="মুছে ফেলুন"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            ))
          )}
          </div>
        </div>
      )}

      {/* Sub-tab 4: Sales & Coupon Report */}
      {subTab === 'reports' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="surface-card rounded-2xl p-4">
              <p className="text-[11px] font-semibold text-ink-soft">এই মাসের আয়</p>
              <p className="mt-1 text-lg sm:text-xl font-extrabold text-emerald-deep dark:text-[#f0d07a] tabular-nums">
                ৳{toBanglaDigits(salesReport.monthRevenue)}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-soft tabular-nums">
                {toBanglaDigits(salesReport.monthOrders)}টি অর্ডার
              </p>
            </div>
            <div className="surface-card rounded-2xl p-4">
              <p className="text-[11px] font-semibold text-ink-soft">মোট বিক্রি</p>
              <p className="mt-1 text-lg sm:text-xl font-extrabold text-ink tabular-nums">
                {toBanglaDigits(salesReport.totalSales)}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-soft tabular-nums">
                মোট ৳{toBanglaDigits(totalApprovedRevenue)}
              </p>
            </div>
            <div className="surface-card rounded-2xl p-4">
              <p className="text-[11px] font-semibold text-ink-soft">কুপনে আনলক</p>
              <p className="mt-1 text-lg sm:text-xl font-extrabold text-emerald-brand tabular-nums">
                {toBanglaDigits(salesReport.couponUnlocks)}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-soft tabular-nums">
                ছাড় ৳{toBanglaDigits(salesReport.totalDiscountGiven)}
              </p>
            </div>
          </div>

          <div className="surface-card rounded-3xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-emerald-brand" />
              <h3 className="text-sm font-extrabold text-ink">কোন কোর্স বেশি বিক্রি হয়েছে</h3>
            </div>
            {salesReport.topProducts.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-soft">
                এখনো কোনো অনুমোদিত বিক্রি নেই।
              </p>
            ) : (
              <div className="divide-y divide-line/70">
                {salesReport.topProducts.map((item) => {
                  const pct = Math.max(8, Math.round((item.revenue / salesReport.maxProductRevenue) * 100));
                  return (
                    <div key={item.id} className="py-3 space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-bold text-ink truncate">{item.title}</span>
                        <span className="shrink-0 font-extrabold text-emerald-deep dark:text-[#f0d07a] tabular-nums">
                          {toBanglaDigits(item.count)} জন · ৳{toBanglaDigits(item.revenue)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                        <div
                          className="h-full rounded-full bg-emerald-brand"
                          style={{ width: `${item.revenue > 0 ? pct : 12}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="surface-card rounded-3xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-ink">কুপন ব্যবহারের হিসাব</h3>
              {salesReport.totalGiftCount > 0 && (
                <span className="text-[11px] font-semibold text-ink-soft tabular-nums">
                  গিফট কোড ব্যবহৃত: {toBanglaDigits(salesReport.usedGiftCount)}/{toBanglaDigits(salesReport.totalGiftCount)}
                </span>
              )}
            </div>
            {salesReport.couponStats.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-soft">এখনো কোনো কুপন তৈরি হয়নি।</p>
            ) : (
              <div className="divide-y divide-line/70">
                {salesReport.couponStats.slice(0, 25).map((c) => (
                  <div key={c.code} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                    <div className="min-w-0">
                      <span className="font-mono font-extrabold text-emerald-deep dark:text-[#f0d07a]">
                        {c.code}
                      </span>
                      <span className="ml-2 text-ink-soft">
                        {c.oneTime ? 'গিফট (১ বার)' : c.freeUnlock ? '১০০% ফ্রি' : `-৳${toBanglaDigits(c.discountBdt)}`}
                      </span>
                    </div>
                    <div className="shrink-0 font-bold text-ink tabular-nums">
                      {toBanglaDigits(c.orderCount)}
                      {c.maxUses && c.maxUses > 0 ? `/${toBanglaDigits(c.maxUses)}` : ''} বার
                      {c.discountTotal > 0 && (
                        <span className="ml-2 text-[11px] font-normal text-ink-soft">
                          (৳{toBanglaDigits(c.discountTotal)} ছাড়)
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 5: Payment Settings + Offer Banner + Coupons & Bulk Gift Codes */}
      {subTab === 'settings' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleSaveConfig(e)} className="space-y-4">
            {/* Card 1: Store Switch + Payment Numbers */}
            <div className="surface-card rounded-3xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-ink">পেমেন্ট ও স্টোর সেটিংস</h3>
                  <p className="text-xs text-ink-soft">
                    বন্ধ রাখলে নতুন অর্ডার নেওয়া থামবে; আগের ক্রেতারা সব পাবেন।
                  </p>
                </div>
                <label className="relative inline-flex cursor-pointer items-center shrink-0" title="অর্ডার চালু/বন্ধ">
                  <input
                    type="checkbox"
                    checked={config.storeEnabled}
                    onChange={(e) => setConfig((c) => ({ ...c, storeEnabled: e.target.checked }))}
                    className="peer sr-only"
                  />
                  <div className="h-6 w-11 rounded-full bg-line-strong peer-checked:bg-emerald-brand after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all peer-checked:after:translate-x-5" />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {(
                  [
                    { key: 'bkash', label: 'bKash', numKey: 'bkashNumber', typeKey: 'bkashType' },
                    { key: 'nagad', label: 'Nagad', numKey: 'nagadNumber', typeKey: 'nagadType' },
                    { key: 'rocket', label: 'Rocket', numKey: 'rocketNumber', typeKey: 'rocketType' },
                  ] as const
                ).map((pm) => (
                  <div key={pm.key} className="rounded-2xl border border-line bg-canvas/40 p-3 space-y-2">
                    <p className="text-xs font-extrabold text-ink flex items-center gap-1.5">
                      <span className={`h-2 w-2 rounded-full ${PAYMENT_METHOD_META[pm.key].dotCls}`} />
                      {pm.label}
                    </p>
                    <input
                      type="tel"
                      value={config[pm.numKey]}
                      onChange={(e) => setConfig((c) => ({ ...c, [pm.numKey]: e.target.value }))}
                      placeholder="01XXXXXXXXX"
                      className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink outline-none focus:border-emerald-brand"
                    />
                    <select
                      value={config[pm.typeKey]}
                      onChange={(e) =>
                        setConfig((c) => ({
                          ...c,
                          [pm.typeKey]: e.target.value as PaymentAccountType,
                        }))
                      }
                      className="w-full rounded-xl border border-line bg-surface px-2.5 py-1.5 text-[11.5px] font-semibold text-ink outline-none focus:border-emerald-brand"
                    >
                      {Object.entries(ACCOUNT_TYPE_LABELS).map(([val, lbl]) => (
                        <option key={val} value={val}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowExtraSettings((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-bold text-emerald-brand hover:underline cursor-pointer"
              >
                {showExtraSettings ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                নির্দেশনা ও সাপোর্ট নম্বর {showExtraSettings ? 'লুকান' : 'দেখুন'}
              </button>

              {showExtraSettings && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-ink-muted mb-1">
                      চেকআউট নির্দেশনা
                    </label>
                    <textarea
                      rows={2}
                      value={config.paymentInstructions}
                      onChange={(e) => setConfig((c) => ({ ...c, paymentInstructions: e.target.value }))}
                      className="w-full rounded-xl border border-line bg-canvas/60 px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-ink-muted mb-1">
                      সাপোর্ট যোগাযোগ
                    </label>
                    <input
                      type="text"
                      value={config.supportContact}
                      onChange={(e) => setConfig((c) => ({ ...c, supportContact: e.target.value }))}
                      placeholder="WhatsApp 01XXXXXXXXX"
                      className="w-full rounded-xl border border-line bg-canvas/60 px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Card 2: Store Offer Banner */}
            <div className="surface-card rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-ink">অফার ব্যানার</h3>
                  <p className="text-xs text-ink-soft">
                    স্টোরের উপরে ছোট অফার বার ও ১-ট্যাপ কপি বাটন দেখাবে।
                  </p>
                </div>
                <label className="relative inline-flex cursor-pointer items-center shrink-0">
                  <input
                    type="checkbox"
                    checked={Boolean(config.promoEnabled)}
                    onChange={(e) => setConfig((c) => ({ ...c, promoEnabled: e.target.checked }))}
                    className="peer sr-only"
                  />
                  <div className="h-6 w-11 rounded-full bg-line-strong peer-checked:bg-emerald-brand after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all peer-checked:after:translate-x-5" />
                </label>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_160px]">
                <input
                  type="text"
                  maxLength={160}
                  value={config.promoText || ''}
                  onChange={(e) => setConfig((c) => ({ ...c, promoText: e.target.value }))}
                  placeholder="যেমন: আজকের অফার: BCS50 কোডে ৫০ টাকা ছাড়!"
                  className="w-full rounded-xl border border-line bg-canvas/60 px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                />
                <input
                  type="text"
                  value={config.promoCode || ''}
                  onChange={(e) => setConfig((c) => ({ ...c, promoCode: sanitizeCouponCode(e.target.value) }))}
                  placeholder="কোড (BCS50)"
                  className="w-full rounded-xl border border-line bg-canvas/60 px-3 py-2 text-xs font-mono font-bold uppercase text-ink outline-none focus:border-emerald-brand"
                />
              </div>
              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-deep px-5 py-2.5 text-xs font-extrabold text-white hover:brightness-110 cursor-pointer disabled:opacity-60"
                >
                  {savingConfig ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5 text-[#f0d07a]" />}
                  সব সেটিংস সেভ করুন
                </button>
              </div>
            </div>
          </form>

          {/* Clean Voucher-Style Coupon & Bulk Gift Code Manager */}
          <div className="surface-card rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-ink">কুপন ও গিফট কোড</h3>
                <p className="mt-0.5 text-xs text-ink-soft">
                  ছাড়, <strong className="text-emerald-deep dark:text-[#f0d07a]">১০০% ফ্রি আনলক</strong>, ব্যবহার সীমা অথবা একবার ব্যবহার্য বাল্ক গিফট কোড।
                </p>
              </div>
              <div className="inline-flex flex-wrap rounded-xl bg-canvas/80 p-0.5 border border-line/70">
                <button
                  type="button"
                  onClick={() => setCouponMode('amount')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                    couponMode === 'amount'
                      ? 'bg-emerald-deep text-white'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  ছাড় (৳)
                </button>
                <button
                  type="button"
                  onClick={() => setCouponMode('free')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                    couponMode === 'free'
                      ? 'bg-emerald-deep text-[#f0d07a]'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  ১০০% ফ্রি
                </button>
                <button
                  type="button"
                  onClick={() => setCouponMode('bulk')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                    couponMode === 'bulk'
                      ? 'bg-emerald-deep text-[#f0d07a]'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Gift className="h-3 w-3" />
                  বাল্ক গিফট
                </button>
              </div>
            </div>

            <form
              onSubmit={(e) => void handleSaveCoupon(e)}
              className="rounded-2xl border border-line bg-canvas/35 p-3.5 space-y-3"
            >
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-bold text-ink-muted mb-1">
                    {couponMode === 'bulk' ? 'কোড প্রিফিক্স' : 'কুপন কোড'}
                  </label>
                  <input
                    type="text"
                    value={couponCodeInput}
                    onChange={(e) => setCouponCodeInput(sanitizeCouponCode(e.target.value))}
                    placeholder={couponMode === 'bulk' ? 'GIFT' : couponMode === 'free' ? 'FREEBCS' : 'BCS50'}
                    className="w-full h-9 rounded-xl border border-line bg-surface px-3 text-xs font-mono font-bold uppercase text-ink outline-none focus:border-emerald-brand"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-muted mb-1">কোন কোর্স / প্যাক</label>
                  <select
                    value={couponProductId}
                    onChange={(e) => setCouponProductId(e.target.value)}
                    className="w-full h-9 rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-ink outline-none focus:border-emerald-brand"
                  >
                    <option value="">সব কোর্স / প্যাক</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[1fr_1fr_1fr_auto] items-end">
                {couponMode === 'amount' && (
                  <div>
                    <label className="block text-[11px] font-bold text-ink-muted mb-1">ছাড় (৳)</label>
                    <input
                      type="number"
                      min={1}
                      value={couponDiscountInput}
                      onChange={(e) => setCouponDiscountInput(e.target.value)}
                      placeholder="50"
                      className="w-full h-9 rounded-xl border border-line bg-surface px-3 text-xs font-bold text-ink outline-none focus:border-emerald-brand"
                    />
                  </div>
                )}
                {couponMode === 'bulk' ? (
                  <div>
                    <label className="block text-[11px] font-bold text-ink-muted mb-1">কয়টি (১–২৫)</label>
                    <input
                      type="number"
                      min={1}
                      max={25}
                      value={bulkCountInput}
                      onChange={(e) => setBulkCountInput(e.target.value)}
                      placeholder="5"
                      className="w-full h-9 rounded-xl border border-line bg-surface px-3 text-xs font-bold text-ink outline-none focus:border-emerald-brand"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] font-bold text-ink-muted mb-1">ব্যবহার সীমা</label>
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={couponMaxUsesInput}
                      onChange={(e) => setCouponMaxUsesInput(e.target.value)}
                      placeholder="সীমাহীন"
                      className="w-full h-9 rounded-xl border border-line bg-surface px-3 text-xs font-bold text-ink outline-none focus:border-emerald-brand"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-[11px] font-bold text-ink-muted mb-1">শেষ তারিখ</label>
                  <input
                    type="date"
                    value={couponExpiresInput}
                    onChange={(e) => setCouponExpiresInput(e.target.value)}
                    className="w-full h-9 rounded-xl border border-line bg-surface px-2.5 text-xs text-ink outline-none focus:border-emerald-brand"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingCoupon}
                  className="col-span-2 sm:col-span-1 inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-emerald-deep px-5 text-xs font-extrabold text-[#f0d07a] hover:brightness-110 transition-all cursor-pointer disabled:opacity-60 shrink-0"
                >
                  {savingCoupon ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : couponMode === 'bulk' ? <Gift className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  {couponMode === 'bulk' ? 'তৈরি করুন' : 'যোগ করুন'}
                </button>
              </div>
            </form>

            {lastGeneratedCodes.length > 0 && (
              <div className="rounded-2xl border border-emerald-brand/35 bg-emerald-tint/40 p-3.5 space-y-2.5 dark:bg-emerald-deep/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-emerald-deep dark:text-[#f0d07a]">
                    নতুন তৈরি হওয়া গিফট কোড ({toBanglaDigits(lastGeneratedCodes.length)}টি — প্রতি কোড ১ বার ব্যবহার্য)
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyText(lastGeneratedCodes.join('\n'), 'সব গিফট কোড কপি হয়েছে!')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-deep px-2.5 py-1 text-[11px] font-bold text-[#f0d07a] cursor-pointer"
                    >
                      <Copy className="h-3 w-3" /> সব কপি
                    </button>
                    <button
                      type="button"
                      onClick={() => setLastGeneratedCodes([])}
                      className="text-[11px] font-bold text-ink-soft hover:text-ink cursor-pointer"
                    >
                      লুকান
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {lastGeneratedCodes.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => void handleCopyText(code, `"${code}" কপি হয়েছে`)}
                      className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 font-mono text-[11.5px] font-bold text-ink hover:border-emerald-brand cursor-pointer"
                    >
                      {code}
                      <Copy className="h-2.5 w-2.5 text-ink-soft" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {coupons.length === 0 ? (
              <p className="border-t border-line/70 pt-4 text-center text-xs text-ink-soft">
                এখনো কোনো কুপন কোড নেই।
              </p>
            ) : (
              <div className="border-t border-line/70 divide-y divide-line/70">
                {coupons.map((c) => {
                  const expired = Boolean(c.expiresAt && c.expiresAt.getTime() < Date.now());
                  const exhausted = Boolean(c.maxUses && c.maxUses > 0 && (c.usedCount || 0) >= c.maxUses);
                  const isBusy = busyCouponCode === c.code;
                  const linkedProduct = c.productId
                    ? products.find((p) => p.id === c.productId)
                    : undefined;
                  return (
                    <div
                      key={c.code}
                      className="flex flex-wrap items-center justify-between gap-2 py-3"
                    >
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                        <span className="font-mono text-[13px] font-extrabold tracking-wide text-emerald-deep dark:text-[#f0d07a]">
                          {c.code}
                        </span>
                        <span
                          className={`text-xs font-bold tabular-nums ${
                            c.freeUnlock ? 'text-emerald-brand' : 'text-ink'
                          }`}
                        >
                          {c.oneTime
                            ? 'গিফট (১ বার)'
                            : c.freeUnlock
                              ? '১০০% ফ্রি'
                              : `-৳${toBanglaDigits(c.discountBdt)} ছাড়`}
                        </span>
                        <span className="text-[11px] text-ink-muted">
                          · {linkedProduct ? linkedProduct.title : c.productId ? 'নির্দিষ্ট কোর্স (মুছে গেছে)' : 'সব কোর্স'}
                        </span>
                        <span className={`text-[11px] tabular-nums ${exhausted ? 'font-bold text-bad' : 'text-ink-soft'}`}>
                          · ব্যবহার {toBanglaDigits(c.usedCount || 0)}
                          {c.maxUses && c.maxUses > 0 ? `/${toBanglaDigits(c.maxUses)}` : ''}
                          {exhausted ? ' (শেষ)' : ''}
                        </span>
                        <span
                          className={`text-[11px] ${
                            expired ? 'font-bold text-bad' : 'text-ink-soft'
                          }`}
                        >
                          ·{' '}
                          {!c.expiresAt
                            ? 'মেয়াদহীন'
                            : expired
                              ? 'মেয়াদোত্তীর্ণ'
                              : `শেষ ${c.expiresAt.toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' })}`}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyText(c.code, `"${c.code}" কপি হয়েছে`)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-soft hover:bg-canvas hover:text-ink transition-colors cursor-pointer"
                          aria-label="কুপন কপি করুন"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleCoupon(c)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                            c.active
                              ? 'bg-emerald-tint text-emerald-deep dark:bg-emerald-deep/50 dark:text-[#f0d07a]'
                              : 'bg-canvas text-ink-soft hover:text-ink'
                          }`}
                        >
                          {c.active ? 'চালু' : 'বন্ধ'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteCoupon(c)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-soft hover:bg-bad-bg hover:text-bad transition-colors cursor-pointer disabled:opacity-50"
                          aria-label="কুপন মুছুন"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reject Order Modal */}
      {rejectTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[130] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
            onClick={() => setRejectTarget(null)}
          >
            <form
              onSubmit={(e) => void handleConfirmReject(e)}
              onClick={(e) => e.stopPropagation()}
              className="surface-card w-full max-w-sm rounded-3xl p-5 space-y-3 shadow-2xl"
            >
              <h3 className="text-sm font-extrabold text-ink">অর্ডার বাতিলের কারণ লিখুন</h3>
              <p className="text-xs text-ink-soft">
                {rejectTarget.buyerName} · TrxID: {rejectTarget.trxId}
              </p>
              <textarea
                rows={3}
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="যেমন: TrxID মিলেনি বা কম টাকা পাঠানো হয়েছে।"
                className="w-full rounded-xl border border-line bg-canvas/60 px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="rounded-xl border border-line px-3.5 py-2 text-xs font-bold text-ink-muted cursor-pointer"
                >
                  ফিরে যান
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#b91c1c] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  বাতিল নিশ্চিত করুন
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}

      {/* Add / Edit Product 2-Column Studio Modal */}
      {editorOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-xs"
            onClick={() => !savingProduct && setEditorOpen(false)}
          >
            <form
              onSubmit={(e) => void handleSaveProduct(e)}
              onClick={(e) => e.stopPropagation()}
              className="surface-card flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-line shadow-2xl"
            >
              <div className="hero-surface flex items-center justify-between px-5 py-3.5 text-white">
                <h3 className="flex items-center gap-2 text-sm sm:text-base font-extrabold">
                  {draft.type === 'combo_pass' ? (
                    <Crown className="h-4 w-4 text-[#f0d07a]" />
                  ) : draft.type === 'animation_bundle' ? (
                    <Film className="h-4 w-4 text-[#f0d07a]" />
                  ) : (
                    <FileText className="h-4 w-4 text-[#f0d07a]" />
                  )}
                  {draft.id
                    ? 'সম্পাদনা'
                    : draft.type === 'combo_pass'
                      ? 'নতুন কমবো পাস'
                      : draft.type === 'animation_bundle'
                        ? 'নতুন অ্যানিমেশন প্যাক'
                        : 'নতুন PDF নোট'}
                </h3>
                <button
                  type="button"
                  onClick={() => !savingProduct && setEditorOpen(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/12 text-white hover:bg-white/22 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                {/* 1. Type Switch */}
                <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-canvas/70 p-1">
                  <button
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, type: 'animation_bundle' }))}
                    className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-[11.5px] font-bold cursor-pointer ${
                      draft.type === 'animation_bundle'
                        ? 'bg-emerald-deep text-white'
                        : 'text-ink-muted'
                    }`}
                  >
                    <Film className="h-3.5 w-3.5" /> অ্যানিমেশন প্যাক
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, type: 'pdf' }))}
                    className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-[11.5px] font-bold cursor-pointer ${
                      draft.type === 'pdf'
                        ? 'bg-emerald-deep text-white'
                        : 'text-ink-muted'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" /> PDF নোট
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, type: 'combo_pass' }))}
                    className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-[11.5px] font-bold cursor-pointer ${
                      draft.type === 'combo_pass'
                        ? 'bg-emerald-deep text-[#f0d07a]'
                        : 'text-ink-muted'
                    }`}
                  >
                    <Crown className="h-3.5 w-3.5" /> কমবো পাস
                  </button>
                </div>

                {/* 2. Title */}
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">নাম</label>
                  <input
                    type="text"
                    required
                    value={draft.title}
                    onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                    placeholder={
                      draft.type === 'combo_pass'
                        ? 'যেমন: অল-ইন-ওয়ান বিসিএস মাস্টার পাস'
                        : draft.type === 'animation_bundle'
                          ? 'যেমন: গণিত শর্টকাট প্যাক'
                          : 'যেমন: কারেন্ট অ্যাফেয়ার্স PDF'
                    }
                    className="w-full rounded-xl border border-line bg-canvas/60 px-3.5 py-2.5 text-sm font-semibold text-ink outline-none focus:border-emerald-brand"
                  />
                </div>

                {/* 3. Simple Price + 1-Tap Free Toggle */}
                <div className="flex items-end gap-2.5">
                  <div className="flex-1">
                    <label className="block text-xs font-bold text-ink mb-1">মূল্য (৳)</label>
                    <input
                      type="number"
                      min={0}
                      value={draft.priceBdt}
                      onChange={(e) => setDraft((d) => ({ ...d, priceBdt: e.target.value }))}
                      className="w-full rounded-xl border border-line bg-canvas/60 px-3.5 py-2.5 text-sm font-bold text-ink outline-none focus:border-emerald-brand"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        priceBdt:
                          Number(d.priceBdt) === 0
                            ? d.type === 'combo_pass'
                              ? '299'
                              : d.type === 'animation_bundle'
                                ? '149'
                                : '99'
                            : '0',
                      }))
                    }
                    className={`inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold cursor-pointer transition-colors ${
                      Number(draft.priceBdt) === 0
                        ? 'border-emerald-brand bg-emerald-deep text-[#f0d07a]'
                        : 'border-line bg-canvas text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    {Number(draft.priceBdt) === 0 ? 'ফ্রি চালু' : 'ফ্রি করুন'}
                  </button>
                </div>

                {/* 3b. Access Duration / Expiry Period */}
                <div className="rounded-2xl border border-line bg-canvas/45 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-ink">
                      <Clock className="h-3.5 w-3.5 text-emerald-brand" />
                      অ্যাক্সেসের মেয়াদ
                    </label>
                    <span className="text-[11px] font-bold text-emerald-deep dark:text-[#f0d07a]">
                      {Number(draft.durationDays) === 0
                        ? 'আজীবন অ্যাক্সেস'
                        : `${toBanglaDigits(Math.max(1, Math.round(Number(draft.durationDays) || 365)))} দিন`}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { label: '৩০ দিন', val: '30' },
                      { label: '৯০ দিন', val: '90' },
                      { label: '১৮০ দিন', val: '180' },
                      { label: '১ বছর (৩৬৫)', val: '365' },
                      { label: 'আজীবন', val: '0' },
                    ].map((preset) => {
                      const active = String(Number(draft.durationDays) || 0) === preset.val && draft.durationDays !== '';
                      return (
                        <button
                          key={preset.val}
                          type="button"
                          onClick={() => setDraft((d) => ({ ...d, durationDays: preset.val }))}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                            active
                              ? 'border-emerald-brand bg-emerald-deep text-[#f0d07a]'
                              : 'border-line bg-surface text-ink-muted hover:text-ink'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                    <div className="ml-auto flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={3650}
                        value={draft.durationDays}
                        onChange={(e) => setDraft((d) => ({ ...d, durationDays: e.target.value }))}
                        aria-label="কাস্টম মেয়াদ (দিন)"
                        className="w-20 rounded-lg border border-line bg-surface px-2 py-1 text-xs font-bold text-ink outline-none focus:border-emerald-brand tabular-nums"
                      />
                      <span className="text-[11px] text-ink-soft">দিন (০ = আজীবন)</span>
                    </div>
                  </div>
                </div>

                {/* 4. Core Content: Google Drive / Direct PDF Link (Easiest) OR GitHub File Upload OR Course Lessons */}
                {draft.type === 'pdf' ? (
                  <div className="rounded-2xl border border-emerald-brand/30 bg-emerald-tint/30 p-3.5 space-y-3 dark:bg-emerald-deep/20">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-emerald-deep dark:text-[#f0d07a]">
                          PDF ডেলিভারি অপশন
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          ক্রেতারা আনলক করার পর কোন PDF ফাইল বা লিংক পাবে তা নির্ধারণ করুন।
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={uploadingPdf}
                        onClick={() => {
                          setPdfGenSource('editor');
                          setPdfGenOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#c3922e] px-2.5 py-1 text-[10.5px] font-extrabold text-[#11221c] hover:brightness-105 cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles className="h-3 w-3" />
                        AI দিয়ে PDF বানান
                      </button>
                    </div>

                    {/* Primary: Google Drive / Direct HTTPS Link */}
                    <div className="rounded-xl border border-emerald-brand/40 bg-surface p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-ink">
                          PDF ডাউনলোড বা ভিউ লিংক (Google Drive / ড্রপবক্স / যেকোনো লিংক)
                        </label>
                        <span className="rounded bg-emerald-tint px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-deep dark:bg-emerald-deep/50 dark:text-[#f0d07a]">
                          সবচেয়ে সহজ ও নির্ভরযোগ্য
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-soft leading-relaxed">
                        আপনার PDF ফাইলটি Google Drive-এ আপলোড করে <strong>"Anyone with the link can view"</strong> করে সেই লিংকটি এখানে দিন। ক্রেতা কোনো সার্ভার বা টোকেন সমস্যা ছাড়াই সরাসরি এক ক্লিকে পড়তে ও ডাউনলোড করতে পারবে।
                      </p>
                      <input
                        type="text"
                        inputMode="url"
                        value={draft.deliveryUrl}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            deliveryUrl: e.target.value,
                            storageType: d.githubPdfPath ? 'github' : 'link',
                          }))
                        }
                        placeholder="https://drive.google.com/file/d/... বা https://..."
                        className="w-full rounded-xl border border-line bg-canvas/70 px-3.5 py-2 text-xs text-ink outline-none focus:border-emerald-brand font-mono"
                      />
                    </div>

                    {/* Secondary: GitHub Direct Upload (Requires server token) */}
                    <div className="rounded-xl border border-line/80 bg-surface/60 p-3 space-y-2">
                      <p className="text-xs font-bold text-ink-soft">
                        অথবা: সরাসরি ফাইল আপলোড (GitHub স্টোরেজ)
                      </p>

                      {draft.githubPdfPath ? (
                        <div className="rounded-lg border border-line bg-surface p-2.5 space-y-2">
                          <div className="flex items-start gap-2 min-w-0">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-tint text-emerald-deep dark:bg-emerald-deep/40 dark:text-[#f0d07a]">
                              <FileText className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-ink">
                                {draft.pdfFileName || getPdfRefDisplayName(draft.githubPdfPath)}
                              </p>
                              <p className="text-[10.5px] text-ink-soft tabular-nums">
                                {draft.pdfSizeBytes > 0 ? formatFileSizeLabel(draft.pdfSizeBytes) : draft.fileSizeLabel || 'PDF'}
                                {Number(draft.pageCount) > 0 ? ` · ${toBanglaDigits(Number(draft.pageCount))} পৃষ্ঠা` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <label
                              className={`inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-deep px-2.5 text-[10.5px] font-bold text-[#f0d07a] hover:brightness-110 cursor-pointer ${
                                uploadingPdf ? 'opacity-60 pointer-events-none' : ''
                              }`}
                            >
                              <Upload className="h-3 w-3" />
                              ফাইল পরিবর্তন
                              <input
                                type="file"
                                accept="application/pdf,.pdf"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  void handlePdfFileUpload(f);
                                }}
                              />
                            </label>

                            <button
                              type="button"
                              disabled={uploadingPdf}
                              onClick={handleRequestRemoveDraftPdf}
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-bad-line bg-bad-bg px-2 text-[10.5px] font-bold text-bad hover:brightness-95 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" />
                              মুছুন
                            </button>
                          </div>
                        </div>
                      ) : (
                        <label
                          className={`flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line bg-canvas/40 px-3 py-3.5 text-center transition-colors hover:border-emerald-brand cursor-pointer ${
                            uploadingPdf ? 'opacity-65 pointer-events-none' : ''
                          }`}
                        >
                          {uploadingPdf ? (
                            <Loader2 className="h-5 w-5 animate-spin text-emerald-brand" />
                          ) : (
                            <Upload className="h-5 w-5 text-ink-soft" />
                          )}
                          <span className="text-[11.5px] font-bold text-ink">
                            {uploadingPdf
                              ? uploadPdfProgress >= 99
                                ? 'GitHub-এ সেভ হচ্ছে...'
                                : `আপলোড হচ্ছে... ${toBanglaDigits(uploadPdfProgress)}%`
                              : 'এখানে ক্লিক করে .pdf ফাইল নির্বাচন করুন'}
                          </span>
                          <span className="text-[10px] text-ink-soft">
                            (রিপো private থাকবে; সার্ভারে GITHUB_PDF_TOKEN বা GITHUB_GAMES_TOKEN দিয়ে stream হবে)
                          </span>
                          <input
                            type="file"
                            accept="application/pdf,.pdf"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              void handlePdfFileUpload(f);
                            }}
                          />
                        </label>
                      )}
                    </div>
                  </div>
                ) : draft.type === 'combo_pass' ? (
                  <div className="rounded-2xl border border-brass-line bg-brass-tint/45 p-3.5 space-y-1.5">
                    <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#6b4d12] dark:text-[#f0d07a]">
                      <Crown className="h-3.5 w-3.5" />
                      অল-ইন-ওয়ান কমবো অ্যাক্সেস
                    </p>
                    <p className="text-[11.5px] leading-relaxed text-ink-muted">
                      এই কমবো পাস অনুমোদিত হলে ক্রেতা নির্ধারিত মেয়াদে স্টোরের{' '}
                      <strong>সব প্রকাশিত PDF নোট, HTML কোর্স ও প্রিমিয়াম অ্যানিমেশন</strong>{' '}
                      স্বয়ংক্রিয়ভাবে আনলক পেয়ে যাবেন।
                    </p>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-emerald-brand/30 bg-emerald-tint/35 p-3.5 space-y-2.5 dark:bg-emerald-deep/20">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-emerald-deep dark:text-[#f0d07a]">
                          কোর্সের আলাদা HTML লেসন
                        </p>
                        <p className="text-[11px] text-ink-muted leading-snug">
                          পাবলিক অ্যানিমেশন ট্যাব থেকে সম্পূর্ণ আলাদা — শুধু এই কোর্সের ক্রেতারাই দেখবেন।
                        </p>
                      </div>
                      {draft.id && (
                        <button
                          type="button"
                          onClick={() => {
                            const match = products.find((p) => p.id === draft.id);
                            if (match) {
                              setEditorOpen(false);
                              setLessonsProduct(match);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-deep px-3 py-1.5 text-[11px] font-bold text-[#f0d07a] cursor-pointer"
                        >
                          <Film className="h-3.5 w-3.5" />
                          লেসন সাজান
                        </button>
                      )}
                    </div>
                    {!draft.id && (
                      <p className="text-[11px] font-semibold text-ink-muted">
                        প্রথমে কোর্সটি সেভ করুন, তারপর কার্ডের <strong>&ldquo;HTML লেসন&rdquo;</strong> বাটন থেকে একে একে .html ফাইল আপলোড বা লিংক দিন।
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowLegacyAnimPicker((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-soft hover:text-ink cursor-pointer"
                    >
                      {showLegacyAnimPicker ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                      পুরোনো পাবলিক অ্যানিমেশন লিংক ({toBanglaDigits(draft.animationIds.length)}টি)
                    </button>

                    {showLegacyAnimPicker && (
                      <div className="space-y-2 pt-1">
                        <input
                          type="text"
                          value={animPickerQuery}
                          onChange={(e) => setAnimPickerQuery(e.target.value)}
                          placeholder="খুঁজুন..."
                          className="w-full rounded-xl border border-line bg-surface px-3 py-1.5 text-xs text-ink outline-none focus:border-emerald-brand"
                        />
                        <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                          {filteredAnimPicker.length === 0 ? (
                            <p className="py-3 text-center text-xs text-ink-soft">
                              কোনো অ্যানিমেশন পাওয়া যায়নি
                            </p>
                          ) : (
                            filteredAnimPicker.map((anim) => {
                              const checked = draft.animationIds.includes(anim.id);
                              return (
                                <button
                                  key={anim.id}
                                  type="button"
                                  onClick={() => handleToggleAnimId(anim.id)}
                                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                                    checked
                                      ? 'border-emerald-brand bg-emerald-tint/70 text-emerald-deep dark:text-[#e6faf0]'
                                      : 'border-line bg-surface text-ink-muted hover:text-ink'
                                  }`}
                                >
                                  <span className="truncate font-semibold">{anim.title}</span>
                                  <span
                                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                      checked
                                        ? 'border-emerald-brand bg-emerald-brand text-white'
                                        : 'border-line-strong'
                                    }`}
                                  >
                                    {checked && <Check className="h-3 w-3" />}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 5. Quick Status */}
                <div className="flex items-center justify-between rounded-2xl border border-line bg-canvas/40 px-3.5 py-2.5">
                  <span className="text-xs font-bold text-ink">স্ট্যাটাস</span>
                  <div className="inline-flex rounded-xl bg-surface p-0.5 border border-line">
                    <button
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, status: 'published' }))}
                      className={`rounded-lg px-3 py-1 text-[11px] font-bold cursor-pointer ${
                        draft.status === 'published'
                          ? 'bg-emerald-deep text-[#f0d07a]'
                          : 'text-ink-muted'
                      }`}
                    >
                      লাইভ
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, status: 'draft' }))}
                      className={`rounded-lg px-3 py-1 text-[11px] font-bold cursor-pointer ${
                        draft.status === 'draft' ? 'bg-line-strong text-ink' : 'text-ink-muted'
                      }`}
                    >
                      ড্রাফট
                    </button>
                  </div>
                </div>
                {draft.type === 'animation_bundle' &&
                  Number(draft.priceBdt) > 0 &&
                  draft.status === 'draft' && (
                    <p className="rounded-xl border border-warn-line bg-warn-bg px-3 py-1.5 text-[11px] font-semibold text-warn">
                      ড্রাফট অবস্থায় লক চালু হবে না — লক করতে &quot;লাইভ&quot; রাখুন।
                    </p>
                  )}

                {/* 6. Collapsible Optional Details */}
                <div className="rounded-2xl border border-line bg-canvas/30 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-bold text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <span>ঐচ্ছিক বিস্তারিত (কভার, বিবরণ, নমুনা)</span>
                    {showAdvanced ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>

                  {showAdvanced && (
                    <div className="space-y-3.5 border-t border-line p-3.5">
                      <div className="surface-card overflow-hidden rounded-2xl border border-line">
                        <ProductPosterCover product={previewProduct} compact />
                      </div>

                      <div className="space-y-2">
                        <p className="text-[11.5px] font-bold text-ink">কভার ব্যানার</p>
                        <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface p-1 border border-line">
                          {(
                            [
                              { id: 'auto', label: 'অটো' },
                              { id: 'upload', label: 'আপলোড' },
                              { id: 'url', label: 'লিংক' },
                            ] as const
                          ).map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setDraft((d) => ({ ...d, coverMode: m.id }))}
                              className={`rounded-lg py-1 text-[11px] font-bold cursor-pointer ${
                                draft.coverMode === m.id
                                  ? 'bg-emerald-deep text-white'
                                  : 'text-ink-muted'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                        {draft.coverMode === 'upload' && (
                          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-brand/50 bg-surface p-3 text-xs font-bold text-ink">
                            {uploadingCover ? (
                              <Loader2 className="h-4 w-4 animate-spin text-emerald-brand" />
                            ) : (
                              <Upload className="h-4 w-4 text-emerald-brand" />
                            )}
                            <span>কভার ছবি আপলোড</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => void handleCoverUpload(e.target.files?.[0])}
                            />
                          </label>
                        )}
                        {draft.coverMode === 'url' && (
                          <div className="relative">
                            <ImageIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft" />
                            <input
                              type="text"
                              inputMode="url"
                              value={draft.coverUrl}
                              onChange={(e) => setDraft((d) => ({ ...d, coverUrl: e.target.value }))}
                              placeholder="https://example.com/cover.jpg"
                              className="w-full rounded-xl border border-line bg-surface pl-8 pr-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                            />
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-ink mb-1">বিষয় / টপিক</label>
                          <input
                            type="text"
                            value={draft.topic}
                            onChange={(e) => setDraft((d) => ({ ...d, topic: e.target.value }))}
                            className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-ink mb-1">আগের মূল্য (৳)</label>
                          <input
                            type="number"
                            min={0}
                            value={draft.originalPriceBdt}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, originalPriceBdt: e.target.value }))
                            }
                            className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {STORE_TOPIC_SUGGESTIONS.slice(0, 6).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setDraft((d) => ({ ...d, topic: t }))}
                            className={`rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer ${
                              draft.topic === t
                                ? 'border-emerald-brand bg-emerald-tint text-emerald-deep'
                                : 'border-line bg-surface text-ink-soft'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-ink mb-1">সংক্ষিপ্ত বিবরণ</label>
                        <textarea
                          rows={2}
                          value={draft.description}
                          onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                          className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                        />
                      </div>

                      {draft.type === 'pdf' && (
                        <>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-bold text-ink mb-1">পৃষ্ঠা সংখ্যা</label>
                              <input
                                type="number"
                                min={0}
                                value={draft.pageCount}
                                onChange={(e) =>
                                  setDraft((d) => ({ ...d, pageCount: e.target.value }))
                                }
                                placeholder="85"
                                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-ink mb-1">ফাইলের সাইজ</label>
                              <input
                                type="text"
                                value={draft.fileSizeLabel}
                                onChange={(e) =>
                                  setDraft((d) => ({ ...d, fileSizeLabel: e.target.value }))
                                }
                                placeholder="১২ MB"
                                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-ink mb-1">
                              ক্রেতার জন্য নির্দেশনা / পাসওয়ার্ড
                            </label>
                            <textarea
                              rows={2}
                              value={draft.deliveryNote}
                              onChange={(e) =>
                                setDraft((d) => ({ ...d, deliveryNote: e.target.value }))
                              }
                              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                            />
                          </div>
                        </>
                      )}

                      <div>
                        <label className="block text-[11px] font-bold text-ink mb-1">
                          মূল বৈশিষ্ট্য (প্রতি লাইনে একটি)
                        </label>
                        <textarea
                          rows={2}
                          value={draft.highlightsText}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, highlightsText: e.target.value }))
                          }
                          className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-ink mb-1">নমুনা লিংক</label>
                          <input
                            type="text"
                            inputMode="url"
                            value={draft.previewUrl}
                            onChange={(e) => setDraft((d) => ({ ...d, previewUrl: e.target.value }))}
                            placeholder="https://..."
                            className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-ink mb-1">অর্ডার ক্রম</label>
                          <input
                            type="number"
                            min={0}
                            value={draft.sortOrder}
                            onChange={(e) => setDraft((d) => ({ ...d, sortOrder: e.target.value }))}
                            className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                          />
                        </div>
                      </div>

                      <label className="flex items-center justify-between text-xs font-bold text-ink cursor-pointer">
                        <span>ফিচার্ড হিসেবে দেখান</span>
                        <input
                          type="checkbox"
                          checked={draft.featured}
                          onChange={(e) => setDraft((d) => ({ ...d, featured: e.target.checked }))}
                          className="h-4 w-4 accent-emerald-brand"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>

              {editorError && (
                <div className="border-t border-bad-line bg-bad-bg px-5 py-2.5 text-xs font-bold text-bad">
                  {editorError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-line bg-canvas/50 px-5 py-3">
                <button
                  type="button"
                  disabled={savingProduct}
                  onClick={() => setEditorOpen(false)}
                  className="rounded-xl border border-line px-4 py-2 text-xs font-bold text-ink-muted cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-deep px-5 py-2 text-xs font-extrabold text-white hover:brightness-110 cursor-pointer disabled:opacity-60"
                >
                  {savingProduct && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {draft.id ? 'আপডেট সংরক্ষণ' : 'স্টোরে প্রকাশ করুন'}
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}
      {/* In-app Delete Confirm Modal (with optional Download-Before-Delete action) */}
      {confirmDelete &&
        createPortal(
          <div
            className="fixed inset-0 z-[140] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
            onClick={() => !confirmDownloading && setConfirmDelete(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="surface-card w-full max-w-sm rounded-3xl p-5 space-y-3 shadow-2xl"
            >
              <h3 className="text-sm font-extrabold text-ink">{confirmDelete.title}</h3>
              <p className="text-xs leading-relaxed text-ink-muted">{confirmDelete.message}</p>

              {confirmDelete.onDownloadBeforeDelete && (
                <button
                  type="button"
                  disabled={confirmDownloading}
                  onClick={() => {
                    const dl = confirmDelete.onDownloadBeforeDelete;
                    if (!dl) return;
                    setConfirmDownloading(true);
                    void dl().finally(() => setConfirmDownloading(false));
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-brand/40 bg-emerald-tint/60 px-4 py-2.5 text-xs font-extrabold text-emerald-deep dark:bg-emerald-deep/35 dark:text-[#f0d07a] hover:brightness-95 cursor-pointer disabled:opacity-60"
                >
                  {confirmDownloading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  {confirmDelete.downloadLabel || 'মুছার আগে ডাউনলোড করুন'}
                </button>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={confirmDownloading}
                  onClick={() => setConfirmDelete(null)}
                  className="rounded-xl border border-line px-3.5 py-2 text-xs font-bold text-ink-muted cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  disabled={confirmDownloading}
                  onClick={() => {
                    const run = confirmDelete.onConfirm;
                    setConfirmDelete(null);
                    void run();
                  }}
                  className="rounded-xl bg-[#b91c1c] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  মুছে ফেলুন
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      {/* Standalone HTML Course Lesson Manager */}
      {lessonsProduct && (
        <AdminStoreLessonsModal
          product={lessonsProduct}
          onClose={() => setLessonsProduct(null)}
          onToast={onToast}
          onLessonCountChange={(productId, count, curriculum) => {
            setProducts((prev) =>
              prev.map((p) =>
                p.id === productId
                  ? {
                      ...p,
                      lessonCount: count,
                      ...(curriculum !== undefined ? { curriculum } : {}),
                    }
                  : p,
              ),
            );
          }}
        />
      )}
      {/* Auto PDF Generator Studio Modal */}
      {pdfGenOpen && (
        <AdminStorePdfGeneratorModal
          open={pdfGenOpen}
          onClose={() => setPdfGenOpen(false)}
          questions={questions}
          githubConfigured={Boolean(githubPdfStatus?.configured)}
          initialTitle={pdfGenSource === 'editor' ? draft.title : ''}
          initialTopic={pdfGenSource === 'editor' ? draft.topic : ''}
          onApplyToStore={handleApplyGeneratedPdf}
          onToast={onToast}
        />
      )}
    </div>
  );
};
