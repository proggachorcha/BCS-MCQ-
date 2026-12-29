import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const OWNER_ADMIN_EMAIL = 'nafitheqa@gmail.com';
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const SECONDARY_MODEL = 'gemini-helium';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

interface FirebaseConfigSubset {
  apiKey?: string;
}

function loadFirebaseWebApiKey(): string {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseConfigSubset;
    return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    return '';
  }
}

const FIREBASE_WEB_API_KEY = loadFirebaseWebApiKey();

interface AuthedAdminRequest extends Request {
  adminEmail?: string;
  adminUid?: string;
}

interface AuthedUserRequest extends Request {
  userEmail?: string;
  userUid?: string;
  isOwnerAdmin?: boolean;
}

const firebaseTokenCache = new Map<
  string,
  { uid: string; email: string; emailVerified: boolean; expiresAt: number }
>();

async function verifyFirebaseIdToken(
  req: Request,
): Promise<
  | { ok: true; uid: string; email: string; emailVerified: boolean }
  | { ok: false; status: number; error: string }
> {
  const authHeader = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  const idToken = match?.[1]?.trim();

  if (!idToken) {
    return {
      ok: false,
      status: 401,
      error: 'অনুমোদিত সেশন টোকেন পাওয়া যায়নি। আবার লগইন করুন।',
    };
  }

  const now = Date.now();
  const cached = firebaseTokenCache.get(idToken);
  if (cached && cached.expiresAt > now) {
    return {
      ok: true,
      uid: cached.uid,
      email: cached.email,
      emailVerified: cached.emailVerified,
    };
  }

  if (!FIREBASE_WEB_API_KEY) {
    return {
      ok: false,
      status: 500,
      error: 'সার্ভারে Firebase কনফিগ লোড করা যায়নি।',
    };
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );

    if (!verifyRes.ok) {
      return {
        ok: false,
        status: 401,
        error: 'সেশনের মেয়াদ শেষ বা টোকেন অবৈধ। আবার লগইন করুন।',
      };
    }

    const payload = (await verifyRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean; disabled?: boolean }>;
    };
    const user = payload.users?.[0];
    const email = (user?.email || '').trim().toLowerCase();

    if (!user?.localId || user.disabled) {
      return {
        ok: false,
        status: 401,
        error: 'বৈধ ব্যবহারকারীর সেশন পাওয়া যায়নি।',
      };
    }

    const emailVerified = user.emailVerified === true;
    firebaseTokenCache.set(idToken, {
      uid: user.localId,
      email,
      emailVerified,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    if (firebaseTokenCache.size > 500) {
      const pruneNow = Date.now();
      for (const [k, v] of firebaseTokenCache.entries()) {
        if (v.expiresAt <= pruneNow) firebaseTokenCache.delete(k);
      }
    }

    return {
      ok: true,
      uid: user.localId,
      email,
      emailVerified,
    };
  } catch (err) {
    console.error('Firebase token verification failed:', err);
    return {
      ok: false,
      status: 500,
      error: 'ব্যবহারকারী যাচাই করতে সার্ভারে সমস্যা হয়েছে।',
    };
  }
}

async function requireSignedInUser(
  req: AuthedUserRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const verified = await verifyFirebaseIdToken(req);
  if (!verified.ok) {
    res.status(verified.status).json({ error: verified.error });
    return;
  }
  req.userUid = verified.uid;
  req.userEmail = verified.email;
  req.isOwnerAdmin = verified.emailVerified && verified.email === OWNER_ADMIN_EMAIL;
  next();
}

