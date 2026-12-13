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
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { PlayerSeat, RoomState } from '../shared/types';

export type TriangleMember = 'Leart' | 'Endi' | 'Aldion' | 'Autre';

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  triangleMember: TriangleMember;
  city: string;
  roundsPlayed: number;
  handsPlayed: number;
  handsWon: number;
  blackjacks: number;
  busts: number;
  surrenders: number;
  sideBetsWon: number;
  totalWagered: number;
  totalPayout: number;
  netProfit: number;
  currentStreak: number;
  bestStreak: number;
  biggestWin: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RoundHistoryDoc {
  id: string;
  ownerId: string;
  roomCode: string;
  roundNumber: number;
  wagered: number;
  payout: number;
  net: number;
  outcome: string;
  sideBetSummary: string;
  createdAt?: Timestamp;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function sanitizeText(raw: string, maxLen: number, fallback: string): string {
  const cleaned = String(raw || '')
    .replace(/[\r\n\t<>]/g, ' ')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

export function inferTriangleIdentity(name: string): {
  member: TriangleMember;
  city: string;
} {
  const lower = name.trim().toLowerCase();
  if (lower.includes('leart')) return { member: 'Leart', city: 'Viti' };
  if (lower.includes('endi')) return { member: 'Endi', city: 'Prishtinë' };
  if (lower.includes('aldion')) return { member: 'Aldion', city: 'Ferizaj' };
  return { member: 'Autre', city: 'Le Triangle' };
}

export async function ensureUserProfile(user: User): Promise<UserProfileDoc> {
  if (!VALID_ID_REGEX.test(user.uid)) {
    throw new Error('Identifiant utilisateur invalide.');
  }
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (snap.exists()) {
    return snap.data() as UserProfileDoc;
  }

  const savedName =
    typeof window !== 'undefined'
      ? window.localStorage.getItem('salon21_player_name') || ''
      : '';
  const initialName = sanitizeText(
    savedName || user.displayName || 'Joueur',
    24,
    'Joueur'
  );
  const inferred = inferTriangleIdentity(initialName);

  const payload = {
    uid: user.uid,
    displayName: initialName,
    triangleMember: inferred.member,
    city: sanitizeText(inferred.city, 24, 'Le Triangle'),
    roundsPlayed: 0,
    handsPlayed: 0,
    handsWon: 0,
    blackjacks: 0,
    busts: 0,
    surrenders: 0,
    sideBetsWon: 0,
    totalWagered: 0,
    totalPayout: 0,
    netProfit: 0,
    currentStreak: 0,
    bestStreak: 0,
    biggestWin: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
    const created = await getDoc(ref);
    return created.data() as UserProfileDoc;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateUserIdentity(
  uid: string,
  updates: {
    displayName: string;
    triangleMember: TriangleMember;
    city: string;
  }
): Promise<UserProfileDoc> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  const safeDisplayName = sanitizeText(updates.displayName, 24, 'Joueur');
  const safeCity = sanitizeText(updates.city, 24, 'Le Triangle');
  const safeMember: TriangleMember = ['Leart', 'Endi', 'Aldion', 'Autre'].includes(
    updates.triangleMember
  )
    ? updates.triangleMember
    : 'Autre';

  try {
    await updateDoc(ref, {
      displayName: safeDisplayName,
      triangleMember: safeMember,
      city: safeCity,
      updatedAt: serverTimestamp(),
    });
    const fresh = await getDoc(ref);
    return fresh.data() as UserProfileDoc;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchRecentHistory(
  uid: string
): Promise<RoundHistoryDoc[]> {
  const path = `users/${uid}/history`;
  try {
    const q = query(
      collection(db, 'users', uid, 'history'),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as RoundHistoryDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function recordSettledRound(
  uid: string,
  currentProfile: UserProfileDoc,
  room: RoomState,
  seat: PlayerSeat
): Promise<UserProfileDoc> {
  if (seat.hands.length === 0) return currentProfile;

  const mainWagered = seat.hands.reduce((acc, h) => acc + h.bet, 0);
  const sideWagered =
    seat.sideBets.perfectPairsBet + seat.sideBets.twentyOnePlusThreeBet;
  const insuranceWagered = seat.insuranceBet || 0;
  const totalWagered = mainWagered + sideWagered + insuranceWagered;

  const mainPayout = seat.hands.reduce((acc, h) => acc + h.payout, 0);
  const ppPayout = seat.sideBets.perfectPairsResult?.payout || 0;
  const t21Payout = seat.sideBets.twentyOnePlusThreeResult?.payout || 0;
  const insPayout = seat.insurancePayout || 0;
  const totalPayout = mainPayout + ppPayout + t21Payout + insPayout;

  const roundNet = totalPayout - totalWagered;

  const handsCount = seat.hands.length;
  const wonCount = seat.hands.filter(
    (h) => h.outcome === 'win' || h.outcome === 'blackjack'
  ).length;
  const bjCount = seat.hands.filter((h) => h.outcome === 'blackjack').length;
  const bustCount = seat.hands.filter((h) => h.outcome === 'bust').length;
  const surrenderCount = seat.hands.filter(
    (h) => h.outcome === 'surrender'
  ).length;
  const sideWinsCount =
    (seat.sideBets.perfectPairsResult?.won ? 1 : 0) +
    (seat.sideBets.twentyOnePlusThreeResult?.won ? 1 : 0);

  let nextStreak = currentProfile.currentStreak;
  if (roundNet > 0) {
    nextStreak += 1;
  } else if (roundNet < 0) {
    nextStreak = 0;
  }
  const nextBestStreak = Math.max(currentProfile.bestStreak, nextStreak);
  const nextBiggestWin = Math.max(
    currentProfile.biggestWin,
    roundNet > 0 ? roundNet : 0
  );

  const primaryOutcome =
    bjCount > 0
      ? 'Blackjack'
      : wonCount > 0
      ? 'Gagné'
      : surrenderCount > 0
      ? 'Abandon'
      : seat.hands.every((h) => h.outcome === 'push')
      ? 'Égalité'
      : bustCount > 0
      ? 'Dépassé 21'
      : 'Perdu';

  const sideSummaryParts: string[] = [];
  if (seat.sideBets.perfectPairsResult?.won) {
    sideSummaryParts.push(seat.sideBets.perfectPairsResult.label);
  }
  if (seat.sideBets.twentyOnePlusThreeResult?.won) {
    sideSummaryParts.push(seat.sideBets.twentyOnePlusThreeResult.label);
  }
  if (insPayout > 0) {
    sideSummaryParts.push('Assurance 2:1');
  }
  const sideBetSummary = sanitizeText(
    sideSummaryParts.join(' · ') || (sideWagered > 0 ? 'Side bets manqués' : 'Aucun side bet'),
    80,
    'Aucun side bet'
  );

  const safeRoomCode = room.code.replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'SALON21';
  const roundId = `${safeRoomCode}_r${room.roundNumber}_${Date.now().toString(36)}`.slice(
    0,
    64
  );

  const userRef = doc(db, 'users', uid);
  const histRef = doc(db, 'users', uid, 'history', roundId);
  const batch = writeBatch(db);

  const nextStats = {
    roundsPlayed: currentProfile.roundsPlayed + 1,
    handsPlayed: currentProfile.handsPlayed + handsCount,
    handsWon: currentProfile.handsWon + wonCount,
    blackjacks: currentProfile.blackjacks + bjCount,
    busts: currentProfile.busts + bustCount,
    surrenders: currentProfile.surrenders + surrenderCount,
    sideBetsWon: currentProfile.sideBetsWon + sideWinsCount,
    totalWagered: currentProfile.totalWagered + totalWagered,
    totalPayout: currentProfile.totalPayout + totalPayout,
    netProfit: currentProfile.netProfit + roundNet,
    currentStreak: nextStreak,
    bestStreak: nextBestStreak,
    biggestWin: nextBiggestWin,
    updatedAt: serverTimestamp(),
  };

  batch.update(userRef, nextStats);
  batch.set(histRef, {
    id: roundId,
    ownerId: uid,
    roomCode: safeRoomCode,
    roundNumber: Math.max(1, Math.min(10000, room.roundNumber)),
    wagered: Math.max(0, Math.floor(totalWagered)),
    payout: Math.max(0, Math.floor(totalPayout)),
    net: Math.floor(roundNet),
    outcome: sanitizeText(primaryOutcome, 20, 'Terminé'),
    sideBetSummary,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      ...currentProfile,
      ...nextStats,
      updatedAt: currentProfile.updatedAt,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/history/${roundId}`);
  }
}
