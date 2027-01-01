import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const OWNER_ADMIN_EMAIL = 'nafitheqa@gmail.com';
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const SECONDARY_MODEL = 'gemini-helium';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

interface FirebaseConfigSubset {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): { apiKey: string; projectId: string; firestoreDatabaseId: string } {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseConfigSubset;
    return {
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '',
      projectId: typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '',
      firestoreDatabaseId:
        typeof parsed.firestoreDatabaseId === 'string' && parsed.firestoreDatabaseId.trim()
          ? parsed.firestoreDatabaseId.trim()
          : '(default)',
    };
  } catch {
    return { apiKey: '', projectId: '', firestoreDatabaseId: '(default)' };
  }
}

const FIREBASE_CFG = loadFirebaseConfig();
const FIREBASE_WEB_API_KEY = FIREBASE_CFG.apiKey;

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
    const timer = setTimeout(() => controller.abort(), 2500);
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

  // Strict CORS allowlist (never emit wildcard * with credentials or on authenticated endpoints)
  const EXACT_ALLOWED_ORIGINS = new Set<string>([
    'https://proggachorcha.github.io',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  const envAppUrl = (process.env.APP_URL || '').trim();
  if (envAppUrl) {
    try {
      EXACT_ALLOWED_ORIGINS.add(new URL(envAppUrl).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }

  function isAllowedCorsOrigin(origin: string, req: Request): boolean {
    if (EXACT_ALLOWED_ORIGINS.has(origin)) return true;
    try {
      const parsed = new URL(origin);
      const reqHost = (req.headers.host || '').split(':')[0].toLowerCase();
      if (reqHost && parsed.hostname.toLowerCase() === reqHost) return true;
      if (parsed.protocol === 'https:' && parsed.hostname.toLowerCase().endsWith('.run.app')) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    res.setHeader('Vary', 'Origin');

    const allowed = origin ? isAllowedCorsOrigin(origin, req) : false;
    if (origin && allowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, Accept, Range, X-Requested-With, Cache-Control, Pragma, Origin, X-Pdf-Filename',
    );
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Content-Disposition, Content-Length, Content-Range, Accept-Ranges',
    );
    res.setHeader('Access-Control-Max-Age', '86400');

    if (req.method === 'OPTIONS') {
      if (origin && !allowed) {
        res.status(403).json({ error: 'অননুমোদিত অরিজিন।' });
        return;
      }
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

  app.use(express.json({ limit: '4mb' }));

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
    let validatedImage: { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string } | null = null;
    if (rawBody.image && typeof rawBody.image === 'object') {
      const imgObj = rawBody.image as Record<string, unknown>;
      const mime = typeof imgObj.mimeType === 'string' ? imgObj.mimeType.trim().toLowerCase() : '';
      const rawData = typeof imgObj.data === 'string' ? imgObj.data.trim() : '';
      const cleanBase64 = rawData.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
      if (
        (mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp') &&
        cleanBase64.length > 0 &&
        cleanBase64.length <= 1_400_000 &&
        /^[A-Za-z0-9+/=]+$/.test(cleanBase64)
      ) {
        validatedImage = { mimeType: mime, data: cleanBase64 };
      } else if (rawData || mime) {
        res.status(400).json({
          error: 'ছবিটি বৈধ নয় বা আকার অনেক বড়। অনুগ্রহ করে ১ মেগাবাইটের কম JPG/PNG ছবি দিন।',
        });
        return;
      }
    }

    const rawMessage = typeof rawBody.message === 'string' ? rawBody.message.trim().slice(0, 2000) : '';
    if (!rawMessage && !validatedImage) {
      res.status(400).json({ error: 'অনুগ্রহ করে আপনার প্রশ্ন লিখুন বা একটি ছবি যুক্ত করুন।' });
      return;
    }
    const message =
      rawMessage || 'ছবিতে থাকা প্রশ্ন বা অঙ্কটি বাংলায় ধাপে ধাপে সমাধান ও ব্যাখ্যা করো।';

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
      validatedImage
        ? 'An image of a problem or question is attached. Carefully read every digit, mathematical symbol, Bangla/English text, diagram, and MCQ option from the image first. If solving math or mental ability, show clear step-by-step calculation and an exam-hall shortcut. If any part of the image is blurry or cropped, state what is unclear.'
        : '',
      modeGuidance[mode],
    ]
      .filter(Boolean)
      .join(' ');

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

    const preferredThinking: 'minimal' | 'low' = mode === 'math' && !validatedImage ? 'low' : 'minimal';

    const attempts: Array<{
      model: string;
      thinkingLevel?: 'minimal' | 'low';
      useTools: boolean;
    }> = validatedImage
      ? [
          // Fast multimodal response first: Helium with minimal thinking, then Flash-Lite
          { model: TUTOR_FAST_MODEL, thinkingLevel: 'minimal', useTools: useSearchTool },
          { model: TUTOR_INSTANT_MODEL, useTools: useSearchTool },
          ...(useSearchTool
            ? [{ model: TUTOR_FAST_MODEL, thinkingLevel: 'minimal' as const, useTools: false }]
            : []),
          { model: TUTOR_HEAVY_MODEL, thinkingLevel: 'low' as const, useTools: false },
        ]
      : [
          // Primary: Flash-Lite starts streaming text in ~200-300ms without thinking token pauses
          { model: TUTOR_INSTANT_MODEL, useTools: useSearchTool },
          // Secondary: Helium (with minimal thinking)
          { model: TUTOR_FAST_MODEL, thinkingLevel: preferredThinking, useTools: useSearchTool },
          ...(useSearchTool
            ? [{ model: TUTOR_INSTANT_MODEL, useTools: false }]
            : []),
          { model: TUTOR_HEAVY_MODEL, thinkingLevel: 'low' as const, useTools: false },
        ];

    const interactionInput: Parameters<GoogleGenAI['interactions']['create']>[0]['input'] =
      validatedImage
        ? [
            {
              type: 'image',
              mime_type: validatedImage.mimeType,
              data: validatedImage.data,
            },
            {
              type: 'text',
              text: composedInput,
            },
          ]
        : composedInput;

    let delivered = false;
    let lastError: unknown = null;

    for (let i = 0; i < attempts.length; i++) {
      const att = attempts[i];
      if (abortController.signal.aborted) break;
      let emittedText = false;

      try {
        const payload: Parameters<GoogleGenAI['interactions']['create']>[0] & { stream: true } = {
          model: att.model,
          input: interactionInput,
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

  // 2a. Generate a Bengali BCS blog post draft for admin approval (never auto-published)
  app.post('/api/ai/blog-generate', requireOwnerAdmin, async (req: AuthedAdminRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'সার্ভারে GEMINI_API_KEY সেট করা নেই। Settings > Secrets প্যানেলে API কী যুক্ত করুন।',
      });
      return;
    }

    const ALLOWED_BLOG_CATS = [
      'বিসিএস গাইড',
      'সাম্প্রতিক তথ্য',
      'গণিত ট্রিকস',
      'ইংরেজি ও বাংলা',
      'বিজ্ঞান ও আইসিটি',
      'পরীক্ষার নোটিশ',
      'অন্যান্য',
    ];

    const AUTO_BLOG_IDEAS: Array<{ category: string; focus: string; search: boolean }> = [
      { category: 'সাম্প্রতিক তথ্য', focus: 'বাংলাদেশ ও আন্তর্জাতিক সাম্প্রতিক গুরুত্বপূর্ণ সাধারণ জ্ঞান সারাংশ (বিসিএস প্রিলি স্পেশাল)', search: true },
      { category: 'বিসিএস গাইড', focus: 'বিসিএস প্রিলিমিনারি প্রস্তুতিতে শেষ মুহূর্তের রিভিশন কৌশল ও সময় ব্যবস্থাপনা', search: false },
      { category: 'গণিত ট্রিকস', focus: 'বিসিএস গণিতে বারবার আসা শর্টকাট সূত্র ও পরীক্ষার হলে দ্রুত সমাধানের টেকনিক', search: false },
      { category: 'ইংরেজি ও বাংলা', focus: 'বিসিএস ইংরেজি গ্রামার ও বাংলা ব্যাকরণের সর্বাধিক বিভ্রান্তিকর নিয়ম ও মনে রাখার ছন্দ', search: false },
      { category: 'বিজ্ঞান ও আইসিটি', focus: 'দৈনন্দিন বিজ্ঞান ও কম্পিউটার-তথ্যপ্রযুক্তি থেকে বিসিএস প্রিলিতে কমন পাওয়ার মতো গুরুত্বপূর্ণ নোট', search: false },
      { category: 'বিসিএস গাইড', focus: 'বাংলাদেশের সংবিধানের গুরুত্বপূর্ণ অনুচ্ছেদ, সংশোধনী ও সহজে মনে রাখার কৌশল', search: false },
      { category: 'ইংরেজি ও বাংলা', focus: 'মুক্তিযুদ্ধভিত্তিক বাংলা সাহিত্য, উপন্যাস ও গুরুত্বপূর্ণ ছদ্মনামের রিভিশন তালিকা', search: false },
      { category: 'পরীক্ষার নোটিশ', focus: 'সাম্প্রতিক বিসিএস ও পিএসসি সংক্রান্ত গুরুত্বপূর্ণ আপডেট ও পরীক্ষার্থীদের করণীয়', search: true },
    ];

    const rawBody = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const requestedCat = String(rawBody.category || '').trim().slice(0, 80);
    const topic = String(rawBody.topic || '').trim().slice(0, 200);
    const existingTitles = Array.isArray(rawBody.existingTitles)
      ? rawBody.existingTitles.slice(0, 35).map((t) => String(t || '').trim().slice(0, 140)).filter(Boolean)
      : [];
    const autoMode = Boolean(rawBody.autoMode);

    let chosenCategory = ALLOWED_BLOG_CATS.includes(requestedCat) ? requestedCat : '';
    let chosenFocus = topic;
    let useWebSearch = Boolean(rawBody.useWebSearch);

    if (!chosenFocus) {
      const existingLower = existingTitles.map((t) => t.toLowerCase());
      const pool = chosenCategory
        ? AUTO_BLOG_IDEAS.filter((idea) => idea.category === chosenCategory)
        : AUTO_BLOG_IDEAS;
      const candidates = pool.length ? pool : AUTO_BLOG_IDEAS;
      const rotated = candidates[Math.floor(Date.now() / 86_400_000) % candidates.length];
      const fresh =
        candidates.find((idea) => {
          const keywords = idea.focus.split(' ').slice(0, 3).join(' ').toLowerCase();
          return !existingLower.some((t) => t.includes(keywords));
        }) || rotated;
      chosenCategory = chosenCategory || fresh.category;
      chosenFocus = fresh.focus;
      if (fresh.search || autoMode) {
        useWebSearch = useWebSearch || fresh.search;
      }
    } else if (!chosenCategory) {
      chosenCategory = /সাম্প্রতিক|বাজেট|পুরস্কার|সম্মেলন|খেলা|আন্তর্জাতিক|নির্বাচন/.test(chosenFocus)
        ? 'সাম্প্রতিক তথ্য'
        : /গণিত|শতকরা|সুদ|অনুপাত|জ্যামিতি|ত্রিকোণমিতি|বীজগণিত/.test(chosenFocus)
          ? 'গণিত ট্রিকস'
          : /ইংরেজি|english|preposition|grammar|বাংলা|ব্যাকরণ|সাহিত্য|বাগধারা/i.test(chosenFocus)
            ? 'ইংরেজি ও বাংলা'
            : /বিজ্ঞান|কম্পিউটার|আইসিটি|ict|প্রযুক্তি/i.test(chosenFocus)
              ? 'বিজ্ঞান ও আইসিটি'
              : /নোটিশ|psc|বিসিএস সার্কুলার|পরীক্ষার তারিখ/i.test(chosenFocus)
                ? 'পরীক্ষার নোটিশ'
                : 'বিসিএস গাইড';
    }

    if (chosenCategory === 'সাম্প্রতিক তথ্য' || chosenCategory === 'পরীক্ষার নোটিশ') {
      useWebSearch = true;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    let newsDigest = '';
    if (useWebSearch) {
      try {
        const liveHeadlines = await fetchLiveCurrentAffairsNews(chosenFocus);
        newsDigest = liveHeadlines
          .slice(0, 12)
          .map((h, i) => `[S${i + 1}] ${h.title} (${h.pubDate || todayIso})`)
          .join('\n');
      } catch {
        newsDigest = '';
      }
    }

    const systemInstruction = [
      `Today's date is ${todayIso}. You are the senior Bengali editorial writer for "প্রজ্ঞাচর্চা", a Bangladesh BCS exam preparation app.`,
      'Write a crisp, genuinely helpful, exam-focused blog article in natural, accurate Bengali using clean Markdown formatting (`##` headings, bullet points, bold key terms, short readable paragraphs, and a quick practice tip or 2-3 rapid mini-MCQ self-check at the end).',
      'Do NOT include conversational filler, greetings to an admin, or meta commentary.',
      'Aim for roughly 450 to 800 words — concise, high-yield, easy to scan on mobile.',
      useWebSearch
        ? 'Use Google Search (`google_search` tool) and the provided recent news headlines to verify dates, names, awards, and current facts. Clearly note the month/year of facts. Never fabricate URLs or unverified statistics.'
        : 'Ensure all BCS facts, formulas, grammar rules, and historical dates are accurate.',
      'Do NOT repeat or closely paraphrase any title in existingTitles.',
      'Also generate a short ASCII lowercase slug matching `^[a-z0-9-]+$` (e.g. `bcs-math-shortcuts`).',
      'CRITICAL: Return ONLY a valid JSON object matching this exact schema:',
      '{"title":"...","slug":"...","excerpt":"...","body":"..."}',
    ].join(' ');

    try {
      // Fast-first cascade (Flash-Lite -> Helium, zero slow thinking overhead)
      const blogAttempts: Array<{ model: string; keepTools: boolean }> = useWebSearch
        ? [
            { model: FALLBACK_MODEL, keepTools: true },
            { model: SECONDARY_MODEL, keepTools: true },
            { model: FALLBACK_MODEL, keepTools: false },
          ]
        : [
            { model: FALLBACK_MODEL, keepTools: false },
            { model: SECONDARY_MODEL, keepTools: false },
          ];

      const blogSchema = {
        type: 'object',
        properties: {
          title: { type: 'string' },
          slug: { type: 'string' },
          excerpt: { type: 'string' },
          body: { type: 'string' },
        },
        required: ['title', 'slug', 'excerpt', 'body'],
      };

      const promptInput =
        `Write a high-yield BCS preparation blog post in Bengali as of ${todayIso}.` +
        `\nCategory: ${chosenCategory}` +
        `\nTopic / Focus: ${chosenFocus}` +
        (newsDigest ? `\n\nRecent verified news headlines:\n${newsDigest}` : '') +
        (existingTitles.length > 0
          ? `\n\nAvoid duplicating these existing blog post titles:\n${existingTitles.join('\n')}`
          : '');

      let interaction: NonStreamInteraction | null = null;
      let lastBlogErr: unknown = null;
      for (let i = 0; i < blogAttempts.length; i++) {
        const att = blogAttempts[i];
        try {
          const reqPayload: Parameters<GoogleGenAI['interactions']['create']>[0] = {
            model: att.model,
            input: promptInput,
            system_instruction: systemInstruction,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: blogSchema,
            },
            store: false,
            stream: false,
          };
          if (att.keepTools) {
            reqPayload.tools = [{ type: 'google_search' }];
          }
          interaction = (await ai.interactions.create(reqPayload)) as NonStreamInteraction;
          break;
        } catch (err) {
          lastBlogErr = err;
          const status = Number((err as { status?: number })?.status) || 0;
          const msg = String((err as { message?: string })?.message || err || '');
          const retryable =
            status === 429 ||
            status === 503 ||
            status === 500 ||
            status === 404 ||
            status === 400 ||
            /429|503|RESOURCE_EXHAUSTED|UNAVAILABLE|too_many_requests|NOT_FOUND/i.test(msg);
          if (!retryable || i === blogAttempts.length - 1) throw err;
        }
      }
      if (!interaction) throw lastBlogErr || new Error('AI response unavailable');

      const groundedSources = useWebSearch ? extractGroundedWebSources(interaction) : [];
      const parsed = parseJsonSafe<{
        title?: string;
        slug?: string;
        excerpt?: string;
        body?: string;
      }>(interaction.output_text || '', {});

      const title = String(parsed.title || '').trim().slice(0, 175);
      let body = String(parsed.body || '').trim().slice(0, 58000);
      if (!body || body.length < 120) {
        const fallbackRaw = String(interaction.output_text || '').trim();
        if (fallbackRaw.length >= 120 && !fallbackRaw.startsWith('{')) {
          body = fallbackRaw.slice(0, 58000);
        }
      }
      if (!body) {
        res.status(502).json({ error: 'AI পর্যাপ্ত লেখা তৈরি করতে পারেনি। আবার চেষ্টা করুন।' });
        return;
      }

      if (groundedSources.length > 0 && !/তথ্যসূত্র/.test(body)) {
        const srcLines = groundedSources
          .slice(0, 4)
          .map((s) => `- [${s.title}](${s.url})`)
          .join('\n');
        body = `${body}\n\n## তথ্যসূত্র\n${srcLines}`.slice(0, 59500);
      }

      const cleanSlugBase = String(parsed.slug || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 70);
      const uniqueSuffix = Math.random().toString(36).slice(2, 7);
      const slug = `ai-draft-${cleanSlugBase || 'bcs-post'}-${uniqueSuffix}`
        .replace(/-+/g, '-')
        .slice(0, 115);

      const excerptRaw = String(parsed.excerpt || '')
        .replace(/[#>*_`~]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const finalTitle =
        title ||
        body
          .split('\n')
          .map((l) => l.replace(/[#>*_`~]+/g, '').trim())
          .find(Boolean)
          ?.slice(0, 175) ||
        chosenFocus.slice(0, 120);

      res.json({
        draft: {
          title: finalTitle,
          slug,
          category: chosenCategory,
          excerpt: excerptRaw.slice(0, 390),
          body,
        },
        sources: groundedSources.slice(0, 5),
        generatedAtMs: Date.now(),
      });
    } catch (err) {
      console.error('AI blog generate error:', err);
      const mapped = mapGeminiErrorMessage(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 2b. Generate structured Bengali e-book / study note content for Digital Store PDF creation
  app.post('/api/ai/store-pdf-ebook', requireOwnerAdmin, async (req: AuthedAdminRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'সার্ভারে GEMINI_API_KEY সেট করা নেই। Settings > Secrets প্যানেলে API কী যুক্ত করুন।',
      });
      return;
    }

    const rawBody = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const topic = String(rawBody.topic || '').trim().slice(0, 140);
    const title = String(rawBody.title || topic || 'বিসিএস স্পেশাল নোট').trim().slice(0, 120);
    const instructions = String(rawBody.instructions || '').trim().slice(0, 800);
    const chapterCount = Math.max(2, Math.min(6, Math.floor(Number(rawBody.chapterCount) || 4)));
    const mcqCount = Math.max(0, Math.min(15, Math.floor(Number(rawBody.mcqCount) || 8)));
    const includeShortcuts = rawBody.includeShortcuts !== false;
    const useWebSearch = Boolean(rawBody.useWebSearch);

    if (!topic && !instructions && !title) {
      res.status(400).json({ error: 'PDF তৈরির জন্য অন্তত বিষয় বা নির্দেশনা লিখুন।' });
      return;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const systemInstruction = [
      `Today is ${todayIso}. You are an elite Bangladesh BCS & Government Job exam author writing premium commercial study guides in clean, formal, exam-ready Bengali.`,
      'Create a structured, high-yield study e-book with accurate facts, concise memory tricks, and clear explanations.',
      'Avoid filler or generic fluff—every bullet point should contain concrete dates, articles, formulas, names, rules, or exam facts.',
      includeShortcuts
        ? 'Include a practical Bengali memory trick or shortcut formula in each chapter.'
        : 'Keep shortcutTip empty string unless essential.',
      'CRITICAL: Return ONLY a valid JSON object adhering strictly to the schema.',
    ].join(' ');

    const promptText = [
      `Book Title suggestion: ${title}`,
      topic ? `Subject/Category: ${topic}` : '',
      instructions ? `Author Instructions / Syllabus Focus: ${instructions}` : '',
      `Required structure: Exactly ${chapterCount} rich chapters (each with 4-6 factual summaryPoints and 3-5 keyFacts pairs) plus ${mcqCount} high-yield BCS-standard 4-option MCQs with explanations.`,
      'Also generate a persuasive 2-sentence store product description in Bengali and 4 concise highlights for buyers.',
    ]
      .filter(Boolean)
      .join('\n');

    const responseSchema = {
      type: 'object',
      properties: {
        bookTitle: { type: 'string' },
        subtitle: { type: 'string' },
        topic: { type: 'string' },
        description: { type: 'string' },
        highlights: { type: 'array', items: { type: 'string' } },
        chapters: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              heading: { type: 'string' },
              summaryPoints: { type: 'array', items: { type: 'string' } },
              keyFacts: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    detail: { type: 'string' },
                  },
                  required: ['label', 'detail'],
                },
              },
              shortcutTip: { type: 'string' },
            },
            required: ['heading', 'summaryPoints', 'keyFacts', 'shortcutTip'],
          },
        },
        mcqs: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              q: { type: 'string' },
              opts: { type: 'array', items: { type: 'string' } },
              ans: { type: 'integer' },
              exp: { type: 'string' },
            },
            required: ['q', 'opts', 'ans', 'exp'],
          },
        },
      },
      required: ['bookTitle', 'subtitle', 'topic', 'description', 'highlights', 'chapters', 'mcqs'],
    };

    try {
      const ebookAttempts: Array<{ model: string; keepTools: boolean }> = useWebSearch
        ? [
            { model: FALLBACK_MODEL, keepTools: true },
            { model: SECONDARY_MODEL, keepTools: true },
            { model: FALLBACK_MODEL, keepTools: false },
            { model: SECONDARY_MODEL, keepTools: false },
          ]
        : [
            { model: FALLBACK_MODEL, keepTools: false },
            { model: SECONDARY_MODEL, keepTools: false },
          ];

      let interaction: NonStreamInteraction | null = null;
      let lastEbookErr: unknown = null;
      for (let i = 0; i < ebookAttempts.length; i++) {
        const att = ebookAttempts[i];
        try {
          const reqPayload: Parameters<GoogleGenAI['interactions']['create']>[0] = {
            model: att.model,
            input: promptText,
            system_instruction: systemInstruction,
            ...(att.keepTools ? { tools: [{ type: 'google_search' }] } : {}),
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: responseSchema,
            },
            store: false,
            stream: false,
          };
          interaction = (await ai.interactions.create(reqPayload)) as NonStreamInteraction;
          break;
        } catch (err) {
          lastEbookErr = err;
          const status = Number((err as { status?: number })?.status) || 0;
          const msg = String((err as { message?: string })?.message || err || '');
          const retryable =
            status === 429 ||
            status === 503 ||
            status === 500 ||
            status === 404 ||
            (status === 400 && att.keepTools) ||
            /429|503|RESOURCE_EXHAUSTED|UNAVAILABLE|too_many_requests|NOT_FOUND/i.test(msg);
          if (!retryable || i === ebookAttempts.length - 1) {
            throw err;
          }
          console.log(`AI PDF eBook attempt on ${att.model} failed (${status}), trying next`);
        }
      }

      if (!interaction) {
        throw lastEbookErr || new Error('AI response empty');
      }

      const parsed = parseJsonSafe<Record<string, unknown>>(interaction.output_text || '', {});
      const rawChapters = Array.isArray(parsed.chapters) ? parsed.chapters : [];
      const chapters = rawChapters
        .slice(0, 8)
        .map((ch: unknown, idx: number) => {
          const rec = ch && typeof ch === 'object' ? (ch as Record<string, unknown>) : {};
          const heading = String(rec.heading || `অধ্যায় ${idx + 1}`).trim().slice(0, 140);
          const summaryPoints = Array.isArray(rec.summaryPoints)
            ? rec.summaryPoints
                .map((p) => String(p ?? '').trim().slice(0, 450))
                .filter(Boolean)
                .slice(0, 10)
            : [];
          const keyFacts = Array.isArray(rec.keyFacts)
            ? rec.keyFacts
                .map((kf: unknown) => {
                  const f = kf && typeof kf === 'object' ? (kf as Record<string, unknown>) : {};
                  return {
                    label: String(f.label ?? '').trim().slice(0, 80),
                    detail: String(f.detail ?? '').trim().slice(0, 260),
                  };
                })
                .filter((f) => f.label && f.detail)
                .slice(0, 8)
            : [];
          const shortcutTip = String(rec.shortcutTip || '').trim().slice(0, 450);
          if (!heading || (summaryPoints.length === 0 && keyFacts.length === 0)) return null;
          return { heading, summaryPoints, keyFacts, shortcutTip };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const rawMcqs = Array.isArray(parsed.mcqs) ? parsed.mcqs : [];
      const mcqs = rawMcqs
        .slice(0, 20)
        .map((m: unknown) => {
          const rec = m && typeof m === 'object' ? (m as Record<string, unknown>) : {};
          const q = String(rec.q || '').trim().slice(0, 1000);
          const opts = Array.isArray(rec.opts)
            ? rec.opts.map((o) => String(o ?? '').trim().slice(0, 240)).filter(Boolean).slice(0, 4)
            : [];
          if (!q || opts.length !== 4) return null;
          const ans = Math.max(0, Math.min(3, Math.floor(Number(rec.ans) || 0)));
          const exp = String(rec.exp || '').trim().slice(0, 1200);
          return { q, opts: opts as [string, string, string, string], ans, exp };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (chapters.length === 0 && mcqs.length === 0) {
        res.status(502).json({ error: 'AI থেকে পর্যাপ্ত নোট তৈরি হয়নি। বিষয়টি আরেকটু স্পষ্ট করে আবার চেষ্টা করুন।' });
        return;
      }

      const highlights = Array.isArray(parsed.highlights)
        ? parsed.highlights
            .map((h) => String(h ?? '').trim().slice(0, 140))
            .filter(Boolean)
            .slice(0, 6)
        : [];

      res.json({
        ebook: {
          bookTitle: String(parsed.bookTitle || title).trim().slice(0, 120) || title,
          subtitle: String(parsed.subtitle || 'বিসিএস ও সরকারি চাকরির প্রিমিয়াম নোট').trim().slice(0, 180),
          topic: String(parsed.topic || topic || 'সাধারণ প্রস্তুতি').trim().slice(0, 80),
          description: String(parsed.description || '').trim().slice(0, 1000),
          highlights,
          chapters,
          mcqs,
        },
        generatedAtMs: Date.now(),
      });
    } catch (err) {
      console.error('Store AI PDF eBook generate error:', err);
      const mapped = mapGeminiErrorMessage(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 2c. Generate sales description, highlights and SEO tags for Digital Store products
  app.post('/api/ai/store-description', requireOwnerAdmin, async (req: AuthedAdminRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'সার্ভারে GEMINI_API_KEY সেট করা নেই। Settings > Secrets প্যানেলে API কী যুক্ত করুন।',
      });
      return;
    }

    const rawBody = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const title = String(rawBody.title || '').trim().slice(0, 140);
    const topic = String(rawBody.topic || '').trim().slice(0, 100);
    const type = String(rawBody.type || 'pdf').trim();

    if (!title && !topic) {
      res.status(400).json({ error: 'প্রোডাক্টের নাম বা বিষয় দিন।' });
      return;
    }

    const systemInstruction = [
      'You are an expert copywriter and e-commerce marketer for an elite Bangladesh BCS & Government Job coaching platform.',
      'Write persuasive, professional, sales-oriented Bengali copy that motivates candidates to unlock the study material or course.',
      'CRITICAL: Return ONLY a valid JSON object adhering strictly to the requested schema.',
    ].join(' ');

    const promptText = [
      `Product Title: ${title}`,
      `Category / Topic: ${topic}`,
      `Product Type: ${type === 'animation_bundle' ? 'Animated Course / HTML Lessons' : 'PDF Study Guide Note'}`,
      'Generate: 1) A compelling 2-sentence sales description in Bengali, 2) Exactly 4 concise bullet highlights, 3) 5-6 comma-separated SEO tags for students.',
    ].join('\n');

    const responseSchema = {
      type: 'object',
      properties: {
        description: { type: 'string' },
        highlights: { type: 'array', items: { type: 'string' } },
        seoTags: { type: 'string' },
      },
      required: ['description', 'highlights', 'seoTags'],
    };

    try {
      const interaction = await runInteractionFastWithFallback(ai, {
        input: promptText,
        system_instruction: systemInstruction,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: responseSchema,
        },
        store: false,
      });

      const parsed = parseJsonSafe<Record<string, unknown>>(interaction.output_text || '', {});
      const description = String(parsed.description || '').trim().slice(0, 800);
      const highlights = Array.isArray(parsed.highlights)
        ? parsed.highlights.map((h) => String(h ?? '').trim().slice(0, 120)).filter(Boolean).slice(0, 4)
        : [];
      const seoTags = String(parsed.seoTags || '').trim().slice(0, 300);

      res.json({
        description: description || `${title} — বিসিএস ও সরকারি চাকরির প্রস্তুতিতে চূড়ান্ত সাফল্য অর্জনে অপরিহার্য ও পরীক্ষিত গাইডবই।`,
        highlights: highlights.length > 0 ? highlights : ['১০০% মানসম্মত ও নির্ভুল কনটেন্ট', 'পরীক্ষার শেষ মুহূর্তের রিভিশন উপযোগী', 'সহজবোধ্য শর্টকাট ও ব্যাখ্যা', 'মোবাইল ও প্রিন্ট ফ্রেন্ডলি'],
        seoTags: seoTags || `${topic}, bcs preparation, bcs pdf notes, bangladesh jobs`,
        generatedAtMs: Date.now(),
      });
    } catch (err) {
      console.error('Store AI description error:', err);
      const mapped = mapGeminiErrorMessage(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 2d. Fast AI Auto-Fill for complete Digital Store PDF packaging (approval flow)
  app.post('/api/ai/store-autofill', requireOwnerAdmin, async (req: AuthedAdminRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'সার্ভারে GEMINI_API_KEY সেট করা নেই।',
      });
      return;
    }

    const rawBody = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const mode = String(rawBody.mode || 'big_bank').trim() === 'recent_special' ? 'recent_special' : 'big_bank';
    const mcqCount = Math.max(1, Math.min(1000, Math.round(Number(rawBody.mcqCount) || (mode === 'recent_special' ? 100 : 200))));
    const subjects = Array.isArray(rawBody.subjects)
      ? rawBody.subjects.map((s) => String(s ?? '').trim().slice(0, 60)).filter(Boolean).slice(0, 8)
      : [];
    const sampleQuestions = Array.isArray(rawBody.sampleQuestions)
      ? rawBody.sampleQuestions.map((s) => String(s ?? '').trim().slice(0, 140)).filter(Boolean).slice(0, 6)
      : [];
    const customHint = String(rawBody.customHint || '').trim().slice(0, 240);

    const systemInstruction = [
      'You are an expert product packager for a Bangladesh BCS & Government Job study store.',
      'Return ONLY a single valid JSON object matching the schema.',
      'All text fields (except seoTags) must be in crisp, polished, natural Bengali suitable for a premium e-book cover and store listing.',
    ].join(' ');

    const promptText = [
      `Bundle Type: ${mode === 'recent_special' ? 'Special / Recent Update AI-Curated MCQ PDF' : 'Mega Question Bank MCQ PDF'}`,
      `Total MCQs: ${mcqCount}`,
      `Subjects: ${subjects.length > 0 ? subjects.join(', ') : 'সমন্বিত বিসিএস প্রস্তুতি'}`,
      customHint ? `Admin Focus Note: ${customHint}` : '',
      sampleQuestions.length > 0 ? `Sample Questions Inside:\n- ${sampleQuestions.join('\n- ')}` : '',
      'Generate:',
      '- title: Attractive Bengali PDF book title (max 58 chars, do NOT put random emojis)',
      '- subtitle: Short cover subtitle (max 68 chars)',
      '- topic: Concise Bengali category/badge tag (max 32 chars)',
      '- description: Persuasive 2-sentence Bengali sales description mentioning the MCQ count',
      '- highlights: Exactly 4 short Bengali bullet points (each max 64 chars)',
      '- priceBdt: Realistic student-friendly BDT price (50-150 MCQ: 49-99, 200-300 MCQ: 99-149, 400-500 MCQ: 149-199)',
      '- originalPriceBdt: Discounted comparison price (higher than priceBdt, e.g., 149-399)',
      '- durationDays: 365',
      '- seoTags: 5-6 comma-separated search tags',
    ]
      .filter(Boolean)
      .join('\n');

    const responseSchema = {
      type: 'object',
      properties: {
        title: { type: 'string' },
        subtitle: { type: 'string' },
        topic: { type: 'string' },
        description: { type: 'string' },
        highlights: { type: 'array', items: { type: 'string' } },
        priceBdt: { type: 'integer' },
        originalPriceBdt: { type: 'integer' },
        durationDays: { type: 'integer' },
        seoTags: { type: 'string' },
      },
      required: ['title', 'subtitle', 'topic', 'description', 'highlights', 'priceBdt', 'originalPriceBdt', 'durationDays'],
    };

    try {
      const models = [FALLBACK_MODEL, SECONDARY_MODEL];
      let interaction: { output_text?: string } | null = null;
      let lastErr: unknown = null;
      for (const model of models) {
        try {
          interaction = await ai.interactions.create({
            model,
            input: promptText,
            system_instruction: systemInstruction,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: responseSchema,
            },
            store: false,
          });
          if (interaction?.output_text) break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (!interaction?.output_text) {
        throw lastErr || new Error('Empty AI autofill output');
      }

      const parsed = parseJsonSafe<Record<string, unknown>>(interaction.output_text, {});
      const defaultPrice =
        mcqCount >= 400 ? 179 : mcqCount >= 300 ? 149 : mcqCount >= 200 ? 119 : mcqCount >= 100 ? 79 : 49;
      const priceBdt = Math.max(0, Math.min(5000, Math.round(Number(parsed.priceBdt) || defaultPrice)));
      const rawOriginal = Math.round(Number(parsed.originalPriceBdt) || priceBdt * 2);
      const originalPriceBdt = rawOriginal > priceBdt ? Math.min(10000, rawOriginal) : priceBdt + 80;
      const durationRaw = Math.round(Number(parsed.durationDays));
      const durationDays = Number.isFinite(durationRaw) && durationRaw >= 0 ? Math.min(3650, durationRaw) : 365;
      const highlights = Array.isArray(parsed.highlights)
        ? parsed.highlights.map((h) => String(h ?? '').trim().slice(0, 90)).filter(Boolean).slice(0, 4)
        : [];

      const fallbackTitle =
        mode === 'recent_special'
          ? `স্পেশাল সাম্প্রতিক ও AI সাজেশন (${mcqCount} MCQ)`
          : `${subjects[0] || 'বিসিএস সমন্বিত'} মেগা সাজেশন (${mcqCount} MCQ)`;

      res.json({
        autoFill: {
          title: String(parsed.title || fallbackTitle).trim().slice(0, 90),
          subtitle: String(parsed.subtitle || 'বাছাইকৃত প্রশ্ন, নির্ভুল সমাধান ও দ্রুত রিভিশন নোট').trim().slice(0, 110),
          topic: String(parsed.topic || (mode === 'recent_special' ? 'রিসেন্ট স্পেশাল' : subjects[0] || 'পূর্ণাঙ্গ সাজেশন')).trim().slice(0, 60),
          description: String(
            parsed.description ||
              `মোট ${mcqCount}টি বাছাইকৃত MCQ ও সমাধান সংকলিত প্রিমিয়াম A4 PDF গাইড বই — পরীক্ষার চূড়ান্ত প্রস্তুতিতে সহায়ক।`,
          )
            .trim()
            .slice(0, 800),
          highlights:
            highlights.length > 0
              ? highlights
              : [
                  `মোট ${mcqCount}টি বাছাইকৃত MCQ`,
                  'প্রতিটি প্রশ্নের নির্ভুল সমাধান ও ব্যাখ্যা',
                  'প্রিন্ট ও মোবাইল রিডিং উপযোগী A4 PDF',
                  'দ্রুত রিভিশনের জন্য গোছানো সাজেশন',
                ],
          priceBdt,
          originalPriceBdt,
          durationDays,
          seoTags: String(parsed.seoTags || 'bcs preparation, bcs pdf, mcq suggestion').trim().slice(0, 300),
        },
        generatedAtMs: Date.now(),
      });
    } catch (err) {
      console.error('Store AI autofill error:', err);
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

  // 4. GitHub Digital Store PDF Storage
  // Uses GitHub Release Assets for streaming binary uploads/downloads (up to GitHub's 2 GB per-file max,
  // no artificial 20 MB cap and no base64 memory bloat). Keeps full backward compatibility with legacy Contents API paths.
  const GITHUB_RELEASE_MAX_PDF_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB (GitHub Release Asset platform max)
  const SAFE_PDF_FILE_RE = /^[a-z0-9][a-z0-9._-]{0,95}\.pdf$/;
  const SAFE_PDF_FOLDER_RE = /^[a-zA-Z0-9][a-zA-Z0-9._\-/]{0,80}$/;
  const SAFE_RELEASE_TAG_RE = /^[a-zA-Z0-9._-]{1,64}$/;
  const SAFE_PRODUCT_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

  function getGithubPdfConfig(): {
    token: string;
    owner: string;
    repo: string;
    branch: string;
    folder: string;
    releaseTag: string;
  } | null {
    const token = (process.env.GITHUB_PDF_TOKEN || process.env.GITHUB_GAMES_TOKEN || '').trim();
    const owner = (process.env.GITHUB_PDF_OWNER || GITHUB_GAMES_OWNER || 'proggachorcha').trim();
    const repo = (process.env.GITHUB_PDF_REPO || GITHUB_GAMES_REPO || 'bcs-animations').trim();
    const branch = (process.env.GITHUB_PDF_BRANCH || GITHUB_GAMES_BRANCH || 'main').trim();
    const rawFolder = (process.env.GITHUB_PDF_FOLDER || 'store-pdfs').trim().replace(/^\/+|\/+$/g, '');
    const rawTag = (process.env.GITHUB_PDF_RELEASE_TAG || 'store-pdfs-v1').trim();
    if (!token) return null;
    if (
      !SAFE_REPO_PART_RE.test(owner) ||
      !SAFE_REPO_PART_RE.test(repo) ||
      !SAFE_REPO_PART_RE.test(branch) ||
      !SAFE_PDF_FOLDER_RE.test(rawFolder) ||
      !SAFE_RELEASE_TAG_RE.test(rawTag) ||
      rawFolder.includes('..')
    ) {
      return null;
    }
    return { token, owner, repo, branch, folder: rawFolder, releaseTag: rawTag };
  }

  function sanitizePdfFilename(raw: unknown): string | null {
    const cleaned = String(raw || '').trim().toLowerCase();
    if (!SAFE_PDF_FILE_RE.test(cleaned)) return null;
    return cleaned;
  }

  function parseReleaseAssetRef(rawPath: unknown): { assetId: string; filename: string } | null {
    const str = String(rawPath || '').trim();
    const match = /^release:(\d{1,20}):([a-z0-9][a-z0-9._-]{0,95}\.pdf)$/i.exec(str);
    if (!match) return null;
    return { assetId: match[1], filename: match[2].toLowerCase() };
  }

  function sanitizePdfRelativePath(rawPath: unknown, fallbackFolder: string): string | null {
    const str = String(rawPath || '').trim().replace(/^\/+/, '');
    if (!str || str.includes('..') || str.includes('\\')) return null;
    const parts = str.split('/').filter(Boolean);
    if (parts.length === 1) {
      const f = sanitizePdfFilename(parts[0]);
      return f ? `${fallbackFolder}/${f}` : null;
    }
    const last = sanitizePdfFilename(parts[parts.length - 1]);
    if (!last) return null;
    const dir = parts.slice(0, -1).join('/');
    if (!SAFE_PDF_FOLDER_RE.test(dir)) return null;
    return `${dir}/${last}`;
  }

  function buildContentDisposition(filename: string, inline: boolean): string {
    const safeAscii = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const mode = inline ? 'inline' : 'attachment';
    return `${mode}; filename="${safeAscii}"; filename*=UTF-8''${encodeURIComponent(safeAscii)}`;
  }

  function githubHeaders(token: string, accept = 'application/vnd.github+json'): Record<string, string> {
    return {
      Authorization: `Bearer ${token}`,
      Accept: accept,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'proggachorcha-server',
    };
  }

  async function ensureStorePdfRelease(cfg: {
    token: string;
    owner: string;
    repo: string;
    branch: string;
    releaseTag: string;
  }): Promise<{ ok: true; id: number; uploadBaseUrl: string } | { ok: false; status: number; error: string }> {
    const base = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`;
    const tagRes = await fetch(`${base}/releases/tags/${encodeURIComponent(cfg.releaseTag)}`, {
      method: 'GET',
      headers: githubHeaders(cfg.token),
    });

    if (tagRes.ok) {
      const data = (await tagRes.json()) as { id?: number; upload_url?: string };
      if (data.id) {
        const uploadBaseUrl = (data.upload_url || `https://uploads.github.com/repos/${cfg.owner}/${cfg.repo}/releases/${data.id}/assets`).replace(/\{.*$/, '');
        return { ok: true, id: data.id, uploadBaseUrl };
      }
    }

    if (tagRes.status === 401 || tagRes.status === 403) {
      return {
        ok: false,
        status: tagRes.status,
        error: 'GitHub টোকেনের অনুমতি নেই বা মেয়াদ শেষ। Contents: Read and write পারমিশনসহ টোকেন চেক করুন।',
      };
    }

    if (tagRes.status !== 404) {
      return {
        ok: false,
        status: 502,
        error: 'GitHub রিলিজ স্টোরেজ যাচাই করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।',
      };
    }

    // Create the dedicated release container automatically on first upload
    const createRes = await fetch(`${base}/releases`, {
      method: 'POST',
      headers: {
        ...githubHeaders(cfg.token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        tag_name: cfg.releaseTag,
        target_commitish: cfg.branch,
        name: 'Digital Store PDFs',
        body: 'Server-managed PDF storage for Digital Store (supports large files up to 2 GB per asset).',
        draft: false,
        prerelease: false,
      }),
    });

    if (!createRes.ok) {
      if (createRes.status === 401 || createRes.status === 403) {
        return {
          ok: false,
          status: createRes.status,
          error: 'GitHub টোকেনের লেখার অনুমতি নেই (Contents: Read and write প্রয়োজন)।',
        };
      }
      if (createRes.status === 404) {
        return {
          ok: false,
          status: 404,
          error: `GitHub রিপোজিটরি (${cfg.owner}/${cfg.repo}) খুঁজে পাওয়া যায়নি বা টোকেনে অ্যাক্সেস নেই।`,
        };
      }
      const errTxt = await createRes.text().catch(() => '');
      return {
        ok: false,
        status: 502,
        error: errTxt.includes('Repository is empty')
          ? 'GitHub রিপোজিটরিটি সম্পূর্ণ খালি — কমপক্ষে একটি ফাইল (যেমন README.md) থাকা প্রয়োজন।'
          : 'GitHub রিলিজ স্টোরেজ তৈরি করা যায়নি।',
      };
    }

    const created = (await createRes.json()) as { id?: number; upload_url?: string };
    if (!created.id) {
      return { ok: false, status: 502, error: 'GitHub রিলিজ আইডি পাওয়া যায়নি।' };
    }
    const uploadBaseUrl = (created.upload_url || `https://uploads.github.com/repos/${cfg.owner}/${cfg.repo}/releases/${created.id}/assets`).replace(/\{.*$/, '');
    return { ok: true, id: created.id, uploadBaseUrl };
  }

  const SAFE_RANGE_HEADER_RE = /^bytes=\d*-\d*$/;
  const PDF_TICKET_RE = /^[A-Za-z0-9_-]{24,64}$/;
  const PDF_TICKET_TTL_MS = 5 * 60 * 1000;
  const MAX_PDF_TICKETS = 500;

  interface PdfStreamTicketRecord {
    uid: string;
    productId: string;
    rawRef: string;
    releaseLookup?: { tag: string; filename: string };
    downloadName: string;
    inline: boolean;
    expiresAt: number;
  }

  const pdfStreamTickets = new Map<string, PdfStreamTicketRecord>();

  function pruneExpiredPdfTickets(now = Date.now()): void {
    for (const [key, val] of pdfStreamTickets.entries()) {
      if (val.expiresAt <= now) {
        pdfStreamTickets.delete(key);
      }
    }
    if (pdfStreamTickets.size > MAX_PDF_TICKETS) {
      const sorted = Array.from(pdfStreamTickets.entries()).sort(
        (a, b) => a[1].expiresAt - b[1].expiresAt,
      );
      const excess = pdfStreamTickets.size - MAX_PDF_TICKETS;
      for (let i = 0; i < excess; i++) {
        pdfStreamTickets.delete(sorted[i][0]);
      }
    }
  }

  function parsePrivateGithubUrlForCfg(
    rawUrl: string,
    cfg: { owner: string; repo: string; folder: string },
  ): { rawRef?: string; releaseLookup?: { tag: string; filename: string }; filename?: string } | null {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed.startsWith('https://')) return null;
    try {
      const u = new URL(trimmed);
      const host = u.hostname.toLowerCase();
      const parts = u.pathname.split('/').filter(Boolean).map((p) => decodeURIComponent(p));
      const ownerLc = cfg.owner.toLowerCase();
      const repoLc = cfg.repo.toLowerCase();

      if (host === 'raw.githubusercontent.com' && parts.length >= 4) {
        if (parts[0].toLowerCase() !== ownerLc || parts[1].toLowerCase() !== repoLc) return null;
        // /<owner>/<repo>/<branch>/<path...>
        const relPath = parts.slice(3).join('/');
        const safePath = sanitizePdfRelativePath(relPath, cfg.folder);
        if (!safePath) return null;
        return { rawRef: safePath, filename: path.basename(safePath) };
      }

      if (host === 'github.com' && parts.length >= 5) {
        if (parts[0].toLowerCase() !== ownerLc || parts[1].toLowerCase() !== repoLc) return null;
        // /<owner>/<repo>/releases/download/<tag>/<filename>
        if (parts[2] === 'releases' && parts[3] === 'download' && parts.length >= 6) {
          const tag = parts[4];
          const fname = sanitizePdfFilename(parts.slice(5).join('/'));
          if (!SAFE_RELEASE_TAG_RE.test(tag) || !fname) return null;
          return { releaseLookup: { tag, filename: fname }, filename: fname };
        }
        // /<owner>/<repo>/blob/<branch>/<path...> or /raw/<branch>/<path...>
        if ((parts[2] === 'blob' || parts[2] === 'raw') && parts.length >= 5) {
          const relPath = parts.slice(4).join('/');
          const safePath = sanitizePdfRelativePath(relPath, cfg.folder);
          if (!safePath) return null;
          return { rawRef: safePath, filename: path.basename(safePath) };
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  async function resolveReleaseAssetIdByTag(
    cfg: { token: string; owner: string; repo: string },
    tag: string,
    filename: string,
  ): Promise<string | null> {
    if (!SAFE_RELEASE_TAG_RE.test(tag)) return null;
    const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/releases/tags/${encodeURIComponent(tag)}`;
    const tagRes = await fetch(url, {
      method: 'GET',
      headers: githubHeaders(cfg.token),
    });
    if (!tagRes.ok) return null;
    const data = (await tagRes.json()) as {
      assets?: Array<{ id?: number; name?: string }>;
    };
    const match = (data.assets || []).find(
      (a) => typeof a.id === 'number' && String(a.name || '').toLowerCase() === filename.toLowerCase(),
    );
    return match?.id ? String(match.id) : null;
  }

  function extractSafeRangeHeader(req: Request): string | null {
    const raw = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
    if (!raw || !SAFE_RANGE_HEADER_RE.test(raw)) return null;
    return raw;
  }

  async function pipeFetchResponseAsPdf(
    ghRes: globalThis.Response,
    downloadName: string,
    inline: boolean,
    req: Request,
    res: Response,
  ): Promise<void> {
    if (ghRes.status === 404) {
      res.status(404).json({ error: 'PDF ফাইলটি স্টোরেজে খুঁজে পাওয়া যায়নি।' });
      return;
    }
    if (ghRes.status === 416) {
      res.status(416).end();
      return;
    }
    if (!ghRes.ok || (!ghRes.body && req.method !== 'HEAD')) {
      res.status(502).json({ error: 'সুরক্ষিত স্টোরেজ থেকে PDF ফাইলটি আনা যায়নি।' });
      return;
    }

    const contentLen = ghRes.headers.get('content-length');
    const contentRange = ghRes.headers.get('content-range');
    const statusCode = ghRes.status === 206 && contentRange ? 206 : 200;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Accept-Ranges', 'bytes');
    if (contentLen && /^\d+$/.test(contentLen)) {
      res.setHeader('Content-Length', contentLen);
    }
    if (statusCode === 206 && contentRange) {
      res.setHeader('Content-Range', contentRange);
    }
    res.setHeader('Content-Disposition', buildContentDisposition(downloadName, inline));
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.status(statusCode);

    if (req.method === 'HEAD' || !ghRes.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(ghRes.body as unknown as import('node:stream/web').ReadableStream<Uint8Array>);
    await pipeline(nodeStream, res);
  }

  async function streamGithubPdfToResponse(
    cfg: { token: string; owner: string; repo: string; branch: string; folder: string },
    rawRef: string,
    downloadName: string,
    inline: boolean,
    req: Request,
    res: Response,
    releaseLookup?: { tag: string; filename: string },
  ): Promise<void> {
    const safeRange = extractSafeRangeHeader(req);
    const extraRangeHeaders: Record<string, string> = safeRange ? { Range: safeRange } : {};

    let effectiveRef = rawRef;
    if (!effectiveRef && releaseLookup) {
      const assetId = await resolveReleaseAssetIdByTag(cfg, releaseLookup.tag, releaseLookup.filename);
      if (!assetId) {
        res.status(404).json({ error: 'PDF ফাইলটি স্টোরেজে খুঁজে পাওয়া যায়নি।' });
        return;
      }
      effectiveRef = `release:${assetId}:${releaseLookup.filename}`;
    }

    const releaseRef = parseReleaseAssetRef(effectiveRef);
    if (releaseRef) {
      const assetUrl = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/releases/assets/${encodeURIComponent(releaseRef.assetId)}`;
      const ghRes = await fetch(assetUrl, {
        method: 'GET',
        headers: {
          ...githubHeaders(cfg.token, 'application/octet-stream'),
          ...extraRangeHeaders,
        },
        redirect: 'follow',
      });
      await pipeFetchResponseAsPdf(ghRes, downloadName || releaseRef.filename, inline, req, res);
      return;
    }

    const safePath = sanitizePdfRelativePath(effectiveRef, cfg.folder);
    if (!safePath) {
      res.status(400).json({ error: 'অবৈধ PDF ফাইলের নাম।' });
      return;
    }
    const encodedPath = safePath.split('/').map(encodeURIComponent).join('/');
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodedPath}?ref=${encodeURIComponent(cfg.branch)}`;
    const ghRes = await fetch(apiUrl, {
      method: 'GET',
      headers: {
        ...githubHeaders(cfg.token, 'application/vnd.github.raw+json'),
        ...extraRangeHeaders,
      },
    });
    await pipeFetchResponseAsPdf(ghRes, downloadName || path.basename(safePath), inline, req, res);
  }

  async function verifyActiveProductDelivery(
    productId: string,
    idToken: string,
    cfg: { owner: string; repo: string; folder: string },
  ): Promise<
    | {
        ok: true;
        rawRef: string;
        releaseLookup?: { tag: string; filename: string };
        downloadName: string;
      }
    | { ok: false; status: number; error: string }
  > {
    if (!FIREBASE_CFG.projectId || !idToken) {
      return { ok: false, status: 401, error: 'অনুমোদন যাচাই করা যায়নি। আবার লগইন করুন।' };
    }

    // Strictly verify login & active (non-expired, non-revoked) purchase through Firestore security rules using caller's own ID token
    const fsUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_CFG.projectId)}/databases/${encodeURIComponent(FIREBASE_CFG.firestoreDatabaseId)}/documents/storeProducts/${encodeURIComponent(productId)}/delivery/main`;
    const fsRes = await fetch(fsUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
    });

    if (fsRes.status === 403 || fsRes.status === 401) {
      return { ok: false, status: 403, error: 'এই PDF দেখার বা ডাউনলোড করার অনুমতি আপনার নেই।' };
    }
    if (fsRes.status === 404) {
      return { ok: false, status: 404, error: 'এই PDF ফাইলটি এখনো যুক্ত করা হয়নি।' };
    }
    if (!fsRes.ok) {
      return { ok: false, status: 502, error: 'অ্যাক্সেস যাচাই করতে সমস্যা হয়েছে।' };
    }

    const docJson = (await fsRes.json()) as {
      fields?: {
        githubPdfPath?: { stringValue?: string };
        pdfFileName?: { stringValue?: string };
        downloadUrl?: { stringValue?: string };
      };
    };

    const candidateRef =
      docJson.fields?.githubPdfPath?.stringValue ||
      docJson.fields?.pdfFileName?.stringValue ||
      '';
    const releaseRef = parseReleaseAssetRef(candidateRef);
    const legacyPath = releaseRef ? null : sanitizePdfRelativePath(candidateRef, cfg.folder);

    if (releaseRef || legacyPath) {
      const downloadName =
        sanitizePdfFilename(docJson.fields?.pdfFileName?.stringValue) ||
        (releaseRef ? releaseRef.filename : path.basename(legacyPath || 'note.pdf'));
      return {
        ok: true,
        rawRef: releaseRef ? candidateRef.trim() : (legacyPath as string),
        downloadName,
      };
    }

    // Fallback: if an admin previously stored a private GitHub URL in downloadUrl, resolve it strictly server-side
    const fallbackUrl = docJson.fields?.downloadUrl?.stringValue || '';
    const parsedGh = parsePrivateGithubUrlForCfg(fallbackUrl, cfg);
    if (parsedGh && (parsedGh.rawRef || parsedGh.releaseLookup)) {
      const downloadName =
        sanitizePdfFilename(docJson.fields?.pdfFileName?.stringValue) ||
        parsedGh.filename ||
        'note.pdf';
      return {
        ok: true,
        rawRef: parsedGh.rawRef || '',
        releaseLookup: parsedGh.releaseLookup,
        downloadName,
      };
    }

    return { ok: false, status: 404, error: 'এই প্রোডাক্টে কোনো সুরক্ষিত PDF ফাইল পাওয়া যায়নি।' };
  }

  app.get('/api/github/pdfs/status', requireOwnerAdmin, (_req: AuthedAdminRequest, res: Response) => {
    const cfg = getGithubPdfConfig();
    const owner = cfg?.owner || (process.env.GITHUB_PDF_OWNER || GITHUB_GAMES_OWNER || 'proggachorcha').trim();
    const repo = cfg?.repo || (process.env.GITHUB_PDF_REPO || GITHUB_GAMES_REPO || 'bcs-animations').trim();
    const branch = cfg?.branch || (process.env.GITHUB_PDF_BRANCH || GITHUB_GAMES_BRANCH || 'main').trim();
    const folder = cfg?.folder || (process.env.GITHUB_PDF_FOLDER || 'store-pdfs').trim().replace(/^\/+|\/+$/g, '');
    res.json({
      configured: Boolean(cfg),
      owner,
      repo,
      branch,
      folder,
      storageMode: 'release',
      maxSizeMb: Math.round(GITHUB_RELEASE_MAX_PDF_BYTES / (1024 * 1024)),
    });
  });

  // Streams raw application/pdf bytes straight to a temp file and pipes directly to GitHub Release Assets.
  // Supports very large PDFs (up to GitHub's 2 GB single-asset maximum) with minimal server RAM usage.
  app.post(
    '/api/github/pdfs/upload',
    requireOwnerAdmin,
    async (req: AuthedAdminRequest, res: Response) => {
      const cfg = getGithubPdfConfig();
      if (!cfg) {
        res.status(503).json({
          error: 'সার্ভারে GITHUB_PDF_TOKEN (বা GITHUB_GAMES_TOKEN) সেট করা নেই। Settings > Secrets প্যানেলে GitHub টোকেন যুক্ত করুন।',
        });
        return;
      }

      const rawFilename = String(req.query.filename || req.headers['x-pdf-filename'] || '').trim();
      const filename = sanitizePdfFilename(rawFilename);
      if (!filename) {
        res.status(400).json({
          error: 'ফাইলের নামটি শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা, হাইফেন (-) বা আন্ডারস্কোর (_) দিয়ে .pdf শেষে হতে হবে।',
        });
        return;
      }

      const safeTitle = String(req.query.title || filename)
        .replace(/[\r\n\t]+/g, ' ')
        .trim()
        .slice(0, 80);

      const tmpFile = path.join(os.tmpdir(), `prg-pdf-${crypto.randomBytes(10).toString('hex')}.pdf`);
      let totalBytes = 0;

      try {
        const writeStream = fs.createWriteStream(tmpFile);
        let headChunks: Buffer[] = [];
        let headLen = 0;

        await new Promise<void>((resolve, reject) => {
          let settled = false;
          const fail = (err: Error) => {
            if (settled) return;
            settled = true;
            writeStream.destroy();
            reject(err);
          };

          req.on('data', (chunk: Buffer) => {
            if (settled) return;
            totalBytes += chunk.length;
            if (totalBytes > GITHUB_RELEASE_MAX_PDF_BYTES) {
              fail(new Error('TOO_LARGE'));
              return;
            }
            if (headLen < 5) {
              headChunks.push(chunk);
              headLen += chunk.length;
            }
            if (!writeStream.write(chunk)) {
              req.pause();
              writeStream.once('drain', () => req.resume());
            }
          });
          req.on('end', () => {
            if (settled) return;
            writeStream.end(() => {
              if (!settled) {
                settled = true;
                resolve();
              }
            });
          });
          req.on('error', (err) => fail(err));
          writeStream.on('error', (err) => fail(err));
        });

        const header = Buffer.concat(headChunks).subarray(0, 5).toString('ascii');
        if (totalBytes < 100 || header !== '%PDF-') {
          res.status(400).json({ error: 'সঠিক PDF ফাইল নির্বাচন করুন (%PDF ফরম্যাট পাওয়া যায়নি)।' });
          return;
        }

        const rel = await ensureStorePdfRelease(cfg);
        if (!rel.ok) {
          res.status(rel.status).json({ error: rel.error });
          return;
        }

        const uploadUrl = `${rel.uploadBaseUrl}?name=${encodeURIComponent(filename)}&label=${encodeURIComponent(safeTitle || filename)}`;
        const readStream = fs.createReadStream(tmpFile);
        const webReadable = Readable.toWeb(readStream) as unknown as BodyInit;

        const uploadRes = await fetch(uploadUrl, {
          method: 'POST',
          headers: {
            ...githubHeaders(cfg.token),
            'Content-Type': 'application/pdf',
            'Content-Length': String(totalBytes),
          },
          body: webReadable,
          // @ts-expect-error Node 20+ undici requires duplex: 'half' when streaming request bodies
          duplex: 'half',
        });

        if (!uploadRes.ok) {
          if (uploadRes.status === 401 || uploadRes.status === 403) {
            res.status(uploadRes.status).json({
              error: 'GitHub টোকেনের লেখার অনুমতি নেই (Contents: Read and write প্রয়োজন)।',
            });
            return;
          }
          if (uploadRes.status === 422) {
            res.status(409).json({
              error: 'এই নামের একটি PDF ফাইল আগেই আছে। আবার চেষ্টা করুন।',
            });
            return;
          }
          res.status(502).json({
            error: 'GitHub-এ PDF ফাইল আপলোড করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।',
          });
          return;
        }

        const asset = (await uploadRes.json()) as { id?: number; name?: string; size?: number };
        if (!asset.id) {
          res.status(502).json({ error: 'GitHub আপলোড সফল হলেও অ্যাসিট আইডি পাওয়া যায়নি।' });
          return;
        }

        const finalName = sanitizePdfFilename(asset.name) || filename;
        res.json({
          ok: true,
          filename: finalName,
          path: `release:${asset.id}:${finalName}`,
          sizeBytes: asset.size || totalBytes,
          updated: false,
          storageMode: 'release',
        });
      } catch (err) {
        if (err instanceof Error && err.message === 'TOO_LARGE') {
          res.status(413).json({
            error: 'GitHub Release-এ একটি ফাইলের সর্বোচ্চ প্ল্যাটফর্ম সীমা ২ GB (২০৪৮ MB)। অনুগ্রহ করে এর নিচে রাখুন।',
          });
          return;
        }
        console.error('GitHub PDF streaming upload error:', err);
        res.status(502).json({ error: 'GitHub সার্ভারে সংযোগ করা যায়নি বা আপলোড বিচ্ছিন্ন হয়েছে।' });
      } finally {
        fs.promises.unlink(tmpFile).catch(() => {});
      }
    },
  );

  app.post('/api/github/pdfs/delete', requireOwnerAdmin, async (req: AuthedAdminRequest, res: Response) => {
    const cfg = getGithubPdfConfig();
    if (!cfg) {
      res.status(503).json({
        error: 'সার্ভারে GITHUB_PDF_TOKEN (বা GITHUB_GAMES_TOKEN) সেট করা নেই।',
      });
      return;
    }

    const rawRef = String(req.body?.path || req.body?.filename || '').trim();
    const releaseRef = parseReleaseAssetRef(rawRef);

    try {
      if (releaseRef) {
        const assetUrl = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/releases/assets/${encodeURIComponent(releaseRef.assetId)}`;
        const delRes = await fetch(assetUrl, {
          method: 'DELETE',
          headers: githubHeaders(cfg.token),
        });
        if (delRes.status === 404) {
          res.json({ ok: true, alreadyMissing: true, path: rawRef });
          return;
        }
        if (delRes.status === 401 || delRes.status === 403) {
          res.status(delRes.status).json({ error: 'GitHub টোকেনের অনুমতি নেই বা মেয়াদ শেষ।' });
          return;
        }
        if (!delRes.ok && delRes.status !== 204) {
          res.status(502).json({ error: 'GitHub থেকে PDF ফাইলটি মুছতে সমস্যা হয়েছে।' });
          return;
        }
        res.json({ ok: true, deleted: true, path: rawRef });
        return;
      }

      // Legacy Contents API delete
      const filePath = sanitizePdfRelativePath(rawRef, cfg.folder);
      if (!filePath) {
        res.status(400).json({ error: 'অবৈধ PDF ফাইলের নাম।' });
        return;
      }

      const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
      const apiUrl = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodedPath}`;
      const existing = await fetchGithubFileSha(cfg, filePath);
      if (existing.status === 404 || !existing.sha) {
        res.json({ ok: true, alreadyMissing: true, path: filePath });
        return;
      }
      if (existing.status === 401 || existing.status === 403) {
        res.status(existing.status).json({ error: 'GitHub টোকেনের অনুমতি নেই বা মেয়াদ শেষ।' });
        return;
      }

      const delRes = await fetch(apiUrl, {
        method: 'DELETE',
        headers: {
          ...githubHeaders(cfg.token),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: `Delete store PDF: ${path.basename(filePath)}`,
          sha: existing.sha,
          branch: cfg.branch,
        }),
      });

      if (delRes.status === 404) {
        res.json({ ok: true, alreadyMissing: true, path: filePath });
        return;
      }
      if (!delRes.ok) {
        res.status(502).json({ error: 'GitHub থেকে PDF ফাইলটি মুছতে সমস্যা হয়েছে।' });
        return;
      }
      res.json({ ok: true, deleted: true, path: filePath });
    } catch (err) {
      console.error('GitHub PDF delete error:', err);
      res.status(502).json({ error: 'GitHub সার্ভারে সংযোগ করা যায়নি।' });
    }
  });

  app.get('/api/github/pdfs/admin-download', requireOwnerAdmin, async (req: AuthedAdminRequest, res: Response) => {
    const cfg = getGithubPdfConfig();
    if (!cfg) {
      res.status(503).json({
        error: 'সার্ভারে GITHUB_PDF_TOKEN (বা GITHUB_GAMES_TOKEN) সেট করা নেই।',
      });
      return;
    }

    const rawRef = String(req.query.path || req.query.filename || '').trim();
    const releaseRef = parseReleaseAssetRef(rawRef);
    const legacyPath = releaseRef ? null : sanitizePdfRelativePath(rawRef, cfg.folder);
    if (!releaseRef && !legacyPath) {
      res.status(400).json({ error: 'অবৈধ PDF ফাইলের নাম।' });
      return;
    }
    const downloadName = releaseRef ? releaseRef.filename : path.basename(legacyPath || 'note.pdf');
    const inline = req.query.mode === 'preview';
    try {
      await streamGithubPdfToResponse(cfg, rawRef, downloadName, inline, req, res);
    } catch (err) {
      console.error('GitHub PDF admin download error:', err);
      if (!res.headersSent) {
        res.status(502).json({ error: 'PDF ফাইলটি ডাউনলোড করা যায়নি।' });
      }
    }
  });

  // Short-lived opaque stream ticket for mobile-native PDF viewing & download (never leaks GitHub URL or token)
  app.post('/api/github/pdfs/ticket', requireSignedInUser, async (req: AuthedUserRequest, res: Response) => {
    const cfg = getGithubPdfConfig();
    if (!cfg) {
      res.status(503).json({
        error: 'PDF স্টোরেজ সার্ভার এখনো কনফিগার করা হয়নি।',
      });
      return;
    }

    const productId = String(req.body?.productId || '').trim();
    if (!SAFE_PRODUCT_ID_RE.test(productId)) {
      res.status(400).json({ error: 'অবৈধ প্রোডাক্ট আইডি।' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);
    const idToken = match?.[1]?.trim() || '';

    try {
      const verified = await verifyActiveProductDelivery(productId, idToken, cfg);
      if (!verified.ok) {
        res.status(verified.status).json({ error: verified.error });
        return;
      }

      pruneExpiredPdfTickets();
      const ticket = crypto.randomBytes(24).toString('base64url');
      const inline = req.body?.mode === 'preview';
      pdfStreamTickets.set(ticket, {
        uid: req.userUid || '',
        productId,
        rawRef: verified.rawRef,
        releaseLookup: verified.releaseLookup,
        downloadName: verified.downloadName,
        inline,
        expiresAt: Date.now() + PDF_TICKET_TTL_MS,
      });

      res.setHeader('Cache-Control', 'private, no-store');
      res.json({
        ticket,
        streamPath: `/api/github/pdfs/stream/${ticket}`,
        filename: verified.downloadName,
        expiresInSec: Math.round(PDF_TICKET_TTL_MS / 1000),
      });
    } catch (err) {
      console.error('GitHub PDF ticket error:', err);
      res.status(502).json({ error: 'PDF স্ট্রিম লিংক তৈরি করা যায়নি।' });
    }
  });

  app.get('/api/github/pdfs/stream/:ticket', async (req: Request, res: Response) => {
    const ticket = String(req.params.ticket || '').trim();
    if (!PDF_TICKET_RE.test(ticket)) {
      res.status(404).json({ error: 'অবৈধ PDF লিংক।' });
      return;
    }

    const record = pdfStreamTickets.get(ticket);
    if (!record || record.expiresAt <= Date.now()) {
      if (record) pdfStreamTickets.delete(ticket);
      res.status(410).json({ error: 'PDF লিংকটির মেয়াদ শেষ হয়েছে। আবার চেষ্টা করুন।' });
      return;
    }

    const cfg = getGithubPdfConfig();
    if (!cfg) {
      res.status(503).json({ error: 'PDF স্টোরেজ সার্ভার এখনো কনফিগার করা হয়নি।' });
      return;
    }

    const inline = req.query.dl === '1' ? false : record.inline;
    try {
      await streamGithubPdfToResponse(
        cfg,
        record.rawRef,
        record.downloadName,
        inline,
        req,
        res,
        record.releaseLookup,
      );
    } catch (err) {
      console.error('GitHub PDF ticket stream error:', err);
      if (!res.headersSent) {
        res.status(502).json({ error: 'PDF ফাইলটি আনতে সমস্যা হয়েছে।' });
      }
    }
  });

  app.head('/api/github/pdfs/stream/:ticket', async (req: Request, res: Response) => {
    const ticket = String(req.params.ticket || '').trim();
    if (!PDF_TICKET_RE.test(ticket)) {
      res.sendStatus(404);
      return;
    }
    const record = pdfStreamTickets.get(ticket);
    if (!record || record.expiresAt <= Date.now()) {
      if (record) pdfStreamTickets.delete(ticket);
      res.sendStatus(410);
      return;
    }
    const cfg = getGithubPdfConfig();
    if (!cfg) {
      res.sendStatus(503);
      return;
    }
    const inline = req.query.dl === '1' ? false : record.inline;
    try {
      await streamGithubPdfToResponse(
        cfg,
        record.rawRef,
        record.downloadName,
        inline,
        req,
        res,
        record.releaseLookup,
      );
    } catch {
      if (!res.headersSent) {
        res.sendStatus(502);
      }
    }
  });

  app.get('/api/github/pdfs/download', requireSignedInUser, async (req: AuthedUserRequest, res: Response) => {
    const cfg = getGithubPdfConfig();
    if (!cfg) {
      res.status(503).json({
        error: 'PDF স্টোরেজ সার্ভার এখনো কনফিগার করা হয়নি।',
      });
      return;
    }

    const productId = String(req.query.productId || '').trim();
    if (!SAFE_PRODUCT_ID_RE.test(productId)) {
      res.status(400).json({ error: 'অবৈধ প্রোডাক্ট আইডি।' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);
    const idToken = match?.[1]?.trim() || '';

    try {
      const verified = await verifyActiveProductDelivery(productId, idToken, cfg);
      if (!verified.ok) {
        res.status(verified.status).json({ error: verified.error });
        return;
      }

      const inline = req.query.mode === 'preview';
      await streamGithubPdfToResponse(
        cfg,
        verified.rawRef,
        verified.downloadName,
        inline,
        req,
        res,
        verified.releaseLookup,
      );
    } catch (err) {
      console.error('GitHub PDF buyer download error:', err);
      if (!res.headersSent) {
        res.status(502).json({ error: 'PDF ফাইলটি আনতে সমস্যা হয়েছে।' });
      }
    }
  });

  // Ensure all unhandled /api/* endpoints return JSON instead of HTML
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'AI সার্ভার রুট পাওয়া যায়নি।' });
  });

  // --- SEO: Dynamic sitemap.xml, robots.txt & server-side meta/OG injection for blog posts ---
  const SEO_PUBLIC_SITE_URL = 'https://proggachorcha.github.io/BCS-MCQ-/';
  const SEO_DEFAULT_IMAGE = `${SEO_PUBLIC_SITE_URL}icon-512.png`;
  const SEO_BLOG_CACHE_TTL_MS = 10 * 60 * 1000;

  interface SeoBlogEntry {
    id: string;
    slug: string;
    title: string;
    category: string;
    excerpt: string;
    coverUrl: string;
    publishedIso: string;
    updatedIso: string;
    lastmod: string;
  }

  let seoBlogCache: { expiresAt: number; posts: SeoBlogEntry[] } | null = null;

  const escapeHtmlAttr = (s: string): string =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const stripMdPlain = (input: string, maxLen = 158): string => {
    const clean = String(input || '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^>\s+/gm, '')
      .replace(/^[-*+]\s+/gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/_([^_]+)_/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    if (clean.length <= maxLen) return clean;
    const cut = clean.slice(0, maxLen - 1);
    const sp = cut.lastIndexOf(' ');
    return `${(sp > maxLen * 0.6 ? cut.slice(0, sp) : cut).trimEnd()}…`;
  };

  async function fetchPublishedBlogPostsForSeo(): Promise<SeoBlogEntry[]> {
    const now = Date.now();
    if (seoBlogCache && seoBlogCache.expiresAt > now) {
      return seoBlogCache.posts;
    }
    if (!FIREBASE_CFG.projectId) return [];

    const fsUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_CFG.projectId)}/databases/${encodeURIComponent(FIREBASE_CFG.firestoreDatabaseId)}/documents:runQuery`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const apiRes = await fetch(fsUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'blogPosts' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'status' },
                op: 'EQUAL',
                value: { stringValue: 'published' },
              },
            },
            limit: 200,
          },
        }),
      });
      if (!apiRes.ok) return seoBlogCache?.posts || [];
      const rows = (await apiRes.json()) as Array<{
        document?: {
          name?: string;
          fields?: Record<string, { stringValue?: string; timestampValue?: string }>;
        };
      }>;
      if (!Array.isArray(rows)) return seoBlogCache?.posts || [];

      const posts: SeoBlogEntry[] = [];
      for (const row of rows) {
        const doc = row?.document;
        if (!doc?.name || !doc.fields) continue;
        const id = String(doc.name).split('/').pop() || '';
        const f = doc.fields;
        const rawSlug = String(f.slug?.stringValue || '').trim();
        const slug = rawSlug && /^[a-zA-Z0-9_-]{1,120}$/.test(rawSlug) ? rawSlug : id;
        if (!slug || !/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) continue;
        const publishedIso = String(f.publishedAt?.timestampValue || f.createdAt?.timestampValue || '');
        const updatedIso = String(f.updatedAt?.timestampValue || publishedIso);
        const lastmodMatch = /^(\d{4}-\d{2}-\d{2})/.exec(updatedIso || publishedIso);
        const coverRaw = String(f.coverUrl?.stringValue || '').trim();
        posts.push({
          id,
          slug,
          title: String(f.title?.stringValue || '').trim() || 'ব্লগ পোস্ট',
          category: String(f.category?.stringValue || '').trim() || 'বিসিএস গাইড',
          excerpt: stripMdPlain(String(f.excerpt?.stringValue || ''), 158),
          coverUrl: coverRaw.startsWith('https://') ? coverRaw : SEO_DEFAULT_IMAGE,
          publishedIso,
          updatedIso,
          lastmod: lastmodMatch ? lastmodMatch[1] : '',
        });
      }
      posts.sort((a, b) => (b.lastmod || '').localeCompare(a.lastmod || ''));
      seoBlogCache = { expiresAt: now + SEO_BLOG_CACHE_TTL_MS, posts };
      return posts;
    } catch {
      return seoBlogCache?.posts || [];
    } finally {
      clearTimeout(timer);
    }
  }

  function injectSeoIntoHtml(
    html: string,
    opts: {
      title: string;
      description: string;
      canonicalUrl: string;
      ogType: 'website' | 'article';
      imageUrl: string;
      jsonLd?: Record<string, unknown>;
      noscriptHtml?: string;
    },
  ): string {
    const safeTitle = escapeHtmlAttr(opts.title);
    const safeDesc = escapeHtmlAttr(opts.description);
    const safeUrl = escapeHtmlAttr(opts.canonicalUrl);
    const safeImg = escapeHtmlAttr(opts.imageUrl);
    let out = html
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
      .replace(
        /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/?>/i,
        `<meta name="description" content="${safeDesc}" />`,
      )
      .replace(
        /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
        `<link rel="canonical" href="${safeUrl}" />`,
      )
      .replace(
        /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:type" content="${opts.ogType}" />`,
      )
      .replace(
        /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:url" content="${safeUrl}" />`,
      )
      .replace(
        /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:title" content="${safeTitle}" />`,
      )
      .replace(
        /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/?>/i,
        `<meta property="og:description" content="${safeDesc}" />`,
      )
      .replace(
        /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:image" content="${safeImg}" />`,
      )
      .replace(
        /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:title" content="${safeTitle}" />`,
      )
      .replace(
        /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/?>/i,
        `<meta name="twitter:description" content="${safeDesc}" />`,
      )
      .replace(
        /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:image" content="${safeImg}" />`,
      );

    if (opts.jsonLd) {
      const jsonText = JSON.stringify(opts.jsonLd).replace(/</g, '\\u003c');
      out = out.replace(
        /<\/head>/i,
        `    <script id="prg-dynamic-jsonld" type="application/ld+json">${jsonText}</script>\n  </head>`,
      );
    }
    if (opts.noscriptHtml) {
      out = out.replace(/<noscript>[\s\S]*?<\/noscript>/i, `<noscript>${opts.noscriptHtml}</noscript>`);
    }
    return out;
  }

  app.get('/robots.txt', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(`User-agent: *\nAllow: /\n\nSitemap: ${SEO_PUBLIC_SITE_URL}sitemap.xml\n`);
  });

  app.get('/sitemap.xml', async (_req: Request, res: Response) => {
    const posts = await fetchPublishedBlogPostsForSeo();
    const staticEntries = [
      { loc: SEO_PUBLIC_SITE_URL, changefreq: 'daily', priority: '1.0' },
      { loc: `${SEO_PUBLIC_SITE_URL}?tab=blog`, changefreq: 'daily', priority: '0.9' },
      { loc: `${SEO_PUBLIC_SITE_URL}?tab=contest`, changefreq: 'weekly', priority: '0.8' },
      { loc: `${SEO_PUBLIC_SITE_URL}?tab=store`, changefreq: 'weekly', priority: '0.7' },
    ];
    const urlNodes = staticEntries.map(
      (u) =>
        `  <url>\n    <loc>${escapeHtmlAttr(u.loc)}</loc>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
    );
    const seen = new Set<string>();
    for (const post of posts) {
      if (!post.slug || seen.has(post.slug)) continue;
      seen.add(post.slug);
      const loc = `${SEO_PUBLIC_SITE_URL}?post=${encodeURIComponent(post.slug)}`;
      const lastmodTag = post.lastmod ? `\n    <lastmod>${escapeHtmlAttr(post.lastmod)}</lastmod>` : '';
      urlNodes.push(
        `  <url>\n    <loc>${escapeHtmlAttr(loc)}</loc>${lastmodTag}\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`,
      );
    }
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=600');
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlNodes.join('\n')}\n</urlset>\n`,
    );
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
    const indexPath = path.join(distDir, 'index.html');
    let cachedIndexHtml = '';
    try {
      cachedIndexHtml = fs.readFileSync(indexPath, 'utf8');
    } catch {
      cachedIndexHtml = '';
    }

    app.use(express.static(distDir));
    app.get('*', async (req: Request, res: Response) => {
      const postSlug = typeof req.query.post === 'string' ? req.query.post.trim() : '';
      const tabParam = typeof req.query.tab === 'string' ? req.query.tab.trim() : '';

      if (cachedIndexHtml && postSlug && /^[a-zA-Z0-9_-]{1,120}$/.test(postSlug)) {
        const posts = await fetchPublishedBlogPostsForSeo();
        const match = posts.find((p) => p.slug === postSlug || p.id === postSlug);
        if (match) {
          const postUrl = `${SEO_PUBLIC_SITE_URL}?post=${encodeURIComponent(match.slug)}`;
          const pageTitle = `${match.title} | প্রজ্ঞাচর্চা ব্লগ`;
          const description =
            match.excerpt || 'প্রজ্ঞাচর্চা ব্লগে বিসিএস ও সরকারি চাকরির প্রস্তুতি গাইড পড়ুন।';
          const jsonLd: Record<string, unknown> = {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: match.title.slice(0, 110),
            description,
            url: postUrl,
            mainEntityOfPage: { '@type': 'WebPage', '@id': postUrl },
            image: match.coverUrl,
            inLanguage: 'bn',
            articleSection: match.category,
            author: { '@type': 'Organization', name: 'প্রজ্ঞাচর্চা (Proggachorcha)', url: SEO_PUBLIC_SITE_URL },
            publisher: {
              '@type': 'Organization',
              name: 'প্রজ্ঞাচর্চা (Proggachorcha)',
              url: SEO_PUBLIC_SITE_URL,
              logo: { '@type': 'ImageObject', url: SEO_DEFAULT_IMAGE },
            },
          };
          if (match.publishedIso) jsonLd.datePublished = match.publishedIso;
          if (match.updatedIso) jsonLd.dateModified = match.updatedIso;

          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.send(
            injectSeoIntoHtml(cachedIndexHtml, {
              title: pageTitle,
              description,
              canonicalUrl: postUrl,
              ogType: 'article',
              imageUrl: match.coverUrl,
              jsonLd,
              noscriptHtml: `<main><article><h1>${escapeHtmlAttr(match.title)}</h1><p>${escapeHtmlAttr(description)}</p><p><a href="${escapeHtmlAttr(`${SEO_PUBLIC_SITE_URL}?tab=blog`)}">সকল ব্লগ পোস্ট দেখুন</a></p></article></main>`,
            }),
          );
          return;
        }
      }

      if (cachedIndexHtml && tabParam === 'blog') {
        const blogUrl = `${SEO_PUBLIC_SITE_URL}?tab=blog`;
        const blogTitle = 'ব্লগ ও প্রস্তুতি গাইড · প্রজ্ঞাচর্চা | BCS MCQ';
        const blogDesc =
          'বিসিএস প্রিলিমিনারি, ব্যাংক ও সরকারি চাকরির প্রস্তুতি কৌশল, সাম্প্রতিক তথ্য, পরীক্ষার নোটিশ ও বিষয়ভিত্তিক বিশ্লেষণ পড়ুন প্রজ্ঞাচর্চা ব্লগে।';
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(
          injectSeoIntoHtml(cachedIndexHtml, {
            title: blogTitle,
            description: blogDesc,
            canonicalUrl: blogUrl,
            ogType: 'website',
            imageUrl: SEO_DEFAULT_IMAGE,
            jsonLd: {
              '@context': 'https://schema.org',
              '@type': 'Blog',
              name: 'প্রজ্ঞাচর্চা ব্লগ',
              description: blogDesc,
              url: blogUrl,
              inLanguage: 'bn',
            },
          }),
        );
        return;
      }

      res.sendFile(indexPath);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
