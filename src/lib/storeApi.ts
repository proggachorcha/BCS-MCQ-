import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from './firebase';
import { resolveAiApiUrl } from './aiTutorApi';

export const COMBO_ALL_ACCESS_DOC_ID = '__ALL_ACCESS__';
export type StoreProductType = 'animation_bundle' | 'pdf' | 'combo_pass';
export type StoreProductStatus = 'draft' | 'published';
export type PaymentMethod = 'bkash' | 'nagad' | 'rocket';
export type OrderPaymentMethod = PaymentMethod | 'coupon';
export type PaymentAccountType = 'personal' | 'merchant' | 'agent';
export type StoreOrderStatus = 'pending' | 'approved' | 'rejected';

export interface StoreConfig {
  storeEnabled: boolean;
  storeVisible: boolean;
  bkashNumber: string;
  bkashType: PaymentAccountType;
  nagadNumber: string;
  nagadType: PaymentAccountType;
  rocketNumber: string;
  rocketType: PaymentAccountType;
  paymentInstructions: string;
  supportContact: string;
  promoEnabled?: boolean;
  promoText?: string;
  promoCode?: string;
  updatedBy: string;
  updatedAt?: Date | null;
}

export interface StoreCurriculumItem {
  id: string;
  title: string;
  duration: string;
}

export interface StoreProduct {
  id: string;
  title: string;
  type: StoreProductType;
  topic: string;
  description: string;
  highlights: string[];
  priceBdt: number;
  originalPriceBdt: number;
  coverUrl: string;
  animationIds: string[];
  lessonCount?: number;
  curriculum?: StoreCurriculumItem[];
  pageCount: number;
  fileSizeLabel: string;
  previewUrl: string;
  featured: boolean;
  status: StoreProductStatus;
  sortOrder: number;
  durationDays: number;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface StoreLesson {
  id: string;
  title: string;
  description: string;
  duration: string;
  sortOrder: number;
  sourceType: 'upload' | 'url';
  url: string;
  html: string;
  sizeKb: number;
  updatedBy?: string;
  updatedAt?: Date | null;
}

export interface StoreDelivery {
  downloadUrl: string;
  storageType?: 'github' | 'link';
  githubPdfPath?: string;
  pdfFileName?: string;
  pdfSizeBytes?: number;
  accessNote: string;
  updatedBy?: string;
  updatedAt?: Date | null;
}

export interface StoreOrder {
  id: string;
  uid: string;
  buyerName: string;
  buyerEmail: string;
  productId: string;
  productTitle: string;
  productType: StoreProductType;
  amountBdt: number;
  paymentMethod: OrderPaymentMethod;
  senderNumber: string;
  trxId: string;
  status: StoreOrderStatus;
  adminNote: string;
  couponCode?: string;
  discountBdt?: number;
  durationDays?: number;
  accessRevoked?: boolean;
  createdAt?: Date | null;
  updatedAt?: Date | null;
  reviewedAt?: Date | null;
}

export interface StoreCoupon {
  code: string;
  discountBdt: number;
  freeUnlock?: boolean;
  productId?: string;
  maxUses?: number;
  usedCount?: number;
  oneTime?: boolean;
  batchLabel?: string;
  active: boolean;
  note: string;
  expiresAt?: Date | null;
  updatedBy?: string;
  updatedAt?: Date | null;
}

export interface UserPurchase {
  productId: string;
  productTitle: string;
  productType: StoreProductType;
  orderId: string;
  amountBdt: number;
  durationDays?: number;
  expiresAt?: Date | null;
  grantedBy: string;
  grantedAt?: Date | null;
}

export interface StoreReview {
  uid: string;
  productId: string;
  authorName: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface StoreReviewStats {
  avg: number;
  count: number;
}

export const DEFAULT_STORE_CONFIG: StoreConfig = {
  storeEnabled: true,
  storeVisible: false,
  bkashNumber: '',
  bkashType: 'personal',
  nagadNumber: '',
  nagadType: 'personal',
  rocketNumber: '',
  rocketType: 'personal',
  paymentInstructions:
    'উপরের নম্বরে Send Money / Payment করে নিচে আপনার পাঠানো নম্বর এবং Transaction ID (TrxID) লিখুন। যাচাই সম্পন্ন হলে সাথে সাথে আনলক হয়ে যাবে।',
  supportContact: '',
  promoEnabled: false,
  promoText: '',
  promoCode: '',
  updatedBy: '',
  updatedAt: null,
};

export const STORE_TOPIC_SUGGESTIONS = [
  'গণিত শর্টকাট',
  'সাধারণ বিজ্ঞান',
  'বাংলা সাহিত্য ও ব্যাকরণ',
  'ইংরেজি',
  'বাংলাদেশ বিষয়াবলি',
  'আন্তর্জাতিক বিষয়াবলি',
  'কারেন্ট অ্যাফেয়ার্স',
  'মানসিক দক্ষতা',
  'কম্পিউটার ও তথ্যপ্রযুক্তি',
  'পূর্ণাঙ্গ সাজেশন',
];

export const PAYMENT_METHOD_META: Record<
  OrderPaymentMethod,
  { label: string; bn: string; badgeCls: string; dotCls: string }
> = {
  bkash: {
    label: 'bKash',
    bn: 'বিকাশ',
    badgeCls:
      'border-[#e2136e]/30 bg-[#e2136e]/8 text-[#c20f5e] dark:border-[#f472b6]/40 dark:bg-[#e2136e]/15 dark:text-[#f9a8d4]',
    dotCls: 'bg-[#e2136e]',
  },
  nagad: {
    label: 'Nagad',
    bn: 'নগদ',
    badgeCls:
      'border-[#f26522]/30 bg-[#f26522]/8 text-[#cc4e14] dark:border-[#fb923c]/40 dark:bg-[#f26522]/15 dark:text-[#fdba74]',
    dotCls: 'bg-[#f26522]',
  },
  rocket: {
    label: 'Rocket',
    bn: 'রকেট',
    badgeCls:
      'border-[#8c3494]/30 bg-[#8c3494]/8 text-[#72267a] dark:border-[#c084fc]/40 dark:bg-[#8c3494]/15 dark:text-[#d8b4fe]',
    dotCls: 'bg-[#8c3494]',
  },
  coupon: {
    label: 'Coupon',
    bn: 'ফ্রি কুপন',
    badgeCls:
      'border-emerald-brand/35 bg-emerald-tint text-emerald-deep dark:border-[#f0d07a]/40 dark:bg-emerald-deep/40 dark:text-[#f0d07a]',
    dotCls: 'bg-emerald-brand',
  },
};

export const ACCOUNT_TYPE_LABELS: Record<PaymentAccountType, string> = {
  personal: 'Personal (Send Money)',
  merchant: 'Merchant (Payment)',
  agent: 'Agent (Cash Out)',
};

const MAX_COVER_DATA_URL_LEN = 68000;

function toDate(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) return val;
  if (typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate();
    } catch {
      return null;
    }
  }
  return null;
}

export function isValidHttpsUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > 1000) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeHttpsUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return trimmed;
  if (/^http:\/\//i.test(trimmed)) return trimmed;
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function formatStoreError(err: unknown, fallback = 'কাজটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।'): string {
  if (!err) return fallback;
  const raw = err instanceof Error ? err.message : String(err);
  if (!raw) return fallback;
  // Detect JSON-wrapped FirestoreErrorInfo from handleFirestoreError
  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      const inner = String(parsed.error || '');
      if (/permission/i.test(inner)) {
        return 'অনুমতি নেই। ভেরিফাইড অ্যাডমিন অ্যাকাউন্ট (nafitheqa@gmail.com) দিয়ে লগইন করা আছে কিনা দেখুন।';
      }
      if (/offline|unavailable|network/i.test(inner)) {
        return 'ইন্টারনেট সংযোগ বিচ্ছিন্ন। সংযোগ ঠিক করে আবার চেষ্টা করুন।';
      }
      if (/invalid/i.test(inner)) {
        return 'তথ্যের ফরম্যাট সঠিক নয়। লিংকগুলো https:// দিয়ে শুরু হয়েছে কিনা যাচাই করুন।';
      }
    } catch {
      // fall through
    }
    return fallback;
  }
  if (/permission/i.test(raw)) {
    return 'অনুমতি নেই। ভেরিফাইড অ্যাডমিন অ্যাকাউন্ট দিয়ে লগইন আছে কিনা যাচাই করুন।';
  }
  if (raw.length <= 160 && /[\u0980-\u09FF]/.test(raw)) {
    return raw;
  }
  return fallback;
}

export function isValidStoreCoverUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('https://')) {
    return trimmed.length <= 1000 && isValidHttpsUrl(trimmed);
  }
  return (
    trimmed.length <= MAX_COVER_DATA_URL_LEN &&
    (/^data:image\/webp;base64,/.test(trimmed) ||
      /^data:image\/jpeg;base64,/.test(trimmed))
  );
}

export function sanitizeTrxId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\-_]/g, '')
    .slice(0, 48);
}

export function sanitizePhone(raw: string): string {
  return raw
    .trim()
    .replace(/[^0-9+\-\s]/g, '')
    .slice(0, 24);
}

