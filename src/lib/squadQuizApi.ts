import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { isSafeAvatarUrl } from './avatarPresets';
import { sanitizePublicDisplayName, validateUsername } from './gamification';
import { stableQuestionId } from './parser';
import type { Question } from '../types';

export type SquadRoomStatus = 'lobby' | 'question' | 'reveal' | 'finished';

export interface SquadRoom {
  id: string;
  code: string;
  label: string;
  subjectCat: string;
  questionIds: string[];
  questionCount: number;
  secsPerQuestion: number;
  maxPlayers: number;
  creatorUid: string;
  creatorName: string;
  creatorUsername?: string;
  participantUids: string[];
  status: SquadRoomStatus;
  currentQIdx: number;
  questionStartedAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SquadPlayer {
  uid: string;
  displayName: string;
  username?: string;
  avatarUrl?: string;
  equippedFrame?: string;
  equippedTitle?: string;
  score: number;
  correctCount: number;
  streak: number;
  lastAnsweredQIdx: number;
  lastPickedOpt: number;
  lastResponseMs: number;
  lastAwardedPts: number;
  joinedAtMs: number;
  updatedAtMs: number;
}

function toMs(val: unknown): number {
  if (!val) return Date.now();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

function safeDisplayName(raw?: string | null): string {
  const cleaned = sanitizePublicDisplayName(raw || 'শিক্ষার্থী')
    .replace(/@/g, '')
    .trim()
    .slice(0, 60);
  return cleaned || 'শিক্ষার্থী';
}

function safeUsername(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().toLowerCase();
  return validateUsername(trimmed) === null ? trimmed : undefined;
}

export function normalizeSquadCode(raw: string): string {
  return String(raw || '')
    .replace(/[০-৯]/g, (ch) => String('০১২৩৪৫৬৭৮৯'.indexOf(ch)))
    .replace(/[^0-9]/g, '')
    .slice(0, 4);
}

function generate4DigitCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function generateSquadRoomId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `sq_${ts}_${rand}`;
}

export function buildSquadRoomUrl(code: string): string {
  const clean = normalizeSquadCode(code);
  try {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    if (clean) url.searchParams.set('squad', clean);
    return url.toString();
  } catch {
    return `https://proggachorcha.github.io/BCS-MCQ-/?squad=${encodeURIComponent(clean)}`;
  }
}

/**
 * Kahoot-inspired fast-finger scoring:
 * Base 500 pts for correct + up to 500 speed bonus + streak bonus (up to +250).
 */
export function calcSquadPoints(params: {
  isCorrect: boolean;
  responseMs: number;
  limitMs: number;
  nextStreak: number;
}): number {
  if (!params.isCorrect) return 0;
  const clampedLimit = Math.max(5000, params.limitMs);
  const clampedElapsed = Math.max(0, Math.min(clampedLimit, params.responseMs));
  const speedRatio = 1 - clampedElapsed / clampedLimit;
  const speedBonus = Math.round(500 * Math.pow(speedRatio, 0.85));
  const streakBonus = Math.min(250, Math.max(0, (params.nextStreak - 1) * 50));
  return Math.min(1500, 500 + speedBonus + streakBonus);
}

function mapSquadRoomDoc(id: string, data: Record<string, unknown>): SquadRoom {
  const questionIds = Array.isArray(data.questionIds)
    ? data.questionIds.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 20)
    : [];
  const participantUids = Array.isArray(data.participantUids)
    ? data.participantUids.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 10)
    : [];
  const status: SquadRoomStatus =
    data.status === 'question' || data.status === 'reveal' || data.status === 'finished'
      ? data.status
      : 'lobby';

  return {
    id,
    code: typeof data.code === 'string' ? data.code : '0000',
    label: typeof data.label === 'string' && data.label.trim() ? data.label : 'স্কোয়াড কুইজ',
    subjectCat: typeof data.subjectCat === 'string' ? data.subjectCat : 'সব বিষয়',
    questionIds,
    questionCount: Math.max(5, Math.min(20, Number(data.questionCount) || questionIds.length || 10)),
    secsPerQuestion: Math.max(10, Math.min(30, Number(data.secsPerQuestion) || 15)),
    maxPlayers: Math.max(4, Math.min(10, Number(data.maxPlayers) || 10)),
    creatorUid: typeof data.creatorUid === 'string' ? data.creatorUid : '',
    creatorName: safeDisplayName(typeof data.creatorName === 'string' ? data.creatorName : 'হোস্ট'),
    ...(typeof data.creatorUsername === 'string' && data.creatorUsername
      ? { creatorUsername: data.creatorUsername }
      : {}),
    participantUids,
    status,
    currentQIdx: Math.max(0, Number(data.currentQIdx) || 0),
    questionStartedAtMs: Math.max(0, Number(data.questionStartedAtMs) || 0),
    createdAtMs: toMs(data.createdAt),
    updatedAtMs: toMs(data.updatedAt),
  };
}

