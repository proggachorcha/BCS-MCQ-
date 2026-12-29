import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getBangladeshDateKey } from './bangladesh';
import { auth, db, handleFirestoreError, isOwnerAdmin, OperationType } from './firebase';
import { resolveAiApiUrl } from './aiTutorApi';
import type { Question } from '../types';

export const AI_GK_QUEUE_STORAGE_KEY = 'prg_ai_gk_confirmation_v1';
export const AI_GK_UPDATED_EVENT = 'prg-ai-gk-updated';

const AI_GK_META_COLLECTION = 'aiGkMeta';
const AI_GK_META_DOC_ID = 'main';
const AI_GK_PENDING_COLLECTION = 'aiGkPending';

const AUTO_AUDIT_BATCH_SIZE = 20;
const MANUAL_AUDIT_BATCH_SIZE = 12;
const AUTO_RECHECK_TTL_MS = 7 * 24 * 60 * 60 * 1000; // Re-audit a question after 7 days
const AUTO_SWEEP_COOLDOWN_MS = 4 * 60 * 60 * 1000; // Avoid re-triggering auto-sweep within 4 hours
const MAX_CHECKED_MAP_ENTRIES = 580; // Keep Firestore meta doc compact (< 600 rule limit)

export interface AiSourceLink {
  url: string;
  title?: string;
}

export interface AiUpdateProposal {
  docId?: string;
  id: string;
  origCat: string;
  origQ: string;
  origOpts: string[];
  origAns: number;
  origExp: string;
  reason: string;
  updatedCat: string;
  updatedQuestion: string;
  updatedOpts: string[];
  updatedAns: number;
  updatedExp: string;
  sources: AiSourceLink[];
  detectedAtMs: number;
}

export interface AiNewQuestionProposal {
  draftId: string;
  cat: string;
  q: string;
  opts: string[];
  ans: number;
  exp: string;
  sources: AiSourceLink[];
  generatedAtMs: number;
}

export interface AiGkQueueState {
  autoEnabled: boolean;
  updates: AiUpdateProposal[];
  newQuestions: AiNewQuestionProposal[];
  checkedAtById: Record<string, number>;
  lastAuditAt?: number;
  lastGeneratedDay?: string;
  lastAutoSweepAt?: number;
  lastSummary?: string;
  lastError?: string;
  cloudLoaded?: boolean;
}

export interface AiGkLiveProgress {
  running: boolean;
  phase: 'idle' | 'auditing' | 'generating';
  message: string;
}

const TIME_SENSITIVE_RE =
  /(সাম্প্রতিক|বর্তমান|বর্তমানে|এখন|চলতি|সর্বশেষ|বাজেট|পুরস্কার|নোবেল|অস্কার|নির্বাচন|সূচক|জিডিপি|অর্থনৈতিক\s*সমীক্ষা|জনসংখ্যা|জনশুমারি|মাথাপিছু\s*আয়|ব্যাংক\s*রেট|রেপো|প্রধানমন্ত্রী|রাষ্ট্রপতি|গভর্নর|মহাপরিচালক|মহাসচিব|প্রধান\s*বিচারপতি|চেয়ারম্যান|মন্ত্রণালয়|সচিব|আইজিপি|কমিশনার|মেয়র|উপাচার্য|সংসদ|র‍্যাংকিং|তালিকা|সর্বোচ্চ|দীর্ঘতম|বৃহত্তম|কততম|অধিনায়ক|চ্যাম্পিয়ন|২০১[৫-৯]|২০২[০-৯]|২০৩[০-৯]|202[0-9]|203[0-9]|সালের|সম্মেলন|সদস্য\s*দেশ|রাজধানী|মুদ্রা)/i;

const GK_CATEGORY_RE =
  /(সাম্প্রতিক|সাধারণ\s*জ্ঞান|বাংলাদেশ|আন্তর্জাতিক|ভূগোল|পরিবেশ|অর্থনীতি|gk|affairs|bangladesh|international|current)/i;

const AUTO_FOCUS_ROTATION = [
  'বাংলাদেশ ও আন্তর্জাতিক সর্বশেষ সাম্প্রতিক সাধারণ জ্ঞান, নতুন নিয়োগ ও পুরস্কার',
  'বাংলাদেশ অর্থনীতি, বাজেট, জিডিপি ও বৈশ্বিক সূচক',
  'সাম্প্রতিক ক্রীড়া, আন্তর্জাতিক সম্মেলন, চুক্তি ও গুরুত্বপূর্ণ অর্জন',
];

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

const WEATHER_TOPIC_RE =
  /(আবহাওয়া|আবহাওয়া|তাপমাত্রা|জলবায়ু|জলবায়ু|ঘূর্ণিঝড়|ঘূর্ণিঝড়|weather|climate|monsoon|cyclone)/i;

