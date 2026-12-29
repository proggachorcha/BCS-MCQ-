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

export async function fetchTutorQuota(): Promise<TutorQuota | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const token = await user.getIdToken();
  const res = await fetch('/api/ai/tutor-quota', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) return null;
  if (!res.ok) return null;
  return (await res.json()) as TutorQuota;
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

  const res = await fetch('/api/ai/tutor-chat', {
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

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const data = (await res.json()) as { error?: string };
      throw new Error(data.error || 'AI সেবা থেকে উত্তর পাওয়া যায়নি।');
    }
    throw new Error('AI সার্ভার রুট পাওয়া যায়নি।');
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
