import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { replaceUrlPreservingState } from './backNavigation';
import { resolveAiApiUrl } from './aiTutorApi';
import { generateBlogCoverImage } from './blogCoverGenerator';

export type BlogPostStatus = 'draft' | 'published';

export interface BlogPostMeta {
  id: string;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  coverUrl: string;
  coverCredit?: string;
  hasUploadedImage?: boolean;
  readMinutes: number;
  status: BlogPostStatus;
  pinned: boolean;
  likeCount: number;
  publishedAtMs?: number;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface CompressedImageResult {
  dataUrl: string;
  sizeKb: number;
}

export interface BlogPostSaveInput {
  title?: string;
  slug?: string;
  category: string;
  excerpt?: string;
  coverUrl?: string;
  coverCredit?: string;
  uploadedImage?: CompressedImageResult | null;
  removeUploadedImage?: boolean;
  body: string;
  status: BlogPostStatus;
  pinned: boolean;
}

export const BLOG_CATEGORIES = [
  'বিসিএস গাইড',
  'সাম্প্রতিক তথ্য',
  'গণিত ট্রিকস',
  'ইংরেজি ও বাংলা',
  'বিজ্ঞান ও আইসিটি',
  'পরীক্ষার নোটিশ',
  'অন্যান্য',
];

const POSTS_COLLECTION = 'blogPosts';
const CONTENTS_COLLECTION = 'blogContents';
const IMAGES_COLLECTION = 'blogImages';

const MAX_IMAGE_DATA_URL_CHARS = 215000;

// In-memory caches so re-reading/viewing costs zero extra Firestore reads
const contentMemoryCache = new Map<string, { body: string; status: BlogPostStatus }>();
const imageMemoryCache = new Map<string, string>();

export function sanitizeSlug(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
}

export function generateSlugFromTitle(title: string): string {
  const ascii = sanitizeSlug(title);
  if (ascii.length >= 3) return ascii;
  const rand = Math.random().toString(36).slice(2, 8);
  return ascii ? `${ascii}-${rand}` : `post-${rand}`;
}

export function estimateReadMinutes(text: string): number {
  const words = String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.min(120, Math.ceil(words / 180)));
}