function extractTokens(text: string): string[] {
  const cleaned = (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0980-\u09ff\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of cleaned.split(' ')) {
    if (part.length < 3) continue;
    if (/^\d+$/.test(part) && part.length < 4) continue;
    if (SOURCE_STOPWORDS.has(part)) continue;
    if (!seen.has(part)) {
      seen.add(part);
      out.push(part);
    }
  }
  return out;
}

/** Filters out unrelated/noisy sources (used for legacy localStorage migration & safety). */
export function sanitizeSourcesForText(
  rawSources: unknown,
  targetText: string,
): AiSourceLink[] {
  if (!Array.isArray(rawSources) || rawSources.length === 0) return [];
  const targetTokens = new Set(extractTokens(targetText));
  if (targetTokens.size === 0) return [];
  const isWeatherQuestion = WEATHER_TOPIC_RE.test(targetText);
  const clean: AiSourceLink[] = [];
  for (const s of rawSources) {
    if (!s || typeof s !== 'object') continue;
    const url = String((s as { url?: unknown }).url || '').trim();
    const title = String((s as { title?: unknown }).title || '').trim();
    if (!url.startsWith('https://')) continue;
    if (!isWeatherQuestion && NOISE_HEADLINE_RE.test(title)) continue;
    const cleanTitle = title.replace(/\s+[-–|]\s+[^-–|]{2,40}$/, '').trim();
    const titleTokens = extractTokens(cleanTitle);
    let overlap = 0;
    let strong = false;
    for (const tok of titleTokens) {
      if (targetTokens.has(tok)) {
        overlap += 1;
        if (tok.length >= 8) strong = true;
      }
    }
    if (overlap >= 2 || (overlap >= 1 && strong)) {
      clean.push({
        url: url.slice(0, 500),
        title: title.slice(0, 180),
      });
    }
    if (clean.length >= 3) break;
  }
  return clean;
}

function emptyState(): AiGkQueueState {
  return {
    autoEnabled: true,
    updates: [],
    newQuestions: [],
    checkedAtById: {},
    cloudLoaded: false,
  };
}

let stateCache: AiGkQueueState = emptyState();
let metaLoaded = false;
let pendingLoaded = false;
let migrationInFlight = false;
let activeSyncUid: string | null = null;
let unsubMeta: Unsubscribe | null = null;
let unsubPending: Unsubscribe | null = null;

function emitUpdated(): void {
  stateCache = {
    ...stateCache,
    cloudLoaded: metaLoaded && pendingLoaded,
  };
  window.dispatchEvent(new CustomEvent(AI_GK_UPDATED_EVENT));
}

function makeSafeDocId(raw: string, prefix = ''): string {
  const sanitized = (raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  const base = `${prefix}${sanitized || `item_${Date.now()}`}`;
  return base.slice(0, 120);
}

function makeUpdateDocId(questionId: string): string {
  return makeSafeDocId(questionId, 'upd_');
}

function pruneCheckedMap(raw: Record<string, number> | undefined): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const now = Date.now();
  const entries: Array<[string, number]> = [];
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'number' && Number.isFinite(v) && now - v < AUTO_RECHECK_TTL_MS) {
      entries.push([k.slice(0, 128), v]);
    }
  }
  if (entries.length > MAX_CHECKED_MAP_ENTRIES) {
    entries.sort((a, b) => b[1] - a[1]);
    entries.length = MAX_CHECKED_MAP_ENTRIES;
  }
  const out: Record<string, number> = {};
  for (const [k, v] of entries) {
    out[k] = v;
  }
  return out;
}

