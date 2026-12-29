import { auth } from './firebase';
import type { Question } from '../types';

export type TutorMode = 'tutor' | 'math' | 'mnemonic' | 'current';

export interface TutorSourceLink {
  url: string;
  title: string;
}

export interface TutorQuota {
  dayKey: string;
  used: number;
  limit: number;
  remaining: number;
  aiConfigured?: boolean;
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  mode?: TutorMode;
  sources?: TutorSourceLink[];
  isError?: boolean;
}

export interface TutorThread {
  id: string;
  title: string;
  mode: TutorMode;
  questionContext?: Question | null;
  messages: TutorMessage[];
  updatedAt: number;
}

const THREADS_STORAGE_PREFIX = 'prg_ai_tutor_threads_v1_';
const STUDY_NOTES_STORAGE_KEY = 'prg_study_notes_v1';
const MAX_THREADS = 25;

function threadKey(uid?: string | null): string {
  const safeUid = (uid || 'anon').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${THREADS_STORAGE_PREFIX}${safeUid}`;
}

export function loadTutorThreads(uid?: string | null): TutorThread[] {
  try {
    const raw = localStorage.getItem(threadKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (t): t is TutorThread =>
          Boolean(t) &&
          typeof t.id === 'string' &&
          typeof t.title === 'string' &&
          Array.isArray(t.messages),
      )
      .slice(0, MAX_THREADS);
  } catch {
    return [];
  }
}

export function saveTutorThreads(uid: string | null | undefined, threads: TutorThread[]): void {
  try {
    localStorage.setItem(threadKey(uid), JSON.stringify(threads.slice(0, MAX_THREADS)));
  } catch {
    // ignore storage quota errors
  }
}

export function saveReplyToStudyNotes(params: {
  title: string;
  subject: string;
  body: string;
}): void {
  try {
    const raw = localStorage.getItem(STUDY_NOTES_STORAGE_KEY);
    const existing = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(existing) ? existing : [];
    const created = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: params.title.trim().slice(0, 80) || 'AI টিউটর নোট',
      subject: params.subject.trim().slice(0, 32) || 'সাধারণ',
      body: params.body.trim().slice(0, 6000),
      updatedAt: Date.now(),
    };
    localStorage.setItem(STUDY_NOTES_STORAGE_KEY, JSON.stringify([created, ...list].slice(0, 100)));
  } catch {
    // ignore storage errors
  }
}

// Default Cloud Run backend URL for deployment / static CDN hosts (like GitHub Pages)
export const CLOUD_RUN_BACKEND_URL =
  'https://ais-pre-g7oevdpblgp4dz3nfymkkm-496822244345.asia-northeast1.run.app';

export function getAiBackendOrigin(): string {
  if (typeof window === 'undefined') return '';
  try {
    const userOverride = localStorage.getItem('prg_ai_backend_url_v1')?.trim();
    if (userOverride && /^https?:\/\//i.test(userOverride)) {
      return userOverride.replace(/\/+$/, '');
    }
  } catch {}

  const host = window.location.hostname;
  // If hosted statically on GitHub Pages or custom domain, route to Cloud Run backend
  if (host.includes('github.io')) {
    return CLOUD_RUN_BACKEND_URL;
  }
  // Localhost, 127.0.0.1, or *.run.app preview hosts use relative URLs
  return '';
}

export function resolveAiApiUrl(endpoint: string): string {
  const origin = getAiBackendOrigin();
  const clean = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return origin ? `${origin}${clean}` : clean;
}

export async function fetchTutorQuota(): Promise<TutorQuota | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    const token = await user.getIdToken();
    const url = resolveAiApiUrl('/api/ai/tutor-quota');
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json') || !res.ok) return null;
    return (await res.json()) as TutorQuota;
  } catch {
    return null;
  }
}

export interface StreamTutorChatParams {
  message: string;
  mode: TutorMode;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  questionContext?: Question | null;
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
  onSources?: (sources: TutorSourceLink[]) => void;
  onDone?: (quota?: TutorQuota) => void;
}

export async function streamTutorChat(params: StreamTutorChatParams): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('AI টিউটর ব্যবহার করতে অনুগ্রহ করে প্রথমে লগইন করুন।');
  }
  const token = await user.getIdToken();
  const url = resolveAiApiUrl('/api/ai/tutor-chat');

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      signal: params.signal,
      body: JSON.stringify({
        message: params.message,
        mode: params.mode,
        history: params.history.slice(-10),
        questionContext: params.questionContext
          ? {
              id: params.questionContext.id,
              cat: params.questionContext.cat,
              q: params.questionContext.q,
              opts: params.questionContext.opts,
              ans: params.questionContext.ans,
              exp: params.questionContext.exp,
            }
          : undefined,
      }),
    });
  } catch (fetchErr) {
    if (fetchErr instanceof DOMException && fetchErr.name === 'AbortError') {
      throw fetchErr;
    }
    const rawMsg = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
    if (/Failed to fetch|NetworkError|Network request failed/i.test(rawMsg)) {
      if (typeof window !== 'undefined' && window.location.hostname.includes('github.io')) {
        throw new Error(
          'GitHub Pages থেকে AI ব্যাকএন্ডে সংযোগ করা যাচ্ছে না। আপনার ইন্টারনেট সংযোগ যাচাই করুন বা AI Studio থেকে অ্যাপটি Publish করুন।',
        );
      }
      throw new Error('AI সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে। অনুগ্রহ করে ইন্টারনেট সংযোগ পরীক্ষা করুন।');
    }
    throw fetchErr;
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const data = (await res.json()) as { error?: string };
      throw new Error(data.error || 'AI সেবা থেকে উত্তর পাওয়া যায়নি।');
    }
    if (typeof window !== 'undefined' && window.location.hostname.includes('github.io')) {
      throw new Error(
        `GitHub Pages থেকে AI ব্যাকএন্ড পাওয়া যায়নি (${res.status})। AI Studio থেকে অ্যাপটি Publish করা হয়েছে কিনা নিশ্চিত করুন।`,
      );
    }
    throw new Error(`AI সার্ভার রুট পাওয়া যায়নি (${res.status})।`);
  }

  if (!contentType.includes('text/event-stream') || !res.body) {
    throw new Error('AI সার্ভার থেকে লাইভ স্ট্রিম চালু হয়নি।');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sepIdx = buffer.indexOf('\n\n');
    while (sepIdx >= 0) {
      const rawEvent = buffer.slice(0, sepIdx);
      buffer = buffer.slice(sepIdx + 2);
      sepIdx = buffer.indexOf('\n\n');

      for (const line of rawEvent.split('\n')) {
        if (!line.startsWith('data:')) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;
        try {
          const evt = JSON.parse(jsonStr) as {
            type?: string;
            text?: string;
            error?: string;
            sources?: TutorSourceLink[];
            quota?: TutorQuota;
          };
          if (evt.type === 'delta' && evt.text) {
            params.onDelta(evt.text);
          } else if (evt.type === 'sources' && Array.isArray(evt.sources)) {
            params.onSources?.(
              evt.sources.filter(
                (s) =>
                  s &&
                  typeof s.url === 'string' &&
                  s.url.startsWith('https://') &&
                  typeof s.title === 'string',
              ),
            );
          } else if (evt.type === 'error') {
            throw new Error(evt.error || 'AI উত্তর তৈরি করতে সমস্যা হয়েছে।');
          } else if (evt.type === 'done') {
            params.onDone?.(evt.quota);
          }
        } catch (parseErr) {
          if (parseErr instanceof Error && parseErr.message && !/JSON/i.test(parseErr.message)) {
            throw parseErr;
          }
        }
      }
    }
  }
}
