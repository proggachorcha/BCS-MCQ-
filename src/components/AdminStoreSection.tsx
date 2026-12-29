import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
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
  compressStoreCover,
  deleteStoreOrder,
  deleteStoreProduct,
  fetchAllStoreOrdersAdmin,
  fetchStoreConfig,
  fetchStoreDelivery,
  fetchStoreProducts,
  formatStoreError,
  grantFreeOrManualPurchase,
  isValidHttpsUrl,
  normalizeHttpsUrlInput,
  rejectStoreOrder,
  saveStoreConfig,
  setStoreVisibility,
  syncAllAnimationLocksAdmin,
  upsertStoreProduct,
  type PaymentAccountType,
  type StoreConfig,
  type StoreOrder,
  type StoreProduct,
  type StoreProductStatus,
  type StoreProductType,
} from '../lib/storeApi';
import { ProductPosterCover } from './DigitalStoreView';

interface AdminStoreSectionProps {
  onToast: (msg: string) => void;
  onPendingCountChange?: (count: number) => void;
  onStoreVisibilityChange?: (visible: boolean) => void;
  onOpenStorePreview?: () => void;
}

type AdminStoreSubTab = 'orders' | 'products' | 'settings';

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
  deliveryUrl: string;
  deliveryNote: string;
  featured: boolean;
  status: StoreProductStatus;
  sortOrder: string;
}

function emptyDraft(type: StoreProductType = 'animation_bundle'): ProductDraft {
  return {
    title: '',
    type,
    topic: type === 'animation_bundle' ? 'গণিত শর্টকাট' : 'কারেন্ট অ্যাফেয়ার্স',
    description: '',
    highlightsText: '',
    priceBdt: type === 'animation_bundle' ? '149' : '99',
    originalPriceBdt: type === 'animation_bundle' ? '299' : '199',
    coverUrl: '',
    coverMode: 'auto',
    animationIds: [],
    pageCount: '',
    fileSizeLabel: '',
    previewUrl: '',
    deliveryUrl: '',
    deliveryNote: '',
    featured: false,
    status: 'published',
    sortOrder: '10',
  };
}