async function requireOwnerAdmin(
  req: AuthedAdminRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const verified = await verifyFirebaseIdToken(req);
  if (!verified.ok) {
    res.status(verified.status).json({ error: verified.error });
    return;
  }
  if (!verified.emailVerified || verified.email !== OWNER_ADMIN_EMAIL) {
    res.status(403).json({ error: 'শুধুমাত্র যাচাইকৃত মূল অ্যাডমিন এই AI টুল ব্যবহার করতে পারবেন।' });
    return;
  }
  req.adminUid = verified.uid;
  req.adminEmail = verified.email;
  next();
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface NewsHeadlineItem {
  title: string;
  url: string;
  pubDate: string;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchRssFeed(rssUrl: string, maxItems = 12): Promise<NewsHeadlineItem[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(rssUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const xml = await res.text();
    const items: NewsHeadlineItem[] = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
    let m: RegExpExecArray | null;
    while ((m = itemRegex.exec(xml)) !== null && items.length < maxItems) {
      const block = m[1];
      const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(block);
      const linkMatch = /<link>([\s\S]*?)<\/link>/i.exec(block);
      const dateMatch = /<pubDate>([\s\S]*?)<\/pubDate>/i.exec(block);
      const title = decodeXmlEntities(titleMatch?.[1] || '');
      const url = decodeXmlEntities(linkMatch?.[1] || '');
      const pubDate = decodeXmlEntities(dateMatch?.[1] || '');
      if (title && url.startsWith('https://')) {
        items.push({ title: title.slice(0, 180), url, pubDate });
      }
    }
    return items;
  } catch {
    return [];
  }
}

async function fetchLiveCurrentAffairsNews(focus?: string): Promise<NewsHeadlineItem[]> {
  const feeds = [
    'https://news.google.com/rss?hl=bn&gl=BD&ceid=BD:bn',
    'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en',
  ];
  if (focus && focus.trim()) {
    const q = encodeURIComponent(focus.trim().slice(0, 100));
    feeds.unshift(`https://news.google.com/rss/search?q=${q}&hl=bn&gl=BD&ceid=BD:bn`);
  }

  const results = await Promise.all(feeds.map((u) => fetchRssFeed(u, 10)));
  const seen = new Set<string>();
  const combined: NewsHeadlineItem[] = [];
  for (const list of results) {
    for (const item of list) {
      if (!seen.has(item.title)) {
        seen.add(item.title);
        combined.push(item);
      }
      if (combined.length >= 22) return combined;
    }
  }
  return combined;
}

const SOURCE_STOPWORDS = new Set([
  'এবং', 'কিন্তু', 'অথবা', 'জন্য', 'সাথে', 'থেকে', 'মধ্যে', 'হয়েছে', 'হয়েছে', 'করেছে',
  'হবে', 'করে', 'করা', 'নিয়ে', 'নিয়ে', 'কোন', 'কোনটি', 'কোথায়', 'কোথায়', 'কবে',
  'বর্তমান', 'সর্বশেষ', 'সাম্প্রতিক', 'নতুন', 'সাল', 'সালে', 'সালের', 'নাম', 'কী', 'কি',
  'হলো', 'হল', 'একটি', 'এটি', 'তার', 'তাদের', 'বাংলাদেশ', 'বাংলাদেশের', 'বাংলাদেশে',
  'ভারত', 'ভারতের', 'ভারতে', 'বিশ্ব', 'বিশ্বের', 'আন্তর্জাতিক', 'জাতীয়', 'জাতীয়',
  'সরকারি', 'সরকার', 'মন্ত্রণালয়', 'মন্ত্রণালয়', 'বিশ্ববিদ্যালয়', 'বিশ্ববিদ্যালয়',
  'জেলা', 'জেলার', 'উপজেলা', 'অবস্থিত', 'প্রথম', 'দ্বিতীয়', 'দ্বিতীয়', 'তৃতীয়',
  'তৃতীয়', 'সঠিক', 'উত্তর', 'ব্যাখ্যা', 'প্রশ্ন', 'মোট', 'সংখ্যা', 'তথ্য', 'পরিবর্তন',
  'অনুযায়ী', 'অনুযায়ী', 'হিসেবে', 'যায়', 'যায়', 'নয়', 'নয়', 'the', 'and', 'for',
  'with', 'from', 'that', 'this', 'what', 'which', 'when', 'where', 'who', 'into',
  'over', 'after', 'before', 'about', 'latest', 'news', 'update', 'report', 'bangladesh',
  'india', 'world', 'global', 'national', 'government', 'university', 'minister',
  'bbc', 'bangla', 'anandabazar', 'patrika', 'abp', 'ananda', 'prothom', 'alo',
]);

const NOISE_HEADLINE_RE =
  /(weather\s*update|তাপমাত্রা|আবহাওয়া|আবহাওয়া|শীত|বৃষ্টিপাত|রাশিফল|horoscope|ক্রিকেট\s*লাইভ|লাইভ\s*স্কোর|আজকের\s*বাজারদর|স্বর্ণের\s*দাম|রূপার\s*দাম)/i;

const WEATHER_TOPIC_RE = /(আবহাওয়া|আবহাওয়া|তাপমাত্রা|জলবায়ু|জলবায়ু|ঘূর্ণিঝড়|ঘূর্ণিঝড়|weather|climate|monsoon|cyclone)/i;

function extractMeaningfulTokens(text: string): string[] {
  const cleaned = (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0980-\u09ff\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];
  const tokens: string[] = [];
  const seen = new Set<string>();
  for (const part of cleaned.split(' ')) {
    if (part.length < 3) continue;
    if (/^\d+$/.test(part) && part.length < 4) continue;
    if (SOURCE_STOPWORDS.has(part)) continue;
    if (!seen.has(part)) {
      seen.add(part);
      tokens.push(part);
    }
  }
  return tokens;
}

interface GroundedSourceEntry {
  url: string;
  title: string;
}

function safeHostname(urlStr: string): string {
  try {
    return new URL(urlStr).hostname.replace(/^www\./, '');
  } catch {
    return 'web-source';
  }
}

function extractGroundedWebSources(interaction: NonStreamInteraction): GroundedSourceEntry[] {
  const byUrl = new Map<string, GroundedSourceEntry>();
  const steps = Array.isArray((interaction as { steps?: unknown[] }).steps)
    ? ((interaction as { steps?: Array<Record<string, unknown>> }).steps || [])
    : [];

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            const rawUrl = typeof ann?.url === 'string' ? ann.url.trim() : '';
            if (ann?.type === 'url_citation' && rawUrl.startsWith('https://')) {
              const title =
                String(ann.title || '').trim().slice(0, 180) || safeHostname(rawUrl);
              if (!byUrl.has(rawUrl)) {
                byUrl.set(rawUrl, { url: rawUrl.slice(0, 500), title });
              }
            }
          }
        }
      }
    } else if (step.type === 'google_search_result' && Array.isArray(step.result)) {
      for (const resItem of step.result as Array<Record<string, unknown>>) {
        const rawUrl = typeof resItem?.url === 'string' ? resItem.url.trim() : '';
        if (rawUrl.startsWith('https://') && !byUrl.has(rawUrl)) {
          const title =
            String(resItem.title || '').trim().slice(0, 180) || safeHostname(rawUrl);
          byUrl.set(rawUrl, { url: rawUrl.slice(0, 500), title });
        }
      }
    }
  }

  return Array.from(byUrl.values());
}

function pickRelevantSourcesForItem(
  headlines: NewsHeadlineItem[],
  groundedSources: GroundedSourceEntry[],
  selectedIndices: unknown,
  claimedUrls: unknown,
  claimedKeywords: unknown,
  targetText: string,
): Array<{ url: string; title: string }> {
  const targetTokens = new Set(extractMeaningfulTokens(targetText));
  if (Array.isArray(claimedKeywords)) {
    for (const kw of claimedKeywords) {
      for (const t of extractMeaningfulTokens(String(kw || ''))) {
        targetTokens.add(t);
      }
    }
  }
  const isWeatherQuestion = WEATHER_TOPIC_RE.test(targetText);

  const selected = new Map<string, { url: string; title: string; score: number }>();

  // Build verified URL lookup from both Google Search grounding & RSS headlines
  const verifiedUrlLookup = new Map<string, GroundedSourceEntry>();
  for (const gs of groundedSources) {
    verifiedUrlLookup.set(gs.url, gs);
  }
  for (const h of headlines) {
    if (h.url.startsWith('https://') && !verifiedUrlLookup.has(h.url)) {
      verifiedUrlLookup.set(h.url, { url: h.url, title: h.title });
    }
  }

  // 1. Direct URLs returned by the model ONLY if present in verified grounded/RSS URLs
  if (Array.isArray(claimedUrls)) {
    for (const raw of claimedUrls) {
      const u = typeof raw === 'string' ? raw.trim() : '';
      if (!u.startsWith('https://')) continue;
      const verified = verifiedUrlLookup.get(u);
      if (verified) {
        selected.set(verified.url, { ...verified, score: 100 });
      }
    }
  }

  // 2. Grounded Google Search sources matching question/topic tokens
  if (groundedSources.length > 0 && targetTokens.size > 0) {
    for (const gs of groundedSources) {
      if (selected.has(gs.url)) continue;
      if (!isWeatherQuestion && NOISE_HEADLINE_RE.test(gs.title)) continue;
      const titleTokens = extractMeaningfulTokens(gs.title);
      let overlap = 0;
      let strong = false;
      for (const tok of titleTokens) {
        if (targetTokens.has(tok)) {
          overlap += 1;
          if (tok.length >= 6) strong = true;
        }
      }
      if (overlap >= 2 || (overlap >= 1 && strong)) {
        selected.set(gs.url, {
          url: gs.url,
          title: gs.title,
          score: 20 + overlap + (strong ? 2 : 0),
        });
      }
    }
  }

  // 3. RSS headline indices cited by the model that pass token overlap
  if (headlines.length > 0 && Array.isArray(selectedIndices) && targetTokens.size > 0) {
    for (const raw of selectedIndices) {
      const idx = Math.floor(Number(raw));
      if (idx < 1 || idx > headlines.length) continue;
      const h = headlines[idx - 1];
      if (!h || !h.url.startsWith('https://') || selected.has(h.url)) continue;
      if (!isWeatherQuestion && NOISE_HEADLINE_RE.test(h.title)) continue;

      const cleanTitle = h.title.replace(/\s+[-–|]\s+[^-–|]{2,40}$/, '').trim();
      const titleTokens = extractMeaningfulTokens(cleanTitle);
      let overlapCount = 0;
      let strongOverlap = false;
      for (const tok of titleTokens) {
        if (targetTokens.has(tok)) {
          overlapCount += 1;
          if (tok.length >= 7) strongOverlap = true;
        }
      }

      if (overlapCount >= 2 || (overlapCount >= 1 && strongOverlap)) {
        selected.set(h.url, {
          url: h.url.slice(0, 500),
          title: h.title.slice(0, 180),
          score: overlapCount + (strongOverlap ? 1 : 0),
        });
      }
    }
  }

  // 4. If a grounded search happened for a small batch and returned very few high-signal citations
  // without clean Bengali title overlap (e.g. English Wikipedia/official portal citations), keep up to 2 top citations
  if (selected.size === 0 && groundedSources.length > 0 && groundedSources.length <= 4) {
    for (const gs of groundedSources.slice(0, 2)) {
      if (!isWeatherQuestion && NOISE_HEADLINE_RE.test(gs.title)) continue;
      selected.set(gs.url, { ...gs, score: 1 });
    }
  }

  return Array.from(selected.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ url, title }) => ({ url, title }));
}