function stripMarkdownLight(text: string): string {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function autoTitleFromBody(body: string): string {
  const firstLine = String(body || '')
    .split('\n')
    .map((l) => stripMarkdownLight(l))
    .find(Boolean) || '';
  if (!firstLine) return 'প্রজ্ঞাচর্চা আপডেট';
  return firstLine.length > 80 ? `${firstLine.slice(0, 77).trim()}...` : firstLine;
}

export function makeExcerpt(body: string, explicitExcerpt?: string): string {
  const trimmed = String(explicitExcerpt || '').trim();
  if (trimmed) return trimmed.slice(0, 400);
  const clean = String(body || '').trim();
  if (clean.length <= 380) return clean;
  let slice = clean.slice(0, 377).trimEnd();
  const boldMarkers = (slice.match(/\*\*/g) || []).length;
  if (boldMarkers % 2 === 1) {
    slice = slice.endsWith('*') && !slice.endsWith('**') ? `${slice}*` : `${slice}**`;
  } else if (slice.endsWith('*') && !slice.endsWith('**')) {
    slice = slice.slice(0, -1).trimEnd();
  }
  return `${slice}...`;
}

export function isValidHttpsUrl(url: string): boolean {
  if (!url) return true;
  if (!url.startsWith('https://') || url.length > 1000) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function buildBlogShareUrl(slugOrId: string): string {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('post', slugOrId);
    url.hash = '';
    return url.toString();
  } catch {
    return `?post=${encodeURIComponent(slugOrId)}`;
  }
}

export function syncPostUrlParam(slugOrId: string | null): void {
  try {
    const url = new URL(window.location.href);
    if (slugOrId) {
      url.searchParams.set('post', slugOrId);
    } else {
      url.searchParams.delete('post');
    }
    replaceUrlPreservingState(url.toString());
  } catch {
    // ignore history errors
  }
}

/**
 * Resizes and compresses a gallery image client-side into a lightweight WebP/JPEG data URL
 * so it stays compact (~40–120 KB) and strictly under Firestore rule limits.
 */
export async function compressGalleryImage(file: File): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('শুধুমাত্র ছবির ফাইল (JPG, PNG, WebP) বাছাই করুন।');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('ছবিটি পড়া যায়নি। অন্য একটি ছবি চেষ্টা করুন।'));
      el.src = objectUrl;
    });

    const attempts: { maxDim: number; quality: number; mime: 'image/webp' | 'image/jpeg' }[] = [
      { maxDim: 1280, quality: 0.88, mime: 'image/webp' },
      { maxDim: 1200, quality: 0.82, mime: 'image/webp' },
      { maxDim: 1080, quality: 0.78, mime: 'image/webp' },
      { maxDim: 960, quality: 0.74, mime: 'image/webp' },
      { maxDim: 860, quality: 0.66, mime: 'image/webp' },
      { maxDim: 1080, quality: 0.82, mime: 'image/jpeg' },
      { maxDim: 960, quality: 0.74, mime: 'image/jpeg' },
      { maxDim: 800, quality: 0.66, mime: 'image/jpeg' },
      { maxDim: 680, quality: 0.56, mime: 'image/jpeg' },
    ];

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('ব্রাউজার ছবি কম্প্রেস করতে পারেনি।');
    }

    for (const { maxDim, quality, mime } of attempts) {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }
      canvas.width = width;
      canvas.height = height;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      const dataUrl = canvas.toDataURL(mime, quality);
      // Ensure browser actually encoded as webp/jpeg (some browsers fall back to png)
      if (
        !dataUrl.startsWith('data:image/webp;base64,') &&
        !dataUrl.startsWith('data:image/jpeg;base64,')
      ) {
        continue;
      }

      if (dataUrl.length <= MAX_IMAGE_DATA_URL_CHARS) {
        const approxBytes = Math.round(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);
        const sizeKb = Math.max(1, Math.round(approxBytes / 1024));
        return { dataUrl, sizeKb };
      }
    }

    throw new Error('ছবিটি কম্প্রেস করার পরও অনেক বড় হয়ে যাচ্ছে। ছোট ছবি বা GitHub লিংক ব্যবহার করুন।');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function makePostId(): string {
  return `bp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function mapDocToPost(id: string, data: Record<string, unknown>): BlogPostMeta | null {
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  const slug = typeof data.slug === 'string' ? data.slug.trim() : '';
  if (!title) return null;
  const createdTs = data.createdAt as { toMillis?: () => number } | undefined;
  const updatedTs = data.updatedAt as { toMillis?: () => number } | undefined;
  const publishedTs = data.publishedAt as { toMillis?: () => number } | undefined;
  return {
    id,
    title,
    slug: slug || id,
    category:
      typeof data.category === 'string' && data.category.trim()
        ? data.category.trim()
        : 'অন্যান্য',
    excerpt: typeof data.excerpt === 'string' ? data.excerpt : '',
    coverUrl: typeof data.coverUrl === 'string' ? data.coverUrl.trim() : '',
    coverCredit: typeof data.coverCredit === 'string' ? data.coverCredit.trim() : '',
    hasUploadedImage: Boolean(data.hasUploadedImage),
    readMinutes:
      typeof data.readMinutes === 'number' && Number.isFinite(data.readMinutes)
        ? Math.max(1, Math.min(120, Math.round(data.readMinutes)))
        : 1,
    status: data.status === 'draft' ? 'draft' : 'published',
    pinned: Boolean(data.pinned),
    likeCount:
      typeof data.likeCount === 'number' && Number.isFinite(data.likeCount)
        ? Math.max(0, Math.floor(data.likeCount))
        : 0,
    publishedAtMs: typeof publishedTs?.toMillis === 'function' ? publishedTs.toMillis() : undefined,
    createdAtMs: typeof createdTs?.toMillis === 'function' ? createdTs.toMillis() : undefined,
    updatedAtMs: typeof updatedTs?.toMillis === 'function' ? updatedTs.toMillis() : undefined,
  };
}

function sortPosts(posts: BlogPostMeta[]): BlogPostMeta[] {
  return [...posts].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    const ta = a.publishedAtMs || a.createdAtMs || 0;
    const tb = b.publishedAtMs || b.createdAtMs || 0;
    return tb - ta;
  });
}

export async function fetchBlogPosts(includeDrafts = false): Promise<BlogPostMeta[]> {
  try {
    const q = includeDrafts
      ? query(collection(db, POSTS_COLLECTION), limit(150))
      : query(
          collection(db, POSTS_COLLECTION),
          where('status', '==', 'published'),
          limit(150),
        );
    const snap = await getDocs(q);
    const mapped = snap.docs
      .map((d) => mapDocToPost(d.id, d.data() as Record<string, unknown>))
      .filter((item): item is BlogPostMeta => item !== null);
    return sortPosts(mapped);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, POSTS_COLLECTION);
  }
}

export async function fetchBlogContent(id: string, forceFresh = false): Promise<string> {
  if (!forceFresh) {
    const cached = contentMemoryCache.get(id);
    if (cached) return cached.body;
  }

  const path = `${CONTENTS_COLLECTION}/${id}`;
  try {
    const snap = await getDoc(doc(db, CONTENTS_COLLECTION, id));
    if (!snap.exists()) {
      throw new Error('পোস্টের মূল লেখাটি পাওয়া যায়নি।');
    }
    const data = snap.data();
    const body = typeof data.body === 'string' ? data.body : '';
    if (!body) {
      throw new Error('পোস্টের লেখাটি খালি।');
    }
    const status: BlogPostStatus = data.status === 'draft' ? 'draft' : 'published';
    contentMemoryCache.set(id, { body, status });
    return body;
  } catch (error) {
    if (error instanceof Error && error.message.includes('পোস্টের')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchBlogImage(id: string): Promise<string | null> {
  const cached = imageMemoryCache.get(id);
  if (cached) return cached;

  try {
    const snap = await getDoc(doc(db, IMAGES_COLLECTION, id));
    if (!snap.exists()) return null;
    const dataUrl = typeof snap.data()?.dataUrl === 'string' ? snap.data().dataUrl : '';
    if (!dataUrl) return null;
    imageMemoryCache.set(id, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

export async function hasUserLikedBlogPost(postId: string, userId: string): Promise<boolean> {
  if (!postId || !userId) return false;
  try {
    const snap = await getDoc(doc(db, POSTS_COLLECTION, postId, 'likes', userId));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleBlogPostLike(
  postId: string,
  currentlyLiked: boolean,
): Promise<{ liked: boolean; delta: 1 | -1 }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('লাইক দিতে আগে লগইন করুন।');
  }
  const postRef = doc(db, POSTS_COLLECTION, postId);
  const likeRef = doc(db, POSTS_COLLECTION, postId, 'likes', user.uid);

  try {
    const batch = writeBatch(db);
    if (currentlyLiked) {
      batch.delete(likeRef);
      batch.update(postRef, { likeCount: increment(-1) });
      await batch.commit();
      return { liked: false, delta: -1 };
    }
    batch.set(likeRef, {
      uid: user.uid,
      createdAt: serverTimestamp(),
    });
    batch.update(postRef, { likeCount: increment(1) });
    await batch.commit();
    return { liked: true, delta: 1 };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${POSTS_COLLECTION}/${postId}/likes/${user.uid}`);
  }
}