export function getBangladeshWhatsAppUrl(rawPhone: string, message?: string): string | null {
  const digits = rawPhone.replace(/\D/g, '');
  let normalized = '';
  if (digits.startsWith('8801') && digits.length === 13) {
    normalized = digits;
  } else if (digits.startsWith('01') && digits.length === 11) {
    normalized = `88${digits}`;
  } else if (digits.startsWith('1') && digits.length === 10) {
    normalized = `880${digits}`;
  } else if (digits.length >= 10 && digits.length <= 15) {
    normalized = digits;
  }
  if (!normalized) return null;
  const queryText = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${normalized}${queryText}`;
}

export function getTelHref(rawPhone: string): string | null {
  const clean = rawPhone.replace(/[^0-9+]/g, '');
  if (clean.replace(/\D/g, '').length < 6) return null;
  return `tel:${clean}`;
}

export function getDiscountPercent(priceBdt: number, originalPriceBdt: number): number {
  if (!originalPriceBdt || originalPriceBdt <= priceBdt || priceBdt < 0) return 0;
  return Math.round(((originalPriceBdt - priceBdt) / originalPriceBdt) * 100);
}

export function compressStoreCover(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ছবি পড়া যায়নি'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ছবির ফরম্যাট সঠিক নয়'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('ছবি প্রসেস করা যায়নি'));
          return;
        }
        const maxW = 720;
        const scale = Math.min(1, maxW / img.width);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        canvas.width = w;
        canvas.height = h;
        ctx.drawImage(img, 0, 0, w, h);

        let quality = 0.8;
        let out = canvas.toDataURL('image/webp', quality);
        while (out.length > MAX_COVER_DATA_URL_LEN && quality > 0.36) {
          quality -= 0.1;
          out = canvas.toDataURL('image/webp', quality);
        }
        if (out.length > MAX_COVER_DATA_URL_LEN) {
          const shrink = Math.sqrt(MAX_COVER_DATA_URL_LEN / out.length) * 0.9;
          const cw = Math.max(240, Math.round(w * shrink));
          const ch = Math.max(140, Math.round(h * shrink));
          canvas.width = cw;
          canvas.height = ch;
          ctx.drawImage(img, 0, 0, cw, ch);
          out = canvas.toDataURL('image/jpeg', 0.65);
        }
        if (out.length > MAX_COVER_DATA_URL_LEN) {
          reject(new Error('ছবিটি অনেক বড়, অনুগ্রহ করে ছোট ছবি দিন'));
          return;
        }
        resolve(out);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function parseProductType(raw: unknown): StoreProductType {
  if (raw === 'animation_bundle' || raw === 'combo_pass' || raw === 'pdf') return raw;
  return 'pdf';
}

function mapProduct(id: string, data: DocumentData): StoreProduct {
  return {
    id,
    title: typeof data.title === 'string' ? data.title : '',
    type: parseProductType(data.type),
    topic: typeof data.topic === 'string' ? data.topic : 'সাধারণ',
    description: typeof data.description === 'string' ? data.description : '',
    highlights: Array.isArray(data.highlights)
      ? data.highlights.filter((item): item is string => typeof item === 'string').slice(0, 8)
      : [],
    priceBdt: typeof data.priceBdt === 'number' ? data.priceBdt : 0,
    originalPriceBdt: typeof data.originalPriceBdt === 'number' ? data.originalPriceBdt : 0,
    coverUrl: typeof data.coverUrl === 'string' ? data.coverUrl : '',
    animationIds: Array.isArray(data.animationIds)
      ? data.animationIds.filter((item): item is string => typeof item === 'string').slice(0, 60)
      : [],
    lessonCount: typeof data.lessonCount === 'number' && data.lessonCount >= 0 ? data.lessonCount : 0,
    curriculum: Array.isArray(data.curriculum)
      ? data.curriculum
          .filter(
            (item): item is Record<string, unknown> =>
              Boolean(item) && typeof item === 'object' && typeof (item as { title?: unknown }).title === 'string',
          )
          .slice(0, 60)
          .map((item) => ({
            id: typeof item.id === 'string' ? item.id : '',
            title: String(item.title || '').slice(0, 140),
            duration: typeof item.duration === 'string' ? item.duration.slice(0, 30) : '',
          }))
      : [],
    pageCount: typeof data.pageCount === 'number' ? data.pageCount : 0,
    fileSizeLabel: typeof data.fileSizeLabel === 'string' ? data.fileSizeLabel : '',
    previewUrl: typeof data.previewUrl === 'string' ? data.previewUrl : '',
    featured: Boolean(data.featured),
    status: data.status === 'published' ? 'published' : 'draft',
    sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 100,
    durationDays: typeof data.durationDays === 'number' ? data.durationDays : 365,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapOrder(id: string, data: DocumentData): StoreOrder {
  const pm = data.paymentMethod;
  const st = data.status;
  return {
    id,
    uid: typeof data.uid === 'string' ? data.uid : '',
    buyerName: typeof data.buyerName === 'string' ? data.buyerName : '',
    buyerEmail: typeof data.buyerEmail === 'string' ? data.buyerEmail : '',
    productId: typeof data.productId === 'string' ? data.productId : '',
    productTitle: typeof data.productTitle === 'string' ? data.productTitle : '',
    productType: parseProductType(data.productType),
    amountBdt: typeof data.amountBdt === 'number' ? data.amountBdt : 0,
    paymentMethod: pm === 'nagad' || pm === 'rocket' || pm === 'coupon' ? pm : 'bkash',
    senderNumber: typeof data.senderNumber === 'string' ? data.senderNumber : '',
    trxId: typeof data.trxId === 'string' ? data.trxId : '',
    status: st === 'approved' || st === 'rejected' ? st : 'pending',
    adminNote: typeof data.adminNote === 'string' ? data.adminNote : '',
    couponCode: typeof data.couponCode === 'string' && data.couponCode ? data.couponCode : undefined,
    discountBdt: typeof data.discountBdt === 'number' && data.discountBdt > 0 ? data.discountBdt : undefined,
    durationDays: typeof data.durationDays === 'number' ? data.durationDays : undefined,
    accessRevoked: Boolean(data.accessRevoked),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    reviewedAt: toDate(data.reviewedAt),
  };
}

export function sanitizeCouponCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export async function fetchStoreConfig(): Promise<StoreConfig> {
  const path = 'storeConfig/main';
  try {
    const snap = await getDoc(doc(db, 'storeConfig', 'main'));
    if (!snap.exists()) return { ...DEFAULT_STORE_CONFIG };
    const d = snap.data();
    return {
      storeEnabled: typeof d.storeEnabled === 'boolean' ? d.storeEnabled : true,
      storeVisible: typeof d.storeVisible === 'boolean' ? d.storeVisible : false,
      bkashNumber: typeof d.bkashNumber === 'string' ? d.bkashNumber : '',
      bkashType:
        d.bkashType === 'merchant' || d.bkashType === 'agent' ? d.bkashType : 'personal',
      nagadNumber: typeof d.nagadNumber === 'string' ? d.nagadNumber : '',
      nagadType:
        d.nagadType === 'merchant' || d.nagadType === 'agent' ? d.nagadType : 'personal',
      rocketNumber: typeof d.rocketNumber === 'string' ? d.rocketNumber : '',
      rocketType:
        d.rocketType === 'merchant' || d.rocketType === 'agent' ? d.rocketType : 'personal',
      paymentInstructions:
        typeof d.paymentInstructions === 'string'
          ? d.paymentInstructions
          : DEFAULT_STORE_CONFIG.paymentInstructions,
      supportContact: typeof d.supportContact === 'string' ? d.supportContact : '',
      promoEnabled: Boolean(d.promoEnabled),
      promoText: typeof d.promoText === 'string' ? d.promoText : '',
      promoCode: typeof d.promoCode === 'string' ? d.promoCode : '',
      updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : '',
      updatedAt: toDate(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveStoreConfig(input: Omit<StoreConfig, 'updatedBy' | 'updatedAt'>): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('অ্যাডমিন লগইন প্রয়োজন');
  const path = 'storeConfig/main';
  try {
    await setDoc(doc(db, 'storeConfig', 'main'), {
      storeEnabled: Boolean(input.storeEnabled),
      storeVisible: Boolean(input.storeVisible),
      bkashNumber: sanitizePhone(input.bkashNumber),
      bkashType: input.bkashType,
      nagadNumber: sanitizePhone(input.nagadNumber),
      nagadType: input.nagadType,
      rocketNumber: sanitizePhone(input.rocketNumber),
      rocketType: input.rocketType,
      paymentInstructions: input.paymentInstructions.trim().slice(0, 1200),
      supportContact: input.supportContact.trim().slice(0, 160),
      promoEnabled: Boolean(input.promoEnabled),
      promoText: (input.promoText || '').trim().slice(0, 160),
      promoCode: sanitizeCouponCode(input.promoCode || ''),
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setStoreVisibility(visible: boolean): Promise<StoreConfig> {
  const current = await fetchStoreConfig().catch(() => ({ ...DEFAULT_STORE_CONFIG }));
  const next: Omit<StoreConfig, 'updatedBy' | 'updatedAt'> = {
    storeEnabled: current.storeEnabled,
    storeVisible: Boolean(visible),
    bkashNumber: current.bkashNumber,
    bkashType: current.bkashType,
    nagadNumber: current.nagadNumber,
    nagadType: current.nagadType,
    rocketNumber: current.rocketNumber,
    rocketType: current.rocketType,
    paymentInstructions: current.paymentInstructions,
    supportContact: current.supportContact,
    promoEnabled: Boolean(current.promoEnabled),
    promoText: current.promoText || '',
    promoCode: current.promoCode || '',
  };
  await saveStoreConfig(next);
  return {
    ...current,
    ...next,
  };
}

export async function fetchStoreProducts(includeDrafts = false): Promise<StoreProduct[]> {
  const path = 'storeProducts';
  try {
    const colRef = collection(db, 'storeProducts');
    const q = includeDrafts
      ? query(colRef, limit(100))
      : query(colRef, where('status', '==', 'published'), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => mapProduct(d.id, d.data()));
    items.sort((a, b) => {
      if (a.featured !== b.featured) return a.featured ? -1 : 1;
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0);
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStoreDelivery(productId: string): Promise<StoreDelivery | null> {
  const path = `storeProducts/${productId}/delivery/main`;
  try {
    const snap = await getDoc(doc(db, 'storeProducts', productId, 'delivery', 'main'));
    if (!snap.exists()) return null;
    const d = snap.data();
      const hasGithub = typeof d.githubPdfPath === 'string' && d.githubPdfPath.trim().length > 0;
      const hasLink = typeof d.downloadUrl === 'string' && d.downloadUrl.trim().length > 0;
      return {
        downloadUrl: typeof d.downloadUrl === 'string' ? d.downloadUrl : '',
        storageType:
          hasGithub
            ? 'github'
            : hasLink
              ? 'link'
              : d.storageType === 'github'
                ? 'github'
                : 'link',
        githubPdfPath: typeof d.githubPdfPath === 'string' ? d.githubPdfPath : '',
      pdfFileName: typeof d.pdfFileName === 'string' ? d.pdfFileName : '',
      pdfSizeBytes: typeof d.pdfSizeBytes === 'number' && d.pdfSizeBytes >= 0 ? d.pdfSizeBytes : 0,
      accessNote: typeof d.accessNote === 'string' ? d.accessNote : '',
      updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
      updatedAt: toDate(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// ---------- Standalone Paid Course HTML Lessons ----------

export function getStoreProductTotalLessons(product: StoreProduct): number {
  return (product.lessonCount || 0) + (product.animationIds?.length || 0);
}

function mapLesson(id: string, data: DocumentData): StoreLesson {
  return {
    id,
    title: typeof data.title === 'string' ? data.title : '',
    description: typeof data.description === 'string' ? data.description : '',
    duration: typeof data.duration === 'string' ? data.duration : '',
    sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 10,
    sourceType: data.sourceType === 'url' ? 'url' : 'upload',
    url: typeof data.url === 'string' ? data.url : '',
    html: typeof data.html === 'string' ? data.html : '',
    sizeKb: typeof data.sizeKb === 'number' ? data.sizeKb : 0,
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
    updatedAt: toDate(data.updatedAt),
  };
}

export async function fetchStoreLessons(productId: string): Promise<StoreLesson[]> {
  if (!productId) return [];
  const path = `storeProducts/${productId}/lessons`;
  try {
    const snap = await getDocs(
      query(collection(db, 'storeProducts', productId, 'lessons'), limit(60)),
    );
    const list = snap.docs.map((d) => mapLesson(d.id, d.data()));
    list.sort(
      (a, b) =>
        a.sortOrder - b.sortOrder ||
        (a.updatedAt?.getTime() || 0) - (b.updatedAt?.getTime() || 0),
    );
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface UpsertStoreLessonInput {
  productId: string;
  lessonId?: string;
  title: string;
  description?: string;
  duration?: string;
  sortOrder?: number;
  sourceType: 'upload' | 'url';
  url?: string;
  html?: string;
  sizeKb?: number;
}

export async function syncStoreProductCurriculum(
  productId: string,
): Promise<{ count: number; curriculum: StoreCurriculumItem[] }> {
  const colRef = collection(db, 'storeProducts', productId, 'lessons');
  const snap = await getDocs(query(colRef, limit(60)));
  const lessons = snap.docs
    .map((d) => mapLesson(d.id, d.data()))
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder ||
        (a.updatedAt?.getTime() || 0) - (b.updatedAt?.getTime() || 0),
    );
  const curriculum: StoreCurriculumItem[] = lessons.slice(0, 60).map((l) => ({
    id: l.id,
    title: l.title.slice(0, 140),
    duration: l.duration.slice(0, 30),
  }));
  const count = Math.min(100, snap.size);
  await updateDoc(doc(db, 'storeProducts', productId), {
    lessonCount: count,
    curriculum,
    updatedAt: serverTimestamp(),
  });
  return { count, curriculum };
}

export async function upsertStoreLesson(
  input: UpsertStoreLessonInput,
): Promise<{ id: string; count: number; curriculum: StoreCurriculumItem[] }> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('অ্যাডমিন লগইন প্রয়োজন');
  const title = input.title.trim().slice(0, 140);
  if (!title) throw new Error('লেসনের নাম লিখুন');
  const isUrl = input.sourceType === 'url';
  const normUrl = isUrl ? normalizeHttpsUrlInput(input.url || '') : '';
  const html = isUrl ? '' : (input.html || '');

  if (isUrl) {
    if (!normUrl || normUrl.length < 10 || !isValidHttpsUrl(normUrl)) {
      throw new Error('লেসনের লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে');
    }
  } else {
    if (!html.trim()) {
      throw new Error('একটি .html ফাইল আপলোড করুন অথবা HTML কোড পেস্ট করুন');
    }
    if (html.length > 260000) {
      throw new Error('HTML ফাইলটি অনেক বড় (সর্বোচ্চ ২৫০ KB)।');
    }
  }

  const colRef = collection(db, 'storeProducts', input.productId, 'lessons');
  const docRef = input.lessonId ? doc(colRef, input.lessonId) : doc(colRef);
  const path = `storeProducts/${input.productId}/lessons/${docRef.id}`;
  const sizeKb = isUrl
    ? 0
    : Math.max(0, Math.min(500, Number(input.sizeKb) || Math.round((new TextEncoder().encode(html).length / 1024) * 10) / 10));

  try {
    await setDoc(docRef, {
      title,
      description: (input.description || '').trim().slice(0, 500),
      duration: (input.duration || '').trim().slice(0, 30),
      sortOrder: Math.max(0, Math.min(10000, Math.round(Number(input.sortOrder) || 10))),
      sourceType: input.sourceType,
      url: normUrl,
      html,
      sizeKb,
      updatedBy: admin.uid,
      updatedAt: serverTimestamp(),
    });
    const { count, curriculum } = await syncStoreProductCurriculum(input.productId);
    return { id: docRef.id, count, curriculum };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStoreLesson(
  productId: string,
  lessonId: string,
): Promise<{ count: number; curriculum: StoreCurriculumItem[] }> {
  const colRef = collection(db, 'storeProducts', productId, 'lessons');
  const path = `storeProducts/${productId}/lessons/${lessonId}`;
  try {
    await deleteDoc(doc(colRef, lessonId));
    return await syncStoreProductCurriculum(productId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function swapStoreLessonOrder(
  productId: string,
  a: StoreLesson,
  b: StoreLesson,
): Promise<StoreCurriculumItem[]> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('অ্যাডমিন লগইন প্রয়োজন');
  const path = `storeProducts/${productId}/lessons`;
  try {
    const batch = writeBatch(db);
    const colRef = collection(db, 'storeProducts', productId, 'lessons');
    batch.update(doc(colRef, a.id), {
      sortOrder: b.sortOrder === a.sortOrder ? b.sortOrder + 1 : b.sortOrder,
      updatedBy: admin.uid,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(colRef, b.id), {
      sortOrder: a.sortOrder,
      updatedBy: admin.uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    const { curriculum } = await syncStoreProductCurriculum(productId);
    return curriculum;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface UpsertStoreProductInput {
  id?: string;
  title: string;
  type: StoreProductType;
  topic: string;
  description: string;
  highlights: string[];
  priceBdt: number;
  originalPriceBdt: number;
  coverUrl: string;
  animationIds: string[];
  pageCount: number;
  fileSizeLabel: string;
  previewUrl: string;
  featured: boolean;
  status: StoreProductStatus;
  sortOrder: number;
  durationDays?: number;
  deliveryUrl?: string;
  deliveryNote?: string;
  storageType?: 'github' | 'link';
  githubPdfPath?: string;
  pdfFileName?: string;
  pdfSizeBytes?: number;
}

export async function upsertStoreProduct(input: UpsertStoreProductInput): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('অ্যাডমিন লগইন প্রয়োজন');

  const title = input.title.trim().slice(0, 140);
  if (!title) throw new Error('প্যাকেজের নাম লিখুন');
  const topic = input.topic.trim().slice(0, 80) || 'সাধারণ';
  const coverUrlRaw = input.coverUrl.trim();
  const coverUrl = coverUrlRaw.startsWith('data:')
    ? coverUrlRaw
    : normalizeHttpsUrlInput(coverUrlRaw);
  if (!isValidStoreCoverUrl(coverUrl)) {
    throw new Error('কভার ছবির লিংক https:// দিয়ে শুরু হতে হবে অথবা ছোট ছবি আপলোড করুন');
  }
  const previewUrl = normalizeHttpsUrlInput(input.previewUrl);
  if (!isValidHttpsUrl(previewUrl)) {
    throw new Error('প্রিভিউ লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে');
  }
  const deliveryUrl = normalizeHttpsUrlInput(input.deliveryUrl || '');
  if (!isValidHttpsUrl(deliveryUrl)) {
    throw new Error('ডাউনলোড লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে');
  }

  const priceBdt = Math.max(0, Math.min(100000, Math.round(Number(input.priceBdt) || 0)));
  const originalPriceBdt = Math.max(
    0,
    Math.min(100000, Math.round(Number(input.originalPriceBdt) || 0)),
  );
  const pageCount = Math.max(0, Math.min(5000, Math.round(Number(input.pageCount) || 0)));
  const sortOrder = Math.max(0, Math.min(10000, Math.round(Number(input.sortOrder) || 100)));
  const durationDays = Math.max(0, Math.min(3650, Math.round(Number(input.durationDays ?? 365))));
  const highlights = input.highlights
    .map((h) => h.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 8);
  const animationIds = Array.from(
    new Set(input.animationIds.map((id) => id.trim()).filter(Boolean)),
  ).slice(0, 60);

  const colRef = collection(db, 'storeProducts');
  const docRef = input.id ? doc(db, 'storeProducts', input.id) : doc(colRef);
  const path = `storeProducts/${docRef.id}`;

  try {
    const batch = writeBatch(db);
    if (input.id) {
      batch.update(docRef, {
        title,
        type: input.type,
        topic,
        description: input.description.trim().slice(0, 1200),
        highlights,
        priceBdt,
        originalPriceBdt,
        coverUrl,
        animationIds: input.type === 'animation_bundle' ? animationIds : [],
        pageCount: input.type === 'pdf' ? pageCount : 0,
        fileSizeLabel: input.type === 'pdf' ? input.fileSizeLabel.trim().slice(0, 40) : '',
        previewUrl,
        featured: Boolean(input.featured),
        status: input.status,
        sortOrder,
        durationDays,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(docRef, {
        title,
        type: input.type,
        topic,
        description: input.description.trim().slice(0, 1200),
        highlights,
        priceBdt,
        originalPriceBdt,
        coverUrl,
        animationIds: input.type === 'animation_bundle' ? animationIds : [],
        pageCount: input.type === 'pdf' ? pageCount : 0,
        fileSizeLabel: input.type === 'pdf' ? input.fileSizeLabel.trim().slice(0, 40) : '',
        previewUrl,
        featured: Boolean(input.featured),
        status: input.status,
        sortOrder,
        durationDays,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const hasPdfDeliveryPayload =
      input.type === 'pdf' &&
      (input.id ||
        deliveryUrl ||
        Boolean(input.githubPdfPath) ||
        Boolean(input.pdfFileName) ||
        (input.deliveryNote || '').trim());

    if (hasPdfDeliveryPayload) {
      const delivRef = doc(db, 'storeProducts', docRef.id, 'delivery', 'main');
      const isGithub = input.storageType === 'github' && Boolean(input.githubPdfPath || input.pdfFileName);
      batch.set(delivRef, {
        downloadUrl: isGithub ? '' : deliveryUrl,
        storageType: isGithub ? 'github' : 'link',
        githubPdfPath: isGithub ? (input.githubPdfPath || '').trim().slice(0, 260) : '',
        pdfFileName: isGithub ? (input.pdfFileName || '').trim().slice(0, 160) : '',
        pdfSizeBytes: isGithub
          ? Math.max(0, Math.min(10000000000, Math.round(Number(input.pdfSizeBytes) || 0)))
          : 0,
        accessNote: (input.deliveryNote || '').trim().slice(0, 1200),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    if (input.type === 'animation_bundle' || input.id) {
      await syncAllAnimationLocksAdmin().catch((err) => {
        console.warn('Could not sync animation locks:', err);
      });
    }
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncAllAnimationLocksAdmin(): Promise<{ lockedCount: number; unlockedCount: number }> {
  const user = auth.currentUser;
  if (!user) throw new Error('অ্যাডমিন লগইন প্রয়োজন');

  const [allProducts, existingLocksSnap] = await Promise.all([
    fetchStoreProducts(true),
    getDocs(query(collection(db, 'animationLocks'), limit(500))),
  ]);

  // Build map: animationId -> list of published paid bundle IDs containing it
  const desired = new Map<string, string[]>();
  for (const p of allProducts) {
    if (p.type !== 'animation_bundle' || p.status !== 'published' || p.priceBdt <= 0) continue;
    for (const animId of p.animationIds) {
      const cleanId = animId.trim();
      if (!cleanId) continue;
      const list = desired.get(cleanId) || [];
      if (!list.includes(p.id) && list.length < 10) {
        list.push(p.id);
        desired.set(cleanId, list);
      }
    }
  }

  const batch = writeBatch(db);
  let lockedCount = 0;
  let unlockedCount = 0;
  let opCount = 0;

  // Set/update desired lock docs
  for (const [animId, productIds] of desired.entries()) {
    if (opCount >= 450) break;
    batch.set(doc(db, 'animationLocks', animId), {
      productIds,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    lockedCount += 1;
    opCount += 1;
  }

  // Delete stale lock docs that no longer belong to any published paid bundle
  for (const snap of existingLocksSnap.docs) {
    if (opCount >= 450) break;
    if (!desired.has(snap.id)) {
      batch.delete(doc(db, 'animationLocks', snap.id));
      unlockedCount += 1;
      opCount += 1;
    }
  }

  if (opCount > 0) {
    await batch.commit();
  }
  return { lockedCount, unlockedCount };
}

export async function deleteStoreProduct(productId: string): Promise<void> {
  const path = `storeProducts/${productId}`;
  try {
    try {
      await deleteDoc(doc(db, 'storeProducts', productId, 'delivery', 'main'));
    } catch {
      // Delivery doc may not exist for animation bundles or drafts
    }
    try {
      const lessonSnap = await getDocs(
        query(collection(db, 'storeProducts', productId, 'lessons'), limit(100)),
      );
      if (!lessonSnap.empty) {
        const batch = writeBatch(db);
        lessonSnap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch {
      // Lessons subcollection may not exist
    }
    await deleteDoc(doc(db, 'storeProducts', productId));
    await syncAllAnimationLocksAdmin().catch((err) => {
      console.warn('Could not sync animation locks after delete:', err);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserPurchases(uid: string): Promise<UserPurchase[]> {
  if (!uid) return [];
  const path = `users/${uid}/purchases`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'purchases'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        productId: typeof data.productId === 'string' && data.productId ? data.productId : d.id,
        productTitle: typeof data.productTitle === 'string' ? data.productTitle : '',
        productType: parseProductType(data.productType),
        orderId: typeof data.orderId === 'string' ? data.orderId : '',
        amountBdt: typeof data.amountBdt === 'number' ? data.amountBdt : 0,
        durationDays: typeof data.durationDays === 'number' ? data.durationDays : 365,
        expiresAt: toDate(data.expiresAt),
        grantedBy: typeof data.grantedBy === 'string' ? data.grantedBy : '',
        grantedAt: toDate(data.grantedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function isPurchaseExpired(purchase: UserPurchase): boolean {
  if (!purchase.expiresAt) return false;
  return purchase.expiresAt.getTime() < Date.now();
}

export function getRemainingAccessDays(purchase?: UserPurchase | null): number | null {
  if (!purchase?.expiresAt) return null;
  const diffMs = purchase.expiresAt.getTime() - Date.now();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / 86400000);
}

export async function submitStoreOrder(params: {
  product: StoreProduct;
  paymentMethod: PaymentMethod;
  senderNumber: string;
  trxId: string;
  buyerName?: string;
  couponCode?: string;
  discountBdt?: number;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('অর্ডার করতে আগে লগইন করুন');
  if (params.product.priceBdt <= 0) {
    throw new Error('ফ্রি কনটেন্টের জন্য পেমেন্ট অর্ডার প্রয়োজন নেই');
  }
  const senderNumber = sanitizePhone(params.senderNumber);
  if (senderNumber.replace(/\D/g, '').length < 6) {
    throw new Error('সঠিক মোবাইল নম্বর লিখুন');
  }
  const trxId = sanitizeTrxId(params.trxId);
  if (trxId.length < 4) {
    throw new Error('সঠিক Transaction ID (TrxID) লিখুন');
  }

  const cleanCoupon = sanitizeCouponCode(params.couponCode || '');
  const discountBdt =
    cleanCoupon && typeof params.discountBdt === 'number' && params.discountBdt > 0
      ? Math.round(params.discountBdt)
      : 0;
  const finalAmountBdt = Math.max(1, params.product.priceBdt - discountBdt);

  const buyerName = (
    params.buyerName ||
    user.displayName ||
    user.email?.split('@')[0] ||
    'Student'
  )
    .trim()
    .slice(0, 120);

  const docRef = doc(collection(db, 'storeOrders'));
  const path = `storeOrders/${docRef.id}`;

  try {
    const payload: Record<string, unknown> = {
      uid: user.uid,
      buyerName,
      buyerEmail: (user.email || '').trim().slice(0, 160),
      productId: params.product.id,
      productTitle: params.product.title.slice(0, 140),
      productType: params.product.type,
      amountBdt: cleanCoupon ? finalAmountBdt : params.product.priceBdt,
      paymentMethod: params.paymentMethod,
      senderNumber,
      trxId,
      status: 'pending',
      adminNote: '',
      durationDays: params.product.durationDays ?? 365,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanCoupon && discountBdt > 0) {
      payload.couponCode = cleanCoupon;
      payload.discountBdt = discountBdt;
      const batch = writeBatch(db);
      batch.set(docRef, payload);
      batch.set(doc(db, 'storeCoupons', cleanCoupon, 'redemptions', user.uid), {
        uid: user.uid,
        couponCode: cleanCoupon,
        orderId: docRef.id,
        productId: params.product.id,
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'storeCoupons', cleanCoupon), {
        usedCount: increment(1),
      });
      await batch.commit();
    } else {
      await setDoc(docRef, payload);
    }
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function redeemFreeCouponOrder(params: {
  product: StoreProduct;
  couponCode: string;
  buyerName?: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('কুপন ব্যবহার করতে আগে লগইন করুন');
  const cleanCoupon = sanitizeCouponCode(params.couponCode);
  if (cleanCoupon.length < 3) {
    throw new Error('সঠিক কুপন কোড লিখুন');
  }
  const buyerName = (
    params.buyerName ||
    user.displayName ||
    user.email?.split('@')[0] ||
    'Student'
  )
    .trim()
    .slice(0, 120);

  const orderRef = doc(collection(db, 'storeOrders'));
  const purchaseRef = doc(db, 'users', user.uid, 'purchases', params.product.id);
  const redemptionRef = doc(db, 'storeCoupons', cleanCoupon, 'redemptions', user.uid);
  const couponRef = doc(db, 'storeCoupons', cleanCoupon);
  const path = `storeOrders/${orderRef.id}`;

  const durationDays = params.product.durationDays ?? 365;
  const expiresAt = durationDays > 0 ? Timestamp.fromDate(new Date(Date.now() + durationDays * 86400000)) : null;

  try {
    const batch = writeBatch(db);
    batch.set(orderRef, {
      uid: user.uid,
      buyerName,
      buyerEmail: (user.email || '').trim().slice(0, 160),
      productId: params.product.id,
      productTitle: params.product.title.slice(0, 140),
      productType: params.product.type,
      amountBdt: 0,
      paymentMethod: 'coupon',
      senderNumber: '000000',
      trxId: cleanCoupon,
      status: 'approved',
      adminNote: '',
      couponCode: cleanCoupon,
      discountBdt: Math.max(0, Math.round(params.product.priceBdt || 0)),
      durationDays,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      reviewedAt: serverTimestamp(),
    });
    const purchasePayload = {
      productId: params.product.id,
      productTitle: params.product.title.slice(0, 140),
      productType: params.product.type,
      orderId: orderRef.id,
      amountBdt: 0,
      couponCode: cleanCoupon,
      durationDays,
      expiresAt,
      grantedBy: user.uid,
      grantedAt: serverTimestamp(),
    };
    batch.set(purchaseRef, purchasePayload);
    if (params.product.type === 'combo_pass') {
      batch.set(
        doc(db, 'users', user.uid, 'purchases', COMBO_ALL_ACCESS_DOC_ID),
        purchasePayload,
      );
    }
    batch.set(redemptionRef, {
      uid: user.uid,
      couponCode: cleanCoupon,
      orderId: orderRef.id,
      productId: params.product.id,
      createdAt: serverTimestamp(),
    });
    batch.update(couponRef, {
      usedCount: increment(1),
    });
    await batch.commit();
    return orderRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyStoreOrders(uid: string): Promise<StoreOrder[]> {
  if (!uid) return [];
  const path = 'storeOrders';
  try {
    const q = query(
      collection(db, 'storeOrders'),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapOrder(d.id, d.data()));
  } catch {
    // Fallback without orderBy if composite index is not created yet
    try {
      const q2 = query(
        collection(db, 'storeOrders'),
        where('uid', '==', uid),
        limit(50),
      );
      const snap = await getDocs(q2);
      const items = snap.docs.map((d) => mapOrder(d.id, d.data()));
      items.sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
      return items;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }
}

export async function fetchAllStoreOrdersAdmin(): Promise<StoreOrder[]> {
  const path = 'storeOrders';
  try {
    const q = query(collection(db, 'storeOrders'), limit(150));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => mapOrder(d.id, d.data()));
    items.sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      return (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0);
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function approveStoreOrder(
  order: StoreOrder,
  adminNote = '',
  fallbackDurationDays?: number,
): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('অ্যাডমিন লগইন প্রয়োজন');
  const path = `storeOrders/${order.id}`;
  const rawDuration =
    typeof order.durationDays === 'number'
      ? order.durationDays
      : typeof fallbackDurationDays === 'number'
        ? fallbackDurationDays
        : 365;
  const durationDays = Math.max(0, Math.min(3650, Math.round(rawDuration)));
  const expiresAt = durationDays > 0 ? Timestamp.fromDate(new Date(Date.now() + durationDays * 86400000)) : null;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'storeOrders', order.id), {
      status: 'approved',
      adminNote: adminNote.trim().slice(0, 400),
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const purchasePayload = {
      productId: order.productId,
      productTitle: order.productTitle.slice(0, 140),
      productType: order.productType,
      orderId: order.id,
      amountBdt: order.amountBdt,
      durationDays,
      expiresAt,
      grantedBy: admin.uid,
      grantedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'users', order.uid, 'purchases', order.productId), purchasePayload);
    if (order.productType === 'combo_pass') {
      batch.set(
        doc(db, 'users', order.uid, 'purchases', COMBO_ALL_ACCESS_DOC_ID),
        purchasePayload,
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rejectStoreOrder(order: StoreOrder, adminNote: string): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('অ্যাডমিন লগইন প্রয়োজন');
  const path = `storeOrders/${order.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'storeOrders', order.id), {
      status: 'rejected',
      adminNote: adminNote.trim().slice(0, 400),
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStoreOrder(orderId: string): Promise<void> {
  const path = `storeOrders/${orderId}`;
  try {
    await deleteDoc(doc(db, 'storeOrders', orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function grantFreeOrManualPurchase(params: {
  targetUid: string;
  product: StoreProduct;
  orderId?: string;
}): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('অ্যাডমিন লগইন প্রয়োজন');
  const uid = params.targetUid.trim();
  const path = `users/${uid}/purchases/${params.product.id}`;
  const durationDays = Math.max(0, Math.min(3650, Math.round(params.product.durationDays ?? 365)));
  const expiresAt = durationDays > 0 ? Timestamp.fromDate(new Date(Date.now() + durationDays * 86400000)) : null;
  try {
    const batch = writeBatch(db);
    const purchasePayload = {
      productId: params.product.id,
      productTitle: params.product.title.slice(0, 140),
      productType: params.product.type,
      orderId: (params.orderId || 'manual_grant').slice(0, 128),
      amountBdt: params.product.priceBdt,
      durationDays,
      expiresAt,
      grantedBy: admin.uid,
      grantedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'users', uid, 'purchases', params.product.id), purchasePayload);
    if (params.product.type === 'combo_pass') {
      batch.set(
        doc(db, 'users', uid, 'purchases', COMBO_ALL_ACCESS_DOC_ID),
        purchasePayload,
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeUserPurchase(
  targetUid: string,
  productId: string,
  productType?: StoreProductType,
): Promise<void> {
  const path = `users/${targetUid}/purchases/${productId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', targetUid, 'purchases', productId));
    if (productType === 'combo_pass' || productId === COMBO_ALL_ACCESS_DOC_ID) {
      batch.delete(doc(db, 'users', targetUid, 'purchases', COMBO_ALL_ACCESS_DOC_ID));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function toggleOrderAccessRevoked(
  order: StoreOrder,
  revoke: boolean,
  fallbackDurationDays?: number,
): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('অ্যাডমিন লগইন প্রয়োজন');
  const path = `storeOrders/${order.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'storeOrders', order.id), {
      accessRevoked: revoke,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const purchaseRef = doc(db, 'users', order.uid, 'purchases', order.productId);
    const comboRef = doc(db, 'users', order.uid, 'purchases', COMBO_ALL_ACCESS_DOC_ID);
    if (revoke) {
      batch.delete(purchaseRef);
      if (order.productType === 'combo_pass') {
        batch.delete(comboRef);
      }
    } else {
      const rawDuration =
        typeof order.durationDays === 'number'
          ? order.durationDays
          : typeof fallbackDurationDays === 'number'
            ? fallbackDurationDays
            : 365;
      const durationDays = Math.max(0, Math.min(3650, Math.round(rawDuration)));
      const expiresAt =
        durationDays > 0
          ? Timestamp.fromDate(new Date(Date.now() + durationDays * 86400000))
          : null;
      const restorePayload: Record<string, unknown> = {
        productId: order.productId,
        productTitle: order.productTitle.slice(0, 140),
        productType: order.productType,
        orderId: order.id,
        amountBdt: order.amountBdt,
        durationDays,
        expiresAt,
        grantedBy: admin.uid,
        grantedAt: serverTimestamp(),
      };
      if (order.couponCode) {
        restorePayload.couponCode = order.couponCode;
      }
      batch.set(purchaseRef, restorePayload);
      if (order.productType === 'combo_pass') {
        batch.set(comboRef, restorePayload);
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function quickUpdateStoreProductFields(
  product: StoreProduct,
  patch: Partial<Pick<StoreProduct, 'status' | 'priceBdt'>>,
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('অ্যাডমিন লগইন প্রয়োজন');
  const path = `storeProducts/${product.id}`;
  try {
    const updates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.status) updates.status = patch.status;
    if (typeof patch.priceBdt === 'number') {
      updates.priceBdt = Math.max(0, Math.min(100000, Math.round(patch.priceBdt)));
    }
    await updateDoc(doc(db, 'storeProducts', product.id), updates);
    if (product.type === 'animation_bundle') {
      await syncAllAnimationLocksAdmin().catch((err) => {
        console.warn('Could not sync animation locks:', err);
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribePendingStoreOrderCount(
  onCount: (count: number) => void,
  onError?: () => void,
): () => void {
  const q = query(
    collection(db, 'storeOrders'),
    where('status', '==', 'pending'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      onCount(snap.size);
    },
    () => {
      onError?.();
    },
  );
}

export function subscribeMyStoreOrders(
  uid: string,
  onOrders: (orders: StoreOrder[]) => void,
  onError?: () => void,
): () => void {
  if (!uid) return () => {};
  const q = query(
    collection(db, 'storeOrders'),
    where('uid', '==', uid),
    limit(30),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapOrder(d.id, d.data()));
      list.sort(
        (a, b) =>
          (b.updatedAt?.getTime() || b.createdAt?.getTime() || 0) -
          (a.updatedAt?.getTime() || a.createdAt?.getTime() || 0),
      );
      onOrders(list);
    },
    () => {
      onError?.();
    },
  );
}

// ---------- Store Coupons ----------

function mapCoupon(id: string, data: DocumentData): StoreCoupon {
  return {
    code: typeof data.code === 'string' ? data.code : id,
    discountBdt: typeof data.discountBdt === 'number' ? data.discountBdt : 0,
    freeUnlock: Boolean(data.freeUnlock),
    productId: typeof data.productId === 'string' && data.productId ? data.productId : '',
    maxUses: typeof data.maxUses === 'number' && data.maxUses > 0 ? data.maxUses : 0,
    usedCount: typeof data.usedCount === 'number' && data.usedCount >= 0 ? data.usedCount : 0,
    oneTime: Boolean(data.oneTime),
    batchLabel: typeof data.batchLabel === 'string' ? data.batchLabel : '',
    active: Boolean(data.active),
    note: typeof data.note === 'string' ? data.note : '',
    expiresAt: toDate(data.expiresAt),
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
    updatedAt: toDate(data.updatedAt),
  };
}

export async function fetchStoreCouponsAdmin(): Promise<StoreCoupon[]> {
  const path = 'storeCoupons';
  try {
    const snap = await getDocs(query(collection(db, 'storeCoupons'), limit(120)));
    const items = snap.docs.map((d) => mapCoupon(d.id, d.data()));
    items.sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      const aTime = a.updatedAt?.getTime() || 0;
      const bTime = b.updatedAt?.getTime() || 0;
      if (aTime !== bTime) return bTime - aTime;
      return a.code.localeCompare(b.code);
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertStoreCoupon(input: {
  code: string;
  discountBdt: number;
  freeUnlock?: boolean;
  productId?: string;
  maxUses?: number;
  oneTime?: boolean;
  batchLabel?: string;
  active: boolean;
  note?: string;
  expiresDate?: string; // YYYY-MM-DD (end of day in local/BST)
}): Promise<string> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('অ্যাডমিন লগইন প্রয়োজন');
  const code = sanitizeCouponCode(input.code);
  if (code.length < 3) {
    throw new Error('কুপন কোড কমপক্ষে ৩ অক্ষরের হতে হবে (যেমন: BCS50)');
  }
  const freeUnlock = Boolean(input.freeUnlock);
  const productId = (input.productId || '').trim();
  const maxUses = Math.max(0, Math.min(10000, Math.round(Number(input.maxUses) || 0)));
  const discountBdt = freeUnlock
    ? 0
    : Math.max(1, Math.min(100000, Math.round(Number(input.discountBdt) || 0)));
  if (!freeUnlock && discountBdt < 1) {
    throw new Error('ছাড়ের পরিমাণ কমপক্ষে ৳১ দিন');
  }
  let expiresAt: Timestamp | null = null;
  if (input.expiresDate && /^\d{4}-\d{2}-\d{2}$/.test(input.expiresDate.trim())) {
    const d = new Date(`${input.expiresDate.trim()}T23:59:59+06:00`);
    if (!Number.isNaN(d.getTime())) {
      expiresAt = Timestamp.fromDate(d);
    }
  }
  const path = `storeCoupons/${code}`;
  try {
    await setDoc(doc(db, 'storeCoupons', code), {
      code,
      discountBdt,
      freeUnlock,
      productId,
      maxUses,
      usedCount: 0,
      oneTime: Boolean(input.oneTime || maxUses === 1),
      batchLabel: (input.batchLabel || '').trim().slice(0, 40),
      active: Boolean(input.active),
      note: (input.note || '').trim().slice(0, 160),
      expiresAt,
      updatedBy: admin.uid,
      updatedAt: serverTimestamp(),
    });
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const GIFT_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateGiftSuffix(len = 5): string {
  const bytes = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < len; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += GIFT_ALPHABET[bytes[i] % GIFT_ALPHABET.length];
  }
  return out;
}

export async function createBulkGiftCoupons(input: {
  prefix: string;
  count: number;
  productId?: string;
  expiresDate?: string;
}): Promise<string[]> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('অ্যাডমিন লগইন প্রয়োজন');
  const cleanPrefix = sanitizeCouponCode(input.prefix || 'GIFT').slice(0, 12) || 'GIFT';
  const count = Math.max(1, Math.min(25, Math.round(Number(input.count) || 5)));
  const productId = (input.productId || '').trim();

  let expiresAt: Timestamp | null = null;
  if (input.expiresDate && /^\d{4}-\d{2}-\d{2}$/.test(input.expiresDate.trim())) {
    const d = new Date(`${input.expiresDate.trim()}T23:59:59+06:00`);
    if (!Number.isNaN(d.getTime())) {
      expiresAt = Timestamp.fromDate(d);
    }
  }

  const codes = new Set<string>();
  let guard = 0;
  while (codes.size < count && guard < count * 10) {
    codes.add(`${cleanPrefix}-${generateGiftSuffix(5)}`);
    guard += 1;
  }
  const codeList = Array.from(codes);
  const path = 'storeCoupons';

  try {
    const batch = writeBatch(db);
    for (const code of codeList) {
      batch.set(doc(db, 'storeCoupons', code), {
        code,
        discountBdt: 0,
        freeUnlock: true,
        productId,
        maxUses: 1,
        usedCount: 0,
        oneTime: true,
        batchLabel: cleanPrefix,
        active: true,
        note: 'বাল্ক গিফট কোড (১ বার ব্যবহার্য)',
        expiresAt,
        updatedBy: admin.uid,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return codeList;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleStoreCouponActive(code: string, active: boolean): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('অ্যাডমিন লগইন প্রয়োজন');
  const clean = sanitizeCouponCode(code);
  const path = `storeCoupons/${clean}`;
  try {
    await updateDoc(doc(db, 'storeCoupons', clean), {
      active: Boolean(active),
      updatedBy: admin.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStoreCoupon(code: string): Promise<void> {
  const clean = sanitizeCouponCode(code);
  const path = `storeCoupons/${clean}`;
  try {
    await deleteDoc(doc(db, 'storeCoupons', clean));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function validateStoreCoupon(
  rawCode: string,
  productPriceBdt: number,
  productId?: string,
): Promise<
  | {
      valid: true;
      coupon: StoreCoupon;
      discountBdt: number;
      finalAmountBdt: number;
      isFreeUnlock: boolean;
    }
  | { valid: false; message: string }
> {
  const code = sanitizeCouponCode(rawCode);
  if (code.length < 3) {
    return { valid: false, message: 'সঠিক কুপন কোড লিখুন (যেমন: BCS50)' };
  }
  const user = auth.currentUser;
  try {
    const snap = await getDoc(doc(db, 'storeCoupons', code));
    if (!snap.exists()) {
      return { valid: false, message: `"${code}" কুপন কোডটি পাওয়া যায়নি।` };
    }
    const coupon = mapCoupon(snap.id, snap.data());
    if (!coupon.active) {
      return { valid: false, message: 'এই কুপন কোডটি বর্তমানে বন্ধ আছে।' };
    }
    if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
      return { valid: false, message: 'এই কুপন কোডটির মেয়াদ শেষ হয়ে গেছে।' };
    }
    if (coupon.productId && productId && coupon.productId !== productId) {
      return { valid: false, message: 'এই কুপনটি এই কোর্স/প্যাকের জন্য প্রযোজ্য নয়।' };
    }
    if (coupon.maxUses && coupon.maxUses > 0 && (coupon.usedCount || 0) >= coupon.maxUses) {
      return {
        valid: false,
        message: coupon.oneTime
          ? 'এই গিফট কোডটি ইতিমধ্যেই ব্যবহৃত হয়ে গেছে।'
          : 'এই কুপনের ব্যবহার সীমা শেষ হয়ে গেছে।',
      };
    }
    if (user) {
      const redSnap = await getDoc(doc(db, 'storeCoupons', code, 'redemptions', user.uid));
      if (redSnap.exists()) {
        return { valid: false, message: 'আপনি এই কুপন কোডটি আগেই ব্যবহার করেছেন।' };
      }
    }
    if (coupon.freeUnlock) {
      return {
        valid: true,
        coupon,
        discountBdt: productPriceBdt,
        finalAmountBdt: 0,
        isFreeUnlock: true,
      };
    }
    if (coupon.discountBdt >= productPriceBdt) {
      return {
        valid: false,
        message: 'এই কুপনের ছাড় পণ্যের দামের সমান বা বেশি — অন্য পণ্যে চেষ্টা করুন।',
      };
    }
    return {
      valid: true,
      coupon,
      discountBdt: coupon.discountBdt,
      finalAmountBdt: productPriceBdt - coupon.discountBdt,
      isFreeUnlock: false,
    };
  } catch {
    return { valid: false, message: 'কুপন যাচাই করা যায়নি। লগইন করে আবার চেষ্টা করুন।' };
  }
}

// ---------- Last Lesson Resume Tracking (Local Device) ----------

export interface LastCourseLesson {
  uid?: string;
  productId: string;
  productTitle: string;
  lessonId: string;
  lessonTitle: string;
  lessonIndex: number;
  totalLessons: number;
  duration?: string;
  updatedAt: number;
}

const LAST_LESSON_KEY = 'prg_last_course_lesson_v1';
export const LAST_LESSON_EVENT = 'prg-last-lesson-changed';

export function readLastCourseLesson(currentUid?: string): LastCourseLesson | null {
  try {
    const raw = localStorage.getItem(LAST_LESSON_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastCourseLesson>;
    if (!parsed || !parsed.productId || !parsed.lessonTitle) return null;
    if (parsed.uid && currentUid && parsed.uid !== currentUid) return null;
    return {
      uid: parsed.uid,
      productId: String(parsed.productId),
      productTitle: String(parsed.productTitle || ''),
      lessonId: String(parsed.lessonId || ''),
      lessonTitle: String(parsed.lessonTitle || ''),
      lessonIndex: Math.max(0, Number(parsed.lessonIndex) || 0),
      totalLessons: Math.max(1, Number(parsed.totalLessons) || 1),
      duration: parsed.duration ? String(parsed.duration) : '',
      updatedAt: Number(parsed.updatedAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveLastCourseLesson(entry: Omit<LastCourseLesson, 'updatedAt'>): void {
  try {
    const payload: LastCourseLesson = {
      ...entry,
      updatedAt: Date.now(),
    };
    localStorage.setItem(LAST_LESSON_KEY, JSON.stringify(payload));
    window.dispatchEvent(new Event(LAST_LESSON_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function clearLastCourseLesson(): void {
  try {
    localStorage.removeItem(LAST_LESSON_KEY);
    window.dispatchEvent(new Event(LAST_LESSON_EVENT));
  } catch {
    // ignore
  }
}

// ---------- GitHub PDF Storage Client Helpers ----------

export interface GithubPdfStatus {
  configured: boolean;
  owner: string;
  repo: string;
  branch: string;
  folder: string;
  storageMode?: string;
  maxSizeMb: number;
}

export function formatFileSizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function sanitizePdfFilenameClient(rawName: string, fallback = 'note'): string {
  const base = rawName
    .toLowerCase()
    .replace(/\.pdf$/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const stamp = Date.now().toString(36).slice(-4);
  const safeBase = base || fallback.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'note';
  return `${safeBase}-${stamp}.pdf`;
}

export function estimatePdfPageCount(bytes: Uint8Array): number {
  try {
    const decoder = new TextDecoder('latin1');
    const text = decoder.decode(bytes);
    const matches = text.match(/\/Type\s*\/Page(?![sA-Za-z])/g);
    return matches ? Math.min(5000, matches.length) : 0;
  } catch {
    return 0;
  }
}

async function getBearerHeaders(withJson = false): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('আগে লগইন করুন।');
  const token = await user.getIdToken();
  return withJson
    ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
    : { Authorization: `Bearer ${token}` };
}

export async function checkGithubPdfStatus(): Promise<GithubPdfStatus | null> {
  if (!auth.currentUser) return null;
  try {
    const headers = await getBearerHeaders(false);
    const res = await fetch(resolveAiApiUrl('/api/github/pdfs/status'), { headers });
    if (!res.ok) return null;
    const d = (await res.json()) as Partial<GithubPdfStatus>;
    return {
      configured: Boolean(d.configured),
      owner: typeof d.owner === 'string' ? d.owner : 'proggachorcha',
      repo: typeof d.repo === 'string' ? d.repo : 'bcs-animations',
      branch: typeof d.branch === 'string' ? d.branch : 'main',
      folder: typeof d.folder === 'string' ? d.folder : 'store-pdfs',
      storageMode: typeof d.storageMode === 'string' ? d.storageMode : 'release',
      maxSizeMb: typeof d.maxSizeMb === 'number' ? d.maxSizeMb : 2048,
    };
  } catch {
    return null;
  }
}

export async function uploadPdfToGithub(input: {
  file: File;
  filename?: string;
  title?: string;
  onProgress?: (percent: number) => void;
}): Promise<{ filename: string; path: string; sizeBytes: number; pageCount: number; updated: boolean }> {
  const githubReleaseMaxBytes = 2 * 1024 * 1024 * 1024; // 2 GB (GitHub Release Asset platform max)
  if (input.file.size > githubReleaseMaxBytes) {
    throw new Error(
      `PDF ফাইলটি (${formatFileSizeLabel(input.file.size)}) GitHub-এর সর্বোচ্চ একক ফাইল সীমা ২ GB-এর চেয়ে বড়।`,
    );
  }
  // Only inspect first 5 bytes so giant PDFs never spike browser memory
  const headBuf = new Uint8Array(await input.file.slice(0, 5).arrayBuffer());
  const header = String.fromCharCode(...headBuf);
  if (header !== '%PDF-') {
    throw new Error('এটি সঠিক PDF ফাইল নয়। অনুগ্রহ করে আসল .pdf ফাইল দিন।');
  }

  // Only auto-estimate page count for files <= 80 MB to keep browser UI snappy
  let pageCount = 0;
  if (input.file.size <= 80 * 1024 * 1024) {
    try {
      const ab = await input.file.arrayBuffer();
      pageCount = estimatePdfPageCount(new Uint8Array(ab));
    } catch {
      pageCount = 0;
    }
  }

  const user = auth.currentUser;
  if (!user) throw new Error('আগে লগইন করুন।');
  const token = await user.getIdToken();
  const filename = sanitizePdfFilenameClient(input.filename || input.file.name);
  const title = (input.title || input.file.name.replace(/\.pdf$/i, '')).slice(0, 80);
  const url = `${resolveAiApiUrl('/api/github/pdfs/upload')}?filename=${encodeURIComponent(filename)}&title=${encodeURIComponent(title)}`;

  const data = await new Promise<{
    error?: string;
    filename?: string;
    path?: string;
    sizeBytes?: number;
    updated?: boolean;
  }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', 'application/pdf');
    xhr.setRequestHeader('X-Pdf-Filename', filename);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && input.onProgress) {
        input.onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as {
          error?: string;
          filename?: string;
          path?: string;
          sizeBytes?: number;
          updated?: boolean;
        };
        if (xhr.status >= 200 && xhr.status < 300) {
          input.onProgress?.(100);
          resolve(parsed);
        } else {
          reject(new Error(parsed.error || `আপলোড ব্যর্থ হয়েছে (কোড ${xhr.status})।`));
        }
      } catch {
        reject(new Error(xhr.status === 413 ? 'ফাইলটি সার্ভারের আপলোড সীমার বাইরে চলে গেছে।' : 'GitHub-এ PDF আপলোড করা যায়নি।'));
      }
    };
    xhr.onerror = () => reject(new Error('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে। ইন্টারনেট চেক করে আবার চেষ্টা করুন।'));
    xhr.send(input.file);
  });

  if (!data.filename || !data.path) {
    throw new Error(data.error || 'GitHub-এ PDF আপলোড করা যায়নি।');
  }
  return {
    filename: data.filename,
    path: data.path,
    sizeBytes: data.sizeBytes || input.file.size,
    pageCount,
    updated: Boolean(data.updated),
  };
}

export async function deletePdfFromGithub(pathOrFilename: string): Promise<void> {
  const headers = await getBearerHeaders(true);
  const res = await fetch(resolveAiApiUrl('/api/github/pdfs/delete'), {
    method: 'POST',
    headers,
    body: JSON.stringify({ path: pathOrFilename }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; ok?: boolean };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'GitHub থেকে PDF ফাইলটি মোছা যায়নি।');
  }
}

export function isPrivateGithubUrl(rawUrl: string): boolean {
  const clean = (rawUrl || '').trim();
  if (!clean) return false;
  try {
    const u = new URL(clean);
    const host = u.hostname.toLowerCase();
    return (
      host === 'github.com' ||
      host === 'www.github.com' ||
      host === 'raw.githubusercontent.com' ||
      host === 'api.github.com' ||
      host === 'objects.githubusercontent.com' ||
      host === 'codeload.github.com'
    );
  } catch {
    return false;
  }
}

export interface BuyerPdfStreamTicket {
  ticket: string;
  streamUrl: string;
  downloadUrl: string;
  filename: string;
  expiresInSec: number;
}

export async function requestBuyerPdfStreamTicket(
  productId: string,
  mode: 'download' | 'preview' = 'preview',
): Promise<BuyerPdfStreamTicket> {
  const headers = await getBearerHeaders(true);
  const res = await fetch(resolveAiApiUrl('/api/github/pdfs/ticket'), {
    method: 'POST',
    headers,
    body: JSON.stringify({ productId, mode }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ticket?: string;
    streamPath?: string;
    filename?: string;
    expiresInSec?: number;
    error?: string;
  };
  if (!res.ok || !data.ticket || !data.streamPath) {
    throw new Error(data.error || 'সুরক্ষিত PDF লিংক তৈরি করা যায়নি।');
  }
  const baseStreamUrl = resolveAiApiUrl(data.streamPath);
  return {
    ticket: data.ticket,
    streamUrl: baseStreamUrl,
    downloadUrl: `${baseStreamUrl}?dl=1`,
    filename: data.filename || 'note.pdf',
    expiresInSec: data.expiresInSec || 300,
  };
}

async function normalizePdfBlob(res: Response): Promise<Blob> {
  const rawBlob = await res.blob();
  if (rawBlob.size === 0) {
    throw new Error('PDF ফাইলটি খালি পাওয়া গেছে।');
  }
  if (rawBlob.type.toLowerCase().includes('pdf')) {
    return rawBlob;
  }
  return new Blob([rawBlob], { type: 'application/pdf' });
}

export async function fetchBuyerPdfBlob(
  productId: string,
  mode: 'download' | 'preview' = 'download',
): Promise<Blob> {
  const headers = await getBearerHeaders(false);
  const url = `${resolveAiApiUrl('/api/github/pdfs/download')}?productId=${encodeURIComponent(productId)}&mode=${mode}`;
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const errData = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errData.error || 'সুরক্ষিত সার্ভার থেকে PDF ফাইলটি আনা যায়নি।');
  }
  return normalizePdfBlob(res);
}

export async function fetchAdminPdfBlob(
  pathOrFilename: string,
  mode: 'download' | 'preview' = 'download',
): Promise<Blob> {
  const headers = await getBearerHeaders(false);
  const url = `${resolveAiApiUrl('/api/github/pdfs/admin-download')}?path=${encodeURIComponent(pathOrFilename)}&mode=${mode}`;
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const errData = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errData.error || 'PDF ফাইলটি ডাউনলোড করা যায়নি।');
  }
  return normalizePdfBlob(res);
}

export function triggerPdfBlobDownload(blob: Blob, filename: string): void {
  const safeName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  const pdfBlob = blob.type.toLowerCase().includes('pdf')
    ? blob
    : new Blob([blob], { type: 'application/pdf' });
  const url = URL.createObjectURL(pdfBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.rel = 'noopener noreferrer';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Keep object URL alive longer so mobile browsers finish saving large PDFs
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// ---------- AI E-Book Generator for Store PDFs ----------

export interface StoreEbookKeyFact {
  label: string;
  detail: string;
}

export interface StoreEbookChapter {
  heading: string;
  summaryPoints: string[];
  keyFacts: StoreEbookKeyFact[];
  shortcutTip: string;
}

export interface StoreEbookMcq {
  q: string;
  opts: [string, string, string, string];
  ans: number;
  exp: string;
}

export interface StoreEbookPayload {
  bookTitle: string;
  subtitle: string;
  topic: string;
  description: string;
  highlights: string[];
  chapters: StoreEbookChapter[];
  mcqs: StoreEbookMcq[];
}

export async function generateAiStoreEbook(input: {
  title?: string;
  topic: string;
  instructions?: string;
  chapterCount?: number;
  mcqCount?: number;
  includeShortcuts?: boolean;
  useWebSearch?: boolean;
}): Promise<StoreEbookPayload> {
  const headers = await getBearerHeaders(true);
  const res = await fetch(resolveAiApiUrl('/api/ai/store-pdf-ebook'), {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    ebook?: StoreEbookPayload;
  };
  if (!res.ok || !data.ebook) {
    if (res.status === 404) {
      throw new Error(
        'এই সার্ভারে /api/ai/store-pdf-ebook রুটটি এখনো চালু নেই। অ্যাপের মূল (Run/AI Studio) লিংক থেকে AI PDF তৈরি করুন অথবা Cloudflare Worker-এ রুটটি যুক্ত করুন।',
      );
    }
    throw new Error(data.error || 'AI দিয়ে PDF নোট তৈরি করা যায়নি।');
  }
  return data.ebook;
}

export async function generateAiStoreDescription(input: {
  title: string;
  topic: string;
  type?: string;
}): Promise<{ description: string; highlights: string[]; seoTags: string }> {
  const headers = await getBearerHeaders(true);
  const res = await fetch(resolveAiApiUrl('/api/ai/store-description'), {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    description?: string;
    highlights?: string[];
    seoTags?: string;
  };
  if (!res.ok || !data.description) {
    throw new Error(data.error || 'AI দিয়ে বিবরণ তৈরি করা যায়নি।');
  }
  return {
    description: data.description,
    highlights: Array.isArray(data.highlights) ? data.highlights : [],
    seoTags: data.seoTags || '',
  };
}

export interface StoreAutoFillResult {
  title: string;
  subtitle: string;
  topic: string;
  description: string;
  highlights: string[];
  priceBdt: number;
  originalPriceBdt: number;
  durationDays: number;
  seoTags: string;
}

export async function generateAiStoreAutoFill(input: {
  mode: 'big_bank' | 'recent_special';
  mcqCount: number;
  subjects: string[];
  sampleQuestions: string[];
  customHint?: string;
}): Promise<StoreAutoFillResult> {
  const headers = await getBearerHeaders(true);
  const res = await fetch(resolveAiApiUrl('/api/ai/store-autofill'), {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    autoFill?: StoreAutoFillResult;
  };
  if (!res.ok || !data.autoFill) {
    if (res.status === 404) {
      throw new Error('AUTOFILL_ROUTE_MISSING');
    }
    throw new Error(data.error || 'AI অটো-ফিল করা যায়নি।');
  }
  return data.autoFill;
}

// ---------- Verified Buyer Store Reviews ----------

function sanitizeReviewAuthorName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!cleaned || /@.*\./.test(cleaned)) {
    return 'প্রজ্ঞাচর্চা শিক্ষার্থী';
  }
  return cleaned;
}

function mapStoreReview(id: string, productId: string, data: DocumentData): StoreReview {
  return {
    uid: typeof data.uid === 'string' ? data.uid : id,
    productId: typeof data.productId === 'string' ? data.productId : productId,
    authorName: typeof data.authorName === 'string' ? data.authorName : 'শিক্ষার্থী',
    rating:
      typeof data.rating === 'number' && Number.isFinite(data.rating)
        ? Math.max(1, Math.min(5, Math.round(data.rating)))
        : 5,
    comment: typeof data.comment === 'string' ? data.comment : '',
    verifiedPurchase: Boolean(data.verifiedPurchase),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function fetchProductReviews(productId: string): Promise<StoreReview[]> {
  if (!productId) return [];
  const path = `storeProducts/${productId}/reviews`;
  try {
    const snap = await getDocs(
      query(collection(db, 'storeProducts', productId, 'reviews'), limit(50)),
    );
    const items = snap.docs.map((d) => mapStoreReview(d.id, productId, d.data()));
    items.sort((a, b) => (b.updatedAt?.getTime() || 0) - (a.updatedAt?.getTime() || 0));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStoreReviewSummaryMap(
  productIds: string[],
): Promise<Record<string, StoreReviewStats>> {
  const uniqueIds = Array.from(new Set(productIds.filter(Boolean))).slice(0, 30);
  if (!uniqueIds.length) return {};
  const entries = await Promise.all(
    uniqueIds.map(async (pid) => {
      try {
        const snap = await getDocs(
          query(collection(db, 'storeProducts', pid, 'reviews'), limit(40)),
        );
        if (snap.empty) return [pid, null] as const;
        let sum = 0;
        let count = 0;
        snap.forEach((docSnap) => {
          const r = docSnap.data().rating;
          if (typeof r === 'number' && r >= 1 && r <= 5) {
            sum += r;
            count += 1;
          }
        });
        if (!count) return [pid, null] as const;
        return [pid, { avg: Math.round((sum / count) * 10) / 10, count }] as const;
      } catch {
        return [pid, null] as const;
      }
    }),
  );
  const out: Record<string, StoreReviewStats> = {};
  for (const [pid, stats] of entries) {
    if (stats) out[pid] = stats;
  }
  return out;
}

export async function upsertProductReview(input: {
  productId: string;
  authorName: string;
  rating: number;
  comment: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('রিভিউ দিতে আগে লগইন করুন।');
  const productId = input.productId.trim();
  if (!productId) throw new Error('পণ্য নির্বাচন করুন।');

  const safeRating = Math.max(1, Math.min(5, Math.round(Number(input.rating) || 5)));
  const safeComment = input.comment.trim().slice(0, 400);
  const safeAuthor = sanitizeReviewAuthorName(
    input.authorName || user.displayName || 'প্রজ্ঞাচর্চা শিক্ষার্থী',
  );
  const docRef = doc(db, 'storeProducts', productId, 'reviews', user.uid);
  const path = `storeProducts/${productId}/reviews/${user.uid}`;

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        authorName: safeAuthor,
        rating: safeRating,
        comment: safeComment,
        verifiedPurchase: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        uid: user.uid,
        productId,
        authorName: safeAuthor,
        rating: safeRating,
        comment: safeComment,
        verifiedPurchase: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProductReview(
  productId: string,
  targetUid?: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('লগইন প্রয়োজন।');
  const uid = (targetUid || user.uid).trim();
  const path = `storeProducts/${productId}/reviews/${uid}`;
  try {
    await deleteDoc(doc(db, 'storeProducts', productId, 'reviews', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