function parseJsonSafe<T>(rawText: string, fallback: T): T {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return fallback;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
    if (fenced?.[1]) {
      try {
        return JSON.parse(fenced[1].trim()) as T;
      } catch {
        // continue
      }
    }
    const objStart = trimmed.indexOf('{');
    const objEnd = trimmed.lastIndexOf('}');
    if (objStart >= 0 && objEnd > objStart) {
      try {
        return JSON.parse(trimmed.slice(objStart, objEnd + 1)) as T;
      } catch {
        // continue
      }
    }
    return fallback;
  }
}

type NonStreamInteraction = Exclude<
  Awaited<ReturnType<GoogleGenAI['interactions']['create']>>,
  AsyncIterable<unknown>
>;

async function runInteractionFastWithFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['interactions']['create']>[0], 'model' | 'stream'>,
): Promise<NonStreamInteraction> {
  const attempts: Array<{ model: string; thinkingLow?: boolean; keepTools: boolean }> = [
    { model: PRIMARY_MODEL, thinkingLow: true, keepTools: true },
    { model: SECONDARY_MODEL, thinkingLow: true, keepTools: true },
    { model: FALLBACK_MODEL, thinkingLow: false, keepTools: true },
    { model: FALLBACK_MODEL, thinkingLow: false, keepTools: false },
  ];

  let lastErr: unknown = null;
  for (let i = 0; i < attempts.length; i++) {
    const att = attempts[i];
    try {
      const payload: Parameters<GoogleGenAI['interactions']['create']>[0] = {
        ...params,
        model: att.model,
        stream: false,
      };
      if (!att.keepTools) {
        delete payload.tools;
      }
      if (att.thinkingLow) {
        payload.generation_config = { thinking_level: 'low' };
      }
      return (await ai.interactions.create(payload)) as NonStreamInteraction;
    } catch (err) {
      lastErr = err;
      const status = Number((err as { status?: number })?.status) || 0;
      const msg = String((err as { message?: string })?.message || err || '');
      const isRetryable =
        status === 429 ||
        status === 503 ||
        status === 500 ||
        status === 404 ||
        (status === 400 && Boolean(params.tools)) ||
        /429|503|RESOURCE_EXHAUSTED|UNAVAILABLE|too_many_requests|NOT_FOUND/i.test(msg);
      if (!isRetryable || i === attempts.length - 1) {
        throw err;
      }
      console.log(`Model ${att.model} unavailable/busy (${status}), trying next fallback`);
    }
  }
  throw lastErr;
}

function mapGeminiErrorMessage(err: unknown): { status: number; message: string } {
  const status = Number((err as { status?: number })?.status) || 500;
  const msg = String((err as { message?: string })?.message || err || '');
  if (status === 400 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) {
    return {
      status: 502,
      message: 'GEMINI_API_KEY সঠিক নয় বা অনুমতি নেই। Settings > Secrets প্যানেলে কী যাচাই করুন।',
    };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|too_many_requests/i.test(msg)) {
    return {
      status: 429,
      message: 'AI অনুরোধের সীমা সাময়িকভাবে পূর্ণ হয়েছে। কয়েক মিনিট পর আবার চেষ্টা করুন।',
    };
  }
  return {
    status: 500,
    message: 'AI সেবা থেকে উত্তর পাওয়া যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।',
  };
}