export async function toggleBlogPostPinned(post: BlogPostMeta): Promise<BlogPostMeta> {
  const nextPinned = !post.pinned;
  try {
    await updateDoc(doc(db, POSTS_COLLECTION, post.id), {
      pinned: nextPinned,
      updatedAt: serverTimestamp(),
    });
    return { ...post, pinned: nextPinned, updatedAtMs: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${POSTS_COLLECTION}/${post.id}`);
  }
}

function validateInput(input: BlogPostSaveInput) {
  const body = String(input.body || '').trim();
  if (!body) throw new Error('পোস্টের বিবরণ বা লেখা লিখুন।');
  if (body.length > 60000) throw new Error('লেখাটি অনেক বড় (সর্বোচ্চ ৬০,০০০ অক্ষর)।');

  const rawTitle = String(input.title || '').trim();
  const title = (rawTitle || autoTitleFromBody(body)).slice(0, 180);
  const category = String(input.category || '').trim().slice(0, 80) || 'অন্যান্য';
  const coverUrl = String(input.coverUrl || '').trim();
  const coverCredit = String(input.coverCredit || '').trim().slice(0, 200);
  const status: BlogPostStatus = input.status === 'draft' ? 'draft' : 'published';
  const pinned = Boolean(input.pinned);

  if (coverUrl && !isValidHttpsUrl(coverUrl)) {
    throw new Error('ছবির সঠিক https:// লিংক দিন।');
  }

  const slug = input.slug
    ? sanitizeSlug(input.slug) || generateSlugFromTitle(title)
    : generateSlugFromTitle(title);
  const excerpt = makeExcerpt(body, input.excerpt);
  const readMinutes = estimateReadMinutes(body);

  return { title, slug, category, excerpt, coverUrl, coverCredit, body, readMinutes, status, pinned };
}

export async function createBlogPost(input: BlogPostSaveInput): Promise<BlogPostMeta> {
  const prepared = validateInput(input);
  const id = makePostId();
  const postRef = doc(db, POSTS_COLLECTION, id);
  const contentRef = doc(db, CONTENTS_COLLECTION, id);
  const hasUploadedImage = Boolean(input.uploadedImage);

  const metaPayload: Record<string, unknown> = {
    title: prepared.title,
    slug: prepared.slug,
    category: prepared.category,
    excerpt: prepared.excerpt,
    coverUrl: hasUploadedImage ? '' : prepared.coverUrl,
    coverCredit: prepared.coverCredit,
    hasUploadedImage,
    readMinutes: prepared.readMinutes,
    status: prepared.status,
    pinned: prepared.pinned,
    likeCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (prepared.status === 'published') {
    metaPayload.publishedAt = serverTimestamp();
  }

  try {
    const batch = writeBatch(db);
    batch.set(postRef, metaPayload);
    batch.set(contentRef, {
      body: prepared.body,
      status: prepared.status,
      updatedAt: serverTimestamp(),
    });
    if (input.uploadedImage) {
      batch.set(doc(db, IMAGES_COLLECTION, id), {
        dataUrl: input.uploadedImage.dataUrl,
        sizeKb: input.uploadedImage.sizeKb,
        status: prepared.status,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    contentMemoryCache.set(id, { body: prepared.body, status: prepared.status });
    if (input.uploadedImage) {
      imageMemoryCache.set(id, input.uploadedImage.dataUrl);
    }
    const now = Date.now();
    return {
      id,
      title: prepared.title,
      slug: prepared.slug,
      category: prepared.category,
      excerpt: prepared.excerpt,
      coverUrl: hasUploadedImage ? '' : prepared.coverUrl,
      coverCredit: prepared.coverCredit,
      hasUploadedImage,
      readMinutes: prepared.readMinutes,
      status: prepared.status,
      pinned: prepared.pinned,
      likeCount: 0,
      publishedAtMs: prepared.status === 'published' ? now : undefined,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${POSTS_COLLECTION}/${id}`);
  }
}

