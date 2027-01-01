import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Film,
  Loader2,
  Lock,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Unlock,
  X,
  XCircle,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import { useBackHandler } from '../lib/backNavigation';
import {
  ACCOUNT_TYPE_LABELS,
  DEFAULT_STORE_CONFIG,
  PAYMENT_METHOD_META,
  fetchBuyerPdfBlob,
  fetchMyStoreOrders,
  fetchStoreConfig,
  fetchStoreDelivery,
  fetchStoreProducts,
  fetchStoreReviewSummaryMap,
  fetchUserPurchases,
  formatFileSizeLabel,
  getDiscountPercent,
  getRemainingAccessDays,
  getStoreProductTotalLessons,
  isPrivateGithubUrl,
  isPurchaseExpired,
  isValidHttpsUrl,
  redeemFreeCouponOrder,
  requestBuyerPdfStreamTicket,
  sanitizeCouponCode,
  sanitizePhone,
  sanitizeTrxId,
  submitStoreOrder,
  triggerPdfBlobDownload,
  validateStoreCoupon,
  type BuyerPdfStreamTicket,
  type PaymentMethod,
  type StoreConfig,
  type StoreDelivery,
  type StoreOrder,
  type StoreProduct,
  type StoreReviewStats,
  type UserPurchase,
} from '../lib/storeApi';
import type { Question } from '../types';
import { StoreCoursePlayerModal } from './StoreCoursePlayerModal';
import { StoreProductDetailsModal } from './StoreProductDetailsModal';
import { StoreSamplePreviewModal } from './StoreSamplePreviewModal';
import { LastLessonResumeBanner } from './LastLessonResumeBanner';

interface DigitalStoreViewProps {
  onClose?: () => void;
  onToast: (msg: string) => void;
  currentUserId?: string;
  currentUserName?: string;
  isAdmin?: boolean;
  onRequireLogin: () => void;
  onOpenAnimationBundle?: (bundle: StoreProduct) => void;
  onOpenAdminStore?: () => void;
  initialFilter?: StoreTab;
  focusProductId?: string | null;
  onClearFocusProduct?: () => void;
  resumeTarget?: { productId: string; lessonId: string } | null;
  onClearResumeTarget?: () => void;
  questions?: Question[];
}

export type StoreTab = 'all' | 'animation_bundle' | 'pdf' | 'owned' | 'orders';

const COVER_TONES = [
  {
    bg: 'bg-gradient-to-br from-[#0e4b35] via-[#135d42] to-[#0a3626]',
    accent: 'text-[#f0d07a]',
    line: 'bg-[#f0d07a]/55',
    badge: 'bg-[#f0d07a]/18 text-[#f7e2a3] border-[#f0d07a]/35',
  },
  {
    bg: 'bg-gradient-to-br from-[#1b314a] via-[#223e5e] to-[#122236]',
    accent: 'text-[#f0d07a]',
    line: 'bg-[#93c5fd]/50',
    badge: 'bg-white/12 text-[#e0f2fe] border-white/25',
  },
  {
    bg: 'bg-gradient-to-br from-[#4d2534] via-[#622f42] to-[#361824]',
    accent: 'text-[#f6d98c]',
    line: 'bg-[#f9a8d4]/45',
    badge: 'bg-white/12 text-[#fce7f3] border-white/25',
  },
  {
    bg: 'bg-gradient-to-br from-[#523910] via-[#6b4b15] to-[#3a280a]',
    accent: 'text-[#fde68a]',
    line: 'bg-[#fde68a]/55',
    badge: 'bg-white/12 text-[#fef3c7] border-white/25',
  },
];

function getCoverTone(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return COVER_TONES[Math.abs(hash) % COVER_TONES.length];
}

function formatBdt(amount: number): string {
  if (amount <= 0) return 'ফ্রি';
  return `৳${toBanglaDigits(amount)}`;
}