interface AuditInputQuestion {
  id: string;
  cat: string;
  q: string;
  opts: string[];
  ans: number;
  exp: string;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);

  // CORS middleware for seamless cross-origin requests from GitHub Pages and AI Studio domains
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, Accept, X-Requested-With, Cache-Control, Pragma, Origin',
    );
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Max-Age', '86400');

    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  // Normalize subpath routing (e.g. GitHub Pages /BCS-MCQ-/api/* -> /api/*)
  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (req.url.startsWith('/BCS-MCQ-/api/')) {
      req.url = req.url.replace('/BCS-MCQ-/api/', '/api/');
    }
    next();
  });

  app.use(express.json({ limit: '512kb' }));

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, aiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()) });
  });

  // Per-UID rate limiting & daily quota for AI Tutor Chat (Pro gating hook ready for Phase 2)
  const TUTOR_STANDARD_DAILY_LIMIT = 40;
  const TUTOR_ADMIN_DAILY_LIMIT = 250;
  const TUTOR_RPM_LIMIT = 12;
  const tutorDailyUsage = new Map<string, { dayKey: string; count: number }>();
  const tutorMinuteHits = new Map<string, number[]>();

  function getTutorDayKey(): string {
    // Bangladesh time (UTC+6) day key
    const bdMs = Date.now() + 6 * 60 * 60 * 1000;
    return new Date(bdMs).toISOString().slice(0, 10);
  }

  function getTutorQuotaSnapshot(uid: string, isOwnerAdmin: boolean) {
    const dayKey = getTutorDayKey();
    const limit = isOwnerAdmin ? TUTOR_ADMIN_DAILY_LIMIT : TUTOR_STANDARD_DAILY_LIMIT;
    const entry = tutorDailyUsage.get(uid);
    const used = entry && entry.dayKey === dayKey ? entry.count : 0;
    return {
      dayKey,
      used,
      limit,
      remaining: Math.max(0, limit - used),
    };
  }

  function consumeTutorRateAndQuota(
    uid: string,
    isOwnerAdmin: boolean,
  ): { ok: true; quota: ReturnType<typeof getTutorQuotaSnapshot> } | { ok: false; status: number; error: string } {
    const now = Date.now();
    const hits = (tutorMinuteHits.get(uid) || []).filter((ts) => now - ts < 60_000);
    if (hits.length >= TUTOR_RPM_LIMIT) {
      return {
        ok: false,
        status: 429,
        error: 'খুব দ্রুত অনেক বার্তা পাঠানো হয়েছে। অনুগ্রহ করে ১ মিনিট অপেক্ষা করুন।',
      };
    }

    const snap = getTutorQuotaSnapshot(uid, isOwnerAdmin);
    if (snap.used >= snap.limit) {
      return {
        ok: false,
        status: 429,
        error: `আজকের দৈনিক সীমা (${snap.limit}টি বার্তা) পূর্ণ হয়েছে। আগামীকাল আবার নতুন সীমা চালু হবে।`,
      };
    }

    hits.push(now);
    tutorMinuteHits.set(uid, hits);
    tutorDailyUsage.set(uid, { dayKey: snap.dayKey, count: snap.used + 1 });

    // Prune stale daily entries if map grows large
    if (tutorDailyUsage.size > 2000) {
      for (const [k, v] of tutorDailyUsage.entries()) {
        if (v.dayKey !== snap.dayKey) tutorDailyUsage.delete(k);
      }
    }

    return {
      ok: true,
      quota: {
        dayKey: snap.dayKey,
        used: snap.used + 1,
        limit: snap.limit,
        remaining: Math.max(0, snap.limit - (snap.used + 1)),
      },
    };
  }

  app.get('/api/ai/tutor-quota', requireSignedInUser, (req: AuthedUserRequest, res: Response) => {
    const uid = req.userUid || '';
    const quota = getTutorQuotaSnapshot(uid, Boolean(req.isOwnerAdmin));
    res.json({
      aiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      ...quota,
    });
  });

  type TutorMode = 'tutor' | 'math' | 'mnemonic' | 'current';

  app.post('/api/ai/tutor-chat', requireSignedInUser, async (req: AuthedUserRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'সার্ভারে GEMINI_API_KEY সেট করা নেই। Settings > Secrets প্যানেলে API কী যুক্ত করুন।',
      });
      return;
    }

    const rawBody = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const message = typeof rawBody.message === 'string' ? rawBody.message.trim().slice(0, 2000) : '';
    if (!message) {
      res.status(400).json({ error: 'অনুগ্রহ করে আপনার প্রশ্ন বা বার্তা লিখুন।' });
      return;
    }

    const rawMode = typeof rawBody.mode === 'string' ? rawBody.mode.trim() : 'tutor';
    const mode: TutorMode =
      rawMode === 'math' || rawMode === 'mnemonic' || rawMode === 'current' ? rawMode : 'tutor';

    const rawHistory = Array.isArray(rawBody.history) ? rawBody.history : [];
    const historyTurns = rawHistory
      .slice(-10)
      .map((item) => {
        const rec = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        const role = rec.role === 'assistant' ? 'assistant' : rec.role === 'user' ? 'user' : null;
        const text = typeof rec.text === 'string' ? rec.text.trim().slice(0, 2000) : '';
        return role && text ? { role, text } : null;
      })
      .filter((x): x is { role: 'user' | 'assistant'; text: string } => x !== null);

    let questionContextBlock = '';
    if (rawBody.questionContext && typeof rawBody.questionContext === 'object') {
      const qc = rawBody.questionContext as Record<string, unknown>;
      const qText = typeof qc.q === 'string' ? qc.q.trim().slice(0, 1200) : '';
      const qCat = typeof qc.cat === 'string' ? qc.cat.trim().slice(0, 120) : '';
      const qExp = typeof qc.exp === 'string' ? qc.exp.trim().slice(0, 1500) : '';
      const qOpts = Array.isArray(qc.opts)
        ? qc.opts.slice(0, 4).map((o) => String(o ?? '').trim().slice(0, 300)).filter(Boolean)
        : [];
      const qAns = typeof qc.ans === 'number' && Number.isFinite(qc.ans) ? Math.floor(qc.ans) : -1;
      const letters = ['ক', 'খ', 'গ', 'ঘ'];
      if (qText) {
        questionContextBlock = [
          'আলোচ্য BCS প্রশ্ন (প্রসঙ্গ):',
          qCat ? `বিষয়: ${qCat}` : '',
          `প্রশ্ন: ${qText}`,
          qOpts.length
            ? `অপশন:\n${qOpts.map((opt, idx) => `${letters[idx] || idx + 1}) ${opt}`).join('\n')}`
            : '',
          qAns >= 0 && qAns < qOpts.length
            ? `সঠিক উত্তর: ${letters[qAns] || qAns + 1}) ${qOpts[qAns]}`
            : '',
          qExp ? `সংক্ষিপ্ত নোট: ${qExp}` : '',
        ]
          .filter(Boolean)
          .join('\n');
      }
    }

    const uid = req.userUid || '';
    const gate = consumeTutorRateAndQuota(uid, Boolean(req.isOwnerAdmin));
    if (!gate.ok) {
      res.status(gate.status).json({ error: gate.error });
      return;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const modeGuidance: Record<TutorMode, string> = {
      tutor:
        'Provide clear, well-structured BCS Preliminary and Written preparation explanations. When explaining an MCQ, clarify why the correct option is right and briefly why tricky distractors are wrong.',
      math:
        'Focus on BCS Mathematics and Mental Ability. Show BOTH: (1) Step-by-step conceptual solution, and (2) Fast exam-hall shortcut/trick in clean plain text math notation.',
      mnemonic:
        'Focus on high-retention memory techniques, Bengali mnemonics (ছন্দ/সূত্র), comparison tables/lists for confusing facts, and common exam traps.',
      current:
        `Today is ${todayIso}. Use Google Search when verifying recent Bangladesh or global current affairs, recent budgets, awards, summits, appointments, and rankings. Cite verified facts accurately.`,
    };

    const systemInstruction = [
      'You are "প্রজ্ঞাচর্চা AI টিউটর", an expert Bangladesh BCS exam mentor.',
      'Respond directly in clear, high-yield Bengali without introductory filler, pleasantries, or conversational preamble.',
      'Start answering immediately with crisp structure, key points, or step-by-step solutions.',
      modeGuidance[mode],
    ].join(' ');

    const promptSections: string[] = [];
    if (questionContextBlock) {
      promptSections.push(questionContextBlock);
    }
    if (historyTurns.length > 0) {
      const formattedHistory = historyTurns
        .map((t) => `${t.role === 'user' ? 'শিক্ষার্থী' : 'টিউটর'}: ${t.text}`)
        .join('\n\n');
      promptSections.push(`পূর্ববর্তী কথোপকথন:\n${formattedHistory}`);
    }
    promptSections.push(`শিক্ষার্থীর বর্তমান প্রশ্ন:\n${message}`);
    const composedInput = promptSections.join('\n\n---\n\n');

    const useSearchTool = mode === 'current';

    // Anti-buffering headers for real-time low-latency SSE streaming
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': connected\n\n');
    if (typeof (res as any).flush === 'function') {
      (res as any).flush();
    }

    const sendSse = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
        if (typeof (res as any).flush === 'function') {
          (res as any).flush();
        }
      }
    };

    const abortController = new AbortController();
    req.on('close', () => {
      abortController.abort();
    });

    // Zero-lag model cascade: Flash-Lite (instant TTFT, 0ms thinking overhead) -> Helium -> Hydrogen
    const TUTOR_INSTANT_MODEL = 'gemini-3.5-flash-lite';
    const TUTOR_FAST_MODEL = 'gemini-helium';
    const TUTOR_HEAVY_MODEL = 'gemini-4-hydrogen';

    const preferredThinking: 'minimal' | 'low' = mode === 'math' ? 'low' : 'minimal';

    const attempts: Array<{
      model: string;
      thinkingLevel?: 'minimal' | 'low';
      useTools: boolean;
    }> = [
      // Primary: Flash-Lite starts streaming text in ~200-300ms without thinking token pauses
      { model: TUTOR_INSTANT_MODEL, useTools: useSearchTool },
      // Secondary: Helium (with minimal thinking)
      { model: TUTOR_FAST_MODEL, thinkingLevel: preferredThinking, useTools: useSearchTool },
      ...(useSearchTool
        ? [{ model: TUTOR_INSTANT_MODEL, useTools: false }]
        : []),
      { model: TUTOR_HEAVY_MODEL, thinkingLevel: 'low' as const, useTools: false },
    ];

    let delivered = false;
    let lastError: unknown = null;

    for (let i = 0; i < attempts.length; i++) {
      const att = attempts[i];
      if (abortController.signal.aborted) break;
      let emittedText = false;

      try {
        const payload: Parameters<GoogleGenAI['interactions']['create']>[0] & { stream: true } = {
          model: att.model,
          input: composedInput,
          system_instruction: systemInstruction,
          stream: true,
          store: false,
        };
        if (att.useTools) {
          payload.tools = [{ type: 'google_search' }];
        }
        if (att.thinkingLevel) {
          payload.generation_config = { thinking_level: att.thinkingLevel };
        }

        type StreamInteraction = Extract<
          Awaited<ReturnType<GoogleGenAI['interactions']['create']>>,
          AsyncIterable<unknown>
        >;
        const stream = (await ai.interactions.create(payload)) as StreamInteraction;
        const groundedUrls = new Map<string, { url: string; title: string }>();

        for await (const event of stream) {
          if (abortController.signal.aborted) break;
          if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
            if (event.delta.text) {
              emittedText = true;
              sendSse({ type: 'delta', text: event.delta.text });
            }
            const deltaAnnotations = (event.delta as { annotations?: Array<Record<string, unknown>> }).annotations;
            if (Array.isArray(deltaAnnotations)) {
              for (const ann of deltaAnnotations) {
                const rawUrl = typeof ann?.url === 'string' ? ann.url.trim() : '';
                if (ann?.type === 'url_citation' && rawUrl.startsWith('https://') && !groundedUrls.has(rawUrl)) {
                  groundedUrls.set(rawUrl, {
                    url: rawUrl.slice(0, 500),
                    title: String(ann.title || '').trim().slice(0, 160) || safeHostname(rawUrl),
                  });
                }
              }
            }
          } else if (event.event_type === 'interaction.completed') {
            const completedSteps = Array.isArray((event.interaction as { steps?: unknown[] })?.steps)
              ? ((event.interaction as { steps?: Array<Record<string, unknown>> }).steps || [])
              : [];
            for (const step of completedSteps) {
              if (step?.type === 'google_search_result' && Array.isArray(step.result)) {
                for (const r of step.result as Array<Record<string, unknown>>) {
                  const rawUrl = typeof r?.url === 'string' ? r.url.trim() : '';
                  if (rawUrl.startsWith('https://') && !groundedUrls.has(rawUrl)) {
                    groundedUrls.set(rawUrl, {
                      url: rawUrl.slice(0, 500),
                      title: String(r.title || '').trim().slice(0, 160) || safeHostname(rawUrl),
                    });
                  }
                }
              }
            }
          }
        }

        if (groundedUrls.size > 0) {
          sendSse({
            type: 'sources',
            sources: Array.from(groundedUrls.values()).slice(0, 5),
          });
        }
        sendSse({
          type: 'done',
          quota: gate.quota,
          model: att.model,
        });
        delivered = true;
        break;
      } catch (err) {
        lastError = err;
        if (emittedText || abortController.signal.aborted) {
          break;
        }
        const status = Number((err as { status?: number })?.status) || 0;
        const msg = String((err as { message?: string })?.message || err || '');
        const isRetryable =
          status === 429 ||
          status === 503 ||
          status === 500 ||
          status === 404 ||
          (status === 400 && att.useTools) ||
          /429|503|RESOURCE_EXHAUSTED|UNAVAILABLE|too_many_requests|NOT_FOUND/i.test(msg);
        if (!isRetryable || i === attempts.length - 1) {
          break;
        }
        console.log(`Tutor model ${att.model} busy/unavailable (${status}), trying fallback`);
      }
    }

    if (!delivered && !abortController.signal.aborted) {
      const mapped = mapGeminiErrorMessage(lastError);
      sendSse({ type: 'error', error: mapped.message });
    }

    if (!res.writableEnded) {
      res.end();
    }
  });

  // 1. Audit existing App + Google Sheet questions using Google Search Grounding + live news headlines
  app.post('/api/ai/gk-audit', requireOwnerAdmin, async (req: AuthedAdminRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'সার্ভারে GEMINI_API_KEY সেট করা নেই। Settings > Secrets প্যানেলে API কী যুক্ত করুন।',
      });
      return;
    }

    const rawBody = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rawQuestions = Array.isArray(rawBody.questions) ? rawBody.questions : [];
    const batch: AuditInputQuestion[] = rawQuestions
      .slice(0, 20)
      .map((item: unknown) => {
        const rec = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        return {
          id: String(rec.id || '').slice(0, 128),
          cat: String(rec.cat || '').slice(0, 120),
          q: String(rec.q || '').slice(0, 1200),
          opts: Array.isArray(rec.opts)
            ? rec.opts.slice(0, 4).map((o) => String(o ?? '').slice(0, 300))
            : [],
          ans: Math.max(0, Math.min(3, Math.floor(Number(rec.ans) || 0))),
          exp: String(rec.exp || '').slice(0, 1500),
        };
      })
      .filter((q: AuditInputQuestion) => q.id && q.q && q.opts.length >= 2);

    if (batch.length === 0) {
      res.status(400).json({ error: 'যাচাই করার জন্য কমপক্ষে ১টি বৈধ প্রশ্ন পাঠান।' });
      return;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const liveHeadlines = await fetchLiveCurrentAffairsNews();
    const digestHeadlines = liveHeadlines.slice(0, 14);
    const newsDigest = digestHeadlines
      .map((h, i) => `[S${i + 1}] ${h.title} (${h.pubDate || todayIso})`)
      .join('\n');

    const systemInstruction = [
      `Today's date is ${todayIso}. You are an expert Bangladesh BCS & competitive exam fact-checker and editor.`,
      'Use Google Search (`google_search` tool) to actively verify time-sensitive facts (current officeholders, Bangladesh & world leaders, latest economic survey/GDP/budget stats, award winners, member counts, rankings, capital/currency/treaty updates, latest sports/summits) against live authoritative web sources as of today.',
      'Flag `needsUpdate: true` ONLY when a factual answer, statistic, current officeholder, or time-sensitive current affair has actually changed, become outdated, or is factually incorrect.',
      'Keep static historical facts unchanged (`needsUpdate: false`).',
      'For every item where `needsUpdate: true`, provide natural, crisp Bengali in `reason` (clearly stating what changed and the verified source name/date), `updatedCat`, `updatedQuestion`, `updatedOpts` (exactly 4 distinct options), `updatedAns` (0-3 integer matching the correct option in `updatedOpts`), and `updatedExp` (concise explanation with year/source note).',
      'Also include `sourceKeywords` (array of 2-4 English/Bengali search keywords identifying the verified page), `sourceUrls` (exact https:// URLs found via Google Search if visible), and `sourceIndices` (only matching [S#] headline numbers, or []). NEVER fabricate URLs.',
      'CRITICAL: Return ONLY a valid JSON object matching this exact schema (no extra commentary outside JSON):',
      '{"items":[{"id":"...","needsUpdate":true|false,"reason":"...","updatedCat":"...","updatedQuestion":"...","updatedOpts":["...","...","...","..."],"updatedAns":0,"updatedExp":"...","sourceKeywords":["..."],"sourceUrls":["https://..."],"sourceIndices":[1]}]}',
    ].join(' ');

    try {
      const interaction = await runInteractionFastWithFallback(ai, {
        input:
          `Verify these ${batch.length} BCS GK questions as of ${todayIso}. Use Google Search for any fact that can change over time.\n` +
          (newsDigest ? `Recent numbered news headlines:\n${newsDigest}\n\n` : '') +
          `Questions JSON:\n${JSON.stringify(batch)}`,
        system_instruction: systemInstruction,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const groundedSources = extractGroundedWebSources(interaction);
      const parsed = parseJsonSafe<{ items?: Array<Record<string, unknown>> }>(
        interaction.output_text || '',
        { items: [] },
      );

      const byId = new Map(batch.map((q) => [q.id, q]));
      const updates = (Array.isArray(parsed.items) ? parsed.items : [])
        .map((row) => {
          const orig = byId.get(String(row?.id || ''));
          if (!orig || row?.needsUpdate !== true) return null;
          const optsRaw = Array.isArray(row.updatedOpts)
            ? row.updatedOpts.map((x) => String(x ?? '').trim()).filter(Boolean)
            : [];
          const finalOpts = optsRaw.length === 4 ? optsRaw : orig.opts.slice(0, 4);
          if (finalOpts.length < 2) return null;
          const finalAns = Math.max(
            0,
            Math.min(finalOpts.length - 1, Math.floor(Number(row.updatedAns ?? orig.ans))),
          );
          const updatedQuestion =
            String(row.updatedQuestion || orig.q).trim().slice(0, 2000) || orig.q;
          const updatedExp = String(row.updatedExp || orig.exp).trim().slice(0, 4000);
          const reason = String(row.reason || 'সাম্প্রতিক তথ্য পরিবর্তন হয়েছে').slice(0, 500);
          const itemSources = pickRelevantSourcesForItem(
            digestHeadlines,
            groundedSources,
            row.sourceIndices,
            row.sourceUrls,
            row.sourceKeywords,
            `${orig.q} ${updatedQuestion} ${reason} ${updatedExp}`,
          );
          return {
            id: orig.id,
            reason,
            updatedCat: String(row.updatedCat || orig.cat).trim().slice(0, 120) || orig.cat,
            updatedQuestion,
            updatedOpts: finalOpts,
            updatedAns: finalAns,
            updatedExp,
            sources: itemSources,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      res.json({
        checkedCount: batch.length,
        updates,
        sources: groundedSources.slice(0, 6),
        checkedAtMs: Date.now(),
      });
    } catch (err) {
      console.error('AI GK audit error:', err);
      const mapped = mapGeminiErrorMessage(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 2. Generate brand-new verified Current Affairs MCQs for admin confirmation
  app.post('/api/ai/gk-generate', requireOwnerAdmin, async (req: AuthedAdminRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'সার্ভারে GEMINI_API_KEY সেট করা নেই। Settings > Secrets প্যানেলে API কী যুক্ত করুন।',
      });
      return;
    }

    const rawBody = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const count = Math.max(1, Math.min(8, Math.floor(Number(rawBody.count) || 5)));
    const focus = String(rawBody.focus || 'বাংলাদেশ ও আন্তর্জাতিক সর্বশেষ সাম্প্রতিক সাধারণ জ্ঞান').trim().slice(0, 200);
    const category = String(rawBody.category || 'সাম্প্রতিক সাধারণ জ্ঞান').trim().slice(0, 100) || 'সাম্প্রতিক সাধারণ জ্ঞান';
    const existingSample = Array.isArray(rawBody.existingSample)
      ? rawBody.existingSample.slice(0, 25).map((s: unknown) => String(s || '').slice(0, 200))
      : [];

    const todayIso = new Date().toISOString().slice(0, 10);
    const liveHeadlines = await fetchLiveCurrentAffairsNews(focus);
    const digestHeadlines = liveHeadlines.slice(0, 16);
    const newsDigest = digestHeadlines
      .map((h, i) => `[S${i + 1}] ${h.title} (${h.pubDate || todayIso})`)
      .join('\n');

    const systemInstruction = [
      `Today's date is ${todayIso}. You are an expert Bangladesh BCS Preliminary exam question setter.`,
      'Use Google Search (`google_search` tool) and the provided numbered recent news digest ([S1], [S2], ...) to verify the latest facts in Bangladesh & international current affairs (appointments, summits, economy, budget, awards, sports, indices, treaties).',
      'Create high-yield, unambiguous BCS-standard MCQs in crisp Bengali.',
      'Each MCQ MUST have exactly 4 distinct options, a valid zero-based correct answer index (0 to 3), and a concise verified explanation mentioning the relevant date/year and source.',
      'Also include `sourceKeywords`, `sourceUrls` (only exact https:// URLs from search if visible), and `sourceIndices` (matching [S#] or []). NEVER fabricate URLs.',
      'Do NOT repeat or paraphrase any question from the provided existingSample list.',
      'CRITICAL: Return ONLY a valid JSON object matching this exact schema:',
      '{"questions":[{"cat":"...","q":"...","opts":["...","...","...","..."],"ans":0,"exp":"...","sourceKeywords":["..."],"sourceUrls":["https://..."],"sourceIndices":[1]}]}',
    ].join(' ');

    try {
      const interaction = await runInteractionFastWithFallback(ai, {
        input:
          `Generate ${count} fresh BCS-standard Current Affairs MCQs in Bengali as of ${todayIso} using Google Search.` +
          `\nTopic focus: ${focus}` +
          `\nCategory label: ${category}` +
          (newsDigest ? `\n\nNumbered recent news headlines for grounding:\n${newsDigest}` : '') +
          (existingSample.length > 0
            ? `\n\nAvoid duplicating these existing questions:\n${existingSample.join('\n')}`
            : ''),
        system_instruction: systemInstruction,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const groundedSources = extractGroundedWebSources(interaction);
      const parsed = parseJsonSafe<{ questions?: Array<Record<string, unknown>> }>(
        interaction.output_text || '',
        { questions: [] },
      );

      const generated = (Array.isArray(parsed.questions) ? parsed.questions : [])
        .map((item, idx) => {
          const qText = String(item?.q || '').trim().slice(0, 2000);
          const opts = Array.isArray(item?.opts)
            ? item.opts.map((o) => String(o ?? '').trim().slice(0, 400)).filter(Boolean).slice(0, 4)
            : [];
          if (!qText || opts.length !== 4) return null;
          const uniqueOpts = new Set(opts.map((o) => o.toLowerCase()));
          if (uniqueOpts.size < 4) return null;
          const ans = Math.max(0, Math.min(3, Math.floor(Number(item?.ans) || 0)));
          const exp = String(item?.exp || '').trim().slice(0, 4000);
          const itemSources = pickRelevantSourcesForItem(
            digestHeadlines,
            groundedSources,
            item.sourceIndices,
            item.sourceUrls,
            item.sourceKeywords,
            `${qText} ${opts[ans] || ''} ${exp}`,
          );
          return {
            draftId: `ai_gk_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            cat: String(item?.cat || category).trim().slice(0, 120) || category,
            q: qText,
            opts,
            ans,
            exp,
            sources: itemSources,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      res.json({
        questions: generated,
        sources: groundedSources.slice(0, 6),
        generatedAtMs: Date.now(),
      });
    } catch (err) {
      console.error('AI GK generate error:', err);
      const mapped = mapGeminiErrorMessage(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 3. GitHub Pages Game Repository Sync (Strictly Owner-Admin, token stays on server)
  const GITHUB_GAMES_OWNER = (process.env.GITHUB_GAMES_OWNER || 'proggachorcha').trim();
  const GITHUB_GAMES_REPO = (process.env.GITHUB_GAMES_REPO || 'bcs-animations').trim();
  const GITHUB_GAMES_BRANCH = (process.env.GITHUB_GAMES_BRANCH || 'main').trim();
  const GITHUB_GAMES_FOLDER = 'games';
  const MAX_GITHUB_GAME_BYTES = 200 * 1024;
  const SAFE_REPO_PART_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/;
  const SAFE_GAME_FILE_RE = /^[a-z0-9][a-z0-9_-]{0,79}\.html$/;

  function getGithubGamesConfig(): {
    token: string;
    owner: string;
    repo: string;
    branch: string;
    pagesBaseUrl: string;
  } | null {
    const token = (process.env.GITHUB_GAMES_TOKEN || '').trim();
    if (!token) return null;
    if (
      !SAFE_REPO_PART_RE.test(GITHUB_GAMES_OWNER) ||
      !SAFE_REPO_PART_RE.test(GITHUB_GAMES_REPO) ||
      !SAFE_REPO_PART_RE.test(GITHUB_GAMES_BRANCH)
    ) {
      return null;
    }
    return {
      token,
      owner: GITHUB_GAMES_OWNER,
      repo: GITHUB_GAMES_REPO,
      branch: GITHUB_GAMES_BRANCH,
      pagesBaseUrl: `https://${GITHUB_GAMES_OWNER.toLowerCase()}.github.io/${GITHUB_GAMES_REPO}/${GITHUB_GAMES_FOLDER}/`,
    };
  }

  function sanitizeGameFilename(raw: unknown): string | null {
    const name = String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/\.htm$/, '.html');
    if (!SAFE_GAME_FILE_RE.test(name)) return null;
    return name;
  }

  async function fetchGithubFileSha(
    cfg: { token: string; owner: string; repo: string; branch: string },
    filePath: string,
  ): Promise<{ sha: string | null; status: number }> {
    const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodedPath}?ref=${encodeURIComponent(cfg.branch)}`;
    const res = await fetch(apiUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'proggachorcha-server',
      },
    });
    if (res.status === 404) return { sha: null, status: 404 };
    if (!res.ok) return { sha: null, status: res.status };
    const data = (await res.json()) as { sha?: unknown };
    return { sha: typeof data.sha === 'string' ? data.sha : null, status: 200 };
  }

  app.get('/api/github/games/status', requireOwnerAdmin, (_req: AuthedAdminRequest, res: Response) => {
    const cfg = getGithubGamesConfig();
    res.json({
      configured: Boolean(cfg),
      owner: GITHUB_GAMES_OWNER,
      repo: GITHUB_GAMES_REPO,
      folder: GITHUB_GAMES_FOLDER,
      branch: GITHUB_GAMES_BRANCH,
      pagesBaseUrl: `https://${GITHUB_GAMES_OWNER.toLowerCase()}.github.io/${GITHUB_GAMES_REPO}/${GITHUB_GAMES_FOLDER}/`,
    });
  });

  app.post('/api/github/games/upload', requireOwnerAdmin, async (req: AuthedAdminRequest, res: Response) => {
    const cfg = getGithubGamesConfig();
    if (!cfg) {
      res.status(503).json({
        error: 'সার্ভারে GITHUB_GAMES_TOKEN সেট করা নেই। Settings > Secrets প্যানেলে GitHub টোকেন যুক্ত করুন।',
      });
      return;
    }

    const filename = sanitizeGameFilename(req.body?.filename);
    if (!filename) {
      res.status(400).json({
        error: 'ফাইলের নামটি শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা, হাইফেন (-) বা আন্ডারস্কোর (_) দিয়ে .html শেষে হতে হবে (যেমন: bangla-quiz.html)।',
      });
      return;
    }

    const html = typeof req.body?.html === 'string' ? req.body.html : '';
    const trimmedHtml = html.trim();
    if (!trimmedHtml) {
      res.status(400).json({ error: 'আপলোড করার HTML কনটেন্ট খালি।' });
      return;
    }

    const byteLength = Buffer.byteLength(trimmedHtml, 'utf8');
    if (byteLength > MAX_GITHUB_GAME_BYTES) {
      res.status(413).json({
        error: `ফাইলটি অনেক বড় (${Math.round(byteLength / 1024)} KB)। সর্বোচ্চ সীমা ২০০ KB।`,
      });
      return;
    }

    const safeTitle = String(req.body?.title || filename)
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 80);
    const filePath = `${GITHUB_GAMES_FOLDER}/${filename}`;
    const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodedPath}`;

    try {
      const existing = await fetchGithubFileSha(cfg, filePath);
      if (existing.status === 401 || existing.status === 403) {
        res.status(existing.status).json({
          error: 'GitHub টোকেনের অনুমতি নেই বা মেয়াদ শেষ। Contents: Read and write পারমিশনসহ টোকেন চেক করুন।',
        });
        return;
      }

      const bodyPayload: Record<string, unknown> = {
        message: existing.sha ? `Update game: ${safeTitle}` : `Add game: ${safeTitle}`,
        content: Buffer.from(trimmedHtml, 'utf8').toString('base64'),
        branch: cfg.branch,
      };
      if (existing.sha) {
        bodyPayload.sha = existing.sha;
      }

      const putRes = await fetch(apiUrl, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'proggachorcha-server',
        },
        body: JSON.stringify(bodyPayload),
      });

      if (!putRes.ok) {
        if (putRes.status === 401 || putRes.status === 403) {
          res.status(putRes.status).json({
            error: 'GitHub টোকেনের লেখার অনুমতি নেই (Contents: Read & Write প্রয়োজন)।',
          });
          return;
        }
        if (putRes.status === 404) {
          res.status(404).json({
            error: `GitHub রিপোজিটরি (${cfg.owner}/${cfg.repo}) খুঁজে পাওয়া যায়নি বা টোকেনে অ্যাক্সেস নেই।`,
          });
          return;
        }
        res.status(502).json({
          error: 'GitHub-এ ফাইল সেভ করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।',
        });
        return;
      }

      res.json({
        ok: true,
        filename,
        path: filePath,
        url: `${cfg.pagesBaseUrl}${filename}`,
        updated: Boolean(existing.sha),
      });
    } catch (err) {
      console.error('GitHub game upload error:', err);
      res.status(502).json({ error: 'GitHub সার্ভারে সংযোগ করা যায়নি।' });
    }
  });

  app.post('/api/github/games/delete', requireOwnerAdmin, async (req: AuthedAdminRequest, res: Response) => {
    const cfg = getGithubGamesConfig();
    if (!cfg) {
      res.status(503).json({
        error: 'সার্ভারে GITHUB_GAMES_TOKEN সেট করা নেই।',
      });
      return;
    }

    const filename = sanitizeGameFilename(req.body?.filename);
    if (!filename) {
      res.status(400).json({ error: 'অবৈধ গেম ফাইলের নাম।' });
      return;
    }

    const filePath = `${GITHUB_GAMES_FOLDER}/${filename}`;
    const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodedPath}`;

    try {
      const existing = await fetchGithubFileSha(cfg, filePath);
      if (existing.status === 404 || !existing.sha) {
        res.json({ ok: true, alreadyMissing: true, filename });
        return;
      }
      if (existing.status === 401 || existing.status === 403) {
        res.status(existing.status).json({
          error: 'GitHub টোকেনের অনুমতি নেই বা মেয়াদ শেষ।',
        });
        return;
      }

      const delRes = await fetch(apiUrl, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'proggachorcha-server',
        },
        body: JSON.stringify({
          message: `Delete game: ${filename}`,
          sha: existing.sha,
          branch: cfg.branch,
        }),
      });

      if (delRes.status === 404) {
        res.json({ ok: true, alreadyMissing: true, filename });
        return;
      }
      if (!delRes.ok) {
        res.status(502).json({
          error: 'GitHub থেকে ফাইলটি মুছতে সমস্যা হয়েছে।',
        });
        return;
      }

      res.json({ ok: true, deleted: true, filename });
    } catch (err) {
      console.error('GitHub game delete error:', err);
      res.status(502).json({ error: 'GitHub সার্ভারে সংযোগ করা যায়নি।' });
    }
  });

  // Ensure all unhandled /api/* endpoints return JSON instead of HTML
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'AI সার্ভার রুট পাওয়া যায়নি।' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