export async function updateBlogPost(
  existing: BlogPostMeta,
  input: BlogPostSaveInput,
): Promise<BlogPostMeta> {
  const prepared = validateInput(input);
  const postRef = doc(db, POSTS_COLLECTION, existing.id);
  const contentRef = doc(db, CONTENTS_COLLECTION, existing.id);
  const imageRef = doc(db, IMAGES_COLLECTION, existing.id);

  let nextHasUploadedImage = Boolean(existing.hasUploadedImage);
  let nextCoverUrl = prepared.coverUrl;

  if (input.uploadedImage) {
    nextHasUploadedImage = true;
    nextCoverUrl = '';
  } else if (input.removeUploadedImage || prepared.coverUrl) {
    nextHasUploadedImage = false;
  }

  const updatePayload: Record<string, unknown> = {
    title: prepared.title,
    slug: prepared.slug,
    category: prepared.category,
    excerpt: prepared.excerpt,
    coverUrl: nextCoverUrl,
    coverCredit: prepared.coverCredit,
    hasUploadedImage: nextHasUploadedImage,
    readMinutes: prepared.readMinutes,
    status: prepared.status,
    pinned: prepared.pinned,
    updatedAt: serverTimestamp(),
  };
  const becomingPublished =
    prepared.status === 'published' && (existing.status === 'draft' || !existing.publishedAtMs);
  if (becomingPublished) {
    updatePayload.publishedAt = serverTimestamp();
  }

  try {
    const batch = writeBatch(db);
    batch.update(postRef, updatePayload);
    batch.set(contentRef, {
      body: prepared.body,
      status: prepared.status,
      updatedAt: serverTimestamp(),
    });

    if (input.uploadedImage) {
      batch.set(imageRef, {
        dataUrl: input.uploadedImage.dataUrl,
        sizeKb: input.uploadedImage.sizeKb,
        status: prepared.status,
        updatedAt: serverTimestamp(),
      });
    } else if (!nextHasUploadedImage && existing.hasUploadedImage) {
      batch.delete(imageRef);
    } else if (nextHasUploadedImage && prepared.status !== existing.status) {
      batch.update(imageRef, {
        status: prepared.status,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    contentMemoryCache.set(existing.id, { body: prepared.body, status: prepared.status });
    if (input.uploadedImage) {
      imageMemoryCache.set(existing.id, input.uploadedImage.dataUrl);
    } else if (!nextHasUploadedImage) {
      imageMemoryCache.delete(existing.id);
    }

    const now = Date.now();
    return {
      ...existing,
      title: prepared.title,
      slug: prepared.slug,
      category: prepared.category,
      excerpt: prepared.excerpt,
      coverUrl: nextCoverUrl,
      coverCredit: prepared.coverCredit,
      hasUploadedImage: nextHasUploadedImage,
      readMinutes: prepared.readMinutes,
      status: prepared.status,
      pinned: prepared.pinned,
      publishedAtMs: becomingPublished ? now : existing.publishedAtMs,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${POSTS_COLLECTION}/${existing.id}`);
  }
}

export async function deleteBlogPost(post: BlogPostMeta): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, POSTS_COLLECTION, post.id));
    batch.delete(doc(db, CONTENTS_COLLECTION, post.id));
    if (post.hasUploadedImage) {
      batch.delete(doc(db, IMAGES_COLLECTION, post.id));
    }
    await batch.commit();
    contentMemoryCache.delete(post.id);
    imageMemoryCache.delete(post.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${POSTS_COLLECTION}/${post.id}`);
  }
}

// ---------- AI Auto-Blog Drafts & Approval Queue ----------

export const AI_DRAFT_SLUG_PREFIX = 'ai-draft-';
const AUTO_BLOG_CFG_KEY = 'prg_auto_blog_cfg_v1';

export type AutoBlogIntervalHours = 24 | 48 | 168;

export interface AutoBlogConfig {
  enabled: boolean;
  intervalHours: AutoBlogIntervalHours;
  lastAutoRunMs: number;
  lastAutoAttemptMs: number;
}

export function isAiDraftPost(post: BlogPostMeta): boolean {
  return post.status === 'draft' && post.slug.startsWith(AI_DRAFT_SLUG_PREFIX);
}

export function loadAutoBlogConfig(): AutoBlogConfig {
  const defaults: AutoBlogConfig = {
    enabled: true,
    intervalHours: 48,
    lastAutoRunMs: 0,
    lastAutoAttemptMs: 0,
  };
  try {
    const raw = localStorage.getItem(AUTO_BLOG_CFG_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AutoBlogConfig>;
    const interval: AutoBlogIntervalHours =
      parsed.intervalHours === 24 || parsed.intervalHours === 168 ? parsed.intervalHours : 48;
    return {
      enabled: parsed.enabled !== false,
      intervalHours: interval,
      lastAutoRunMs:
        typeof parsed.lastAutoRunMs === 'number' && Number.isFinite(parsed.lastAutoRunMs)
          ? parsed.lastAutoRunMs
          : 0,
      lastAutoAttemptMs:
        typeof parsed.lastAutoAttemptMs === 'number' && Number.isFinite(parsed.lastAutoAttemptMs)
          ? parsed.lastAutoAttemptMs
          : 0,
    };
  } catch {
    return defaults;
  }
}

export function saveAutoBlogConfig(next: AutoBlogConfig): void {
  try {
    localStorage.setItem(AUTO_BLOG_CFG_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function shouldRunAutoBlogDraft(
  posts: BlogPostMeta[],
  cfg: AutoBlogConfig,
  nowMs = Date.now(),
): boolean {
  if (!cfg.enabled) return false;
  // Avoid piling up too many unreviewed AI drafts
  const pendingAiDrafts = posts.filter((p) => isAiDraftPost(p));
  if (pendingAiDrafts.length >= 5) return false;
  // Back off 6 hours after a failed attempt so we don't spam API requests
  if (cfg.lastAutoAttemptMs > 0 && nowMs - cfg.lastAutoAttemptMs < 6 * 60 * 60 * 1000) {
    return false;
  }
  const intervalMs = cfg.intervalHours * 60 * 60 * 1000;
  const latestAiDraftMs = pendingAiDrafts.reduce(
    (max, p) => Math.max(max, p.createdAtMs || p.updatedAtMs || 0),
    0,
  );
  const lastRefMs = Math.max(cfg.lastAutoRunMs || 0, latestAiDraftMs);
  return nowMs - lastRefMs >= intervalMs;
}

export async function approveBlogDraft(post: BlogPostMeta): Promise<BlogPostMeta> {
  if (post.status === 'published') return post;
  const postRef = doc(db, POSTS_COLLECTION, post.id);
  const contentRef = doc(db, CONTENTS_COLLECTION, post.id);
  const imageRef = doc(db, IMAGES_COLLECTION, post.id);

  try {
    const batch = writeBatch(db);
    const metaUpdate: Record<string, unknown> = {
      status: 'published',
      publishedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.update(postRef, metaUpdate);
    batch.update(contentRef, {
      status: 'published',
      updatedAt: serverTimestamp(),
    });
    if (post.hasUploadedImage) {
      batch.update(imageRef, {
        status: 'published',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    const cached = contentMemoryCache.get(post.id);
    if (cached) {
      contentMemoryCache.set(post.id, { body: cached.body, status: 'published' });
    }
    const now = Date.now();
    return {
      ...post,
      status: 'published',
      publishedAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${POSTS_COLLECTION}/${post.id}`);
  }
}

export async function generateAiBlogDraft(options?: {
  category?: string;
  topic?: string;
  existingTitles?: string[];
  autoMode?: boolean;
}): Promise<BlogPostMeta> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('AI ব্লগ খসড়া তৈরি করতে অ্যাডমিন হিসেবে লগইন করুন।');
  }
  const token = await user.getIdToken();
  const res = await fetch(resolveAiApiUrl('/api/ai/blog-generate'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      category: options?.category || '',
      topic: options?.topic || '',
      existingTitles: (options?.existingTitles || []).slice(0, 35),
      autoMode: Boolean(options?.autoMode),
    }),
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const errData = (await res.json()) as { error?: string };
      throw new Error(errData.error || 'AI ব্লগ খসড়া তৈরি করা যায়নি।');
    }
    throw new Error(`AI ব্লগ রুটটি এই সার্ভারে চালু নেই (${res.status})।`);
  }

  const data = (await res.json()) as {
    draft?: {
      title?: string;
      slug?: string;
      category?: string;
      excerpt?: string;
      body?: string;
    };
  };
  const draft = data?.draft;
  if (!draft?.body || !draft.title) {
    throw new Error('AI থেকে সম্পূর্ণ ব্লগ খসড়া পাওয়া যায়নি। আবার চেষ্টা করুন।');
  }

  const safeSlug = draft.slug?.startsWith(AI_DRAFT_SLUG_PREFIX)
    ? sanitizeSlug(draft.slug)
    : sanitizeSlug(`${AI_DRAFT_SLUG_PREFIX}${generateSlugFromTitle(draft.title)}`);

  const finalCategory = draft.category || options?.category || 'বিসিএস গাইড';
  let autoCover: CompressedImageResult | null = null;
  try {
    autoCover = await generateBlogCoverImage({
      title: draft.title,
      category: finalCategory,
    });
  } catch {
    autoCover = null;
  }

  return createBlogPost({
    title: draft.title,
    slug: safeSlug || `${AI_DRAFT_SLUG_PREFIX}${Date.now()}`,
    category: finalCategory,
    excerpt: draft.excerpt,
    coverCredit: autoCover ? 'প্রজ্ঞাচর্চা | Nafi' : '',
    uploadedImage: autoCover,
    body: draft.body,
    status: 'draft',
    pinned: false,
  });
}

export async function attachGeneratedCoverToPost(post: BlogPostMeta): Promise<BlogPostMeta> {
  const cover = await generateBlogCoverImage({
    title: post.title,
    category: post.category,
  });
  const postRef = doc(db, POSTS_COLLECTION, post.id);
  const imageRef = doc(db, IMAGES_COLLECTION, post.id);
  const credit = post.coverCredit?.trim() || 'প্রজ্ঞাচর্চা | Nafi';

  try {
    const batch = writeBatch(db);
    batch.update(postRef, {
      coverUrl: '',
      coverCredit: credit,
      hasUploadedImage: true,
      updatedAt: serverTimestamp(),
    });
    batch.set(imageRef, {
      dataUrl: cover.dataUrl,
      sizeKb: cover.sizeKb,
      status: post.status,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    imageMemoryCache.set(post.id, cover.dataUrl);
    return {
      ...post,
      coverUrl: '',
      coverCredit: credit,
      hasUploadedImage: true,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${POSTS_COLLECTION}/${post.id}`);
  }
}
