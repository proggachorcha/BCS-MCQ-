import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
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

export type StoreProductType = 'animation_bundle' | 'pdf';
export type StoreProductStatus = 'draft' | 'published';
export type PaymentMethod = 'bkash' | 'nagad' | 'rocket';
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
  updatedBy: string;
  updatedAt?: Date | null;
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
  pageCount: number;
  fileSizeLabel: string;
  previewUrl: string;
  featured: boolean;
  status: StoreProductStatus;
  sortOrder: number;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface StoreDelivery {
  downloadUrl: string;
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
  paymentMethod: PaymentMethod;
  senderNumber: string;
  trxId: string;
  status: StoreOrderStatus;
  adminNote: string;
  createdAt?: Date | null;
  updatedAt?: Date | null;
  reviewedAt?: Date | null;
}

export interface UserPurchase {
  productId: string;
  productTitle: string;
  productType: StoreProductType;
  orderId: string;
  amountBdt: number;
  grantedBy: string;
  grantedAt?: Date | null;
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
  PaymentMethod,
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

function mapProduct(id: string, data: DocumentData): StoreProduct {
  return {
    id,
    title: typeof data.title === 'string' ? data.title : '',
    type: data.type === 'animation_bundle' ? 'animation_bundle' : 'pdf',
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
    pageCount: typeof data.pageCount === 'number' ? data.pageCount : 0,
    fileSizeLabel: typeof data.fileSizeLabel === 'string' ? data.fileSizeLabel : '',
    previewUrl: typeof data.previewUrl === 'string' ? data.previewUrl : '',
    featured: Boolean(data.featured),
    status: data.status === 'published' ? 'published' : 'draft',
    sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 100,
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
    productType: data.productType === 'animation_bundle' ? 'animation_bundle' : 'pdf',
    amountBdt: typeof data.amountBdt === 'number' ? data.amountBdt : 0,
    paymentMethod: pm === 'nagad' || pm === 'rocket' ? pm : 'bkash',
    senderNumber: typeof data.senderNumber === 'string' ? data.senderNumber : '',
    trxId: typeof data.trxId === 'string' ? data.trxId : '',
    status: st === 'approved' || st === 'rejected' ? st : 'pending',
    adminNote: typeof data.adminNote === 'string' ? data.adminNote : '',
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    reviewedAt: toDate(data.reviewedAt),
  };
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
    return {
      downloadUrl: typeof d.downloadUrl === 'string' ? d.downloadUrl : '',
      accessNote: typeof d.accessNote === 'string' ? d.accessNote : '',
      updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
      updatedAt: toDate(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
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
  deliveryUrl?: string;
  deliveryNote?: string;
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
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (input.type === 'pdf' && (input.id || deliveryUrl || (input.deliveryNote || '').trim())) {
      const delivRef = doc(db, 'storeProducts', docRef.id, 'delivery', 'main');
      batch.set(delivRef, {
        downloadUrl: deliveryUrl,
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
        productId: d.id,
        productTitle: typeof data.productTitle === 'string' ? data.productTitle : '',
        productType: data.productType === 'animation_bundle' ? 'animation_bundle' : 'pdf',
        orderId: typeof data.orderId === 'string' ? data.orderId : '',
        amountBdt: typeof data.amountBdt === 'number' ? data.amountBdt : 0,
        grantedBy: typeof data.grantedBy === 'string' ? data.grantedBy : '',
        grantedAt: toDate(data.grantedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitStoreOrder(params: {
  product: StoreProduct;
  paymentMethod: PaymentMethod;
  senderNumber: string;
  trxId: string;
  buyerName?: string;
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
    await setDoc(docRef, {
      uid: user.uid,
      buyerName,
      buyerEmail: (user.email || '').trim().slice(0, 160),
      productId: params.product.id,
      productTitle: params.product.title.slice(0, 140),
      productType: params.product.type,
      amountBdt: params.product.priceBdt,
      paymentMethod: params.paymentMethod,
      senderNumber,
      trxId,
      status: 'pending',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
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

export async function approveStoreOrder(order: StoreOrder, adminNote = ''): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('অ্যাডমিন লগইন প্রয়োজন');
  const path = `storeOrders/${order.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'storeOrders', order.id), {
      status: 'approved',
      adminNote: adminNote.trim().slice(0, 400),
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', order.uid, 'purchases', order.productId), {
      productId: order.productId,
      productTitle: order.productTitle.slice(0, 140),
      productType: order.productType,
      orderId: order.id,
      amountBdt: order.amountBdt,
      grantedBy: admin.uid,
      grantedAt: serverTimestamp(),
    });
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
  try {
    await setDoc(doc(db, 'users', uid, 'purchases', params.product.id), {
      productId: params.product.id,
      productTitle: params.product.title.slice(0, 140),
      productType: params.product.type,
      orderId: (params.orderId || 'manual_grant').slice(0, 128),
      amountBdt: params.product.priceBdt,
      grantedBy: admin.uid,
      grantedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeUserPurchase(targetUid: string, productId: string): Promise<void> {
  const path = `users/${targetUid}/purchases/${productId}`;
  try {
    await deleteDoc(doc(db, 'users', targetUid, 'purchases', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