function formatDateBn(date?: Date | null): string {
  if (!date) return '';
  try {
    return date.toLocaleDateString('bn-BD', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export const ProductPosterCover: React.FC<{
  product: StoreProduct;
  compact?: boolean;
}> = ({ product, compact = false }) => {
  const [imgErr, setImgErr] = useState(false);
  const tone = getCoverTone(product.topic || product.title);
  const hasImg = Boolean(product.coverUrl) && !imgErr;

  if (hasImg) {
    return (
      <div
        className={`relative w-full overflow-hidden bg-canvas ${
          compact ? 'aspect-[16/9]' : 'aspect-[16/10]'
        }`}
      >
        <img
          src={product.coverUrl}
          alt={product.title}
          onError={() => setImgErr(true)}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          loading="lazy"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
      </div>
    );
  }

  const metaBadge =
    product.type === 'combo_pass'
      ? 'সব আনলক'
      : product.type === 'pdf'
        ? product.pageCount > 0
          ? `${toBanglaDigits(product.pageCount)} পৃষ্ঠা`
          : product.fileSizeLabel || 'A4 PDF'
        : (() => {
            const totalLessons = getStoreProductTotalLessons(product);
            return totalLessons > 0 ? `${toBanglaDigits(totalLessons)}টি লেসন` : 'পূর্ণাঙ্গ কোর্স';
          })();

  const isCombo = product.type === 'combo_pass';
  const coverBg = isCombo
    ? 'bg-gradient-to-br from-[#0d3b2b] via-[#13543d] to-[#3f2c0b]'
    : tone.bg;

  return (
    <div
      className={`relative flex w-full flex-col justify-between overflow-hidden p-4 sm:p-5 text-white ${coverBg} ${
        compact ? 'aspect-[16/9]' : 'aspect-[16/10]'
      }`}
    >
      {/* Luxury ambient sheen & fine editorial frame */}
      <div className="pointer-events-none absolute inset-2.5 rounded-xl border border-[#f0d07a]/22" />
      <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#f0d07a]/15 blur-2xl" />
      <div className="pointer-events-none absolute -left-10 -bottom-10 h-32 w-32 rounded-full bg-black/25 blur-xl" />
      <div className="pointer-events-none absolute bottom-0 right-0 left-0 h-2/3 bg-gradient-to-t from-black/38 via-black/10 to-transparent" />

      {/* Crisp watermarked brand emblem */}
      <img
        src="./icon-192.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute right-5 top-1/2 h-24 w-24 sm:h-28 sm:w-28 -translate-y-1/2 rounded-3xl border border-[#f0d07a]/20 object-cover opacity-[0.22] mix-blend-luminosity shadow-2xl transition-transform duration-500 group-hover:scale-105 group-hover:opacity-[0.3]"
        loading="lazy"
      />

      <div className="relative z-10 flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-bold tracking-wide backdrop-blur-xs ${
            isCombo
              ? 'border-[#f0d07a]/60 bg-[#f0d07a]/20 text-[#fde68a]'
              : 'border-[#f0d07a]/30 bg-black/20 text-[#f7e097]'
          }`}
        >
          {isCombo ? (
            <>
              <Crown className="h-3 w-3" /> অল-ইন-ওয়ান কমবো
            </>
          ) : product.type === 'animation_bundle' ? (
            'কোর্স প্যাক'
          ) : (
            'PDF নোট'
          )}
        </span>
        <span className="rounded-md bg-black/25 px-2 py-0.5 text-[10px] font-semibold text-white/90 tabular-nums backdrop-blur-xs">
          {metaBadge}
        </span>
      </div>

      <div className="relative z-10 mt-auto max-w-[82%]">
        <p className={`text-[11px] font-semibold opacity-95 ${tone.accent}`}>
          {product.topic}
        </p>
        <h4
          className={`mt-1 font-extrabold leading-snug line-clamp-2 drop-shadow-[0_1px_6px_rgba(0,0,0,0.28)] ${
            compact ? 'text-[14px]' : 'text-[16px] sm:text-[17.5px]'
          }`}
        >
          {product.title}
        </h4>
        <div className="mt-2.5 flex items-center gap-2">
          <div className={`h-[2px] w-10 rounded-full ${tone.line}`} />
          <span className="text-[9.5px] font-semibold tracking-wider text-white/65">
            প্রজ্ঞাচর্চা
          </span>
        </div>
      </div>
    </div>
  );
};

export const DigitalStoreView: React.FC<DigitalStoreViewProps> = ({
  onClose,
  onToast,
  currentUserId,
  currentUserName,
  isAdmin = false,
  onRequireLogin,
  onOpenAnimationBundle,
  onOpenAdminStore,
  initialFilter = 'all',
  focusProductId,
  onClearFocusProduct,
  resumeTarget,
  onClearResumeTarget,
  questions = [],
}) => {
  const [tab, setTab] = useState<StoreTab>(() => {
    if (initialFilter && initialFilter !== 'all') return initialFilter;
    try {
      const saved = sessionStorage.getItem('prg_store_filter');
      if (
        saved === 'all' ||
        saved === 'animation_bundle' ||
        saved === 'pdf' ||
        saved === 'owned' ||
        saved === 'orders'
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'all';
  });
  const [sortBy, setSortBy] = useState<'default' | 'popular' | 'top_rated' | 'free' | 'low_price'>('default');
  const [config, setConfig] = useState<StoreConfig>({ ...DEFAULT_STORE_CONFIG });
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [purchases, setPurchases] = useState<UserPurchase[]>([]);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [checkoutProduct, setCheckoutProduct] = useState<StoreProduct | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bkash');
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountBdt: number;
    isFreeUnlock: boolean;
  } | null>(null);
  const [couponMsg, setCouponMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const [deliveryModal, setDeliveryModal] = useState<{
    product: StoreProduct;
    delivery: StoreDelivery | null;
    loading: boolean;
    error: string;
  } | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [pdfStreamTicket, setPdfStreamTicket] = useState<BuyerPdfStreamTicket | null>(null);
  const [pdfFileLoading, setPdfFileLoading] = useState<'download' | 'preview' | null>(null);
  const [pdfFileError, setPdfFileError] = useState('');
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);

  const [detailsProduct, setDetailsProduct] = useState<StoreProduct | null>(null);
  const [samplePreviewProduct, setSamplePreviewProduct] = useState<StoreProduct | null>(null);
  const [reviewStatsByProduct, setReviewStatsByProduct] = useState<Record<string, StoreReviewStats>>({});
  const [activeCourse, setActiveCourse] = useState<{
    product: StoreProduct;
    initialLessonId?: string;
  } | null>(null);

  const closeDeliveryModal = useCallback(() => {
    setDeliveryModal(null);
    setPdfPreviewOpen(false);
    setPdfStreamTicket(null);
    setPdfFileError('');
    setPdfFileLoading(null);
    setPdfBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    };
  }, [pdfBlobUrl]);

  const activeComboPurchase = useMemo(
    () =>
      purchases.find((p) => p.productType === 'combo_pass' && !isPurchaseExpired(p)) || null,
    [purchases],
  );

  const handleOpenCourse = useCallback(
    (product: StoreProduct, initialLessonId?: string) => {
      if (!currentUserId && !isAdmin && product.priceBdt > 0) {
        onToast('কোর্স দেখতে আগে লগইন করুন');
        onRequireLogin();
        return;
      }
      if (!isAdmin && product.priceBdt > 0) {
        const match = purchases.find((p) => p.productId === product.id);
        const hasValidDirect = Boolean(match && !isPurchaseExpired(match));
        if (!hasValidDirect && !activeComboPurchase) {
          onToast('আপনার অ্যাক্সেসের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় আনলক করুন।');
          return;
        }
      }
      setActiveCourse({ product, initialLessonId });
    },
    [activeComboPurchase, currentUserId, isAdmin, onRequireLogin, onToast, purchases],
  );

  const loadData = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const [cfg, list] = await Promise.all([
          fetchStoreConfig().catch(() => ({ ...DEFAULT_STORE_CONFIG })),
          fetchStoreProducts(false).catch(() => []),
        ]);
        setConfig(cfg);
        setProducts(list);

        const statsPromise = fetchStoreReviewSummaryMap(list.map((p) => p.id)).catch(
          () => ({} as Record<string, StoreReviewStats>),
        );

        if (currentUserId) {
          const [owned, myOrders, statsMap] = await Promise.all([
            fetchUserPurchases(currentUserId).catch(() => []),
            fetchMyStoreOrders(currentUserId).catch(() => []),
            statsPromise,
          ]);
          setPurchases(owned);
          setOrders(myOrders);
          setReviewStatsByProduct(statsMap);
        } else {
          setPurchases([]);
          setOrders([]);
          setReviewStatsByProduct(await statsPromise);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [currentUserId],
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (initialFilter && initialFilter !== 'all') {
      setTab(initialFilter);
    }
  }, [initialFilter]);

  useEffect(() => {
    try {
      sessionStorage.setItem('prg_store_filter', tab);
    } catch {
      // ignore
    }
  }, [tab]);

  const purchaseByProductId = useMemo(() => {
    const map = new Map<string, UserPurchase>();
    purchases.forEach((p) => map.set(p.productId, p));
    return map;
  }, [purchases]);

  const ownedIdSet = useMemo(() => {
    const s = new Set<string>();
    purchases.forEach((p) => {
      if (!isPurchaseExpired(p)) s.add(p.productId);
    });
    return s;
  }, [purchases]);

  const expiredIdSet = useMemo(() => {
    const s = new Set<string>();
    purchases.forEach((p) => {
      if (isPurchaseExpired(p)) s.add(p.productId);
    });
    return s;
  }, [purchases]);

  const pendingOrderByProduct = useMemo(() => {
    const map = new Map<string, StoreOrder>();
    orders.forEach((o) => {
      if (o.status === 'pending' && !map.has(o.productId)) {
        map.set(o.productId, o);
      }
    });
    return map;
  }, [orders]);

  const pendingOrderCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders],
  );

  const availableMethods = useMemo(() => {
    const list: { method: PaymentMethod; number: string; type: StoreConfig['bkashType'] }[] = [];
    if (config.bkashNumber.trim()) {
      list.push({ method: 'bkash', number: config.bkashNumber.trim(), type: config.bkashType });
    }
    if (config.nagadNumber.trim()) {
      list.push({ method: 'nagad', number: config.nagadNumber.trim(), type: config.nagadType });
    }
    if (config.rocketNumber.trim()) {
      list.push({ method: 'rocket', number: config.rocketNumber.trim(), type: config.rocketType });
    }
    return list;
  }, [config]);

  useEffect(() => {
    if (availableMethods.length && !availableMethods.some((m) => m.method === paymentMethod)) {
      setPaymentMethod(availableMethods[0].method);
    }
  }, [availableMethods, paymentMethod]);

  const getEffectivePurchase = useCallback(
    (product: StoreProduct): UserPurchase | undefined => {
      const direct = purchaseByProductId.get(product.id);
      if (direct && !isPurchaseExpired(direct)) return direct;
      if (activeComboPurchase) return activeComboPurchase;
      return direct;
    },
    [activeComboPurchase, purchaseByProductId],
  );

  const isUnlocked = useCallback(
    (product: StoreProduct) =>
      isAdmin ||
      product.priceBdt <= 0 ||
      ownedIdSet.has(product.id) ||
      Boolean(activeComboPurchase),
    [activeComboPurchase, isAdmin, ownedIdSet],
  );

  const handleOpenCheckout = useCallback(
    (product: StoreProduct) => {
      if (!currentUserId) {
        onToast('কিনতে বা অর্ডার করতে আগে লগইন করুন');
        onRequireLogin();
        return;
      }
      setCheckoutError('');
      setSenderNumber('');
      setTrxId('');
      setCouponInput('');
      setAppliedCoupon(null);
      setCouponMsg(null);
      setCheckoutProduct(product);
    },
    [currentUserId, onRequireLogin, onToast],
  );

  useEffect(() => {
    if (!focusProductId || loading || !products.length) return;
    const match = products.find((p) => p.id === focusProductId);
    if (match) {
      if (!isUnlocked(match) && !pendingOrderByProduct.has(match.id)) {
        handleOpenCheckout(match);
      } else {
        setTab(
          match.type === 'animation_bundle' || match.type === 'pdf'
            ? match.type
            : 'all',
        );
      }
      onClearFocusProduct?.();
    }
  }, [
    focusProductId,
    handleOpenCheckout,
    isUnlocked,
    loading,
    onClearFocusProduct,
    pendingOrderByProduct,
    products,
  ]);

  useEffect(() => {
    if (!resumeTarget || loading || !products.length) return;
    const match = products.find((p) => p.id === resumeTarget.productId);
    if (match) {
      if (isUnlocked(match)) {
        handleOpenCourse(match, resumeTarget.lessonId);
      } else {
        setDetailsProduct(match);
      }
    }
    onClearResumeTarget?.();
  }, [
    handleOpenCourse,
    isUnlocked,
    loading,
    onClearResumeTarget,
    products,
    resumeTarget,
  ]);

  useBackHandler(Boolean(checkoutProduct), () => setCheckoutProduct(null), 'store-checkout');
  useBackHandler(Boolean(deliveryModal), closeDeliveryModal, 'store-delivery');

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onToast(key === 'promo_banner' ? 'কুপন কোড কপি হয়েছে' : 'নম্বর কপি হয়েছে');
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      onToast('কপি করা যায়নি, অনুগ্রহ করে হাতে লিখে নিন');
    }
  };

  const handleApplyCoupon = async () => {
    if (!checkoutProduct) return;
    const clean = sanitizeCouponCode(couponInput);
    if (clean.length < 3) {
      setCouponMsg({ ok: false, text: 'সঠিক কুপন কোড লিখুন' });
      return;
    }
    setCheckingCoupon(true);
    setCouponMsg(null);
    setCheckoutError('');
    try {
      const res = await validateStoreCoupon(clean, checkoutProduct.priceBdt, checkoutProduct.id);
      if (res.valid) {
        setAppliedCoupon({
          code: res.coupon.code,
          discountBdt: res.discountBdt,
          isFreeUnlock: res.isFreeUnlock,
        });
        setCouponInput(res.coupon.code);
        setCouponMsg({
          ok: true,
          text: res.isFreeUnlock
            ? `${res.coupon.code} প্রয়োগ হয়েছে — এই কোর্সটি ১০০% ফ্রি!`
            : `${res.coupon.code} প্রয়োগ হয়েছে — ৳${toBanglaDigits(res.discountBdt)} ছাড়!`,
        });
      } else {
        setAppliedCoupon(null);
        setCouponMsg({ ok: false, text: res.message });
      }
    } finally {
      setCheckingCoupon(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutProduct) return;
    setCheckoutError('');

    if (appliedCoupon?.isFreeUnlock) {
      setSubmittingOrder(true);
      try {
        await redeemFreeCouponOrder({
          product: checkoutProduct,
          couponCode: appliedCoupon.code,
          buyerName: currentUserName,
        });
        onToast(`"${checkoutProduct.title}" কুপনে সাথে সাথে ফ্রি আনলক হয়েছে!`);
        setCheckoutProduct(null);
        setTab('owned');
        await loadData(true);
      } catch (err) {
        console.error(err);
        setCheckoutError('কুপন দিয়ে আনলক করা যায়নি। কুপনটি এই কোর্সের জন্য সক্রিয় কিনা যাচাই করুন।');
      } finally {
        setSubmittingOrder(false);
      }
      return;
    }

    const cleanPhone = sanitizePhone(senderNumber);
    const cleanTrx = sanitizeTrxId(trxId);
    if (cleanPhone.replace(/\D/g, '').length < 6) {
      setCheckoutError('আপনি যে নম্বর থেকে টাকা পাঠিয়েছেন সেটি সঠিকভাবে লিখুন।');
      return;
    }
    if (cleanTrx.length < 4) {
      setCheckoutError('সঠিক Transaction ID (TrxID) লিখুন।');
      return;
    }
    if (!availableMethods.length) {
      setCheckoutError('পেমেন্ট নম্বর এখনো সেট করা হয়নি। অনুগ্রহ করে অ্যাডমিনের সাথে যোগাযোগ করুন।');
      return;
    }

    setSubmittingOrder(true);
    try {
      await submitStoreOrder({
        product: checkoutProduct,
        paymentMethod,
        senderNumber: cleanPhone,
        trxId: cleanTrx,
        buyerName: currentUserName,
        couponCode: appliedCoupon?.code,
        discountBdt: appliedCoupon?.discountBdt,
      });
      onToast('অর্ডার জমা হয়েছে! যাচাই শেষে আনলক করে দেওয়া হবে।');
      setCheckoutProduct(null);
      setTab('orders');
      await loadData(true);
    } catch (err) {
      console.error(err);
      setCheckoutError('অর্ডার জমা দেওয়া যায়নি। ইন্টারনেট ও তথ্য যাচাই করে আবার চেষ্টা করুন।');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleOpenPdfDelivery = async (product: StoreProduct) => {
    if (!currentUserId) {
      onToast('ডাউনলোড করতে আগে লগইন করুন');
      onRequireLogin();
      return;
    }
    if (!isAdmin && product.priceBdt > 0) {
      const match = purchaseByProductId.get(product.id);
      const hasValidDirect = Boolean(match && !isPurchaseExpired(match));
      if (!hasValidDirect && !activeComboPurchase) {
        onToast('এই PDF অ্যাক্সেসের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় আনলক করুন।');
        return;
      }
    }
    setPdfBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setPdfStreamTicket(null);
    setPdfPreviewOpen(false);
    setPdfFileError('');
    setPdfFileLoading(null);
    setDeliveryModal({ product, delivery: null, loading: true, error: '' });
    try {
      const delivery = await fetchStoreDelivery(product.id);
      setDeliveryModal({ product, delivery, loading: false, error: '' });
    } catch {
      setDeliveryModal({
        product,
        delivery: null,
        loading: false,
        error: 'অ্যাক্সেস যাচাই করা যায়নি। পেমেন্ট অনুমোদিত কিনা দেখুন অথবা রিলোড দিন।',
      });
    }
  };

  const isMobileDevice = () => {
    if (typeof navigator === 'undefined') return false;
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  };

  const triggerNativeDownloadLink = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDownloadGithubPdf = async () => {
    if (!deliveryModal?.delivery) return;
    setPdfFileLoading('download');
    setPdfFileError('');
    const delivery = deliveryModal.delivery;
    const fallbackName = delivery.pdfFileName || `${deliveryModal.product.title}.pdf`;
    try {
      // Strictly stream via authenticated server-side proxy (never expose GitHub URL or token)
      if (isMobileDevice()) {
        const ticket = await requestBuyerPdfStreamTicket(deliveryModal.product.id, 'download');
        setPdfStreamTicket(ticket);
        triggerNativeDownloadLink(ticket.downloadUrl, ticket.filename || fallbackName);
        onToast('PDF ডাউনলোড শুরু হয়েছে');
        return;
      }
      const blob = await fetchBuyerPdfBlob(deliveryModal.product.id, 'download');
      triggerPdfBlobDownload(blob, fallbackName);
      onToast('PDF ডাউনলোড শুরু হয়েছে');
    } catch (err) {
      setPdfFileError(
        err instanceof Error
          ? err.message
          : 'সুরক্ষিত সার্ভার থেকে PDF ফাইলটি আনা যায়নি। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
      );
    } finally {
      setPdfFileLoading(null);
    }
  };

  const handleTogglePreviewGithubPdf = async () => {
    if (!deliveryModal?.delivery) return;
    if (pdfPreviewOpen) {
      setPdfPreviewOpen(false);
      return;
    }
    if (pdfStreamTicket || pdfBlobUrl) {
      setPdfPreviewOpen(true);
      return;
    }
    setPdfFileLoading('preview');
    setPdfFileError('');
    try {
      // Issue a short-lived server-verified opaque stream link so mobile PDF viewers & Range requests work cleanly
      const ticket = await requestBuyerPdfStreamTicket(deliveryModal.product.id, 'preview');
      setPdfStreamTicket(ticket);
      setPdfPreviewOpen(true);
    } catch (ticketErr) {
      try {
        const blob = await fetchBuyerPdfBlob(deliveryModal.product.id, 'preview');
        const nextUrl = URL.createObjectURL(blob);
        setPdfBlobUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
        setPdfPreviewOpen(true);
      } catch (err) {
        setPdfFileError(
          err instanceof Error
            ? err.message
            : ticketErr instanceof Error
              ? ticketErr.message
              : 'PDF রিডার লোড করা যায়নি।',
        );
      }
    } finally {
      setPdfFileLoading(null);
    }
  };

  const comboProducts = useMemo(
    () => products.filter((p) => p.type === 'combo_pass'),
    [products],
  );
  const includedPackCount = useMemo(
    () => products.filter((p) => p.type !== 'combo_pass').length,
    [products],
  );
  const totalIndividualPrice = useMemo(
    () =>
      products
        .filter((p) => p.type !== 'combo_pass')
        .reduce((sum, p) => sum + Math.max(0, p.priceBdt || 0), 0),
    [products],
  );

  const filteredProducts = useMemo(() => {
    let base = products;
    if (tab === 'animation_bundle') {
      base = base.filter((p) => p.type === 'animation_bundle');
    } else if (tab === 'pdf') {
      base = base.filter((p) => p.type === 'pdf');
    } else if (tab === 'owned') {
      base = base.filter((p) => isUnlocked(p));
    }

    if (sortBy === 'free') {
      return base.filter((p) => (p.priceBdt || 0) <= 0);
    }

    const list = base.slice();
    if (sortBy === 'popular') {
      list.sort((a, b) => {
        const featDiff = (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
        if (featDiff !== 0) return featDiff;
        const countDiff =
          (reviewStatsByProduct[b.id]?.count || 0) - (reviewStatsByProduct[a.id]?.count || 0);
        if (countDiff !== 0) return countDiff;
        return (reviewStatsByProduct[b.id]?.avg || 0) - (reviewStatsByProduct[a.id]?.avg || 0);
      });
    } else if (sortBy === 'top_rated') {
      list.sort((a, b) => {
        const avgDiff =
          (reviewStatsByProduct[b.id]?.avg || 0) - (reviewStatsByProduct[a.id]?.avg || 0);
        if (avgDiff !== 0) return avgDiff;
        return (reviewStatsByProduct[b.id]?.count || 0) - (reviewStatsByProduct[a.id]?.count || 0);
      });
    } else if (sortBy === 'low_price') {
      list.sort((a, b) => (a.priceBdt || 0) - (b.priceBdt || 0));
    }
    return list;
  }, [isUnlocked, products, reviewStatsByProduct, sortBy, tab]);
  const animCount = useMemo(
    () => products.filter((p) => p.type === 'animation_bundle').length,
    [products],
  );
  const pdfCount = useMemo(
    () => products.filter((p) => p.type === 'pdf').length,
    [products],
  );
  const ownedCount = useMemo(
    () =>
      activeComboPurchase
        ? products.length
        : products.filter((p) => ownedIdSet.has(p.id)).length,
    [activeComboPurchase, ownedIdSet, products],
  );

  const selectedMethodObj = availableMethods.find((m) => m.method === paymentMethod);

  return (
    <div className="space-y-4 pb-10">
      {/* Compact, Calm Store Header */}
      <section className="hero-surface relative overflow-hidden rounded-3xl px-4 py-4 sm:px-6 sm:py-5 text-white shadow-soft">
        <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full border border-[#f0d07a]/20" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/12 text-white hover:bg-white/20 transition-colors cursor-pointer"
                aria-label="ফিরে যান"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-extrabold leading-tight tracking-tight">
                ডিজিটাল স্টোর
              </h2>
              <p className="mt-0.5 text-[12px] text-white/80 leading-snug">
                অ্যানিমেশন প্যাক ও PDF বান্ডেল · একবার কিনলেই আজীবন অ্যাক্সেস
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadData(true)}
              disabled={refreshing}
              aria-label="রিফ্রেশ"
              title="রিফ্রেশ"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-white/18 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            {isAdmin && onOpenAdminStore && (
              <button
                type="button"
                onClick={onOpenAdminStore}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#f0d07a] px-3.5 text-xs font-extrabold text-[#11221c] hover:brightness-95 transition-all cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                ম্যানেজ
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Slim Offer Banner with 1-Tap Copy */}
      {config.promoEnabled && (config.promoText || '').trim() && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-brass-line bg-brass-tint/55 px-4 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Tag className="h-3.5 w-3.5 shrink-0 text-[#7c5910] dark:text-[#f0d07a]" />
            <span className="font-bold text-ink leading-snug">{config.promoText}</span>
          </div>
          {config.promoCode && (
            <button
              type="button"
              onClick={() => void handleCopy('promo_banner', config.promoCode || '')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-deep px-3 py-1 font-mono text-[11px] font-extrabold text-[#f0d07a] hover:brightness-110 transition-all cursor-pointer"
            >
              {copiedKey === 'promo_banner' ? (
                <>
                  <Check className="h-3 w-3" />
                  কপি হয়েছে
                </>
              ) : (
                <>
                  <span>{config.promoCode}</span>
                  <Copy className="h-3 w-3 opacity-85" />
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Last Lesson Resume Banner */}
      <LastLessonResumeBanner
        currentUserId={currentUserId}
        onResume={(entry) => {
          const match = products.find((p) => p.id === entry.productId);
          if (match) {
            if (isUnlocked(match)) {
              handleOpenCourse(match, entry.lessonId);
            } else {
              setDetailsProduct(match);
            }
          } else {
            onToast('কোর্সটি খুঁজে পাওয়া যায়নি। পেজ রিফ্রেশ করুন।');
          }
        }}
      />

      {/* Simple Filter Tabs */}
      <div className="surface-card flex items-center gap-1 overflow-x-auto no-scrollbar rounded-2xl p-1">
        {(
          [
            { id: 'all', label: 'সব', count: products.length, icon: ShoppingBag },
            { id: 'animation_bundle', label: 'কোর্স প্যাক', count: animCount, icon: Film },
            { id: 'pdf', label: 'PDF', count: pdfCount, icon: FileText },
            { id: 'owned', label: 'আমার প্যাক', count: ownedCount, icon: PackageCheck },
            { id: 'orders', label: 'অর্ডার', count: pendingOrderCount, icon: Clock },
          ] as { id: StoreTab; label: string; count: number; icon: typeof ShoppingBag }[]
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-emerald-deep text-white shadow-xs'
                  : 'text-ink-muted hover:bg-canvas hover:text-ink'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#f0d07a]' : ''}`} />
              <span>{item.label}</span>
              {item.count > 0 && item.id === 'orders' ? (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                    active
                      ? 'bg-[#f0d07a] text-[#11221c]'
                      : 'bg-warn-bg text-warn border border-warn-line'
                  }`}
                >
                  {toBanglaDigits(item.count)}
                </span>
              ) : item.count > 0 && item.id !== 'all' ? (
                <span className={`text-[10.5px] tabular-nums ${active ? 'text-white/80' : 'text-ink-soft'}`}>
                  {toBanglaDigits(item.count)}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Quick Sort & Value Filter Chips */}
      {!loading && tab !== 'orders' && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'default', label: 'সব আইটেম' },
              { id: 'popular', label: 'সবচেয়ে জনপ্রিয়' },
              { id: 'top_rated', label: 'সেরা রেটিং ★' },
              { id: 'free', label: 'ফ্রি আইটেম' },
              { id: 'low_price', label: 'কম দাম' },
            ] as const
          ).map((chip) => {
            const active = sortBy === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setSortBy(chip.id)}
                className={`shrink-0 rounded-xl border px-3 py-1.5 text-[11.5px] font-bold transition-colors cursor-pointer ${
                  active
                    ? 'border-emerald-brand bg-emerald-tint text-emerald-deep dark:bg-emerald-deep/50 dark:text-[#f0d07a]'
                    : 'border-line bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Master Combo Pass Spotlight */}
      {!loading &&
        tab === 'all' &&
        sortBy !== 'free' &&
        comboProducts.length > 0 &&
        (() => {
          const primaryCombo = comboProducts[0];
          const comboUnlocked = isUnlocked(primaryCombo);
          const comboPending = pendingOrderByProduct.has(primaryCombo.id);
          const comboRemaining = activeComboPurchase
            ? getRemainingAccessDays(activeComboPurchase)
            : null;
          const comboRefTotal = Math.max(totalIndividualPrice, primaryCombo.originalPriceBdt || 0);
          const comboSavings = Math.max(0, comboRefTotal - (primaryCombo.priceBdt || 0));
          const comboDiscount = getDiscountPercent(
            primaryCombo.priceBdt,
            comboRefTotal,
          );
          return (
            <section className="relative overflow-hidden rounded-3xl border border-brass-line bg-gradient-to-br from-[#0e3f2d] via-[#13533c] to-[#2e2409] p-4 sm:p-5 text-white shadow-soft">
              <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#f0d07a]/15 blur-2xl" />
              <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[#f0d07a]/45 bg-[#f0d07a]/18 px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#fde68a]">
                      <Crown className="h-3 w-3" /> মাস্টার কমবো পাস
                    </span>
                    {comboUnlocked ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-0.5 text-[10.5px] font-bold text-[#a7f3d0]">
                        <Unlock className="h-3 w-3" />
                        সক্রিয়
                        {comboRemaining !== null ? ` (${toBanglaDigits(comboRemaining)} দিন বাকি)` : ''}
                      </span>
                    ) : (
                      comboDiscount > 0 && (
                        <span className="rounded-lg bg-[#b91c1c] px-2 py-0.5 text-[10.5px] font-extrabold text-white">
                          -{toBanglaDigits(comboDiscount)}% সাশ্রয়
                        </span>
                      )
                    )}
                  </div>
                  <h3 className="text-base sm:text-lg font-extrabold leading-snug">
                    {primaryCombo.title}
                  </h3>
                  <p className="text-[12px] text-white/80 leading-relaxed">
                    একটি পাসেই স্টোরের সব{' '}
                    <strong className="text-[#fde68a]">
                      {toBanglaDigits(includedPackCount)}টি
                    </strong>{' '}
                    PDF বান্ডেল, কোর্স ও প্রিমিয়াম অ্যানিমেশন আনলক হবে।
                  </p>
                  {comboSavings > 0 && (
                    <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl border border-[#f0d07a]/30 bg-black/25 px-3 py-1.5 text-[11.5px] font-bold tabular-nums">
                      <span className="text-white/80">
                        আলাদা নিলে <span className="line-through">{formatBdt(comboRefTotal)}</span>
                      </span>
                      <span className="text-[#f0d07a]">→ কমবোতে {formatBdt(primaryCombo.priceBdt)}</span>
                      <span className="rounded-md bg-[#f0d07a] px-1.5 py-0.5 text-[10.5px] font-extrabold text-[#11221c]">
                        সাশ্রয় {formatBdt(comboSavings)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSamplePreviewProduct(primaryCombo)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-white/18 transition-colors cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-[#f0d07a]" />
                    ফ্রি প্রিভিউ
                  </button>
                  {comboUnlocked ? (
                    <button
                      type="button"
                      onClick={() => setDetailsProduct(primaryCombo)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#f0d07a] px-4 py-2.5 text-xs font-extrabold text-[#11221c] hover:brightness-95 transition-all cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      সুবিধা দেখুন
                    </button>
                  ) : comboPending ? (
                    <button
                      type="button"
                      onClick={() => setTab('orders')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-warn-bg px-4 py-2.5 text-xs font-extrabold text-warn cursor-pointer"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      যাচাই চলছে
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!config.storeEnabled && !isAdmin}
                      onClick={() => handleOpenCheckout(primaryCombo)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#f0d07a] px-4 py-2.5 text-xs font-extrabold text-[#11221c] shadow-sm hover:brightness-95 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Crown className="h-3.5 w-3.5" />
                      {formatBdt(primaryCombo.priceBdt)} · আনলক করুন
                    </button>
                  )}
                </div>
              </div>
            </section>
          );
        })()}

      {/* Store Temporarily Paused Notice */}
      {!loading && !config.storeEnabled && !isAdmin && (
        <div className="surface-card rounded-2xl border border-warn-line bg-warn-bg/60 p-4 text-center text-sm text-warn font-semibold">
          ডিজিটাল স্টোরে নতুন অর্ডার নেওয়া সাময়িকভাবে বন্ধ আছে। আপনার আগের কেনাকাটা স্বাভাবিকভাবে অ্যাক্সেস করতে পারবেন।
        </div>
      )}

      {/* Loading State */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="surface-card h-80 animate-pulse rounded-3xl overflow-hidden"
            >
              <div className="h-44 bg-canvas" />
              <div className="p-4 space-y-2.5">
                <div className="h-4 w-2/3 rounded bg-canvas" />
                <div className="h-3 w-full rounded bg-canvas" />
                <div className="h-9 w-full rounded-xl bg-canvas mt-4" />
              </div>
            </div>
          ))}
        </div>
      ) : tab === 'orders' ? (
        /* Orders Status Tab */
        <section className="space-y-3">
          {!currentUserId ? (
            <div className="surface-card rounded-3xl p-8 text-center">
              <Lock className="mx-auto h-9 w-9 text-brass" />
              <h3 className="mt-3 text-base font-bold text-ink">অর্ডার দেখতে লগইন করুন</h3>
              <p className="mt-1 text-xs text-ink-soft">
                আপনার TrxID ও পেমেন্ট অনুমোদনের অবস্থা এখানে দেখাবে।
              </p>
              <button
                type="button"
                onClick={onRequireLogin}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-deep px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                লগইন করুন
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="surface-card rounded-3xl p-8 text-center">
              <Clock className="mx-auto h-9 w-9 text-ink-soft" />
              <h3 className="mt-3 text-base font-bold text-ink">এখনো কোনো অর্ডার নেই</h3>
              <p className="mt-1 text-xs text-ink-soft">
                যেকোনো অ্যানিমেশন প্যাক বা PDF বান্ডেল বেছে নিয়ে অর্ডার জমা দিন।
              </p>
            </div>
          ) : (
            <div className="surface-card overflow-hidden rounded-3xl divide-y divide-line/80">
              {orders.map((order) => {
                const pm = PAYMENT_METHOD_META[order.paymentMethod];
                const product = products.find((p) => p.id === order.productId);
                const statusText =
                  order.status === 'approved'
                    ? 'অনুমোদিত'
                    : order.status === 'rejected'
                      ? 'বাতিল'
                      : 'যাচাই চলছে';
                const statusCls =
                  order.status === 'approved'
                    ? 'text-ok'
                    : order.status === 'rejected'
                      ? 'text-bad'
                      : 'text-warn';
                return (
                  <article
                    key={order.id}
                    className="px-4 py-4 sm:px-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px]">
                        <span className={`font-bold ${statusCls}`}>{statusText}</span>
                        <span className="text-ink-soft" aria-hidden="true">·</span>
                        <span className="font-semibold text-ink-muted">{pm.bn}</span>
                        <span className="text-ink-soft" aria-hidden="true">·</span>
                        <span className="font-mono text-ink-soft">{order.trxId}</span>
                      </div>
                      <h4 className="text-[15px] font-bold text-ink leading-snug">
                        {order.productTitle}
                      </h4>
                      <p className="text-xs text-ink-soft">
                        <strong className="text-ink tabular-nums">{formatBdt(order.amountBdt)}</strong>
                        {order.couponCode ? ` (কুপন ${order.couponCode})` : ''}
                        {order.paymentMethod !== 'coupon' && order.senderNumber && (
                          <>
                            {' · '}
                            <span className="tabular-nums">{order.senderNumber}</span>
                          </>
                        )}
                        {order.createdAt ? ` · ${formatDateBn(order.createdAt)}` : ''}
                      </p>
                      {order.adminNote && (
                        <p className="text-xs text-ink-muted pt-0.5">
                          <strong>নোট:</strong> {order.adminNote}
                        </p>
                      )}
                      {(() => {
                        if (order.status !== 'approved' || order.accessRevoked) return null;
                        const purchase = purchaseByProductId.get(order.productId);
                        if (!purchase) return null;
                        if (isPurchaseExpired(purchase)) {
                          return (
                            <p className="text-[11px] font-bold text-bad pt-0.5">
                              মেয়াদ শেষ ({purchase.expiresAt?.toLocaleDateString('bn-BD')})
                            </p>
                          );
                        }
                        const rem = getRemainingAccessDays(purchase);
                        if (rem !== null && purchase.expiresAt) {
                          return (
                            <p className="text-[11px] font-semibold text-emerald-brand pt-0.5">
                              মেয়াদ বাকি: {toBanglaDigits(rem)} দিন ({purchase.expiresAt.toLocaleDateString('bn-BD')} পর্যন্ত)
                            </p>
                          );
                        }
                        return null;
                      })()}
                    </div>

                    {order.status === 'approved' && product && (() => {
                      const purchase = purchaseByProductId.get(order.productId);
                      const effectiveCombo =
                        order.productType === 'combo_pass' || product.type === 'combo_pass'
                          ? activeComboPurchase || purchase
                          : undefined;
                      const relevantPurchase = effectiveCombo || purchase;
                      const isExpired = Boolean(relevantPurchase && isPurchaseExpired(relevantPurchase));
                      const isRevoked =
                        Boolean(order.accessRevoked) ||
                        (!isAdmin && product.priceBdt > 0 && !relevantPurchase && !activeComboPurchase);
                      if (isExpired && !isAdmin && product.priceBdt > 0) {
                        return (
                          <button
                            type="button"
                            disabled={!config.storeEnabled}
                            onClick={() => handleOpenCheckout(product)}
                            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-bad-line bg-bad-bg px-4 py-2.5 text-xs font-bold text-bad hover:brightness-95 transition-all cursor-pointer disabled:opacity-50"
                          >
                            <Clock className="h-3.5 w-3.5" />
                            মেয়াদ শেষ · পুনরায় নিন
                          </button>
                        );
                      }
                      if (isRevoked) {
                        return (
                          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-bad-line bg-bad-bg px-3.5 py-2 text-xs font-bold text-bad">
                            <Lock className="h-3.5 w-3.5" />
                            অ্যাক্সেস বন্ধ
                          </span>
                        );
                      }
                      if (order.productType === 'combo_pass' || product.type === 'combo_pass') {
                        return (
                          <button
                            type="button"
                            onClick={() => setTab('all')}
                            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-deep px-4 py-2.5 text-xs font-bold text-[#f0d07a] hover:brightness-110 transition-all cursor-pointer"
                          >
                            <Crown className="h-3.5 w-3.5" />
                            কমবো সক্রিয় · স্টোর দেখুন
                          </button>
                        );
                      }
                      return (
                        <button
                          type="button"
                            onClick={() =>
                              product.type === 'pdf'
                                ? void handleOpenPdfDelivery(product)
                                : handleOpenCourse(product)
                            }
                            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-deep px-4 py-2.5 text-xs font-bold text-white hover:brightness-110 transition-all cursor-pointer"
                          >
                            {product.type === 'pdf' ? (
                              <>
                                <Download className="h-3.5 w-3.5 text-[#f0d07a]" />
                                PDF ডাউনলোড
                              </>
                            ) : (
                              <>
                                <Film className="h-3.5 w-3.5 text-[#f0d07a]" />
                                কোর্স খুলুন
                              </>
                            )}
                          </button>
                      );
                    })()}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : filteredProducts.length === 0 ? (
        /* Empty Catalog State */
        <div className="surface-card rounded-3xl p-10 text-center">
          <ShoppingBag className="mx-auto h-10 w-10 text-brass/80" />
          <h3 className="mt-3 text-base font-bold text-ink">
            {tab === 'owned'
              ? 'এখনো কোনো প্যাক আনলক করা হয়নি'
              : 'শীঘ্রই নতুন প্যাক ও PDF বান্ডেল আসছে'}
          </h3>
          <p className="mt-1 text-xs text-ink-soft max-w-sm mx-auto">
            {tab === 'owned'
              ? 'স্টোর থেকে পছন্দের অ্যানিমেশন সিরিজ বা শর্টকাট PDF বান্ডেল আনলক করলে এখানে দেখাবে।'
              : 'নতুন টপিকভিত্তিক অ্যানিমেশন প্যাক ও সাজেশন PDF যুক্ত হলে এখানেই দেখতে পাবেন।'}
          </p>
          {tab === 'owned' && (
            <button
              type="button"
              onClick={() => setTab('all')}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-deep px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              সব আইটেম দেখুন
            </button>
          )}
        </div>
      ) : (
        /* Product Catalog Grid */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((product) => {
            const unlocked = isUnlocked(product);
            const purchase = getEffectivePurchase(product);
            const expired = !unlocked && expiredIdSet.has(product.id);
            const remainingDays =
              unlocked && purchase && !isAdmin && product.priceBdt > 0
                ? getRemainingAccessDays(purchase)
                : null;
            const pendingOrder = pendingOrderByProduct.get(product.id);
            const discountPct = getDiscountPercent(product.priceBdt, product.originalPriceBdt);
            const ratingStats = reviewStatsByProduct[product.id];

            return (
              <article
                key={product.id}
                className={`surface-card group flex h-full flex-col overflow-hidden rounded-3xl transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                  product.type === 'combo_pass'
                    ? 'border-brass-line/80 hover:border-brass'
                    : 'hover:border-emerald-brand/45'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setDetailsProduct(product)}
                  className="relative block w-full text-left cursor-pointer focus:outline-none"
                  aria-label={`${product.title} — বিস্তারিত দেখুন`}
                >
                  <ProductPosterCover product={product} />

                  {/* Top-right badges */}
                  <div className="pointer-events-none absolute right-3 top-3 flex flex-col items-end gap-1.5">
                    {unlocked ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-deep/92 px-2.5 py-1 text-[10.5px] font-bold text-[#f0d07a] shadow-sm backdrop-blur-xs">
                        <Unlock className="h-3 w-3" />
                        {product.priceBdt <= 0 ? 'ফ্রি' : 'আনলকড'}
                      </span>
                    ) : expired ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#b91c1c] px-2.5 py-1 text-[10.5px] font-extrabold text-white shadow-sm">
                        <Clock className="h-3 w-3" /> মেয়াদ শেষ
                      </span>
                    ) : discountPct > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#b91c1c] px-2 py-0.5 text-[10.5px] font-extrabold text-white shadow-sm">
                        -{toBanglaDigits(discountPct)}%
                      </span>
                    ) : product.featured ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#f0d07a] px-2 py-0.5 text-[10.5px] font-extrabold text-[#11221c] shadow-sm">
                        <Sparkles className="h-3 w-3" /> জনপ্রিয়
                      </span>
                    ) : null}
                  </div>
                </button>

                <div className="flex flex-1 flex-col p-4">
                  {/* Quiet metadata + verified rating row */}
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 truncate text-[11px] font-semibold text-ink-soft">
                      <span className="text-emerald-brand">{product.topic}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {product.type === 'combo_pass' ? (
                        <span className="tabular-nums">
                          {toBanglaDigits(includedPackCount)}টি প্যাক
                        </span>
                      ) : product.type === 'animation_bundle' ? (
                        <span className="tabular-nums">
                          {toBanglaDigits(getStoreProductTotalLessons(product))}টি লেসন
                        </span>
                      ) : (
                        <span className="tabular-nums">
                          {product.pageCount > 0 ? `${toBanglaDigits(product.pageCount)} পৃষ্ঠা` : 'PDF'}
                          {product.fileSizeLabel ? ` · ${product.fileSizeLabel}` : ''}
                        </span>
                      )}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>
                        {product.durationDays === 0
                          ? 'আজীবন'
                          : `${toBanglaDigits(product.durationDays ?? 365)} দিন`}
                      </span>
                    </p>
                    {ratingStats && ratingStats.count > 0 && (
                      <button
                        type="button"
                        onClick={() => setDetailsProduct(product)}
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-brass-tint/70 px-1.5 py-0.5 text-[10.5px] font-extrabold text-[#7c5910] dark:text-[#f0d07a] cursor-pointer"
                        title="ক্রেতাদের রেটিং ও রিভিউ দেখুন"
                      >
                        <Star className="h-3 w-3 fill-[#d99b1e] text-[#d99b1e]" />
                        <span className="tabular-nums">{toBanglaDigits(ratingStats.avg)}</span>
                        <span className="font-semibold opacity-80 tabular-nums">
                          ({toBanglaDigits(ratingStats.count)})
                        </span>
                      </button>
                    )}
                  </div>

                  <h3 className="mt-1 text-[15.5px] font-extrabold leading-snug text-ink">
                    <button
                      type="button"
                      onClick={() => setDetailsProduct(product)}
                      className="text-left hover:text-emerald-brand transition-colors cursor-pointer"
                    >
                      {product.title}
                    </button>
                  </h3>

                  {product.description && (
                    <p className="mt-1 text-[12px] leading-relaxed text-ink-muted line-clamp-2">
                      {product.description}
                    </p>
                  )}

                  {product.highlights.length > 0 && (
                    <ul className="mt-2.5 space-y-1">
                      {product.highlights.slice(0, 2).map((hl, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-1.5 text-[11.5px] text-ink-muted"
                        >
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-brand" />
                          <span className="line-clamp-1">{hl}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {product.type === 'combo_pass' &&
                    (() => {
                      const refTotal = Math.max(totalIndividualPrice, product.originalPriceBdt || 0);
                      const savings = Math.max(0, refTotal - (product.priceBdt || 0));
                      if (savings <= 0) return null;
                      return (
                        <div className="mt-2.5 rounded-xl border border-brass-line bg-brass-tint/60 px-2.5 py-1.5 text-[11px] font-bold text-[#7c5910] dark:text-[#f0d07a] tabular-nums">
                          আলাদা নিলে {formatBdt(refTotal)} → কমবোতে {formatBdt(product.priceBdt)} (সাশ্রয় {formatBdt(savings)})
                        </div>
                      );
                    })()}

                  {/* Footer price + Free 2-Page Preview + CTA */}
                  <div className="mt-auto pt-3.5">
                    <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-lg font-extrabold text-emerald-deep dark:text-[#f0d07a] tabular-nums">
                          {formatBdt(product.priceBdt)}
                        </span>
                        {product.originalPriceBdt > product.priceBdt && product.priceBdt > 0 && (
                          <span className="text-[11.5px] text-ink-soft line-through tabular-nums">
                            {formatBdt(product.originalPriceBdt)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setSamplePreviewProduct(product)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-tint/65 px-2 py-1 text-[11px] font-bold text-emerald-deep hover:brightness-95 dark:bg-emerald-deep/40 dark:text-[#f0d07a] transition-all cursor-pointer"
                        >
                          <BookOpen className="h-3 w-3" />
                          ফ্রি প্রিভিউ
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailsProduct(product)}
                          className="inline-flex items-center gap-1 text-[11.5px] font-bold text-ink-muted hover:text-emerald-brand transition-colors cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          বিস্তারিত
                        </button>
                      </div>
                    </div>

                    {unlocked && remainingDays !== null && (
                      <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-brand">
                        <Clock className="h-3 w-3" />
                        মেয়াদ বাকি: {toBanglaDigits(remainingDays)} দিন
                      </p>
                    )}

                    <div className="mt-2.5 flex gap-2">
                      {unlocked ? (
                        <div className="flex flex-1 items-center gap-2">
                          {product.type === 'combo_pass' ? (
                            <button
                              type="button"
                              onClick={() => setDetailsProduct(product)}
                              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-deep px-4 py-2.5 text-xs font-extrabold text-[#f0d07a] hover:brightness-110 transition-all cursor-pointer"
                            >
                              <Crown className="h-3.5 w-3.5" />
                              সব আনলকড · বিস্তারিত দেখুন
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                product.type === 'pdf'
                                  ? void handleOpenPdfDelivery(product)
                                  : handleOpenCourse(product)
                              }
                              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-deep px-4 py-2.5 text-xs font-extrabold text-white hover:brightness-110 transition-all cursor-pointer"
                            >
                              {product.type === 'pdf' ? (
                                <>
                                  <Download className="h-3.5 w-3.5 text-[#f0d07a]" />
                                  PDF ডাউনলোড
                                </>
                              ) : (
                                <>
                                  <Film className="h-3.5 w-3.5 text-[#f0d07a]" />
                                  চালু করুন
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      ) : pendingOrder ? (
                        <button
                          type="button"
                          onClick={() => setTab('orders')}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-warn-line bg-warn-bg px-4 py-2.5 text-xs font-bold text-warn cursor-pointer"
                        >
                          <Clock className="h-3.5 w-3.5" />
                          যাচাই চলছে
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!config.storeEnabled && !isAdmin}
                          onClick={() => handleOpenCheckout(product)}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-deep px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:brightness-110 transition-all cursor-pointer disabled:opacity-50"
                        >
                          <Lock className="h-3.5 w-3.5 text-[#f0d07a]" />
                          {expired ? 'পুনরায় আনলক করুন' : 'এখনই নিন'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Checkout Modal */}
      {checkoutProduct &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-xs"
            onClick={() => !submittingOrder && setCheckoutProduct(null)}
          >
            <div
              className="surface-card flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-line shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="hero-surface flex items-start justify-between gap-3 px-5 py-4 text-white">
                <div>
                  <span className="text-[11px] font-bold text-[#f0d07a]">
                    {appliedCoupon?.isFreeUnlock ? '১০০% ফ্রি কুপন আনলক' : 'নিরাপদ পেমেন্ট যাচাই'}
                  </span>
                  <h3 className="mt-0.5 text-base font-extrabold leading-snug">
                    {checkoutProduct.title}
                  </h3>
                  <p className="mt-1 text-xs text-white/80 flex flex-wrap items-center gap-2">
                    <span>মোট মূল্য:</span>
                    {appliedCoupon ? (
                      <>
                        <span className="line-through opacity-75 tabular-nums">
                          {formatBdt(checkoutProduct.priceBdt)}
                        </span>
                        <strong className="text-sm text-[#f0d07a] tabular-nums">
                          {appliedCoupon.isFreeUnlock
                            ? 'ফ্রি (১০০% ছাড়)'
                            : formatBdt(Math.max(1, checkoutProduct.priceBdt - appliedCoupon.discountBdt))}
                        </strong>
                      </>
                    ) : (
                      <strong className="text-sm text-[#f0d07a] tabular-nums">
                        {formatBdt(checkoutProduct.priceBdt)}
                      </strong>
                    )}
                    <span className="rounded-md bg-white/12 px-2 py-0.5 text-[10.5px] font-bold text-[#f0d07a]">
                      {checkoutProduct.durationDays === 0
                        ? 'আজীবন অ্যাক্সেস'
                        : `মেয়াদ: ${toBanglaDigits(checkoutProduct.durationDays ?? 365)} দিন`}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !submittingOrder && setCheckoutProduct(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/12 text-white hover:bg-white/22 cursor-pointer"
                  aria-label="বন্ধ করুন"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={(e) => void handleSubmitOrder(e)} className="overflow-y-auto p-5 space-y-4">
                {/* Optional Coupon Code — placed before payment check so 100% free coupons work anytime */}
                <div className="rounded-2xl border border-dashed border-line bg-canvas/45 p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Tag className="h-3.5 w-3.5 text-emerald-brand shrink-0" />
                    <input
                      type="text"
                      value={couponInput}
                      disabled={Boolean(appliedCoupon) || checkingCoupon}
                      onChange={(e) => setCouponInput(sanitizeCouponCode(e.target.value))}
                      placeholder="কুপন কোড থাকলে লিখুন (ঐচ্ছিক)"
                      className="min-w-0 flex-1 bg-transparent text-xs font-mono font-bold uppercase text-ink placeholder:font-sans placeholder:normal-case placeholder:font-normal placeholder:text-ink-soft outline-none disabled:opacity-75"
                    />
                    {appliedCoupon ? (
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedCoupon(null);
                          setCouponMsg(null);
                          setCouponInput('');
                          setCheckoutError('');
                        }}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-ink-soft hover:bg-canvas hover:text-bad cursor-pointer"
                        aria-label="কুপন সরান"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={checkingCoupon || couponInput.trim().length < 3}
                        onClick={() => void handleApplyCoupon()}
                        className="rounded-lg bg-emerald-deep px-3 py-1.5 text-[11px] font-bold text-[#f0d07a] hover:brightness-110 cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {checkingCoupon ? <Loader2 className="h-3 w-3 animate-spin" /> : 'প্রয়োগ'}
                      </button>
                    )}
                  </div>
                  {couponMsg && (
                    <p className={`text-[11px] font-semibold ${couponMsg.ok ? 'text-ok' : 'text-bad'}`}>
                      {couponMsg.text}
                    </p>
                  )}
                </div>

                {appliedCoupon?.isFreeUnlock ? (
                  <>
                    <div className="rounded-2xl border border-emerald-brand/35 bg-emerald-tint/50 p-4 space-y-1.5 dark:bg-emerald-deep/25">
                      <p className="flex items-center gap-2 text-sm font-extrabold text-emerald-deep dark:text-[#f0d07a]">
                        <Unlock className="h-4 w-4" />
                        পেমেন্ট লাগবে না — সাথে সাথে আনলক!
                      </p>
                      <p className="text-xs leading-relaxed text-ink-muted">
                        <strong>{appliedCoupon.code}</strong> কুপনের মাধ্যমে এই কোর্স/প্যাকটি সম্পূর্ণ ফ্রিতে আপনার অ্যাকাউন্টে যুক্ত হয়ে যাবে।
                      </p>
                    </div>

                    {checkoutError && (
                      <p className="rounded-xl border border-bad-line bg-bad-bg px-3 py-2 text-xs font-semibold text-bad">
                        {checkoutError}
                      </p>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={submittingOrder}
                        onClick={() => setCheckoutProduct(null)}
                        className="rounded-xl border border-line px-4 py-2.5 text-xs font-bold text-ink-muted hover:bg-canvas cursor-pointer"
                      >
                        বাতিল
                      </button>
                      <button
                        type="submit"
                        disabled={submittingOrder}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-deep px-5 py-2.5 text-xs font-extrabold text-[#f0d07a] hover:brightness-110 transition-all cursor-pointer disabled:opacity-60"
                      >
                        {submittingOrder ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Unlock className="h-3.5 w-3.5" />
                        )}
                        এখনই ফ্রি আনলক করুন
                      </button>
                    </div>
                  </>
                ) : availableMethods.length === 0 ? (
                  <div className="rounded-2xl border border-warn-line bg-warn-bg p-4 text-xs font-semibold text-warn leading-relaxed">
                    অ্যাডমিন এখনো bKash / Nagad / Rocket নম্বর সেট করেননি। কুপন থাকলে উপরে প্রয়োগ করুন অথবা কিছুক্ষণ পর আবার চেষ্টা করুন।
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-ink mb-2">
                        পেমেন্ট মাধ্যম বেছে নিন
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {availableMethods.map((item) => {
                          const meta = PAYMENT_METHOD_META[item.method];
                          const active = paymentMethod === item.method;
                          return (
                            <button
                              key={item.method}
                              type="button"
                              onClick={() => setPaymentMethod(item.method)}
                              className={`flex flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                                active
                                  ? 'border-emerald-brand bg-emerald-tint/60 text-emerald-deep shadow-xs dark:text-[#e6faf0]'
                                  : 'border-line bg-canvas/55 text-ink-muted hover:border-line-strong'
                              }`}
                            >
                              <span className={`h-2.5 w-2.5 rounded-full ${meta.dotCls}`} />
                              <span>{meta.bn}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {selectedMethodObj && (
                      <div className="rounded-2xl border border-brass-line bg-brass-tint/45 p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-bold text-[#7c5910] dark:text-[#f0d07a]">
                              {PAYMENT_METHOD_META[selectedMethodObj.method].bn} ·{' '}
                              {ACCOUNT_TYPE_LABELS[selectedMethodObj.type]}
                            </p>
                            <p className="mt-0.5 text-lg font-extrabold tracking-wide text-ink tabular-nums">
                              {selectedMethodObj.number}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(selectedMethodObj.method, selectedMethodObj.number)
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-brass-line bg-surface px-3 py-2 text-xs font-bold text-ink hover:bg-canvas cursor-pointer"
                          >
                            {copiedKey === selectedMethodObj.method ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-ok" /> কপি হয়েছে
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" /> কপি
                              </>
                            )}
                          </button>
                        </div>
                        {config.paymentInstructions && (
                          <p className="mt-2.5 text-[11.5px] leading-relaxed text-ink-muted">
                            {config.paymentInstructions}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="store-sender-number"
                          className="block text-xs font-bold text-ink mb-1.5"
                        >
                          যে নম্বর থেকে পাঠিয়েছেন
                        </label>
                        <input
                          id="store-sender-number"
                          type="tel"
                          required
                          value={senderNumber}
                          onChange={(e) => setSenderNumber(e.target.value)}
                          placeholder="01XXXXXXXXX"
                          className="w-full rounded-xl border border-line bg-canvas/60 px-3.5 py-2.5 text-sm font-semibold text-ink outline-none focus:border-emerald-brand"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="store-trx-id"
                          className="block text-xs font-bold text-ink mb-1.5"
                        >
                          Transaction ID (TrxID)
                        </label>
                        <input
                          id="store-trx-id"
                          type="text"
                          required
                          value={trxId}
                          onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                          placeholder="যেমন: BL84K92X1Q"
                          className="w-full rounded-xl border border-line bg-canvas/60 px-3.5 py-2.5 text-sm font-mono font-bold uppercase text-ink outline-none focus:border-emerald-brand"
                        />
                      </div>
                    </div>

                    {config.supportContact && (
                      <p className="text-[11px] text-ink-soft">
                        পেমেন্টে সমস্যা হলে যোগাযোগ: <strong className="text-ink">{config.supportContact}</strong>
                      </p>
                    )}

                    {checkoutError && (
                      <p className="rounded-xl border border-bad-line bg-bad-bg px-3 py-2 text-xs font-semibold text-bad">
                        {checkoutError}
                      </p>
                    )}

                    <div className="flex items-start gap-2 rounded-xl bg-canvas/70 px-3 py-2 text-[11px] text-ink-soft">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-brand" />
                      <span>
                        মূল্য সার্ভার-লেভেলে যাচাই করা হয়। আপনার TrxID ও নম্বর শুধু আপনি এবং অ্যাডমিন দেখতে পাবেন।
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={submittingOrder}
                        onClick={() => setCheckoutProduct(null)}
                        className="rounded-xl border border-line px-4 py-2.5 text-xs font-bold text-ink-muted hover:bg-canvas cursor-pointer"
                      >
                        বাতিল
                      </button>
                      <button
                        type="submit"
                        disabled={submittingOrder}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-deep px-5 py-2.5 text-xs font-extrabold text-white hover:brightness-110 transition-all cursor-pointer disabled:opacity-60"
                      >
                        {submittingOrder && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        পেমেন্ট জমা দিন
                      </button>
                    </div>
                  </>
                )}
              </form>
            </div>
          </div>,
          document.body,
        )}

      {/* Protected PDF Delivery & Reader Modal */}
      {deliveryModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-xs"
            onClick={closeDeliveryModal}
          >
            <div
              className={`surface-card flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-line shadow-2xl transition-all ${
                pdfPreviewOpen ? 'max-w-4xl h-[90vh]' : 'max-w-md'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="hero-surface flex items-start justify-between gap-3 px-5 py-4 text-white shrink-0">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#f0d07a]">
                    <BookOpen className="h-3.5 w-3.5" />
                    আনলকড PDF বান্ডেল
                  </span>
                  <h3 className="mt-1 text-base font-extrabold leading-snug truncate">
                    {deliveryModal.product.title}
                  </h3>
                  {deliveryModal.delivery?.pdfFileName && (
                    <p className="mt-0.5 text-[11px] text-white/75 truncate">
                      {deliveryModal.delivery.pdfFileName}
                      {deliveryModal.delivery.pdfSizeBytes
                        ? ` · ${formatFileSizeLabel(deliveryModal.delivery.pdfSizeBytes)}`
                        : ''}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={closeDeliveryModal}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/12 text-white hover:bg-white/22 cursor-pointer"
                  aria-label="বন্ধ করুন"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className={`p-4 sm:p-5 space-y-3 ${pdfPreviewOpen ? 'flex-1 flex flex-col min-h-0' : ''}`}>
                {deliveryModal.loading ? (
                  <div className="flex flex-col items-center justify-center py-8 gap-2 text-xs text-ink-soft">
                    <Loader2 className="h-6 w-6 animate-spin text-emerald-brand" />
                    সুরক্ষিত ফাইল যাচাই করা হচ্ছে...
                  </div>
                ) : deliveryModal.error ? (
                  <div className="rounded-2xl border border-bad-line bg-bad-bg p-4 text-xs font-semibold text-bad">
                    {deliveryModal.error}
                  </div>
                ) : (
                  <>
                    {deliveryModal.delivery?.accessNote && !pdfPreviewOpen && (
                      <div className="rounded-2xl border border-line bg-canvas/70 p-3.5 text-xs leading-relaxed text-ink-muted whitespace-pre-wrap">
                        {deliveryModal.delivery.accessNote}
                      </div>
                    )}

                    {/* Primary Action: Non-GitHub external link (e.g., Google Drive). Private GitHub links are NEVER exposed to browsers. */}
                    {deliveryModal.delivery?.downloadUrl &&
                    isValidHttpsUrl(deliveryModal.delivery.downloadUrl) &&
                    !isPrivateGithubUrl(deliveryModal.delivery.downloadUrl) &&
                    !pdfPreviewOpen && (
                      <a
                        href={deliveryModal.delivery.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-deep px-5 py-3.5 text-xs sm:text-sm font-extrabold text-white hover:brightness-110 shadow-md transition-all cursor-pointer"
                      >
                        <Download className="h-4 w-4 text-[#f0d07a]" />
                        <span>PDF ডাউনলোড / ওপেন করুন</span>
                        <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                      </a>
                    )}

                    {/* Honest notice if neither an uploaded private PDF nor an external download link is configured yet */}
                    {!(
                      (deliveryModal.delivery?.downloadUrl &&
                        isValidHttpsUrl(deliveryModal.delivery.downloadUrl) &&
                        !isPrivateGithubUrl(deliveryModal.delivery.downloadUrl)) ||
                      deliveryModal.delivery?.githubPdfPath?.trim() ||
                      (deliveryModal.delivery?.downloadUrl &&
                        isPrivateGithubUrl(deliveryModal.delivery.downloadUrl))
                    ) && (
                      <div className="rounded-2xl border border-warn-line bg-warn-bg p-4 text-xs font-semibold leading-relaxed text-warn">
                        এই প্রোডাক্টটির PDF ফাইল এখনো আপলোড করা হয়নি। অ্যাডমিন ফাইলটি যুক্ত করলে এখান থেকেই সরাসরি ডাউনলোড করতে পারবেন।
                      </div>
                    )}

                    {/* Private Server-Streamed Paid PDF (handles both githubPdfPath and legacy private GitHub URLs strictly server-side) */}
                    {Boolean(
                      deliveryModal.delivery?.githubPdfPath?.trim() ||
                        (deliveryModal.delivery?.downloadUrl &&
                          isPrivateGithubUrl(deliveryModal.delivery.downloadUrl)),
                    ) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={pdfFileLoading !== null}
                          onClick={() => void handleDownloadGithubPdf()}
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-canvas px-4 py-3 text-xs sm:text-sm font-extrabold text-ink hover:border-emerald-brand/40 transition-all cursor-pointer disabled:opacity-60"
                        >
                          {pdfFileLoading === 'download' ? (
                            <Loader2 className="h-4 w-4 animate-spin text-emerald-brand" />
                          ) : (
                            <Download className="h-4 w-4 text-emerald-brand" />
                          )}
                          সুরক্ষিত PDF ডাউনলোড
                        </button>
                        <button
                          type="button"
                          disabled={pdfFileLoading !== null}
                          onClick={() => void handleTogglePreviewGithubPdf()}
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-brand/40 bg-emerald-tint/50 px-4 py-3 text-xs sm:text-sm font-extrabold text-emerald-deep dark:bg-emerald-deep/35 dark:text-[#f0d07a] hover:brightness-95 transition-all cursor-pointer disabled:opacity-60"
                        >
                          {pdfFileLoading === 'preview' ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                          {pdfPreviewOpen ? 'রিডার বন্ধ করুন' : 'অ্যাপেই পড়ুন'}
                        </button>
                      </div>
                    )}

                    {pdfFileError && (
                      <p className="rounded-xl border border-bad-line bg-bad-bg px-3 py-2 text-xs font-semibold text-bad">
                        {pdfFileError}
                      </p>
                    )}

                    {!pdfPreviewOpen && pdfStreamTicket && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-brand/35 bg-emerald-tint/35 dark:bg-emerald-deep/25 px-3 py-2.5">
                        <span className="text-[11px] font-semibold text-ink-muted">
                          ডাউনলোড শুরু না হলে সরাসরি ট্যাপ করুন:
                        </span>
                        <div className="flex items-center gap-1.5">
                          <a
                            href={pdfStreamTicket.streamUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-brand/40 bg-surface px-2.5 py-1.5 text-[11px] font-bold text-emerald-deep dark:text-[#f0d07a]"
                          >
                            <ExternalLink className="h-3 w-3" />
                            খুলুন
                          </a>
                          <a
                            href={pdfStreamTicket.downloadUrl}
                            download={pdfStreamTicket.filename}
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-deep px-2.5 py-1.5 text-[11px] font-bold text-[#f0d07a]"
                          >
                            <Download className="h-3 w-3" />
                            ডাউনলোড
                          </a>
                        </div>
                      </div>
                    )}

                    {pdfPreviewOpen && (pdfStreamTicket || pdfBlobUrl) && (
                      <div className="flex-1 flex flex-col gap-2 min-h-[52vh]">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-canvas/80 px-3 py-2">
                          <span className="text-[11px] font-semibold text-ink-muted">
                            মোবাইলে প্রিভিউ না দেখালে নিচের বাটনে পূর্ণ স্ক্রিনে খুলুন বা সেভ করুন।
                          </span>
                          <div className="flex items-center gap-1.5">
                            <a
                              href={pdfStreamTicket ? pdfStreamTicket.streamUrl : pdfBlobUrl || '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-deep px-2.5 py-1.5 text-[11px] font-bold text-[#f0d07a] hover:brightness-110"
                            >
                              <ExternalLink className="h-3 w-3" />
                              পূর্ণ স্ক্রিনে খুলুন
                            </a>
                            <a
                              href={pdfStreamTicket ? pdfStreamTicket.downloadUrl : pdfBlobUrl || '#'}
                              download={
                                pdfStreamTicket?.filename ||
                                deliveryModal.delivery?.pdfFileName ||
                                `${deliveryModal.product.title}.pdf`
                              }
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-brand/40 bg-surface px-2.5 py-1.5 text-[11px] font-bold text-emerald-deep dark:text-[#f0d07a] hover:brightness-95"
                            >
                              <Download className="h-3 w-3" />
                              সেভ করুন
                            </a>
                          </div>
                        </div>
                        <div className="flex-1 min-h-[45vh] overflow-hidden rounded-2xl border border-line bg-white">
                          <iframe
                            src={pdfStreamTicket ? pdfStreamTicket.streamUrl : pdfBlobUrl || ''}
                            title={deliveryModal.product.title}
                            className="h-full w-full"
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={closeDeliveryModal}
                  className="w-full rounded-xl border border-line py-2.5 text-xs font-bold text-ink-muted hover:bg-canvas cursor-pointer shrink-0"
                >
                  বন্ধ করুন
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Course Curriculum Preview / Product Details Modal */}
      {detailsProduct && (
        <StoreProductDetailsModal
          product={detailsProduct}
          allProducts={products}
          purchase={getEffectivePurchase(detailsProduct)}
          unlocked={isUnlocked(detailsProduct)}
          isPending={pendingOrderByProduct.has(detailsProduct.id)}
          storeEnabled={config.storeEnabled}
          isAdmin={isAdmin}
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          onClose={() => setDetailsProduct(null)}
          onBuy={() => {
            const target = detailsProduct;
            setDetailsProduct(null);
            handleOpenCheckout(target);
          }}
          onOpenCourse={(lessonId) => {
            const target = detailsProduct;
            setDetailsProduct(null);
            handleOpenCourse(target, lessonId);
          }}
          onOpenPdf={() => {
            const target = detailsProduct;
            setDetailsProduct(null);
            void handleOpenPdfDelivery(target);
          }}
          onViewOrders={() => {
            setDetailsProduct(null);
            setTab('orders');
          }}
          onOpenSamplePreview={() => {
            const target = detailsProduct;
            setDetailsProduct(null);
            setSamplePreviewProduct(target);
          }}
          onReviewsUpdated={(pid, stats) => {
            setReviewStatsByProduct((prev) => {
              const next = { ...prev };
              if (stats) next[pid] = stats;
              else delete next[pid];
              return next;
            });
          }}
          onToast={onToast}
        />
      )}

      {/* Free 2-Page Sample Preview Modal */}
      {samplePreviewProduct && (
        <StoreSamplePreviewModal
          product={samplePreviewProduct}
          allProducts={products}
          questions={questions}
          unlocked={isUnlocked(samplePreviewProduct)}
          storeEnabled={config.storeEnabled}
          isAdmin={isAdmin}
          onClose={() => setSamplePreviewProduct(null)}
          onBuy={() => {
            const target = samplePreviewProduct;
            setSamplePreviewProduct(null);
            handleOpenCheckout(target);
          }}
          onOpenUnlocked={() => {
            const target = samplePreviewProduct;
            setSamplePreviewProduct(null);
            if (target.type === 'pdf') {
              void handleOpenPdfDelivery(target);
            } else if (target.type === 'animation_bundle') {
              handleOpenCourse(target);
            } else {
              setDetailsProduct(target);
            }
          }}
        />
      )}

      {/* Built-in Digital Store Course Player (separate from free Animation tab) */}
      {activeCourse && (
        <StoreCoursePlayerModal
          product={activeCourse.product}
          currentUserId={currentUserId}
          initialLessonId={activeCourse.initialLessonId}
          onClose={() => setActiveCourse(null)}
        />
      )}
    </div>
  );
};