function mapSquadPlayerDoc(id: string, data: Record<string, unknown>): SquadPlayer {
  return {
    uid: typeof data.uid === 'string' ? data.uid : id,
    displayName: safeDisplayName(typeof data.displayName === 'string' ? data.displayName : 'শিক্ষার্থী'),
    ...(typeof data.username === 'string' && data.username ? { username: data.username } : {}),
    ...(isSafeAvatarUrl(typeof data.avatarUrl === 'string' ? data.avatarUrl : '')
      ? { avatarUrl: data.avatarUrl as string }
      : {}),
    ...(typeof data.equippedFrame === 'string' && data.equippedFrame
      ? { equippedFrame: data.equippedFrame }
      : {}),
    ...(typeof data.equippedTitle === 'string' && data.equippedTitle
      ? { equippedTitle: data.equippedTitle }
      : {}),
    score: Math.max(0, Math.round(Number(data.score) || 0)),
    correctCount: Math.max(0, Math.round(Number(data.correctCount) || 0)),
    streak: Math.max(0, Math.round(Number(data.streak) || 0)),
    lastAnsweredQIdx: Number.isFinite(Number(data.lastAnsweredQIdx))
      ? Math.round(Number(data.lastAnsweredQIdx))
      : -1,
    lastPickedOpt: Number.isFinite(Number(data.lastPickedOpt))
      ? Math.round(Number(data.lastPickedOpt))
      : -1,
    lastResponseMs: Math.max(0, Math.round(Number(data.lastResponseMs) || 0)),
    lastAwardedPts: Math.max(0, Math.round(Number(data.lastAwardedPts) || 0)),
    joinedAtMs: toMs(data.joinedAt),
    updatedAtMs: toMs(data.updatedAt),
  };
}