export const AdminStoreSection: React.FC<AdminStoreSectionProps> = ({
  onToast,
  onPendingCountChange,
  onStoreVisibilityChange,
  onOpenStorePreview,
}) => {
  const [subTab, setSubTab] = useState<AdminStoreSubTab>('orders');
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
    onConfirm: () => Promise<void>;
  } | null>(null);

  const [manualUid, setManualUid] = useState('');
  const [manualProductId, setManualProductId] = useState('');
  const [grantingManual, setGrantingManual] = useState(false);
  const [syncingLocks, setSyncingLocks] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<ProductDraft>(emptyDraft('animation_bundle'));
  const [editorError, setEditorError] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [animPickerQuery, setAnimPickerQuery] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const errors: string[] = [];
      const [ordList, prodList, cfg, animList] = await Promise.all([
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
      ]);
      if (errors.length) {
        setLoadError(errors[0]);
      }
      setOrders(ordList);
      setProducts(prodList);
      setAnimations(animList);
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
      });
      onStoreVisibilityChange?.(cfg.storeVisible);
      onPendingCountChange?.(ordList.filter((o) => o.status === 'pending').length);
    } finally {
      setLoading(false);
    }
  }, [onPendingCountChange, onStoreVisibilityChange]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders],
  );

  const totalApprovedRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'approved')
        .reduce((sum, o) => sum + (o.amountBdt || 0), 0),
    [orders],
  );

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
        o.productTitle.toLowerCase().includes(q)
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
      await approveStoreOrder(order, 'পেমেন্ট যাচাই সম্পন্ন, আনলক করা হয়েছে।');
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
    setAnimPickerQuery('');
    setEditorOpen(true);
  };

  const handleEditProduct = async (product: StoreProduct) => {
    let deliveryUrl = '';
    let deliveryNote = '';
    if (product.type === 'pdf') {
      try {
        const d = await fetchStoreDelivery(product.id);
        deliveryUrl = d?.downloadUrl || '';
        deliveryNote = d?.accessNote || '';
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
      deliveryUrl,
      deliveryNote,
      featured: product.featured,
      status: product.status,
      sortOrder: String(product.sortOrder),
    });
    setAnimPickerQuery('');
    setEditorOpen(true);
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
        deliveryUrl: normDelivery,
        deliveryNote: draft.deliveryNote,
      });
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

  const handleDeleteProduct = (product: StoreProduct) => {
    setConfirmDelete({
      title: 'প্রোডাক্ট মুছে ফেলুন',
      message: `"${product.title}" স্টোর থেকে স্থায়ীভাবে মুছে ফেলবেন?`,
      onConfirm: async () => {
        try {
          await deleteStoreProduct(product.id);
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
    }),
    [draft],
  );

  return (
    <div className="space-y-4">
      {/* Visibility Master Toggle Card */}
      <div
        className={`surface-card rounded-3xl p-4 sm:p-5 border transition-colors ${
          config.storeVisible
            ? 'border-emerald-brand/45 bg-emerald-tint/20'
            : 'border-brass-line/80 bg-brass-tint/25'
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                config.storeVisible
                  ? 'bg-emerald-deep text-[#f0d07a]'
                  : 'bg-canvas border border-line text-ink-soft'
              }`}
            >
              {config.storeVisible ? (
                <Eye className="h-5 w-5" />
              ) : (
                <EyeOff className="h-5 w-5" />
              )}
            </span>
            <div>
              <p className="text-sm font-extrabold text-ink">
                পাবলিক অ্যাপে ডিজিটাল স্টোর:{' '}
                <span
                  className={
                    config.storeVisible
                      ? 'text-emerald-brand'
                      : 'text-[#9a6a12] dark:text-[#f0d07a]'
                  }
                >
                  {config.storeVisible ? 'দেখাচ্ছে (চালু)' : 'লুকানো আছে (বন্ধ)'}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {config.storeVisible
                  ? 'সব শিক্ষার্থী এখন হোম, মেনু ও অ্যানিমেশন গ্যালারিতে স্টোর অপশন দেখতে পাচ্ছে।'
                  : 'সাধারণ শিক্ষার্থীদের কাছে স্টোর অপশন ও লক ব্যাজ লুকানো আছে। সবকিছু সাজিয়ে চালু করুন।'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenStorePreview && (
              <button
                type="button"
                onClick={onOpenStorePreview}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink hover:border-emerald-brand/50 cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                স্টোর প্রিভিউ
              </button>
            )}
            <button
              type="button"
              disabled={togglingVisibility}
              onClick={() => void handleToggleStoreVisible()}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition-all cursor-pointer disabled:opacity-60 ${
                config.storeVisible
                  ? 'border border-bad-line bg-bad-bg text-bad hover:brightness-95'
                  : 'bg-emerald-deep text-[#f0d07a] hover:brightness-110'
              }`}
            >
              {togglingVisibility ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : config.storeVisible ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              {config.storeVisible ? 'স্টোর লুকান' : 'স্টোর দেখান'}
            </button>
          </div>
        </div>
      </div>

      {loadError && (
        <div className="rounded-2xl border border-bad-line bg-bad-bg px-4 py-3 text-xs font-semibold text-bad">
          {loadError}
        </div>
      )}

      {/* Header Summary Bar */}
      <div className="surface-card rounded-3xl p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
              <ShoppingBag className="h-5 w-5 text-emerald-brand" />
              ডিজিটাল স্টোর ও পেমেন্ট ম্যানেজার
            </h2>
            <p className="mt-0.5 text-xs text-ink-soft">
              অ্যানিমেশন সিরিজ প্যাক, PDF নোট বান্ডেল এবং bKash / Nagad / Rocket অর্ডার যাচাই করুন।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-canvas/70 px-3 py-2 text-xs font-bold text-ink hover:border-emerald-brand/50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              রিফ্রেশ
            </button>
            <button
              type="button"
              onClick={() => {
                setEditorError('');
                handleOpenNewProduct('animation_bundle');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-deep px-3 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-[#f0d07a]" />
              অ্যানিমেশন প্যাক
            </button>
            <button
              type="button"
              onClick={() => {
                setEditorError('');
                handleOpenNewProduct('pdf');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-brass-line bg-brass-tint px-3 py-2 text-xs font-bold text-[#6b4d12] dark:text-[#f0d07a] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              PDF বান্ডেল
            </button>
          </div>
        </div>

        {/* Mini KPI Row */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-line bg-canvas/60 p-3 text-center">
            <div className="text-lg font-extrabold text-warn tabular-nums">
              {toBanglaDigits(pendingOrdersCount)}
            </div>
            <div className="text-[11px] font-semibold text-ink-soft">পেন্ডিং অর্ডার</div>
          </div>
          <div className="rounded-2xl border border-line bg-canvas/60 p-3 text-center">
            <div className="text-lg font-extrabold text-emerald-deep dark:text-[#f0d07a] tabular-nums">
              ৳{toBanglaDigits(totalApprovedRevenue)}
            </div>
            <div className="text-[11px] font-semibold text-ink-soft">অনুমোদিত আয়</div>
          </div>
          <div className="rounded-2xl border border-line bg-canvas/60 p-3 text-center">
            <div className="text-lg font-extrabold text-ink tabular-nums">
              {toBanglaDigits(products.length)}
            </div>
            <div className="text-[11px] font-semibold text-ink-soft">মোট প্রোডাক্ট</div>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-2xl bg-canvas/70 p-1">
          <button
            type="button"
            onClick={() => setSubTab('orders')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all cursor-pointer ${
              subTab === 'orders'
                ? 'bg-emerald-deep text-white shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>অর্ডার যাচাই</span>
            {pendingOrdersCount > 0 && (
              <span className="rounded-md bg-[#f0d07a] px-1.5 py-0.5 text-[10px] font-extrabold text-[#11221c] tabular-nums">
                {toBanglaDigits(pendingOrdersCount)}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('products')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all cursor-pointer ${
              subTab === 'products'
                ? 'bg-emerald-deep text-white shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>প্রোডাক্ট ({toBanglaDigits(products.length)})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('settings')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all cursor-pointer ${
              subTab === 'settings'
                ? 'bg-emerald-deep text-white shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>পেমেন্ট সেটিংস</span>
          </button>
        </div>
      </div>

      {/* Sub-tab 1: Orders Verification */}
      {subTab === 'orders' && (
        <div className="space-y-3">
          {/* Manual Unlock Without Payment */}
          <form
            onSubmit={(e) => void handleManualGrant(e)}
            className="surface-card rounded-2xl border border-brass-line/70 bg-brass-tint/20 p-3.5 sm:p-4 space-y-2.5"
          >
            <div className="flex items-start gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-deep text-[#f0d07a]">
                <Unlock className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-extrabold text-ink">
                  পেমেন্ট ছাড়া ম্যানুয়াল আনলক
                </p>
                <p className="text-[11px] text-ink-soft">
                  কোনো শিক্ষার্থীকে ফ্রি বা পেমেন্ট ছাড়াই নির্দিষ্ট প্যাক/PDF আনলক করে দিতে তার UID ও প্রোডাক্ট নির্বাচন করুন। (সবাইকে ফ্রি দিতে প্রোডাক্টের মূল্য ৳০ সেট করুন।)
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input
                type="text"
                value={manualUid}
                onChange={(e) => setManualUid(e.target.value)}
                placeholder="ইউজারের UID পেস্ট করুন..."
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink outline-none focus:border-emerald-brand"
              />
              <select
                value={manualProductId}
                onChange={(e) => setManualProductId(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink outline-none focus:border-emerald-brand"
              >
                <option value="">প্যাক / PDF নির্বাচন করুন</option>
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

          <div className="surface-card rounded-2xl p-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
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
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    orderFilter === f.id
                      ? 'bg-emerald-deep text-white'
                      : 'bg-canvas/70 text-ink-muted hover:text-ink'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft" />
              <input
                type="text"
                value={orderQuery}
                onChange={(e) => setOrderQuery(e.target.value)}
                placeholder="TrxID, নম্বর বা নাম খুঁজুন..."
                className="w-full rounded-xl border border-line bg-canvas/60 pl-8 pr-3 py-1.5 text-xs text-ink outline-none focus:border-emerald-brand"
              />
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center text-xs text-ink-soft">
              এই ফিল্টারে কোনো অর্ডার পাওয়া যায়নি।
            </div>
          ) : (
            filteredOrders.map((order) => {
              const pm = PAYMENT_METHOD_META[order.paymentMethod];
              const isBusy = busyOrderId === order.id;
              return (
                <article
                  key={order.id}
                  className="surface-card rounded-2xl p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-bold ${
                          order.status === 'approved'
                            ? 'border-ok-line bg-ok-bg text-ok'
                            : order.status === 'rejected'
                              ? 'border-bad-line bg-bad-bg text-bad'
                              : 'border-warn-line bg-warn-bg text-warn'
                        }`}
                      >
                        {order.status === 'approved'
                          ? 'অনুমোদিত'
                          : order.status === 'rejected'
                            ? 'বাতিল'
                            : 'যাচাই বাকি'}
                      </span>
                      <span className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold ${pm.badgeCls}`}>
                        {pm.bn}
                      </span>
                      <span className="rounded-md bg-canvas px-2 py-0.5 text-[11px] font-mono font-bold text-ink">
                        {order.trxId}
                      </span>
                      <span className="text-xs font-extrabold text-emerald-deep dark:text-[#f0d07a] tabular-nums">
                        ৳{toBanglaDigits(order.amountBdt)}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-ink">{order.productTitle}</p>
                    <p className="text-xs text-ink-soft">
                      <strong className="text-ink-muted">{order.buyerName}</strong>
                      {order.buyerEmail ? ` (${order.buyerEmail})` : ''} · পাঠানো নম্বর:{' '}
                      <strong className="text-ink tabular-nums">{order.senderNumber}</strong>
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-ink-soft">
                      <span className="font-mono break-all">UID: {order.uid}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setManualUid(order.uid);
                          setManualProductId(order.productId);
                          onToast('UID ও প্রোডাক্ট ম্যানুয়াল আনলক বক্সে বসানো হয়েছে');
                        }}
                        className="font-bold text-emerald-brand hover:underline cursor-pointer"
                      >
                        আনলক বক্সে বসান
                      </button>
                    </div>
                    {order.adminNote && (
                      <p className="text-[11px] text-ink-muted">নোট: {order.adminNote}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {order.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleApprove(order)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-deep px-3.5 py-2 text-xs font-bold text-white hover:brightness-110 cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#f0d07a]" />
                          )}
                          অনুমোদন ও আনলক
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRejectTarget(order);
                            setRejectNote('');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-bad-line bg-bad-bg px-3 py-2 text-xs font-bold text-bad cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          বাতিল
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteOrder(order)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-line text-ink-soft hover:border-bad-line hover:text-bad cursor-pointer"
                      aria-label="অর্ডার মুছুন"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Sub-tab 2: Products & Bundles */}
      {subTab === 'products' && (
        <div className="space-y-3">
          {products.some((p) => p.type === 'animation_bundle') && (
            <div className="surface-card flex flex-col gap-2.5 rounded-2xl border border-emerald-brand/25 bg-emerald-tint/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-brand" />
                <p className="text-[11.5px] leading-relaxed text-ink-muted">
                  <strong className="text-ink">সার্ভার-সাইড অ্যানিমেশন লক:</strong> প্রকাশিত পেইড বান্ডেলের অ্যানিমেশনগুলো স্বয়ংক্রিয়ভাবে লক থাকে। আগের কোনো বান্ডেলের লক আপডেট করতে একবার সিঙ্ক করুন।
                </p>
              </div>
              <button
                type="button"
                disabled={syncingLocks}
                onClick={() => void handleSyncLocks()}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-deep px-3.5 py-2 text-xs font-extrabold text-[#f0d07a] hover:brightness-110 cursor-pointer disabled:opacity-60"
              >
                {syncingLocks ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                লক সিঙ্ক করুন
              </button>
            </div>
          )}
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
                  <span
                    className={`absolute right-2.5 top-2.5 rounded-lg px-2 py-0.5 text-[10px] font-extrabold ${
                      product.status === 'published'
                        ? 'bg-emerald-deep text-[#f0d07a]'
                        : 'bg-black/70 text-white'
                    }`}
                  >
                    {product.status === 'published' ? 'লাইভ' : 'ড্রাফট'}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <p className="text-[11px] font-semibold text-emerald-brand">
                    {product.topic} ·{' '}
                    {product.type === 'animation_bundle'
                      ? `${toBanglaDigits(product.animationIds.length)}টি অ্যানিমেশন`
                      : product.pageCount
                        ? `${toBanglaDigits(product.pageCount)} পৃষ্ঠা`
                        : 'PDF নোট'}
                  </p>
                  <h4 className="mt-1 text-sm font-extrabold text-ink line-clamp-2">
                    {product.title}
                  </h4>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-base font-extrabold text-emerald-deep dark:text-[#f0d07a] tabular-nums">
                      {product.priceBdt <= 0 ? 'ফ্রি' : `৳${toBanglaDigits(product.priceBdt)}`}
                    </span>
                    {product.originalPriceBdt > product.priceBdt && (
                      <span className="text-[11px] text-ink-soft line-through tabular-nums">
                        ৳{toBanglaDigits(product.originalPriceBdt)}
                      </span>
                    )}
                  </div>
                  <div className="mt-auto flex items-center gap-2 pt-3 border-t border-line">
                    <button
                      type="button"
                      onClick={() => void handleEditProduct(product)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas/70 py-2 text-xs font-bold text-ink hover:border-emerald-brand/50 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" /> সম্পাদনা
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteProduct(product)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-line text-ink-soft hover:border-bad-line hover:text-bad cursor-pointer"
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

      {/* Sub-tab 3: Payment Settings */}
      {subTab === 'settings' && (
        <form onSubmit={(e) => void handleSaveConfig(e)} className="surface-card rounded-3xl p-5 space-y-5">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-canvas/60 p-3.5">
            <div>
              <p className="text-sm font-bold text-ink">স্টোর সক্রিয় রাখুন</p>
              <p className="text-xs text-ink-soft">
                বন্ধ রাখলে নতুন অর্ডার নেওয়া বন্ধ থাকবে, তবে আগের ক্রেতারা সব পাবেন।
              </p>
            </div>
            <label className="relative inline-flex cursor-pointer items-center">
              <input
                type="checkbox"
                checked={config.storeEnabled}
                onChange={(e) => setConfig((c) => ({ ...c, storeEnabled: e.target.checked }))}
                className="peer sr-only"
              />
              <div className="h-6 w-11 rounded-full bg-line-strong peer-checked:bg-emerald-brand after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all peer-checked:after:translate-x-5" />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {(
              [
                { key: 'bkash', label: 'bKash নম্বর', numKey: 'bkashNumber', typeKey: 'bkashType' },
                { key: 'nagad', label: 'Nagad নম্বর', numKey: 'nagadNumber', typeKey: 'nagadType' },
                { key: 'rocket', label: 'Rocket নম্বর', numKey: 'rocketNumber', typeKey: 'rocketType' },
              ] as const
            ).map((pm) => (
              <div key={pm.key} className="rounded-2xl border border-line bg-canvas/40 p-3.5 space-y-2.5">
                <p className="text-xs font-extrabold text-ink flex items-center gap-1.5">
                  <span className={`h-2.5 w-2.5 rounded-full ${PAYMENT_METHOD_META[pm.key].dotCls}`} />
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
                  className="w-full rounded-xl border border-line bg-surface px-2.5 py-2 text-[11.5px] font-semibold text-ink outline-none focus:border-emerald-brand"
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

          <div>
            <label className="block text-xs font-bold text-ink mb-1.5">
              চেকআউট নির্দেশনা
            </label>
            <textarea
              rows={3}
              value={config.paymentInstructions}
              onChange={(e) => setConfig((c) => ({ ...c, paymentInstructions: e.target.value }))}
              className="w-full rounded-xl border border-line bg-canvas/60 px-3.5 py-2.5 text-xs text-ink outline-none focus:border-emerald-brand"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-ink mb-1.5">
              সাপোর্ট যোগাযোগ (হোয়াটসঅ্যাপ / টেলিগ্রাম / ইমেইল)
            </label>
            <input
              type="text"
              value={config.supportContact}
              onChange={(e) => setConfig((c) => ({ ...c, supportContact: e.target.value }))}
              placeholder="যেমন: WhatsApp 01XXXXXXXXX"
              className="w-full rounded-xl border border-line bg-canvas/60 px-3.5 py-2.5 text-xs text-ink outline-none focus:border-emerald-brand"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingConfig}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-deep px-5 py-2.5 text-xs font-extrabold text-white hover:brightness-110 cursor-pointer disabled:opacity-60"
            >
              {savingConfig ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5 text-[#f0d07a]" />}
              সেটিংস সংরক্ষণ করুন
            </button>
          </div>
        </form>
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
              className="surface-card flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-line shadow-2xl"
            >
              <div className="hero-surface flex items-center justify-between px-5 py-3.5 text-white">
                <h3 className="flex items-center gap-2 text-sm sm:text-base font-extrabold">
                  {draft.type === 'animation_bundle' ? (
                    <Film className="h-4 w-4 text-[#f0d07a]" />
                  ) : (
                    <FileText className="h-4 w-4 text-[#f0d07a]" />
                  )}
                  {draft.id ? 'প্রোডাক্ট সম্পাদনা' : draft.type === 'animation_bundle' ? 'নতুন অ্যানিমেশন সিরিজ প্যাক' : 'নতুন PDF নোট বান্ডেল'}
                </h3>
                <button
                  type="button"
                  onClick={() => !savingProduct && setEditorOpen(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/12 text-white hover:bg-white/22 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
                {/* Left Column: Form Inputs */}
                <div className="space-y-4 lg:col-span-7">
                  {/* Type Switch */}
                  <div className="grid grid-cols-2 gap-2 rounded-2xl bg-canvas/70 p-1">
                    <button
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, type: 'animation_bundle' }))}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold cursor-pointer ${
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
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold cursor-pointer ${
                        draft.type === 'pdf'
                          ? 'bg-emerald-deep text-white'
                          : 'text-ink-muted'
                      }`}
                    >
                      <FileText className="h-3.5 w-3.5" /> PDF নোট বান্ডেল
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-ink mb-1">প্যাকেজের নাম</label>
                    <input
                      type="text"
                      required
                      value={draft.title}
                      onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                      placeholder={
                        draft.type === 'animation_bundle'
                          ? 'যেমন: গণিত শর্টকাট ২৫টি অ্যানিমেশন'
                          : 'যেমন: ৪৭তম BCS কারেন্ট অ্যাফেয়ার্স ডাইজেস্ট PDF'
                      }
                      className="w-full rounded-xl border border-line bg-canvas/60 px-3.5 py-2.5 text-sm font-semibold text-ink outline-none focus:border-emerald-brand"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-ink mb-1">বিষয় / টপিক</label>
                    <input
                      type="text"
                      value={draft.topic}
                      onChange={(e) => setDraft((d) => ({ ...d, topic: e.target.value }))}
                      className="w-full rounded-xl border border-line bg-canvas/60 px-3.5 py-2 text-xs font-semibold text-ink outline-none focus:border-emerald-brand"
                    />
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {STORE_TOPIC_SUGGESTIONS.slice(0, 6).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setDraft((d) => ({ ...d, topic: t }))}
                          className={`rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer ${
                            draft.topic === t
                              ? 'border-emerald-brand bg-emerald-tint text-emerald-deep'
                              : 'border-line bg-canvas text-ink-soft hover:text-ink'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink">মূল্য নির্ধারণ</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            priceBdt: Number(d.priceBdt) === 0 ? (d.type === 'animation_bundle' ? '149' : '99') : '0',
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                          Number(draft.priceBdt) === 0
                            ? 'border-emerald-brand bg-emerald-deep text-[#f0d07a]'
                            : 'border-line bg-canvas/70 text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Unlock className="h-3 w-3" />
                        {Number(draft.priceBdt) === 0 ? 'ফ্রি (সবার জন্য আনলকড)' : 'ফ্রি হিসেবে দিন'}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-ink mb-1">বিক্রয় মূল্য (৳)</label>
                        <input
                          type="number"
                          min={0}
                          value={draft.priceBdt}
                          onChange={(e) => setDraft((d) => ({ ...d, priceBdt: e.target.value }))}
                          className="w-full rounded-xl border border-line bg-canvas/60 px-3 py-2 text-xs font-bold text-ink outline-none focus:border-emerald-brand"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-ink mb-1">আগের মূল্য (৳)</label>
                        <input
                          type="number"
                          min={0}
                          value={draft.originalPriceBdt}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, originalPriceBdt: e.target.value }))
                          }
                          className="w-full rounded-xl border border-line bg-canvas/60 px-3 py-2 text-xs font-bold text-ink outline-none focus:border-emerald-brand"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-ink mb-1">অর্ডার ক্রম</label>
                        <input
                          type="number"
                          min={0}
                          value={draft.sortOrder}
                          onChange={(e) => setDraft((d) => ({ ...d, sortOrder: e.target.value }))}
                          className="w-full rounded-xl border border-line bg-canvas/60 px-3 py-2 text-xs font-bold text-ink outline-none focus:border-emerald-brand"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-ink mb-1">সংক্ষিপ্ত বিবরণ</label>
                    <textarea
                      rows={2}
                      value={draft.description}
                      onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                      placeholder="এই প্যাকেজে কী কী থাকছে তা লিখুন..."
                      className="w-full rounded-xl border border-line bg-canvas/60 px-3.5 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-ink mb-1">
                      মূল বৈশিষ্ট্য (প্রতি লাইনে একটি)
                    </label>
                    <textarea
                      rows={3}
                      value={draft.highlightsText}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, highlightsText: e.target.value }))
                      }
                      placeholder={'২৫টি ভিজ্যুয়াল অ্যানিমেশন\nআজীবন অ্যাক্সেস\nসহজ শর্টকাট ফর্মুলা'}
                      className="w-full rounded-xl border border-line bg-canvas/60 px-3.5 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                    />
                  </div>

                  {draft.type === 'pdf' ? (
                    <div className="rounded-2xl border border-emerald-brand/30 bg-emerald-tint/25 p-3.5 space-y-3">
                      <p className="text-xs font-extrabold text-emerald-deep dark:text-[#7de0b2]">
                        সুরক্ষিত PDF ডেলিভারি তথ্য (শুধু ক্রেতা ও অ্যাডমিন দেখবেন)
                      </p>
                      <div>
                        <label className="block text-[11.5px] font-bold text-ink mb-1">
                          PDF ডাউনলোড লিংক (Google Drive / HTTPS)
                        </label>
                        <input
                          type="text"
                          inputMode="url"
                          value={draft.deliveryUrl}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, deliveryUrl: e.target.value }))
                          }
                          placeholder="https://drive.google.com/..."
                          className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11.5px] font-bold text-ink mb-1">
                            পৃষ্ঠা সংখ্যা
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={draft.pageCount}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, pageCount: e.target.value }))
                            }
                            placeholder="যেমন: 85"
                            className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                          />
                        </div>
                        <div>
                          <label className="block text-[11.5px] font-bold text-ink mb-1">
                            ফাইলের সাইজ
                          </label>
                          <input
                            type="text"
                            value={draft.fileSizeLabel}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, fileSizeLabel: e.target.value }))
                            }
                            placeholder="যেমন: ১২ MB"
                            className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11.5px] font-bold text-ink mb-1">
                          ক্রেতার জন্য নির্দেশনা / পাসওয়ার্ড (ঐচ্ছিক)
                        </label>
                        <textarea
                          rows={2}
                          value={draft.deliveryNote}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, deliveryNote: e.target.value }))
                          }
                          placeholder="ডাউনলোড বা ব্যবহারের নিয়ম..."
                          className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-emerald-brand/30 bg-emerald-tint/20 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-emerald-deep dark:text-[#7de0b2]">
                          বান্ডেলে যুক্ত অ্যানিমেশন ({toBanglaDigits(draft.animationIds.length)}টি নির্বাচিত)
                        </p>
                      </div>
                      <input
                        type="text"
                        value={animPickerQuery}
                        onChange={(e) => setAnimPickerQuery(e.target.value)}
                        placeholder="অ্যানিমেশন খুঁজুন..."
                        className="w-full rounded-xl border border-line bg-surface px-3 py-1.5 text-xs text-ink outline-none focus:border-emerald-brand"
                      />
                      <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
                        {filteredAnimPicker.length === 0 ? (
                          <p className="py-4 text-center text-xs text-ink-soft">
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
                                <span className="truncate font-semibold">
                                  {anim.title}{' '}
                                  <span className="text-[10.5px] opacity-70">· {anim.topic}</span>
                                </span>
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

                  <div>
                    <label className="block text-xs font-bold text-ink mb-1">
                      ফ্রি নমুনা লিংক (ঐচ্ছিক, https://)
                    </label>
                    <input
                      type="text"
                      inputMode="url"
                      value={draft.previewUrl}
                      onChange={(e) => setDraft((d) => ({ ...d, previewUrl: e.target.value }))}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-line bg-canvas/60 px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                    />
                  </div>
                </div>

                {/* Right Column: Live Preview & Cover Switch */}
                <div className="space-y-4 lg:col-span-5">
                  <div className="lg:sticky lg:top-0 space-y-4">
                    <div>
                      <p className="text-xs font-bold text-ink mb-2 flex items-center gap-1.5">
                        <Eye className="h-3.5 w-3.5 text-emerald-brand" />
                        লাইভ কার্ড প্রিভিউ
                      </p>
                      <div className="surface-card overflow-hidden rounded-3xl border border-line shadow-sm">
                        <ProductPosterCover product={previewProduct} />
                        <div className="p-3.5">
                          <p className="text-[11px] font-semibold text-emerald-brand">
                            {previewProduct.topic}
                          </p>
                          <p className="mt-0.5 text-sm font-extrabold text-ink line-clamp-1">
                            {previewProduct.title}
                          </p>
                          <div className="mt-2 flex items-baseline gap-2">
                            <span className="text-base font-extrabold text-emerald-deep dark:text-[#f0d07a] tabular-nums">
                              {previewProduct.priceBdt <= 0
                                ? 'ফ্রি'
                                : `৳${toBanglaDigits(previewProduct.priceBdt)}`}
                            </span>
                            {previewProduct.originalPriceBdt > previewProduct.priceBdt && (
                              <span className="text-xs text-ink-soft line-through tabular-nums">
                                ৳{toBanglaDigits(previewProduct.originalPriceBdt)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 3-Way Banner Switch */}
                    <div className="rounded-2xl border border-line bg-canvas/50 p-3.5 space-y-2.5">
                      <p className="text-xs font-bold text-ink">কভার ব্যানার</p>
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
                            className={`rounded-lg py-1.5 text-[11px] font-bold cursor-pointer ${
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
                        <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-emerald-brand/50 bg-surface p-4 text-center hover:bg-emerald-tint/20">
                          {uploadingCover ? (
                            <Loader2 className="h-5 w-5 animate-spin text-emerald-brand" />
                          ) : (
                            <Upload className="h-5 w-5 text-emerald-brand" />
                          )}
                          <span className="text-xs font-bold text-ink">
                            কভার ছবি বেছে নিন (অটো কমপ্রেস হবে)
                          </span>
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

                    {/* Publish & Featured */}
                    <div className="rounded-2xl border border-line bg-canvas/50 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-bold text-ink">
                        <span>স্ট্যাটাস</span>
                        <select
                          value={draft.status}
                          onChange={(e) =>
                            setDraft((d) => ({
                              ...d,
                              status: e.target.value as StoreProductStatus,
                            }))
                          }
                          className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-bold text-ink"
                        >
                          <option value="published">প্রকাশিত (লাইভ)</option>
                          <option value="draft">ড্রাফট (লুকানো)</option>
                        </select>
                      </div>
                      {draft.type === 'animation_bundle' &&
                        Number(draft.priceBdt) > 0 &&
                        draft.status === 'draft' && (
                          <p className="rounded-xl border border-warn-line bg-warn-bg px-2.5 py-1.5 text-[10.5px] font-semibold text-warn">
                            ড্রাফট অবস্থায় অ্যানিমেশন লক হবে না — লক চালু করতে স্ট্যাটাস &quot;প্রকাশিত (লাইভ)&quot; করুন।
                          </p>
                        )}
                      <label className="flex items-center justify-between text-xs font-bold text-ink cursor-pointer">
                        <span>জনপ্রিয় / ফিচার্ড হিসেবে দেখান</span>
                        <input
                          type="checkbox"
                          checked={draft.featured}
                          onChange={(e) => setDraft((d) => ({ ...d, featured: e.target.checked }))}
                          className="h-4 w-4 accent-emerald-brand"
                        />
                      </label>
                    </div>
                  </div>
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
      {/* In-app Delete Confirm Modal */}
      {confirmDelete &&
        createPortal(
          <div
            className="fixed inset-0 z-[140] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
            onClick={() => setConfirmDelete(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="surface-card w-full max-w-sm rounded-3xl p-5 space-y-3 shadow-2xl"
            >
              <h3 className="text-sm font-extrabold text-ink">{confirmDelete.title}</h3>
              <p className="text-xs leading-relaxed text-ink-muted">{confirmDelete.message}</p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(null)}
                  className="rounded-xl border border-line px-3.5 py-2 text-xs font-bold text-ink-muted cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="button"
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
    </div>
  );
};