function readLegacyLocalQueue(): Partial<AiGkQueueState> | null {
  try {
    const raw = localStorage.getItem(AI_GK_QUEUE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AiGkQueueState>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function clearLegacyLocalQueue(): void {
  try {
    localStorage.removeItem(AI_GK_QUEUE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function buildPendingUpdatePayload(item: AiUpdateProposal, uid: string) {
  const opts = item.updatedOpts.slice(0, 4).map((o) => String(o || '').slice(0, 400));
  const safeOpts = opts.length >= 2 ? opts : item.origOpts.slice(0, 4).map((o) => String(o || '').slice(0, 400));
  const origOpts = item.origOpts.slice(0, 4).map((o) => String(o || '').slice(0, 400));
  const ans = Math.max(0, Math.min(Math.max(0, safeOpts.length - 1), Math.floor(Number(item.updatedAns) || 0)));
  const origAns = Math.max(0, Math.min(3, Math.floor(Number(item.origAns) || 0)));
  const sources = (Array.isArray(item.sources) ? item.sources : [])
    .filter((s) => s && typeof s.url === 'string' && s.url.startsWith('https://'))
    .slice(0, 4)
    .map((s) => ({
      url: s.url.slice(0, 500),
      title: String(s.title || '').slice(0, 180),
    }));

  return {
    kind: 'update' as const,
    questionId: String(item.id || '').slice(0, 128),
    origCat: String(item.origCat || '').slice(0, 120),
    origQ: String(item.origQ || '').slice(0, 1200),
    origOpts,
    origAns,
    origExp: String(item.origExp || '').slice(0, 1500),
    reason: String(item.reason || 'সাম্প্রতিক তথ্য পরিবর্তন হয়েছে').slice(0, 500),
    cat: (String(item.updatedCat || item.origCat || 'সাধারণ জ্ঞান').trim() || 'সাধারণ জ্ঞান').slice(0, 120),
    q: (String(item.updatedQuestion || item.origQ || '').trim() || 'প্রশ্ন').slice(0, 2000),
    opts: safeOpts,
    ans,
    exp: String(item.updatedExp || '').slice(0, 4000),
    sources,
    createdAtMs: typeof item.detectedAtMs === 'number' && item.detectedAtMs >= 0 ? item.detectedAtMs : Date.now(),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildPendingNewPayload(item: AiNewQuestionProposal, uid: string) {
  const opts = item.opts.slice(0, 4).map((o) => String(o || '').slice(0, 400));
  const ans = Math.max(0, Math.min(Math.max(0, opts.length - 1), Math.floor(Number(item.ans) || 0)));
  const sources = (Array.isArray(item.sources) ? item.sources : [])
    .filter((s) => s && typeof s.url === 'string' && s.url.startsWith('https://'))
    .slice(0, 4)
    .map((s) => ({
      url: s.url.slice(0, 500),
      title: String(s.title || '').slice(0, 180),
    }));

  return {
    kind: 'new' as const,
    questionId: '',
    origCat: '',
    origQ: '',
    origOpts: [],
    origAns: 0,
    origExp: '',
    reason: '',
    cat: (String(item.cat || 'সাম্প্রতিক সাধারণ জ্ঞান').trim() || 'সাম্প্রতিক সাধারণ জ্ঞান').slice(0, 120),
    q: (String(item.q || '').trim() || 'প্রশ্ন').slice(0, 2000),
    opts,
    ans,
    exp: String(item.exp || '').slice(0, 4000),
    sources,
    createdAtMs: typeof item.generatedAtMs === 'number' && item.generatedAtMs >= 0 ? item.generatedAtMs : Date.now(),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildMetaPayload(state: AiGkQueueState, uid: string) {
  const payload: Record<string, unknown> = {
    autoEnabled: state.autoEnabled !== false,
    checkedAtById: pruneCheckedMap(state.checkedAtById),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
  if (typeof state.lastAuditAt === 'number' && state.lastAuditAt >= 0) {
    payload.lastAuditAt = state.lastAuditAt;
  }
  if (typeof state.lastGeneratedDay === 'string' && state.lastGeneratedDay.length > 0) {
    payload.lastGeneratedDay = state.lastGeneratedDay.slice(0, 10);
  }
  if (typeof state.lastAutoSweepAt === 'number' && state.lastAutoSweepAt >= 0) {
    payload.lastAutoSweepAt = state.lastAutoSweepAt;
  }
  if (typeof state.lastSummary === 'string' && state.lastSummary.trim().length > 0) {
    payload.lastSummary = state.lastSummary.trim().slice(0, 300);
  }
  return payload;
}

async function saveMetaToFirestore(nextState: AiGkQueueState): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isOwnerAdmin(user)) return;
  const metaRef = doc(db, AI_GK_META_COLLECTION, AI_GK_META_DOC_ID);
  try {
    await setDoc(metaRef, buildMetaPayload(nextState, user.uid));
  } catch (err) {
    console.warn('Failed to save aiGkMeta:', err);
    handleFirestoreError(err, OperationType.WRITE, `${AI_GK_META_COLLECTION}/${AI_GK_META_DOC_ID}`);
  }
}

/** One-time automatic migration of existing PC localStorage queue into Firestore (sanitizing old junk sources). */
async function migrateLegacyLocalQueueIfNeeded(): Promise<void> {
  if (migrationInFlight) return;
  const user = auth.currentUser;
  if (!user || !isOwnerAdmin(user)) return;
  const legacy = readLegacyLocalQueue();
  if (!legacy) return;

  const hasLegacyUpdates = Array.isArray(legacy.updates) && legacy.updates.length > 0;
  const hasLegacyNew = Array.isArray(legacy.newQuestions) && legacy.newQuestions.length > 0;
  const hasLegacyChecked =
    legacy.checkedAtById &&
    typeof legacy.checkedAtById === 'object' &&
    Object.keys(legacy.checkedAtById).length > 0;

  if (!hasLegacyUpdates && !hasLegacyNew && !hasLegacyChecked) {
    clearLegacyLocalQueue();
    return;
  }

  migrationInFlight = true;
  try {
    const batch = writeBatch(db);

    if (hasLegacyUpdates) {
      for (const raw of legacy.updates!.slice(0, 40)) {
        if (!raw || !raw.id || !raw.updatedQuestion) continue;
        const cleanSources = sanitizeSourcesForText(
          raw.sources,
          `${raw.origQ || ''} ${raw.updatedQuestion || ''} ${raw.reason || ''} ${raw.updatedExp || ''}`,
        );
        const docId = makeUpdateDocId(raw.id);
        batch.set(
          doc(db, AI_GK_PENDING_COLLECTION, docId),
          buildPendingUpdatePayload({ ...raw, sources: cleanSources }, user.uid),
        );
      }
    }

    if (hasLegacyNew) {
      for (const raw of legacy.newQuestions!.slice(0, 40)) {
        if (!raw || !raw.q || !Array.isArray(raw.opts) || raw.opts.length < 2) continue;
        const cleanSources = sanitizeSourcesForText(
          raw.sources,
          `${raw.q || ''} ${raw.opts[raw.ans] || ''} ${raw.exp || ''}`,
        );
        const docId = makeSafeDocId(raw.draftId || `new_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
        batch.set(
          doc(db, AI_GK_PENDING_COLLECTION, docId),
          buildPendingNewPayload({ ...raw, draftId: docId, sources: cleanSources }, user.uid),
        );
      }
    }

    const metaRef = doc(db, AI_GK_META_COLLECTION, AI_GK_META_DOC_ID);
    const metaSnap = await getDoc(metaRef);
    const existingChecked =
      metaSnap.exists() && typeof metaSnap.data().checkedAtById === 'object'
        ? (metaSnap.data().checkedAtById as Record<string, number>)
        : {};
    const mergedMeta: AiGkQueueState = {
      ...stateCache,
      autoEnabled: legacy.autoEnabled !== false,
      checkedAtById: pruneCheckedMap({
        ...existingChecked,
        ...(legacy.checkedAtById || {}),
      }),
      lastAuditAt:
        typeof legacy.lastAuditAt === 'number' ? legacy.lastAuditAt : stateCache.lastAuditAt,
      lastGeneratedDay:
        typeof legacy.lastGeneratedDay === 'string'
          ? legacy.lastGeneratedDay
          : stateCache.lastGeneratedDay,
      lastAutoSweepAt:
        typeof legacy.lastAutoSweepAt === 'number'
          ? legacy.lastAutoSweepAt
          : stateCache.lastAutoSweepAt,
      lastSummary:
        typeof legacy.lastSummary === 'string' ? legacy.lastSummary : stateCache.lastSummary,
    };
    batch.set(metaRef, buildMetaPayload(mergedMeta, user.uid));

    await batch.commit();
    clearLegacyLocalQueue();
  } catch (err) {
    console.warn('Legacy AI GK local queue migration failed:', err);
  } finally {
    migrationInFlight = false;
  }
}

/** Starts real-time Firestore sync for owner-admin AI GK state & pending queue across PC and phone. */
export function startAiGkCloudSync(): () => void {
  const user = auth.currentUser;
  if (!user || !isOwnerAdmin(user)) {
    return () => {};
  }

  if (activeSyncUid === user.uid && unsubMeta && unsubPending) {
    return stopAiGkCloudSync;
  }

  stopAiGkCloudSync();
  activeSyncUid = user.uid;
  metaLoaded = false;
  pendingLoaded = false;

  const metaRef = doc(db, AI_GK_META_COLLECTION, AI_GK_META_DOC_ID);
  unsubMeta = onSnapshot(
    metaRef,
    (snap) => {
      if (snap.exists()) {
        const d = snap.data() as Record<string, unknown>;
        stateCache = {
          ...stateCache,
          autoEnabled: d.autoEnabled !== false,
          checkedAtById: pruneCheckedMap(d.checkedAtById as Record<string, number> | undefined),
          lastAuditAt: typeof d.lastAuditAt === 'number' ? d.lastAuditAt : undefined,
          lastGeneratedDay:
            typeof d.lastGeneratedDay === 'string' ? d.lastGeneratedDay : undefined,
          lastAutoSweepAt:
            typeof d.lastAutoSweepAt === 'number' ? d.lastAutoSweepAt : undefined,
          lastSummary: typeof d.lastSummary === 'string' ? d.lastSummary : undefined,
        };
      }
      metaLoaded = true;
      emitUpdated();
      if (metaLoaded && pendingLoaded) {
        void migrateLegacyLocalQueueIfNeeded();
      }
    },
    (err) => {
      console.warn('aiGkMeta listener error:', err);
      metaLoaded = true;
      emitUpdated();
    },
  );

  const pendingCol = collection(db, AI_GK_PENDING_COLLECTION);
  unsubPending = onSnapshot(
    pendingCol,
    (snap) => {
      const updates: AiUpdateProposal[] = [];
      const newQuestions: AiNewQuestionProposal[] = [];

      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const rawSources = Array.isArray(d.sources)
          ? (d.sources as Array<{ url?: unknown; title?: unknown }>)
              .filter((s) => s && typeof s.url === 'string' && s.url.startsWith('https://'))
              .map((s) => ({
                url: String(s.url),
                title: typeof s.title === 'string' ? s.title : undefined,
              }))
          : [];

        if (d.kind === 'update') {
          updates.push({
            docId: docSnap.id,
            id: String(d.questionId || ''),
            origCat: String(d.origCat || ''),
            origQ: String(d.origQ || ''),
            origOpts: Array.isArray(d.origOpts) ? d.origOpts.map(String) : [],
            origAns: Math.max(0, Math.min(3, Math.floor(Number(d.origAns) || 0))),
            origExp: String(d.origExp || ''),
            reason: String(d.reason || ''),
            updatedCat: String(d.cat || ''),
            updatedQuestion: String(d.q || ''),
            updatedOpts: Array.isArray(d.opts) ? d.opts.map(String) : [],
            updatedAns: Math.max(0, Math.min(3, Math.floor(Number(d.ans) || 0))),
            updatedExp: String(d.exp || ''),
            sources: rawSources,
            detectedAtMs: typeof d.createdAtMs === 'number' ? d.createdAtMs : Date.now(),
          });
        } else if (d.kind === 'new') {
          newQuestions.push({
            draftId: docSnap.id,
            cat: String(d.cat || 'সাম্প্রতিক সাধারণ জ্ঞান'),
            q: String(d.q || ''),
            opts: Array.isArray(d.opts) ? d.opts.map(String) : [],
            ans: Math.max(0, Math.min(3, Math.floor(Number(d.ans) || 0))),
            exp: String(d.exp || ''),
            sources: rawSources,
            generatedAtMs: typeof d.createdAtMs === 'number' ? d.createdAtMs : Date.now(),
          });
        }
      });

      updates.sort((a, b) => b.detectedAtMs - a.detectedAtMs);
      newQuestions.sort((a, b) => b.generatedAtMs - a.generatedAtMs);

      stateCache = {
        ...stateCache,
        updates,
        newQuestions,
      };
      pendingLoaded = true;
      emitUpdated();
      if (metaLoaded && pendingLoaded) {
        void migrateLegacyLocalQueueIfNeeded();
      }
    },
    (err) => {
      console.warn('aiGkPending listener error:', err);
      pendingLoaded = true;
      emitUpdated();
    },
  );

  return stopAiGkCloudSync;
}

export function stopAiGkCloudSync(): void {
  if (unsubMeta) {
    unsubMeta();
    unsubMeta = null;
  }
  if (unsubPending) {
    unsubPending();
    unsubPending = null;
  }
  activeSyncUid = null;
  metaLoaded = false;
  pendingLoaded = false;
  stateCache = emptyState();
  window.dispatchEvent(new CustomEvent(AI_GK_UPDATED_EVENT));
}

export function loadAiGkQueueState(): AiGkQueueState {
  return stateCache;
}

export function setAiGkError(message: string | undefined): void {
  stateCache = {
    ...stateCache,
    lastError: message,
  };
  emitUpdated();
}

export async function setAiGkAutoEnabled(enabled: boolean): Promise<void> {
  const next: AiGkQueueState = {
    ...stateCache,
    autoEnabled: enabled,
    lastError: undefined,
  };
  stateCache = next;
  emitUpdated();
  await saveMetaToFirestore(next);
}

/** Permanently deletes an update proposal from Firestore (after confirm/Sheet sync OR dismiss). */
export async function removeAiGkUpdateProposal(proposal: Pick<AiUpdateProposal, 'id' | 'docId'>): Promise<void> {
  const docId = proposal.docId || makeUpdateDocId(proposal.id);
  stateCache = {
    ...stateCache,
    updates: stateCache.updates.filter((u) => u.id !== proposal.id && u.docId !== docId),
  };
  emitUpdated();

  const user = auth.currentUser;
  if (!user || !isOwnerAdmin(user)) return;
  try {
    await deleteDoc(doc(db, AI_GK_PENDING_COLLECTION, docId));
  } catch (err) {
    console.warn('Failed to delete aiGkPending update doc:', err);
    handleFirestoreError(err, OperationType.DELETE, `${AI_GK_PENDING_COLLECTION}/${docId}`);
  }
}

/** Permanently deletes multiple update proposals from Firestore in one atomic batch. */
export async function removeAllAiGkUpdateProposals(
  proposals: Array<Pick<AiUpdateProposal, 'id' | 'docId'>>,
): Promise<void> {
  const docIds = proposals.map((p) => p.docId || makeUpdateDocId(p.id));
  const idSet = new Set(proposals.map((p) => p.id));
  const docIdSet = new Set(docIds);
  stateCache = {
    ...stateCache,
    updates: stateCache.updates.filter((u) => !idSet.has(u.id) && !(u.docId && docIdSet.has(u.docId))),
  };
  emitUpdated();

  const user = auth.currentUser;
  if (!user || !isOwnerAdmin(user) || docIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of docIds.slice(0, 450)) {
      batch.delete(doc(db, AI_GK_PENDING_COLLECTION, id));
    }
    await batch.commit();
  } catch (err) {
    console.warn('Failed to batch-delete aiGkPending update docs:', err);
    handleFirestoreError(err, OperationType.DELETE, AI_GK_PENDING_COLLECTION);
  }
}

/** Permanently deletes a single new-question draft from Firestore (after accept OR dismiss). */
export async function removeAiGkNewProposal(draftId: string): Promise<void> {
  stateCache = {
    ...stateCache,
    newQuestions: stateCache.newQuestions.filter((n) => n.draftId !== draftId),
  };
  emitUpdated();

  const user = auth.currentUser;
  if (!user || !isOwnerAdmin(user)) return;
  try {
    await deleteDoc(doc(db, AI_GK_PENDING_COLLECTION, draftId));
  } catch (err) {
    console.warn('Failed to delete aiGkPending new doc:', err);
    handleFirestoreError(err, OperationType.DELETE, `${AI_GK_PENDING_COLLECTION}/${draftId}`);
  }
}

/** Permanently deletes multiple new-question drafts from Firestore in one atomic batch. */
export async function removeAllAiGkNewProposals(draftIds: string[]): Promise<void> {
  const idSet = new Set(draftIds);
  stateCache = {
    ...stateCache,
    newQuestions: stateCache.newQuestions.filter((n) => !idSet.has(n.draftId)),
  };
  emitUpdated();

  const user = auth.currentUser;
  if (!user || !isOwnerAdmin(user) || draftIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of draftIds.slice(0, 450)) {
      batch.delete(doc(db, AI_GK_PENDING_COLLECTION, id));
    }
    await batch.commit();
  } catch (err) {
    console.warn('Failed to batch-delete aiGkPending new docs:', err);
    handleFirestoreError(err, OperationType.DELETE, AI_GK_PENDING_COLLECTION);
  }
}

export function getTimeSensitivePool(questions: Question[]): Question[] {
  const matched = questions.filter(
    (q) => GK_CATEGORY_RE.test(q.cat || '') || TIME_SENSITIVE_RE.test(`${q.q || ''} ${q.exp || ''}`),
  );
  return matched.length ? matched : questions;
}

function pickNextAuditBatch(
  questions: Question[],
  checkedAtById: Record<string, number>,
  pendingUpdateIds: Set<string>,
  limit = MANUAL_AUDIT_BATCH_SIZE,
  options?: {
    forceRecheck?: boolean;
    sessionVisitedIds?: Set<string>;
  },
): { batch: Question[]; eligibleRemaining: number } {
  const pool = getTimeSensitivePool(questions).filter(
    (q) => !pendingUpdateIds.has(q.id) && !options?.sessionVisitedIds?.has(q.id),
  );
  const now = Date.now();

  const scored = pool.map((q) => {
    const checkedAt = checkedAtById[q.id] || 0;
    const isFresh = checkedAt > 0 && now - checkedAt < AUTO_RECHECK_TTL_MS;
    const isHot = TIME_SENSITIVE_RE.test(`${q.cat} ${q.q}`) ? 1 : 0;
    return { q, checkedAt, isFresh, isHot };
  });

  const candidates = options?.forceRecheck ? scored : scored.filter((item) => !item.isFresh);
  if (!candidates.length) return { batch: [], eligibleRemaining: 0 };

  candidates.sort((a, b) => {
    if (b.isHot !== a.isHot) return b.isHot - a.isHot;
    return a.checkedAt - b.checkedAt;
  });

  return {
    batch: candidates.slice(0, limit).map((x) => x.q),
    eligibleRemaining: candidates.length,
  };
}

let liveProgress: AiGkLiveProgress = {
  running: false,
  phase: 'idle',
  message: '',
};

const progressListeners = new Set<(p: AiGkLiveProgress) => void>();

function setLiveProgress(next: AiGkLiveProgress): void {
  liveProgress = next;
  progressListeners.forEach((fn) => fn(next));
}

export function getAiGkLiveProgress(): AiGkLiveProgress {
  return liveProgress;
}

export function subscribeAiGkProgress(fn: (p: AiGkLiveProgress) => void): () => void {
  progressListeners.add(fn);
  fn(liveProgress);
  return () => {
    progressListeners.delete(fn);
  };
}

async function postOwnerAiJson<T>(url: string, body: unknown): Promise<T> {
  const user = auth.currentUser;
  if (!user || !isOwnerAdmin(user)) {
    throw new Error('অ্যাডমিন সেশন যাচাই হয়নি।');
  }
  const token = await user.getIdToken();
  const targetUrl = resolveAiApiUrl(url);
  const res = await fetch(targetUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('AI সার্ভার রুট চালু নেই।');
  }
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data?.error || 'AI সেবা থেকে তথ্য পাওয়া যায়নি।');
  }
  return data;
}

let activeSweepPromise: Promise<{ newUpdates: number; newQuestions: number; scannedCount: number } | null> | null =
  null;
let abortRequested = false;

export function abortAiGkSweep(): void {
  abortRequested = true;
}

export async function runAutonomousAiGkSweep(
  allQuestions: Question[],
  options: {
    mode: 'auto' | 'manual';
    auditOnly?: boolean;
    forceRecheck?: boolean;
    maxBatches?: number;
    customFocus?: string;
    customCategory?: string;
    customCount?: number;
  },
): Promise<{ newUpdates: number; newQuestions: number; scannedCount: number } | null> {
  const user = auth.currentUser;
  if (!user || !isOwnerAdmin(user) || !allQuestions.length) {
    return null;
  }

  const initial = loadAiGkQueueState();
  if (options.mode === 'auto') {
    if (!initial.cloudLoaded) return null;
    if (!initial.autoEnabled) return null;
    if (
      initial.lastAutoSweepAt &&
      Date.now() - initial.lastAutoSweepAt < AUTO_SWEEP_COOLDOWN_MS
    ) {
      return null;
    }
  }

  if (activeSweepPromise) {
    return activeSweepPromise;
  }

  abortRequested = false;
  activeSweepPromise = (async () => {
    let addedUpdates = 0;
    let addedNewQuestions = 0;
    let scannedCount = 0;

    try {
      const todayKey = getBangladeshDateKey();
      const batchLimit = options.mode === 'manual' ? MANUAL_AUDIT_BATCH_SIZE : AUTO_AUDIT_BATCH_SIZE;
      const maxAuditBatches =
        options.maxBatches ??
        (options.mode === 'manual' ? (options.forceRecheck ? 8 : 6) : 1);
      const sessionVisitedIds = new Set<string>();

      setAiGkError(undefined);

      // Step 1: Audit time-sensitive App + Google Sheet questions with live Google Search
      if (!options.customFocus) {
        let targetTotalForRun = 0;

        for (let step = 0; step < maxAuditBatches; step++) {
          if (abortRequested) break;
          const latestState = loadAiGkQueueState();
          const pendingIds = new Set(latestState.updates.map((u) => u.id));
          const { batch, eligibleRemaining } = pickNextAuditBatch(
            allQuestions,
            latestState.checkedAtById,
            pendingIds,
            batchLimit,
            {
              forceRecheck: options.forceRecheck,
              sessionVisitedIds,
            },
          );
          if (!batch.length) break;

          if (step === 0) {
            targetTotalForRun = Math.min(eligibleRemaining, maxAuditBatches * batchLimit);
          }
          batch.forEach((q) => sessionVisitedIds.add(q.id));

          setLiveProgress({
            running: true,
            phase: 'auditing',
            message: `Google Search ও সোর্সসহ পরিবর্তনযোগ্য প্রশ্ন যাচাই চলছে (${scannedCount}/${targetTotalForRun}টি)...`,
          });

          const data = await postOwnerAiJson<{
            checkedCount: number;
            updates: Array<{
              id: string;
              reason: string;
              updatedCat: string;
              updatedQuestion: string;
              updatedOpts: string[];
              updatedAns: number;
              updatedExp: string;
              sources?: AiSourceLink[];
            }>;
            checkedAtMs: number;
          }>('/api/ai/gk-audit', {
            questions: batch.map((q) => ({
              id: q.id,
              cat: q.cat,
              q: q.q,
              opts: q.opts.slice(0, 4),
              ans: q.ans,
              exp: q.exp,
            })),
          });

          const byId = new Map(batch.map((q) => [q.id, q]));
          const checkedNow = data.checkedAtMs || Date.now();
          const proposals: AiUpdateProposal[] = (data.updates || [])
            .map((u): AiUpdateProposal | null => {
              const orig = byId.get(u.id);
              if (!orig) return null;
              const docId = makeUpdateDocId(orig.id);
              return {
                docId,
                id: orig.id,
                origCat: orig.cat,
                origQ: orig.q,
                origOpts: orig.opts.slice(),
                origAns: orig.ans,
                origExp: orig.exp,
                reason: u.reason,
                updatedCat: u.updatedCat || orig.cat,
                updatedQuestion: u.updatedQuestion || orig.q,
                updatedOpts:
                  u.updatedOpts.length === 4 ? u.updatedOpts : orig.opts.slice(0, 4),
                updatedAns: u.updatedAns,
                updatedExp: u.updatedExp || orig.exp,
                sources: Array.isArray(u.sources) ? u.sources : [],
                detectedAtMs: checkedNow,
              };
            })
            .filter((x): x is AiUpdateProposal => x !== null);

          scannedCount += batch.length;
          addedUpdates += proposals.length;

          const nextChecked = { ...latestState.checkedAtById };
          batch.forEach((q) => {
            nextChecked[q.id] = checkedNow;
          });
          const nextSummary =
            addedUpdates > 0
              ? `${scannedCount}টি প্রশ্ন যাচাইয়ে ${addedUpdates}টিতে সাম্প্রতিক পরিবর্তনের প্রস্তাব পাওয়া গেছে (অনুমোদনের অপেক্ষায়)।`
              : `সর্বশেষ যাচাইকৃত ${scannedCount}টি প্রশ্নের তথ্য সোর্স অনুযায়ী ঠিক আছে।`;

          const writeB = writeBatch(db);
          for (const prop of proposals) {
            const docId = prop.docId || makeUpdateDocId(prop.id);
            writeB.set(
              doc(db, AI_GK_PENDING_COLLECTION, docId),
              buildPendingUpdatePayload(prop, user.uid),
            );
          }
          const nextMetaState: AiGkQueueState = {
            ...stateCache,
            checkedAtById: pruneCheckedMap(nextChecked),
            lastAuditAt: checkedNow,
            lastSummary: nextSummary,
          };
          writeB.set(
            doc(db, AI_GK_META_COLLECTION, AI_GK_META_DOC_ID),
            buildMetaPayload(nextMetaState, user.uid),
          );
          await writeB.commit();

          stateCache = nextMetaState;
          emitUpdated();
        }
      }

      // Step 2: Optionally generate fresh Current Affairs MCQs (skipped when auditOnly is true)
      if (!abortRequested && !options.auditOnly) {
        const curState = loadAiGkQueueState();
        const shouldGenerate =
          Boolean(options.customFocus) ||
          (options.mode === 'auto' &&
            curState.lastGeneratedDay !== todayKey &&
            curState.newQuestions.length < 3);

        if (shouldGenerate) {
          setLiveProgress({
            running: true,
            phase: 'generating',
            message: 'সাম্প্রতিক সাধারণ জ্ঞানের নতুন প্রশ্ন তৈরি ও সোর্স যাচাই হচ্ছে...',
          });

          const daySeed = Number(todayKey.replace(/\D/g, '')) || 0;
          const autoFocus = AUTO_FOCUS_ROTATION[daySeed % AUTO_FOCUS_ROTATION.length];
          const existingSample = getTimeSensitivePool(allQuestions)
            .slice(0, 25)
            .map((q) => q.q)
            .concat(curState.newQuestions.slice(0, 10).map((n) => n.q));

          const data = await postOwnerAiJson<{
            questions: Array<{
              draftId: string;
              cat: string;
              q: string;
              opts: string[];
              ans: number;
              exp: string;
              sources?: AiSourceLink[];
            }>;
            generatedAtMs: number;
          }>('/api/ai/gk-generate', {
            count: options.customCount || 5,
            focus: options.customFocus || autoFocus,
            category: options.customCategory || 'সাম্প্রতিক সাধারণ জ্ঞান',
            existingSample,
          });

          const incoming: AiNewQuestionProposal[] = (data.questions || []).map((item, idx) => ({
            draftId: makeSafeDocId(
              item.draftId || `ai_gk_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            ),
            cat: item.cat,
            q: item.q,
            opts: item.opts,
            ans: item.ans,
            exp: item.exp,
            sources: Array.isArray(item.sources) ? item.sources : [],
            generatedAtMs: data.generatedAtMs || Date.now(),
          }));

          addedNewQuestions += incoming.length;

          if (incoming.length > 0) {
            const writeB = writeBatch(db);
            for (const item of incoming) {
              writeB.set(
                doc(db, AI_GK_PENDING_COLLECTION, item.draftId),
                buildPendingNewPayload(item, user.uid),
              );
            }
            const nextMetaState: AiGkQueueState = {
              ...stateCache,
              lastGeneratedDay: todayKey,
              lastSummary: `${incoming.length}টি নতুন সাম্প্রতিক প্রশ্ন কনফার্মেশনের জন্য প্রস্তুত হয়েছে।`,
            };
            writeB.set(
              doc(db, AI_GK_META_COLLECTION, AI_GK_META_DOC_ID),
              buildMetaPayload(nextMetaState, user.uid),
            );
            await writeB.commit();

            stateCache = nextMetaState;
            emitUpdated();
          }
        }
      }

      if (options.mode === 'auto') {
        const nextMetaState: AiGkQueueState = {
          ...stateCache,
          lastAutoSweepAt: Date.now(),
        };
        stateCache = nextMetaState;
        emitUpdated();
        await saveMetaToFirestore(nextMetaState);
      }

      return { newUpdates: addedUpdates, newQuestions: addedNewQuestions, scannedCount };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI স্ক্যান করতে সমস্যা হয়েছে।';
      if (options.mode === 'manual') {
        setAiGkError(msg);
        throw err;
      }
      return null;
    } finally {
      activeSweepPromise = null;
      setLiveProgress({ running: false, phase: 'idle', message: '' });
    }
  })();

  return activeSweepPromise;
}

/** Manual helper to generate fresh verified Current Affairs MCQs on a specific topic (approval-first). */
export async function generateCustomAiGkQuestions(
  allQuestions: Question[],
  options: { focus: string; category?: string; count?: number },
): Promise<{ newQuestions: number } | null> {
  const res = await runAutonomousAiGkSweep(allQuestions, {
    mode: 'manual',
    customFocus: options.focus,
    customCategory: options.category || 'সাম্প্রতিক সাধারণ জ্ঞান',
    customCount: options.count || 5,
  });
  return res ? { newQuestions: res.newQuestions } : null;
}