export async function createSquadRoom(params: {
  questions: Question[];
  label: string;
  subjectCat: string;
  secsPerQuestion?: number;
  maxPlayers?: number;
  user: User;
  username?: string;
  avatarUrl?: string;
  equippedFrame?: string;
  equippedTitle?: string;
}): Promise<SquadRoom> {
  const uid = params.user.uid;
  const ids = params.questions
    .slice(0, 20)
    .map((q) => stableQuestionId(q.cat, q.q))
    .filter((id) => id.length > 0 && id.length <= 64);

  if (ids.length < 5) {
    throw new Error('স্কোয়াড কুইজ রুমের জন্য অন্তত ৫টি প্রশ্ন প্রয়োজন।');
  }

  // Pick a fresh 4-digit code that isn't currently colliding (up to 6 tries)
  let code = generate4DigitCode();
  for (let attempt = 0; attempt < 6; attempt++) {
    const existing = await getDoc(doc(db, 'squadCodes', code)).catch(() => null);
    if (!existing || !existing.exists()) break;
    code = generate4DigitCode();
  }

  const roomId = generateSquadRoomId();
  const label = (params.label || 'স্কোয়াড কুইজ').trim().slice(0, 60) || 'স্কোয়াড কুইজ';
  const subjectCat = (params.subjectCat || 'সব বিষয়').trim().slice(0, 120) || 'সব বিষয়';
  const secsPerQuestion = Math.max(10, Math.min(30, Math.round(params.secsPerQuestion ?? 15)));
  const maxPlayers = Math.max(4, Math.min(10, Math.round(params.maxPlayers ?? 10)));
  const creatorName = safeDisplayName(params.user.displayName || params.username || 'হোস্ট');
  const creatorUsername = safeUsername(params.username);

  const roomPayload: Record<string, unknown> = {
    code,
    label,
    subjectCat,
    questionIds: ids,
    questionCount: ids.length,
    secsPerQuestion,
    maxPlayers,
    creatorUid: uid,
    creatorName,
    ...(creatorUsername ? { creatorUsername } : {}),
    participantUids: [uid],
    status: 'lobby',
    currentQIdx: 0,
    questionStartedAtMs: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const playerPayload: Record<string, unknown> = {
    uid,
    displayName: creatorName,
    ...(creatorUsername ? { username: creatorUsername } : {}),
    ...(isSafeAvatarUrl(params.avatarUrl) ? { avatarUrl: params.avatarUrl } : {}),
    ...(params.equippedFrame ? { equippedFrame: params.equippedFrame.slice(0, 40) } : {}),
    ...(params.equippedTitle ? { equippedTitle: params.equippedTitle.slice(0, 40) } : {}),
    score: 0,
    correctCount: 0,
    streak: 0,
    lastAnsweredQIdx: -1,
    lastPickedOpt: -1,
    lastResponseMs: 0,
    lastAwardedPts: 0,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'squadRooms', roomId), roomPayload);
    batch.set(doc(db, 'squadCodes', code), {
      code,
      roomId,
      creatorUid: uid,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    // Create host's player doc after parent exists so Master Gate get() succeeds
    await setDoc(doc(db, 'squadRooms', roomId, 'players', uid), playerPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `squadRooms/${roomId}`);
  }

  return {
    id: roomId,
    code,
    label,
    subjectCat,
    questionIds: ids,
    questionCount: ids.length,
    secsPerQuestion,
    maxPlayers,
    creatorUid: uid,
    creatorName,
    creatorUsername,
    participantUids: [uid],
    status: 'lobby',
    currentQIdx: 0,
    questionStartedAtMs: 0,
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  };
}

export async function findSquadRoomByCode(rawCode: string): Promise<SquadRoom | null> {
  const code = normalizeSquadCode(rawCode);
  if (code.length !== 4) return null;
  try {
    const codeSnap = await getDoc(doc(db, 'squadCodes', code));
    if (!codeSnap.exists()) return null;
    const roomId = String(codeSnap.data()?.roomId || '');
    if (!roomId) return null;
    const roomSnap = await getDoc(doc(db, 'squadRooms', roomId));
    if (!roomSnap.exists()) return null;
    return mapSquadRoomDoc(roomSnap.id, roomSnap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function joinSquadRoom(params: {
  room: SquadRoom;
  user: User;
  username?: string;
  avatarUrl?: string;
  equippedFrame?: string;
  equippedTitle?: string;
}): Promise<SquadRoom> {
  const { room, user } = params;
  const uid = user.uid;
  const roomRef = doc(db, 'squadRooms', room.id);

  // Re-fetch latest room state first
  const latestSnap = await getDoc(roomRef);
  if (!latestSnap.exists()) {
    throw new Error('স্কোয়াড রুমটি আর সক্রিয় নেই।');
  }
  const latest = mapSquadRoomDoc(latestSnap.id, latestSnap.data() as Record<string, unknown>);
  const alreadyIn = latest.participantUids.includes(uid);

  if (!alreadyIn) {
    if (latest.status !== 'lobby') {
      throw new Error('এই রুমের খেলা আগেই শুরু হয়ে গেছে।');
    }
    if (latest.participantUids.length >= latest.maxPlayers) {
      throw new Error(`রুমটি পূর্ণ (${latest.maxPlayers} জন)।`);
    }
    const nextParticipants = [...latest.participantUids, uid];
    await updateDoc(roomRef, {
      participantUids: nextParticipants,
      updatedAt: serverTimestamp(),
    });
    latest.participantUids = nextParticipants;
  }

  const displayName = safeDisplayName(user.displayName || params.username || 'শিক্ষার্থী');
  const username = safeUsername(params.username);
  const playerRef = doc(db, 'squadRooms', room.id, 'players', uid);
  const playerSnap = await getDoc(playerRef);
  if (!playerSnap.exists()) {
    await setDoc(playerRef, {
      uid,
      displayName,
      ...(username ? { username } : {}),
      ...(isSafeAvatarUrl(params.avatarUrl) ? { avatarUrl: params.avatarUrl } : {}),
      ...(params.equippedFrame ? { equippedFrame: params.equippedFrame.slice(0, 40) } : {}),
      ...(params.equippedTitle ? { equippedTitle: params.equippedTitle.slice(0, 40) } : {}),
      score: 0,
      correctCount: 0,
      streak: 0,
      lastAnsweredQIdx: -1,
      lastPickedOpt: -1,
      lastResponseMs: 0,
      lastAwardedPts: 0,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    // Refresh profile cosmetics if re-entering lobby
    await updateDoc(playerRef, {
      displayName,
      ...(username ? { username } : {}),
      ...(isSafeAvatarUrl(params.avatarUrl) ? { avatarUrl: params.avatarUrl } : {}),
      ...(params.equippedFrame ? { equippedFrame: params.equippedFrame.slice(0, 40) } : {}),
      ...(params.equippedTitle ? { equippedTitle: params.equippedTitle.slice(0, 40) } : {}),
      updatedAt: serverTimestamp(),
    });
  }

  return latest;
}

export async function leaveSquadLobby(room: SquadRoom, uid: string): Promise<void> {
  if (room.creatorUid === uid || room.status !== 'lobby') return;
  const nextParticipants = room.participantUids.filter((id) => id !== uid);
  try {
    await deleteDoc(doc(db, 'squadRooms', room.id, 'players', uid));
    await updateDoc(doc(db, 'squadRooms', room.id), {
      participantUids: nextParticipants,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal
  }
}

export async function startSquadMatch(roomId: string): Promise<void> {
  await updateDoc(doc(db, 'squadRooms', roomId), {
    status: 'question',
    currentQIdx: 0,
    questionStartedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  });
}

export async function revealSquadRound(roomId: string, qIdx: number): Promise<void> {
  await updateDoc(doc(db, 'squadRooms', roomId), {
    status: 'reveal',
    currentQIdx: qIdx,
    updatedAt: serverTimestamp(),
  });
}

export async function advanceSquadRound(room: SquadRoom): Promise<void> {
  const nextIdx = room.currentQIdx + 1;
  if (nextIdx >= room.questionCount) {
    await updateDoc(doc(db, 'squadRooms', room.id), {
      status: 'finished',
      updatedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(doc(db, 'squadRooms', room.id), {
      status: 'question',
      currentQIdx: nextIdx,
      questionStartedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function submitSquadAnswer(params: {
  room: SquadRoom;
  player: SquadPlayer;
  qIdx: number;
  pickedOpt: number;
  correctOpt: number;
  responseMs: number;
}): Promise<number> {
  const { room, player, qIdx, pickedOpt, correctOpt, responseMs } = params;
  if (player.lastAnsweredQIdx >= qIdx) return player.lastAwardedPts;

  const isCorrect = pickedOpt === correctOpt;
  const nextStreak = isCorrect ? Math.min(20, player.streak + 1) : 0;
  const pts = calcSquadPoints({
    isCorrect,
    responseMs,
    limitMs: room.secsPerQuestion * 1000,
    nextStreak,
  });

  const nextScore = Math.min(1000000, (Number(player.score) || 0) + pts);
  const nextCorrect = (Number(player.correctCount) || 0) + (isCorrect ? 1 : 0);

  await updateDoc(doc(db, 'squadRooms', room.id, 'players', player.uid), {
    score: nextScore,
    correctCount: nextCorrect,
    streak: nextStreak,
    lastAnsweredQIdx: qIdx,
    lastPickedOpt: pickedOpt,
    lastResponseMs: Math.max(0, Math.min(60000, Math.round(responseMs))),
    lastAwardedPts: pts,
    updatedAt: serverTimestamp(),
  });

  return pts;
}

export function subscribeSquadRoom(
  roomId: string,
  onChange: (room: SquadRoom | null) => void,
): Unsubscribe {
  return onSnapshot(doc(db, 'squadRooms', roomId), (snap) => {
    if (!snap.exists()) {
      onChange(null);
      return;
    }
    onChange(mapSquadRoomDoc(snap.id, snap.data() as Record<string, unknown>));
  });
}

export function subscribeSquadPlayers(
  roomId: string,
  onChange: (players: SquadPlayer[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'squadRooms', roomId, 'players'),
    orderBy('score', 'desc'),
  );
  return onSnapshot(q, (snap) => {
    const list = snap.docs
      .map((d) => mapSquadPlayerDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.score - a.score || b.correctCount - a.correctCount || a.joinedAtMs - b.joinedAtMs);
    onChange(list);
  });
}
