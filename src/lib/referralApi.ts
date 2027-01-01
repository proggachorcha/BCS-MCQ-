import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { PUBLIC_SITE_URL } from './bangladesh';
import { db, handleFirestoreError, OperationType } from './firebase';
import { sanitizePublicDisplayName } from './gamification';

export const REFERRER_REWARD_XP = 200;
export const CLAIMANT_REWARD_XP = 150;
const PENDING_REF_CODE_KEY = 'prg_pending_ref_code_v1';

export interface ReferralRewardItem {
  claimantUid: string;
  claimantName: string;
  code: string;
  rewardXp: number;
  createdAtMs: number;
}

export interface ReferralSummary {
  myCode: string;
  claim: {
    code: string;
    referrerName: string;
    rewardXp: number;
    createdAtMs: number;
  } | null;
  invitedFriends: ReferralRewardItem[];
  invitedCount: number;
  totalBonusXp: number;
}

export function normalizeReferralCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

export function isValidReferralCodeFormat(code: string): boolean {
  return /^[A-Z0-9]{6,12}$/.test(code);
}

export function deriveDeterministicReferralCode(uid: string, salt = 0): string {
  const input = salt === 0 ? uid : `${uid}:${salt}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((h2 << 6) + (h2 >>> 2));
  }
  const combined = ((h1 >>> 0) * 4294967296 + (h2 >>> 0))
    .toString(36)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const suffix = combined.padStart(6, 'X').slice(0, 5);
  return `PRG${suffix}`;
}

export function buildReferralShareUrl(code: string): string {
  const clean = normalizeReferralCode(code);
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : PUBLIC_SITE_URL;
  return `${origin.replace(/\/+$/, '')}/?ref=${encodeURIComponent(clean)}`;
}

export function savePendingReferralCode(rawCode: string): void {
  const clean = normalizeReferralCode(rawCode);
  if (!isValidReferralCodeFormat(clean)) return;
  try {
    localStorage.setItem(PENDING_REF_CODE_KEY, clean);
  } catch {
    // ignore storage errors
  }
}

export function loadPendingReferralCode(): string {
  try {
    const clean = normalizeReferralCode(localStorage.getItem(PENDING_REF_CODE_KEY) || '');
    return isValidReferralCodeFormat(clean) ? clean : '';
  } catch {
    return '';
  }
}

export function clearPendingReferralCode(): void {
  try {
    localStorage.removeItem(PENDING_REF_CODE_KEY);
  } catch {
    // ignore
  }
}

export async function ensureUserReferralCode(
  user: User,
  overrideDisplayName?: string,
): Promise<string> {
  const displayName = sanitizePublicDisplayName(
    overrideDisplayName || user.displayName || user.email?.split('@')[0] || 'বন্ধু',
    'বন্ধু',
  ).slice(0, 80);

  for (let salt = 0; salt < 4; salt++) {
    const code = deriveDeterministicReferralCode(user.uid, salt);
    const path = `referralCodes/${code}`;
    try {
      const snap = await getDoc(doc(db, 'referralCodes', code));
      if (snap.exists()) {
        const data = snap.data();
        if (data?.uid === user.uid) {
          return code;
        }
        continue;
      }
      await setDoc(doc(db, 'referralCodes', code), {
        uid: user.uid,
        code,
        displayName,
        createdAt: serverTimestamp(),
      });
      return code;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
  return deriveDeterministicReferralCode(user.uid, 0);
}

export async function fetchReferralSummary(
  user: User,
  overrideDisplayName?: string,
): Promise<ReferralSummary> {
  const myCode = await ensureUserReferralCode(user, overrideDisplayName);

  let claim: ReferralSummary['claim'] = null;
  try {
    const claimSnap = await getDoc(doc(db, 'referralClaims', user.uid));
    if (claimSnap.exists()) {
      const d = claimSnap.data();
      claim = {
        code: typeof d.code === 'string' ? d.code : '',
        referrerName: typeof d.referrerName === 'string' ? d.referrerName : 'বন্ধু',
        rewardXp: Number(d.rewardXp) || CLAIMANT_REWARD_XP,
        createdAtMs:
          d.createdAt && typeof d.createdAt.toMillis === 'function'
            ? d.createdAt.toMillis()
            : Date.now(),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `referralClaims/${user.uid}`);
  }

  const invitedFriends: ReferralRewardItem[] = [];
  try {
    const q = query(
      collection(db, 'users', user.uid, 'referrals'),
      orderBy('createdAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      invitedFriends.push({
        claimantUid: typeof d.claimantUid === 'string' ? d.claimantUid : docSnap.id,
        claimantName: typeof d.claimantName === 'string' ? d.claimantName : 'বন্ধু',
        code: typeof d.code === 'string' ? d.code : myCode,
        rewardXp: Number(d.rewardXp) || REFERRER_REWARD_XP,
        createdAtMs:
          d.createdAt && typeof d.createdAt.toMillis === 'function'
            ? d.createdAt.toMillis()
            : Date.now(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/referrals`);
  }

  const invitedBonus = invitedFriends.reduce((sum, item) => sum + item.rewardXp, 0);
  const claimBonus = claim ? claim.rewardXp : 0;

  return {
    myCode,
    claim,
    invitedFriends,
    invitedCount: invitedFriends.length,
    totalBonusXp: invitedBonus + claimBonus,
  };
}

export async function claimReferralCode(
  user: User,
  rawCode: string,
  myDisplayName?: string,
): Promise<{
  code: string;
  referrerName: string;
  rewardXp: number;
}> {
  const code = normalizeReferralCode(rawCode);
  if (!isValidReferralCodeFormat(code)) {
    throw new Error('সঠিক রেফারেল কোড লিখুন (যেমন: PRG8K4M2)।');
  }

  const codeRef = doc(db, 'referralCodes', code);
  const codeSnap = await getDoc(codeRef);
  if (!codeSnap.exists()) {
    throw new Error('এই রেফারেল কোডটি পাওয়া যায়নি।');
  }

  const codeData = codeSnap.data();
  const referrerUid = typeof codeData?.uid === 'string' ? codeData.uid : '';
  const referrerName = sanitizePublicDisplayName(
    typeof codeData?.displayName === 'string' ? codeData.displayName : 'বন্ধু',
    'বন্ধু',
  ).slice(0, 80);

  if (!referrerUid) {
    throw new Error('রেফারেল কোডটি বৈধ নয়।');
  }
  if (referrerUid === user.uid) {
    throw new Error('নিজের রেফারেল কোড নিজে ব্যবহার করা যাবে না।');
  }

  const existingClaimSnap = await getDoc(doc(db, 'referralClaims', user.uid));
  if (existingClaimSnap.exists()) {
    throw new Error('আপনি ইতিমধ্যে একটি রেফারেল বোনাস সংগ্রহ করেছেন।');
  }

  const claimantName = sanitizePublicDisplayName(
    myDisplayName || user.displayName || user.email?.split('@')[0] || 'বন্ধু',
    'বন্ধু',
  ).slice(0, 80);

  const batch = writeBatch(db);
  batch.set(doc(db, 'referralClaims', user.uid), {
    claimantUid: user.uid,
    code,
    referrerUid,
    referrerName,
    rewardXp: CLAIMANT_REWARD_XP,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', referrerUid, 'referrals', user.uid), {
    referrerUid,
    claimantUid: user.uid,
    claimantName,
    code,
    rewardXp: REFERRER_REWARD_XP,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `referralClaims/${user.uid}`);
  }

  clearPendingReferralCode();
  return {
    code,
    referrerName,
    rewardXp: CLAIMANT_REWARD_XP,
  };
}
