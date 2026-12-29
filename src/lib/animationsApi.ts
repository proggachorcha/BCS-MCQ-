import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export type AnimationSourceType = 'upload' | 'url';

export interface AnimationMetaItem {
  id: string;
  title: string;
  topic: string;
  description: string;
  thumbnailUrl?: string;
  emoji?: string;
  duration?: string;
  sourceType: AnimationSourceType;
  url: string;
  sizeKb: number;
  viewCount: number;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface AnimationSaveInput {
  title: string;
  topic: string;
  description: string;
  thumbnailUrl?: string;
  emoji?: string;
  duration?: string;
  sourceType: AnimationSourceType;
  url?: string;
  html?: string;
}

export const GITHUB_ANIMATIONS_BASE_URL = 'https://proggachorcha.github.io/bcs-animations/';
export const MAX_ANIMATION_HTML_BYTES = 250 * 1024;
export const MAX_ANIMATION_HTML_CHARS = 260000;

export const ANIMATION_TOPIC_SUGGESTIONS = [
  'গণিত ও পাটিগণিত',
  'গণিত শর্টকাট',
  'বীজগণিত ও জ্যামিতি',
  'সাধারণ বিজ্ঞান',
  'ভূগোল ও পরিবেশ',
  'বাংলা ব্যাকরণ ও সাহিত্য',
  'ইংরেজি গ্রামার',
  'বাংলাদেশ বিষয়াবলি',
  'আন্তর্জাতিক বিষয়াবলি',
  'মানসিক দক্ষতা ও আইসিটি',
];

export const ANIMATION_EMOJI_PRESETS = [
  '🎬', '🧮', '🔢', '📐', '📊', '⚡',
  '🔬', '⚛️', '🧪', '🧬', '🌍', '🗺️',
  '💻', '🤖', '📚', '✍️', '📖', '🇧🇩',
  '🏛️', '🧠', '💡', '🎯', '⏱️', '🌟',
];

export const MAX_THUMBNAIL_DATA_URL_CHARS = 80000;
const NEW_ANIMATION_DAYS = 14;
const FAVORITES_KEY = 'proggachorcha_fav_animations_v1';
const WATCHED_KEY = 'proggachorcha_watched_animations_v1';
const MUTED_KEY = 'proggachorcha_anim_muted_v1';

export function isNewAnimation(createdAtMs?: number): boolean {
  if (!createdAtMs) return false;
  return Date.now() - createdAtMs <= NEW_ANIMATION_DAYS * 24 * 60 * 60 * 1000;
}

export function loadFavoriteAnimationIds(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveFavoriteAnimationIds(ids: string[]): void {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore
  }
}

export function toggleFavoriteAnimationId(
  currentIds: string[],
  id: string,
): { next: string[]; isFav: boolean } {
  const exists = currentIds.includes(id);
  const next = exists ? currentIds.filter((x) => x !== id) : [...currentIds, id];
  saveFavoriteAnimationIds(next);
  return { next, isFav: !exists };
}

export function loadWatchedAnimationIds(): string[] {
  try {
    const raw = localStorage.getItem(WATCHED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveWatchedAnimationIds(ids: string[]): void {
  try {
    localStorage.setItem(WATCHED_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore
  }
}

export function markAnimationWatched(currentIds: string[], id: string): string[] {
  if (currentIds.includes(id)) return currentIds;
  const next = [...currentIds, id];
  saveWatchedAnimationIds(next);
  return next;
}

export function toggleWatchedAnimationId(
  currentIds: string[],
  id: string,
): { next: string[]; isWatched: boolean } {
  const exists = currentIds.includes(id);
  const next = exists ? currentIds.filter((x) => x !== id) : [...currentIds, id];
  saveWatchedAnimationIds(next);
  return { next, isWatched: !exists };
}

export function loadAnimationMutedPref(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveAnimationMutedPref(muted: boolean): void {
  try {
    localStorage.setItem(MUTED_KEY, muted ? '1' : '0');
  } catch {
    // ignore
  }
}

export function getSmartAnimationEmoji(title: string, topic: string, customEmoji?: string): string {
  const cleaned = (customEmoji || '').trim();
  if (cleaned) return cleaned;
  const hay = `${title} ${topic}`.toLowerCase();
  if (/গুণ|ভাগ|যোগ|বিয়োগ|মাল্টি|গণিত|পাটিগণিত|বীজগণিত|সংখ্যা|multiply|math/.test(hay)) return '🧮';
  if (/জ্যামিতি|ত্রিভুজ|কোণ|বৃত্ত|geometry/.test(hay)) return '📐';
  if (/পরিসংখ্যান|গ্রাফ|শতকরা|সুদ|লাভ|ক্ষতি|অনুপাত/.test(hay)) return '📊';
  if (/শর্টকাট|ট্রিক|সূত্র/.test(hay)) return '⚡';
  if (/রসায়ন|অ্যাসিড|পর্যায়|মৌল|chemistry/.test(hay)) return '🧪';
  if (/পদার্থ|আলো|শক্তি|গতি|পরমাণু|physics/.test(hay)) return '⚛️';
  if (/জীব|কোষ|ডিএনএ|প্রাণী|উদ্ভিদ|রক্ত|মানবদেহ|biology/.test(hay)) return '🧬';
  if (/বিজ্ঞান|science/.test(hay)) return '🔬';
  if (/ভূগোল|মানচিত্র|নদী|পৃথিবী|বায়ু|জলবায়ু|পরিবেশ|geo/.test(hay)) return '🌍';
  if (/আইসিটি|কম্পিউটার|নেটওয়ার্ক|ইন্টারনেট|ডেটা|প্রোগ্রাম|ict/.test(hay)) return '💻';
  if (/বাংলাদেশ|সংবিধান|মুক্তিযুদ্ধ|ইতিহাস/.test(hay)) return '🇧🇩';
  if (/আন্তর্জাতিক|জাতিসংঘ|যুদ্ধ|রাজনীতি/.test(hay)) return '🗺️';
  if (/বাংলা|ব্যাকরণ|সাহিত্য|সন্ধি|সমাস|কারক/.test(hay)) return '📖';
  if (/ইংরেজি|english|grammar|tense|voice/.test(hay)) return '✍️';
  if (/মানসিক|বুদ্ধি|ধাঁধা|দক্ষতা/.test(hay)) return '🧠';
  return '🎬';
}

export function isValidThumbnailUrl(url: string): boolean {
  const trimmed = String(url || '').trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('data:image/webp;base64,') || trimmed.startsWith('data:image/jpeg;base64,')) {
    return trimmed.length <= MAX_THUMBNAIL_DATA_URL_CHARS;
  }
  return isValidAnimationHttpsUrl(trimmed);
}

/**
 * Compresses a device image file into a lightweight 16:10-friendly WebP/JPEG data URL
 * so it can be stored directly inside the animation metadata doc with fast loading.
 */
export async function compressAnimationThumbnail(
  file: File,
): Promise<{ dataUrl: string; sizeKb: number }> {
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

    const attempts: { maxW: number; quality: number; mime: 'image/webp' | 'image/jpeg' }[] = [
      { maxW: 640, quality: 0.84, mime: 'image/webp' },
      { maxW: 600, quality: 0.76, mime: 'image/webp' },
      { maxW: 520, quality: 0.7, mime: 'image/webp' },
      { maxW: 480, quality: 0.62, mime: 'image/webp' },
      { maxW: 560, quality: 0.78, mime: 'image/jpeg' },
      { maxW: 480, quality: 0.68, mime: 'image/jpeg' },
      { maxW: 420, quality: 0.58, mime: 'image/jpeg' },
    ];

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('ব্রাউজার ছবি কম্প্রেস করতে পারেনি।');
    }

    // Center-crop cleanly to 16:10 landscape poster ratio so thumbnails look crisp and uniform
    const targetRatio = 16 / 10;
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    const srcRatio = srcW / Math.max(1, srcH);

    let cropX = 0;
    let cropY = 0;
    let cropW = srcW;
    let cropH = srcH;
    if (srcRatio > targetRatio) {
      cropW = Math.round(srcH * targetRatio);
      cropX = Math.round((srcW - cropW) / 2);
    } else if (srcRatio < targetRatio) {
      cropH = Math.round(srcW / targetRatio);
      cropY = Math.round((srcH - cropH) / 2);
    }

    for (const { maxW, quality, mime } of attempts) {
      const outW = Math.min(maxW, Math.max(160, cropW));
      const outH = Math.max(100, Math.round(outW / targetRatio));
      canvas.width = outW;
      canvas.height = outH;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, outW, outH);

      const dataUrl = canvas.toDataURL(mime, quality);
      if (
        !dataUrl.startsWith('data:image/webp;base64,') &&
        !dataUrl.startsWith('data:image/jpeg;base64,')
      ) {
        continue;
      }
      if (dataUrl.length <= MAX_THUMBNAIL_DATA_URL_CHARS) {
        const approxBytes = Math.round(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);
        return {
          dataUrl,
          sizeKb: Math.max(1, Math.round(approxBytes / 1024)),
        };
      }
    }

    throw new Error('ছবিটি অনেক বড় হয়ে যাচ্ছে। অনুগ্রহ করে ছোট আকারের ছবি বাছুন।');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const META_COLLECTION = 'animations';
const PAYLOAD_COLLECTION = 'animationPayloads';

// Session memory cache so replaying an animation costs zero extra Firestore reads
const payloadMemoryCache = new Map<string, string>();

export function clearAnimationPayloadCache(): void {
  payloadMemoryCache.clear();
}

export function getUtf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function getKb(text: string): number {
  return Math.max(0.1, Math.round((getUtf8Bytes(text) / 1024) * 10) / 10);
}

/**
 * Safely compacts HTML whitespace (trims indentation and collapses blank lines)
 * without touching JS/CSS comments or regex syntax inside <script>/<style>/<pre>.
 */
export function compactAnimationHtml(rawHtml: string): string {
  const normalized = String(rawHtml || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';
  const lines = normalized.split('\n');
  const out: string[] = [];
  let inPre = false;
  let lastWasBlank = false;

  for (const line of lines) {
    if (/<pre[\s>]/i.test(line)) inPre = true;
    if (inPre) {
      out.push(line);
      if (/<\/pre>/i.test(line)) inPre = false;
      lastWasBlank = false;
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed) {
      if (!lastWasBlank) {
        out.push('');
        lastWasBlank = true;
      }
      continue;
    }
    out.push(trimmed);
    lastWasBlank = false;
  }

  return out.join('\n').trim();
}

export function normalizeAnimationUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://')) return trimmed;
  // Reject insecure schemes explicitly
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return trimmed;
  // Treat bare filename (e.g., "profit-loss.html") as relative to the owner's GitHub Pages repo
  return `${GITHUB_ANIMATIONS_BASE_URL}${trimmed.replace(/^\/+/, '')}`;
}

export function isValidAnimationHttpsUrl(url: string): boolean {
  if (!url || url.length < 10 || url.length > 1000 || !url.startsWith('https://')) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Injects lightweight client-side anti-copy / anti-save deterrents inside the sandboxed srcDoc.
 */
export function buildProtectedSrcDoc(rawHtml: string): string {
  const guardCss = `<style data-prg-guard>
html, body {
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
}
img, svg, canvas {
  -webkit-user-drag: none;
}
html.prg-paused,
html.prg-paused *,
html.prg-paused *::before,
html.prg-paused *::after {
  animation-play-state: paused !important;
}
</style>`;

  const guardHeadJs = `<script data-prg-pause>
(function(){
  if (window.__prgPauseInit) return;
  window.__prgPauseInit = true;

  var paused = false;
  var muted = false;
  var nativeSetTimeout = window.setTimeout.bind(window);
  var nativeClearTimeout = window.clearTimeout.bind(window);
  var nativeSetInterval = window.setInterval.bind(window);
  var nativeClearInterval = window.clearInterval.bind(window);
  var nativeRaf = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : null;
  var nativeCancelRaf = window.cancelAnimationFrame ? window.cancelAnimationFrame.bind(window) : null;
  var nativeDateNow = Date.now.bind(Date);
  var nativePerfNow = (window.performance && window.performance.now) ? window.performance.now.bind(window.performance) : null;

  var pausedDateStart = 0;
  var pausedDateTotal = 0;
  var pausedPerfStart = 0;
  var pausedPerfTotal = 0;

  function effectiveDateNow() {
    if (paused) return pausedDateStart - pausedDateTotal;
    return nativeDateNow() - pausedDateTotal;
  }
  function effectivePerfNow() {
    if (!nativePerfNow) return 0;
    if (paused) return pausedPerfStart - pausedPerfTotal;
    return nativePerfNow() - pausedPerfTotal;
  }

  try {
    Date.now = effectiveDateNow;
  } catch (e) {}
  if (nativePerfNow) {
    try {
      Object.defineProperty(window.performance, 'now', {
        configurable: true,
        writable: true,
        value: effectivePerfNow,
      });
    } catch (e) {}
  }

  var nextId = 10000;
  var timeouts = Object.create(null);
  var intervals = Object.create(null);
  var rafs = Object.create(null);
  var pausedAnims = [];
  var pausedMedia = [];
  var trackedMedia = [];
  var savedMediaMuted = [];
  var audioContexts = [];
  var pausedAudioContexts = [];
  var pausedSpeech = false;
  var origMediaPlay = (window.HTMLMediaElement && window.HTMLMediaElement.prototype && window.HTMLMediaElement.prototype.play)
    ? window.HTMLMediaElement.prototype.play
    : null;
  var origAudioCtxResumes = [];
  var origAudioNodeConnect = (window.AudioNode && window.AudioNode.prototype && window.AudioNode.prototype.connect)
    ? window.AudioNode.prototype.connect
    : null;
  var origAudioNodeDisconnect = (window.AudioNode && window.AudioNode.prototype && window.AudioNode.prototype.disconnect)
    ? window.AudioNode.prototype.disconnect
    : null;

  function rememberUnique(list, item) {
    if (!item) return;
    if (list.indexOf(item) === -1) list.push(item);
  }

  function getMasterGain(ctx) {
    if (!ctx || typeof ctx.createGain !== 'function' || !origAudioNodeConnect) return null;
    if (!ctx.__prgMasterGain) {
      try {
        var g = ctx.createGain();
        g.gain.value = muted ? 0 : 1;
        origAudioNodeConnect.call(g, ctx.destination);
        ctx.__prgMasterGain = g;
      } catch (e) {
        return null;
      }
    }
    return ctx.__prgMasterGain;
  }

  function applyMasterGainValue(ctx, isMuted) {
    var g = getMasterGain(ctx);
    if (!g) return;
    try {
      if (typeof g.gain.setValueAtTime === 'function' && typeof ctx.currentTime === 'number') {
        g.gain.setValueAtTime(isMuted ? 0 : 1, ctx.currentTime);
      } else {
        g.gain.value = isMuted ? 0 : 1;
      }
    } catch (e) {
      try { g.gain.value = isMuted ? 0 : 1; } catch (e2) {}
    }
  }

  try {
    if (origAudioNodeConnect && !origAudioNodeConnect.__prgWrapped) {
      var wrappedConnect = function (target) {
        if (target && target.context && target === target.context.destination && this !== target.context.__prgMasterGain) {
          rememberUnique(audioContexts, target.context);
          var master = getMasterGain(target.context);
          if (master) {
            var args = Array.prototype.slice.call(arguments);
            args[0] = master;
            origAudioNodeConnect.apply(this, args);
            return target;
          }
        }
        return origAudioNodeConnect.apply(this, arguments);
      };
      wrappedConnect.__prgWrapped = true;
      window.AudioNode.prototype.connect = wrappedConnect;
    }
    if (origAudioNodeDisconnect && !origAudioNodeDisconnect.__prgWrapped) {
      var wrappedDisconnect = function (target) {
        if (target && target.context && target === target.context.destination && target.context.__prgMasterGain) {
          try {
            var args = Array.prototype.slice.call(arguments);
            args[0] = target.context.__prgMasterGain;
            return origAudioNodeDisconnect.apply(this, args);
          } catch (e) {}
        }
        return origAudioNodeDisconnect.apply(this, arguments);
      };
      wrappedDisconnect.__prgWrapped = true;
      window.AudioNode.prototype.disconnect = wrappedDisconnect;
    }
  } catch (e) {}

  function wrapAudioContext(name) {
    var Orig = window[name];
    if (!Orig || Orig.__prgWrapped) return;
    var proto = Orig.prototype;
    if (proto && typeof proto.resume === 'function' && !proto.resume.__prgWrapped) {
      var origResume = proto.resume;
      origAudioCtxResumes.push({ proto: proto, fn: origResume });
      var wrappedResume = function () {
        rememberUnique(audioContexts, this);
        applyMasterGainValue(this, muted);
        if (paused) {
          rememberUnique(pausedAudioContexts, this);
          return Promise.resolve();
        }
        return origResume.apply(this, arguments);
      };
      wrappedResume.__prgWrapped = true;
      proto.resume = wrappedResume;
    }
    var Wrapped = function () {
      var ctx = (typeof Reflect !== 'undefined' && Reflect.construct)
        ? Reflect.construct(Orig, arguments, new.target || Wrapped)
        : new Orig();
      rememberUnique(audioContexts, ctx);
      applyMasterGainValue(ctx, muted);
      if (paused && typeof ctx.suspend === 'function') {
        try {
          var sp = ctx.suspend();
          if (sp && typeof sp.catch === 'function') sp.catch(function () {});
        } catch (e) {}
        rememberUnique(pausedAudioContexts, ctx);
      }
      return ctx;
    };
    Wrapped.prototype = Orig.prototype;
    try { Object.setPrototypeOf(Wrapped, Orig); } catch (e) {}
    Wrapped.__prgWrapped = true;
    window[name] = Wrapped;
  }

  try { wrapAudioContext('AudioContext'); } catch (e) {}
  try { wrapAudioContext('webkitAudioContext'); } catch (e) {}

  try {
    if (window.Audio && !window.Audio.__prgWrapped) {
      var OrigAudio = window.Audio;
      var WrappedAudio = function () {
        var el = (typeof Reflect !== 'undefined' && Reflect.construct)
          ? Reflect.construct(OrigAudio, arguments, new.target || WrappedAudio)
          : new OrigAudio(arguments[0]);
        rememberUnique(trackedMedia, el);
        if (muted) {
          try {
            savedMediaMuted.push({ el: el, wasMuted: Boolean(el.muted) });
            el.muted = true;
          } catch (e) {}
        }
        return el;
      };
      WrappedAudio.prototype = OrigAudio.prototype;
      try { Object.setPrototypeOf(WrappedAudio, OrigAudio); } catch (e) {}
      WrappedAudio.__prgWrapped = true;
      window.Audio = WrappedAudio;
    }
  } catch (e) {}

  function findSavedMutedIndex(el) {
    for (var i = 0; i < savedMediaMuted.length; i++) {
      if (savedMediaMuted[i].el === el) return i;
    }
    return -1;
  }

  function applyMuteToMedia(el, isMuted) {
    if (!el) return;
    try {
      if (isMuted) {
        if (findSavedMutedIndex(el) === -1) {
          savedMediaMuted.push({ el: el, wasMuted: Boolean(el.muted) });
        }
        el.muted = true;
      } else {
        var idx = findSavedMutedIndex(el);
        if (idx !== -1) {
          el.muted = savedMediaMuted[idx].wasMuted;
          savedMediaMuted.splice(idx, 1);
        }
      }
    } catch (e) {}
  }

  try {
    if (origMediaPlay && !origMediaPlay.__prgWrapped) {
      var wrappedPlay = function () {
        rememberUnique(trackedMedia, this);
        if (muted) applyMuteToMedia(this, true);
        if (paused) {
          rememberUnique(pausedMedia, this);
          return Promise.resolve();
        }
        return origMediaPlay.apply(this, arguments);
      };
      wrappedPlay.__prgWrapped = true;
      window.HTMLMediaElement.prototype.play = wrappedPlay;
    }
  } catch (e) {}

  try {
    if (window.speechSynthesis && typeof window.speechSynthesis.speak === 'function' && !window.speechSynthesis.speak.__prgWrapped) {
      var origSpeak = window.speechSynthesis.speak.bind(window.speechSynthesis);
      var wrappedSpeak = function (utterance) {
        if (muted && utterance) {
          try { utterance.volume = 0; } catch (e) {}
        }
        return origSpeak(utterance);
      };
      wrappedSpeak.__prgWrapped = true;
      window.speechSynthesis.speak = wrappedSpeak;
    }
  } catch (e) {}

  function getOriginalResumeFor(ctx) {
    for (var i = 0; i < origAudioCtxResumes.length; i++) {
      if (origAudioCtxResumes[i].proto && origAudioCtxResumes[i].proto.isPrototypeOf(ctx)) {
        return origAudioCtxResumes[i].fn;
      }
    }
    return null;
  }

  function invokeCb(cb, args) {
    if (typeof cb === 'function') {
      cb.apply(window, args);
    } else if (typeof cb === 'string') {
      try { (0, eval)(cb); } catch (e) {}
    }
  }

  function scheduleTimeoutEntry(entry) {
    entry.fireAt = nativeDateNow() + entry.remaining;
    entry.nativeId = nativeSetTimeout(function () {
      if (!timeouts[entry.id]) return;
      delete timeouts[entry.id];
      invokeCb(entry.cb, entry.args);
    }, Math.max(0, entry.remaining));
  }

  function scheduleIntervalEntry(entry, delayMs) {
    entry.isFirst = true;
    entry.fireAt = nativeDateNow() + delayMs;
    entry.nativeId = nativeSetTimeout(function () {
      if (!intervals[entry.id]) return;
      entry.isFirst = false;
      entry.fireAt = nativeDateNow() + entry.delay;
      entry.nativeId = nativeSetInterval(function () {
        if (!intervals[entry.id]) return;
        entry.fireAt = nativeDateNow() + entry.delay;
        invokeCb(entry.cb, entry.args);
      }, entry.delay);
      invokeCb(entry.cb, entry.args);
    }, Math.max(0, delayMs));
  }

  window.setTimeout = function (cb, delay) {
    var args = Array.prototype.slice.call(arguments, 2);
    var ms = Number(delay);
    if (!isFinite(ms) || ms < 0) ms = 0;
    var id = nextId++;
    var entry = { id: id, cb: cb, args: args, remaining: ms, fireAt: 0, nativeId: 0 };
    timeouts[id] = entry;
    if (!paused) {
      scheduleTimeoutEntry(entry);
    }
    return id;
  };

  window.clearTimeout = function (id) {
    var entry = timeouts[id];
    if (entry) {
      if (entry.nativeId) nativeClearTimeout(entry.nativeId);
      delete timeouts[id];
      return;
    }
    var iEntry = intervals[id];
    if (iEntry) {
      if (iEntry.nativeId) {
        if (iEntry.isFirst) nativeClearTimeout(iEntry.nativeId);
        else nativeClearInterval(iEntry.nativeId);
      }
      delete intervals[id];
      return;
    }
    try { nativeClearTimeout(id); } catch (e) {}
  };

  window.setInterval = function (cb, delay) {
    var args = Array.prototype.slice.call(arguments, 2);
    var ms = Number(delay);
    if (!isFinite(ms) || ms < 0) ms = 0;
    var id = nextId++;
    var entry = { id: id, cb: cb, args: args, delay: ms, remaining: ms, fireAt: 0, nativeId: 0, isFirst: true };
    intervals[id] = entry;
    if (!paused) {
      entry.fireAt = nativeDateNow() + ms;
      entry.isFirst = false;
      entry.nativeId = nativeSetInterval(function () {
        if (!intervals[entry.id]) return;
        entry.fireAt = nativeDateNow() + entry.delay;
        invokeCb(entry.cb, entry.args);
      }, ms);
    }
    return id;
  };

  window.clearInterval = window.clearTimeout;

  if (nativeRaf) {
    window.requestAnimationFrame = function (cb) {
      var id = nextId++;
      var entry = { id: id, cb: cb, nativeId: 0 };
      rafs[id] = entry;
      if (!paused) {
        entry.nativeId = nativeRaf(function () {
          if (!rafs[id]) return;
          delete rafs[id];
          cb(effectivePerfNow());
        });
      }
      return id;
    };
    window.cancelAnimationFrame = function (id) {
      var entry = rafs[id];
      if (entry) {
        if (entry.nativeId && nativeCancelRaf) nativeCancelRaf(entry.nativeId);
        delete rafs[id];
        return;
      }
      if (nativeCancelRaf) {
        try { nativeCancelRaf(id); } catch (e) {}
      }
    };
  }

  function doPause() {
    if (paused) return;
    paused = true;
    pausedDateStart = nativeDateNow();
    if (nativePerfNow) pausedPerfStart = nativePerfNow();

    try { document.documentElement.classList.add('prg-paused'); } catch (e) {}

    var now = nativeDateNow();
    Object.keys(timeouts).forEach(function (k) {
      var entry = timeouts[k];
      if (entry.nativeId) {
        nativeClearTimeout(entry.nativeId);
        entry.nativeId = 0;
        entry.remaining = Math.max(0, entry.fireAt - now);
      }
    });
    Object.keys(intervals).forEach(function (k) {
      var entry = intervals[k];
      if (entry.nativeId) {
        if (entry.isFirst) nativeClearTimeout(entry.nativeId);
        else nativeClearInterval(entry.nativeId);
        entry.nativeId = 0;
        entry.remaining = Math.max(0, entry.fireAt - now);
      }
    });
    Object.keys(rafs).forEach(function (k) {
      var entry = rafs[k];
      if (entry.nativeId && nativeCancelRaf) {
        nativeCancelRaf(entry.nativeId);
        entry.nativeId = 0;
      }
    });

    pausedAnims = [];
    if (document.getAnimations) {
      try {
        document.getAnimations({ subtree: true }).forEach(function (anim) {
          if (anim.playState === 'running') {
            anim.pause();
            pausedAnims.push(anim);
          }
        });
      } catch (e) {}
    }

    try {
      document.querySelectorAll('svg').forEach(function (svg) {
        if (typeof svg.pauseAnimations === 'function') {
          svg.pauseAnimations();
        }
      });
    } catch (e) {}

    pausedMedia = [];
    try {
      var allMedia = [];
      document.querySelectorAll('video, audio').forEach(function (m) {
        rememberUnique(allMedia, m);
      });
      trackedMedia.forEach(function (m) {
        rememberUnique(allMedia, m);
      });
      allMedia.forEach(function (media) {
        try {
          if (!media.paused && !media.ended) {
            media.pause();
            rememberUnique(pausedMedia, media);
          }
        } catch (e) {}
      });
    } catch (e) {}

    pausedAudioContexts = [];
    audioContexts.forEach(function (ctx) {
      try {
        if (ctx && ctx.state === 'running' && typeof ctx.suspend === 'function') {
          var p = ctx.suspend();
          if (p && typeof p.catch === 'function') p.catch(function () {});
          rememberUnique(pausedAudioContexts, ctx);
        }
      } catch (e) {}
    });

    pausedSpeech = false;
    try {
      if (window.speechSynthesis && window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        window.speechSynthesis.pause();
        pausedSpeech = true;
      }
    } catch (e) {}
  }

  function doResume() {
    if (!paused) return;
    pausedDateTotal += Math.max(0, nativeDateNow() - pausedDateStart);
    if (nativePerfNow) {
      pausedPerfTotal += Math.max(0, nativePerfNow() - pausedPerfStart);
    }
    paused = false;

    try { document.documentElement.classList.remove('prg-paused'); } catch (e) {}

    pausedAnims.forEach(function (anim) {
      try { anim.play(); } catch (e) {}
    });
    pausedAnims = [];

    try {
      document.querySelectorAll('svg').forEach(function (svg) {
        if (typeof svg.unpauseAnimations === 'function') {
          svg.unpauseAnimations();
        }
      });
    } catch (e) {}

    pausedMedia.forEach(function (media) {
      try {
        var p = origMediaPlay ? origMediaPlay.call(media) : media.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } catch (e) {}
    });
    pausedMedia = [];

    pausedAudioContexts.forEach(function (ctx) {
      try {
        if (ctx && ctx.state === 'suspended') {
          var origRes = getOriginalResumeFor(ctx);
          var p = origRes ? origRes.call(ctx) : ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        }
      } catch (e) {}
    });
    pausedAudioContexts = [];

    if (pausedSpeech) {
      try {
        if (window.speechSynthesis) window.speechSynthesis.resume();
      } catch (e) {}
      pausedSpeech = false;
    }

    Object.keys(timeouts).forEach(function (k) {
      var entry = timeouts[k];
      if (!entry.nativeId) scheduleTimeoutEntry(entry);
    });
    Object.keys(intervals).forEach(function (k) {
      var entry = intervals[k];
      if (!entry.nativeId) scheduleIntervalEntry(entry, entry.remaining);
    });
    if (nativeRaf) {
      var toRun = Object.keys(rafs).map(function (k) { return rafs[k]; });
      toRun.forEach(function (entry) {
        if (!rafs[entry.id] || entry.nativeId) return;
        entry.nativeId = nativeRaf(function () {
          if (!rafs[entry.id]) return;
          delete rafs[entry.id];
          entry.cb(effectivePerfNow());
        });
      });
    }
  }

  function setMutedState(nextMuted) {
    muted = Boolean(nextMuted);
    audioContexts.forEach(function (ctx) {
      applyMasterGainValue(ctx, muted);
    });
    try {
      var allMedia = [];
      document.querySelectorAll('video, audio').forEach(function (m) {
        rememberUnique(allMedia, m);
      });
      trackedMedia.forEach(function (m) {
        rememberUnique(allMedia, m);
      });
      allMedia.forEach(function (m) {
        applyMuteToMedia(m, muted);
      });
    } catch (e) {}
    if (muted) {
      try {
        if (window.speechSynthesis && window.speechSynthesis.speaking) {
          window.speechSynthesis.cancel();
        }
      } catch (e) {}
    }
  }

  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.type !== 'prg-anim-control') return;
    if (d.action === 'pause') doPause();
    else if (d.action === 'play') doResume();
    else if (d.action === 'mute') setMutedState(true);
    else if (d.action === 'unmute') setMutedState(false);
  });
})();
<\/script>`;

  const guardJs = `<script data-prg-guard>
(function(){
  document.addEventListener('contextmenu', function(e){ e.preventDefault(); }, true);
  document.addEventListener('dragstart', function(e){ e.preventDefault(); }, true);
  document.addEventListener('keydown', function(e){
    var k = (e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (k === 's' || k === 'u' || k === 'p' || k === 'c')) {
      e.preventDefault();
    }
  }, true);
})();
<\/script>`;

  const html = String(rawHtml || '').trim();
  if (!html) return '';

  const headInject = `${guardCss}${guardHeadJs}`;

  // Inject pause/timer wrappers as early as possible in <head> before animation scripts execute
  if (/<html[\s>]/i.test(html) || /<!doctype/i.test(html)) {
    let result = html;
    if (/<head[^>]*>/i.test(result)) {
      result = result.replace(/<head([^>]*)>/i, `<head$1>${headInject}`);
    } else if (/<\/head>/i.test(result)) {
      result = result.replace(/<\/head>/i, `${headInject}</head>`);
    } else if (/<body[\s>]/i.test(result)) {
      result = result.replace(/<body([^>]*)>/i, `${headInject}<body$1>`);
    } else {
      result = `${headInject}\n${result}`;
    }

    if (/<\/body>/i.test(result)) {
      result = result.replace(/<\/body>/i, `${guardJs}</body>`);
    } else {
      result = `${result}\n${guardJs}`;
    }
    return result;
  }

  // Wrap partial HTML snippets inside a clean responsive shell
  return `<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${headInject}
<style>html,body{margin:0;padding:0;width:100%;height:100%;background:#ffffff;overflow:auto;}</style>
</head>
<body>
${html}
${guardJs}
</body>
</html>`;
}

function makeAnimationId(): string {
  return `an_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function mapDocToMeta(id: string, data: Record<string, unknown>): AnimationMetaItem | null {
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  const topic = typeof data.topic === 'string' ? data.topic.trim() : '';
  if (!title || !topic) return null;
  const sourceType: AnimationSourceType = data.sourceType === 'url' ? 'url' : 'upload';
  const url = typeof data.url === 'string' ? data.url.trim() : '';
  const sizeKb = typeof data.sizeKb === 'number' && Number.isFinite(data.sizeKb)
    ? Math.max(0, data.sizeKb)
    : 0;
  const viewCount = typeof data.viewCount === 'number' && Number.isFinite(data.viewCount)
    ? Math.max(0, Math.floor(data.viewCount))
    : 0;
  const createdTs = data.createdAt as { toMillis?: () => number } | undefined;
  const updatedTs = data.updatedAt as { toMillis?: () => number } | undefined;
  const thumbnailUrl = typeof data.thumbnailUrl === 'string' ? data.thumbnailUrl.trim() : '';
  const emoji = typeof data.emoji === 'string' ? data.emoji.trim() : '';
  const duration = typeof data.duration === 'string' ? data.duration.trim() : '';
  return {
    id,
    title,
    topic,
    description: typeof data.description === 'string' ? data.description : '',
    thumbnailUrl,
    emoji,
    duration,
    sourceType,
    url,
    sizeKb,
    viewCount,
    createdAtMs: typeof createdTs?.toMillis === 'function' ? createdTs.toMillis() : undefined,
    updatedAtMs: typeof updatedTs?.toMillis === 'function' ? updatedTs.toMillis() : undefined,
  };
}

export async function fetchAnimationsList(): Promise<AnimationMetaItem[]> {
  try {
    const q = query(
      collection(db, META_COLLECTION),
      orderBy('createdAt', 'desc'),
      limit(200),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDocToMeta(d.id, d.data() as Record<string, unknown>))
      .filter((item): item is AnimationMetaItem => item !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, META_COLLECTION);
  }
}

export async function fetchAnimationPayload(id: string): Promise<string> {
  const cached = payloadMemoryCache.get(id);
  if (cached) return cached;

  const path = `${PAYLOAD_COLLECTION}/${id}`;
  try {
    const snap = await getDoc(doc(db, PAYLOAD_COLLECTION, id));
    if (!snap.exists()) {
      throw new Error('অ্যানিমেশনের HTML কনটেন্ট পাওয়া যায়নি।');
    }
    const html = typeof snap.data()?.html === 'string' ? snap.data().html : '';
    if (!html) {
      throw new Error('অ্যানিমেশনের HTML কনটেন্ট খালি।');
    }
    payloadMemoryCache.set(id, html);
    return html;
  } catch (error) {
    if (error instanceof Error && error.message.includes('কনটেন্ট')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function validateAndPrepare(
  input: AnimationSaveInput,
  requireHtmlWhenUpload: boolean,
): {
  title: string;
  topic: string;
  description: string;
  thumbnailUrl: string;
  emoji: string;
  duration: string;
  sourceType: AnimationSourceType;
  url: string;
  html: string | null;
  sizeKb: number;
} {
  const title = String(input.title || '').trim().slice(0, 160);
  const topic = String(input.topic || '').trim().slice(0, 100);
  const description = String(input.description || '').trim().slice(0, 500);
  const thumbnailUrl = String(input.thumbnailUrl || '').trim().slice(0, MAX_THUMBNAIL_DATA_URL_CHARS);
  const emoji = String(input.emoji || '').trim().slice(0, 16);
  const duration = String(input.duration || '').trim().slice(0, 30);
  const sourceType: AnimationSourceType = input.sourceType === 'url' ? 'url' : 'upload';

  if (!title) throw new Error('শিরোনাম লিখুন।');
  if (!topic) throw new Error('টপিক বা বিষয় লিখুন।');
  if (thumbnailUrl && !isValidThumbnailUrl(thumbnailUrl)) {
    throw new Error('কভার ছবির লিংকটি সঠিক https:// হতে হবে অথবা ডিভাইস থেকে ছবি আপলোড করুন।');
  }

  if (sourceType === 'url') {
    const normalizedUrl = normalizeAnimationUrl(input.url || '');
    if (!isValidAnimationHttpsUrl(normalizedUrl)) {
      throw new Error('সঠিক https:// লিংক অথবা GitHub Pages ফাইলের নাম দিন।');
    }
    return { title, topic, description, thumbnailUrl, emoji, duration, sourceType, url: normalizedUrl, html: null, sizeKb: 0 };
  }

  const rawHtml = String(input.html || '');
  if (!rawHtml.trim()) {
    if (requireHtmlWhenUpload) {
      throw new Error('একটি .html ফাইল আপলোড করুন অথবা HTML কোড পেস্ট করুন।');
    }
    return { title, topic, description, thumbnailUrl, emoji, duration, sourceType, url: '', html: null, sizeKb: 0 };
  }

  const compacted = compactAnimationHtml(rawHtml);
  const bytes = getUtf8Bytes(compacted);
  if (bytes > MAX_ANIMATION_HTML_BYTES || compacted.length > MAX_ANIMATION_HTML_CHARS) {
    throw new Error(
      `ফাইলটি অনেক বড় (${Math.round(bytes / 1024)} KB)। সরাসরি আপলোডের সর্বোচ্চ সীমা ২৫০ KB — বড় ফাইলের জন্য "GitHub Pages লিংক" অপশনটি ব্যবহার করুন।`,
    );
  }

  return {
    title,
    topic,
    description,
    thumbnailUrl,
    emoji,
    duration,
    sourceType,
    url: '',
    html: compacted,
    sizeKb: getKb(compacted),
  };
}

export async function createAnimation(input: AnimationSaveInput): Promise<AnimationMetaItem> {
  const prepared = validateAndPrepare(input, true);
  const id = makeAnimationId();
  const metaRef = doc(db, META_COLLECTION, id);

  try {
    const batch = writeBatch(db);
    batch.set(metaRef, {
      title: prepared.title,
      topic: prepared.topic,
      description: prepared.description,
      thumbnailUrl: prepared.thumbnailUrl,
      emoji: prepared.emoji,
      duration: prepared.duration,
      sourceType: prepared.sourceType,
      url: prepared.url,
      sizeKb: prepared.sizeKb,
      viewCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (prepared.sourceType === 'upload' && prepared.html) {
      const payloadRef = doc(db, PAYLOAD_COLLECTION, id);
      batch.set(payloadRef, {
        html: prepared.html,
        sizeKb: prepared.sizeKb,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    if (prepared.sourceType === 'upload' && prepared.html) {
      payloadMemoryCache.set(id, prepared.html);
    }
    const now = Date.now();
    return {
      id,
      title: prepared.title,
      topic: prepared.topic,
      description: prepared.description,
      thumbnailUrl: prepared.thumbnailUrl,
      emoji: prepared.emoji,
      duration: prepared.duration,
      sourceType: prepared.sourceType,
      url: prepared.url,
      sizeKb: prepared.sizeKb,
      viewCount: 0,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${META_COLLECTION}/${id}`);
  }
}

export async function updateAnimation(
  existing: AnimationMetaItem,
  input: AnimationSaveInput,
): Promise<AnimationMetaItem> {
  const switchingToUpload = existing.sourceType === 'url' && input.sourceType === 'upload';
  const prepared = validateAndPrepare(input, switchingToUpload);
  const metaRef = doc(db, META_COLLECTION, existing.id);
  const payloadRef = doc(db, PAYLOAD_COLLECTION, existing.id);

  const finalSizeKb =
    prepared.sourceType === 'url'
      ? 0
      : prepared.html
        ? prepared.sizeKb
        : existing.sizeKb;

  try {
    const batch = writeBatch(db);
    batch.update(metaRef, {
      title: prepared.title,
      topic: prepared.topic,
      description: prepared.description,
      thumbnailUrl: prepared.thumbnailUrl,
      emoji: prepared.emoji,
      duration: prepared.duration,
      sourceType: prepared.sourceType,
      url: prepared.url,
      sizeKb: finalSizeKb,
      updatedAt: serverTimestamp(),
    });

    if (prepared.sourceType === 'upload' && prepared.html) {
      batch.set(payloadRef, {
        html: prepared.html,
        sizeKb: prepared.sizeKb,
        updatedAt: serverTimestamp(),
      });
    } else if (prepared.sourceType === 'url' && existing.sourceType === 'upload') {
      // Reclaim Firestore storage when migrating an upload to a GitHub Pages URL
      batch.delete(payloadRef);
    }

    await batch.commit();

    if (prepared.sourceType === 'upload' && prepared.html) {
      payloadMemoryCache.set(existing.id, prepared.html);
    } else if (prepared.sourceType === 'url') {
      payloadMemoryCache.delete(existing.id);
    }

    return {
      ...existing,
      title: prepared.title,
      topic: prepared.topic,
      description: prepared.description,
      thumbnailUrl: prepared.thumbnailUrl,
      emoji: prepared.emoji,
      duration: prepared.duration,
      sourceType: prepared.sourceType,
      url: prepared.url,
      sizeKb: finalSizeKb,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${META_COLLECTION}/${existing.id}`);
  }
}

export async function recordAnimationView(id: string): Promise<boolean> {
  if (!id || !auth.currentUser) return false;
  try {
    await updateDoc(doc(db, META_COLLECTION, id), {
      viewCount: increment(1),
    });
    return true;
  } catch {
    return false;
  }
}

export async function deleteAnimation(item: AnimationMetaItem): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, META_COLLECTION, item.id));
    if (item.sourceType === 'upload') {
      batch.delete(doc(db, PAYLOAD_COLLECTION, item.id));
    }
    await batch.commit();
    payloadMemoryCache.delete(item.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${META_COLLECTION}/${item.id}`);
  }
}
