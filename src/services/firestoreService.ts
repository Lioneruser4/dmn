import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { normalizeServerUrl } from '../config/server';
import type {
  BanRecord,
  BroadcastMessage,
  BugReport,
  Language,
  MatchRecord,
  PlayerProfile,
  PlayerReport,
  TelegramIdentity,
} from '../types/game';
import { ADMIN_TELEGRAM_ID } from '../types/game';
import { calculateLevel } from '../utils/domino';

export function sanitizeTelegramId(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
}

function sanitizeUsername(name: string): string {
  const cleaned = name.trim().replace(/\s+/g, ' ').slice(0, 32);
  return cleaned.length >= 1 ? cleaned : 'Player';
}

function sanitizePhotoUrl(url?: string | null): string {
  if (!url) return '';
  return url.slice(0, 500);
}

export function isAdminTelegramId(telegramId: string): boolean {
  return String(telegramId) === ADMIN_TELEGRAM_ID;
}

export async function checkIsAdmin(telegramId: string): Promise<boolean> {
  if (!telegramId) return false;
  if (isAdminTelegramId(telegramId)) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', sanitizeTelegramId(telegramId)));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function getOrCreateTelegramPlayer(
  identity: TelegramIdentity,
  preferredLang: Language = 'az'
): Promise<PlayerProfile> {
  const tgId = sanitizeTelegramId(identity.telegramId);
  if (!tgId) {
    throw new Error('Geçersiz Telegram ID');
  }

  const playerRef = doc(db, 'players', tgId);

  let existingSnap;
  try {
    existingSnap = await getDoc(playerRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `players/${tgId}`);
  }

  const cleanUsername = sanitizeUsername(
    identity.username || [identity.firstName, identity.lastName].filter(Boolean).join(' ') || `TG_${tgId.slice(-4)}`
  );
  const cleanFirstName = (identity.firstName || '').trim().slice(0, 64);
  const cleanLastName = (identity.lastName || '').trim().slice(0, 64);
  const cleanPhotoUrl = sanitizePhotoUrl(identity.photoUrl);

  if (existingSnap.exists()) {
    const data = existingSnap.data() as PlayerProfile;
    // Sync updated Telegram name/photo if changed
    const updates: Record<string, unknown> = {};
    if (cleanFirstName && cleanFirstName !== data.firstName) updates.firstName = cleanFirstName;
    if (cleanLastName && cleanLastName !== data.lastName) updates.lastName = cleanLastName;
    if (cleanPhotoUrl && cleanPhotoUrl !== data.photoUrl) updates.photoUrl = cleanPhotoUrl;
    if (Object.keys(updates).length > 0) {
      updates.updatedAt = serverTimestamp();
      try {
        await updateDoc(playerRef, updates);
      } catch {
        // Non-blocking sync
      }
    }
    return {
      ...data,
      firstName: cleanFirstName || data.firstName,
      lastName: cleanLastName || data.lastName,
      photoUrl: cleanPhotoUrl || data.photoUrl,
    };
  }

  const newProfile: Record<string, unknown> = {
    ownerId: tgId,
    telegramId: tgId,
    username: cleanUsername,
    firstName: cleanFirstName,
    lastName: cleanLastName,
    photoUrl: cleanPhotoUrl,
    elo: 0,
    level: '1',
    wins: 0,
    losses: 0,
    draws: 0,
    totalGames: 0,
    winStreak: 0,
    bestWinStreak: 0,
    language: preferredLang,
    banned: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(playerRef, newProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `players/${tgId}`);
  }

  return {
    ownerId: tgId,
    telegramId: tgId,
    username: cleanUsername,
    firstName: cleanFirstName,
    lastName: cleanLastName,
    photoUrl: cleanPhotoUrl,
    elo: 0,
    level: '1',
    wins: 0,
    losses: 0,
    draws: 0,
    totalGames: 0,
    winStreak: 0,
    bestWinStreak: 0,
    language: preferredLang,
    banned: false,
  };
}

export async function updatePlayerMetadata(
  telegramId: string,
  updates: { username?: string; firstName?: string; language?: Language; photoUrl?: string }
): Promise<void> {
  const tgId = sanitizeTelegramId(telegramId);
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.username !== undefined) payload.username = sanitizeUsername(updates.username);
  if (updates.firstName !== undefined) payload.firstName = updates.firstName.trim().slice(0, 64);
  if (updates.language !== undefined) payload.language = updates.language;
  if (updates.photoUrl !== undefined) payload.photoUrl = sanitizePhotoUrl(updates.photoUrl);

  try {
    await updateDoc(doc(db, 'players', tgId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `players/${tgId}`);
  }
}

export async function recordMatchResult(params: {
  player: PlayerProfile;
  opponentId: string;
  opponentName: string;
  isWinner: boolean;
  isDraw: boolean;
  eloChange: number;
  moves: number;
  durationSec: number;
  gameType: 'ranked' | 'private' | 'bot';
}): Promise<PlayerProfile> {
  const { player, opponentId, opponentName, isWinner, isDraw, eloChange, moves, durationSec, gameType } = params;
  const safeDelta = Math.max(-25, Math.min(25, Math.round(eloChange)));
  const newElo = Math.max(0, player.elo + safeDelta);
  const newLevel = calculateLevel(newElo);
  const newWins = player.wins + (isWinner ? 1 : 0);
  const newLosses = player.losses + (!isWinner && !isDraw ? 1 : 0);
  const newDraws = player.draws + (isDraw ? 1 : 0);
  const newTotalGames = player.totalGames + 1;
  const newWinStreak = isWinner ? player.winStreak + 1 : 0;
  const newBestStreak = Math.max(player.bestWinStreak, newWinStreak);

  const playerRef = doc(db, 'players', player.telegramId);
  const matchRef = doc(collection(db, 'matches'));

  try {
    const batch = writeBatch(db);
    batch.update(playerRef, {
      elo: newElo,
      level: newLevel,
      wins: newWins,
      losses: newLosses,
      draws: newDraws,
      totalGames: newTotalGames,
      winStreak: newWinStreak,
      bestWinStreak: newBestStreak,
      updatedAt: serverTimestamp(),
    });
    batch.set(matchRef, {
      ownerId: player.telegramId,
      player1Id: player.telegramId,
      player1Name: player.username.slice(0, 64),
      player2Id: opponentId.slice(0, 128),
      player2Name: opponentName.slice(0, 64),
      winnerId: isDraw ? 'draw' : isWinner ? player.telegramId : opponentId.slice(0, 128),
      winnerName: isDraw ? 'Draw' : isWinner ? player.username.slice(0, 64) : opponentName.slice(0, 64),
      player1EloChange: safeDelta,
      player2EloChange: -safeDelta,
      moves: Math.max(0, Math.min(500, Math.round(moves))),
      duration: Math.max(0, Math.min(86400, Math.round(durationSec))),
      isDraw,
      gameType,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `matches/${matchRef.id}`);
  }

  return {
    ...player,
    elo: newElo,
    level: newLevel,
    wins: newWins,
    losses: newLosses,
    draws: newDraws,
    totalGames: newTotalGames,
    winStreak: newWinStreak,
    bestWinStreak: newBestStreak,
  };
}

export async function fetchLeaderboard(maxCount = 50): Promise<PlayerProfile[]> {
  try {
    const q = query(
      collection(db, 'players'),
      orderBy('elo', 'desc'),
      limit(Math.min(maxCount, 100))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PlayerProfile)
      .filter((p) => !p.banned);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'players');
  }
}

export async function fetchMyMatches(telegramId: string, maxCount = 25): Promise<MatchRecord[]> {
  try {
    const q = query(
      collection(db, 'matches'),
      where('ownerId', '==', sanitizeTelegramId(telegramId)),
      orderBy('createdAt', 'desc'),
      limit(Math.min(maxCount, 50))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as MatchRecord) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'matches');
  }
}

export async function fetchLatestBroadcast(): Promise<BroadcastMessage | null> {
  try {
    const q = query(
      collection(db, 'broadcasts'),
      where('isActive', '==', true),
      orderBy('createdAt', 'desc'),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...(d.data() as Omit<BroadcastMessage, 'id'>) };
  } catch (error) {
    console.warn('Could not load broadcast:', error);
    return null;
  }
}

export async function markBroadcastViewed(broadcastId: string, viewerId: string): Promise<void> {
  const safeViewer = sanitizeTelegramId(viewerId);
  const viewRef = doc(db, 'broadcasts', broadcastId, 'views', safeViewer);
  const broadcastRef = doc(db, 'broadcasts', broadcastId);
  try {
    const viewSnap = await getDoc(viewRef);
    if (viewSnap.exists()) return;
    const batch = writeBatch(db);
    batch.set(viewRef, {
      broadcastId,
      viewerId: safeViewer,
      createdAt: serverTimestamp(),
    });
    batch.update(broadcastRef, {
      viewCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    // Non-blocking read receipt
  }
}

export async function submitBugReport(params: {
  userId: string;
  username: string;
  message: string;
  language: Language;
}): Promise<void> {
  const trimmed = params.message.trim().slice(0, 500);
  if (!trimmed) return;
  const ref = doc(collection(db, 'bug_reports'));
  try {
    await setDoc(ref, {
      userId: sanitizeTelegramId(params.userId),
      username: sanitizeUsername(params.username).slice(0, 64),
      message: trimmed,
      language: params.language,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `bug_reports/${ref.id}`);
  }
}

export async function submitPlayerReport(params: {
  reporterId: string;
  reportedId: string;
  reportedName: string;
  reason: string;
}): Promise<void> {
  const trimmed = params.reason.trim().slice(0, 300);
  if (!trimmed) return;
  const ref = doc(collection(db, 'reports'));
  try {
    await setDoc(ref, {
      reporterId: sanitizeTelegramId(params.reporterId),
      reportedId: params.reportedId.slice(0, 128),
      reportedName: params.reportedName.slice(0, 64),
      reason: trimmed,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${ref.id}`);
  }
}

export async function fetchConfiguredServerUrl(): Promise<string> {
  try {
    const snap = await getDoc(doc(db, 'app_config', 'server'));
    if (snap.exists()) {
      const data = snap.data() as { serverUrl?: string };
      return normalizeServerUrl(data.serverUrl || '');
    }
    return '';
  } catch {
    return '';
  }
}

// --- ADMIN OPERATIONS ---

export async function adminSaveServerUrl(adminId: string, rawUrl: string): Promise<string> {
  const serverUrl = normalizeServerUrl(rawUrl).slice(0, 300);
  try {
    await setDoc(doc(db, 'app_config', 'server'), {
      serverUrl,
      updatedBy: sanitizeTelegramId(adminId),
      updatedAt: serverTimestamp(),
    });
    return serverUrl;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'app_config/server');
  }
}

export async function adminFetchDashboard(): Promise<{
  users: PlayerProfile[];
  bans: BanRecord[];
  reports: PlayerReport[];
  bugs: BugReport[];
  broadcasts: BroadcastMessage[];
  totalUsers: number;
  totalMatches: number;
}> {
  try {
    const [usersSnap, bansSnap, reportsSnap, bugsSnap, bcSnap, usersCount, matchesCount] =
      await Promise.all([
        getDocs(query(collection(db, 'players'), orderBy('elo', 'desc'), limit(100))),
        getDocs(query(collection(db, 'bans'), limit(50))),
        getDocs(query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'bug_reports'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'broadcasts'), orderBy('createdAt', 'desc'), limit(10))),
        getCountFromServer(collection(db, 'players')),
        getCountFromServer(collection(db, 'matches')),
      ]);

    return {
      users: usersSnap.docs.map((d) => d.data() as PlayerProfile),
      bans: bansSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BanRecord, 'id'>) })),
      reports: reportsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlayerReport, 'id'>) })),
      bugs: bugsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BugReport, 'id'>) })),
      broadcasts: bcSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<BroadcastMessage, 'id'>),
      })),
      totalUsers: usersCount.data().count,
      totalMatches: matchesCount.data().count,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_dashboard');
  }
}

export async function adminUpdatePlayerElo(targetId: string, newElo: number): Promise<void> {
  const safeElo = Math.max(0, Math.min(100000, Math.round(newElo)));
  const newLevel = calculateLevel(safeElo);
  try {
    await updateDoc(doc(db, 'players', sanitizeTelegramId(targetId)), {
      elo: safeElo,
      level: newLevel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `players/${targetId}`);
  }
}

export async function adminBanPlayer(
  adminId: string,
  targetId: string,
  reason: string,
  durationDays?: number
): Promise<void> {
  const safeTarget = sanitizeTelegramId(targetId);
  const safeReason = (reason.trim() || 'Rule violation').slice(0, 200);
  const banPayload: Record<string, unknown> = {
    targetId: safeTarget,
    adminId: sanitizeTelegramId(adminId),
    reason: safeReason,
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (durationDays && durationDays > 0) {
    banPayload.expiresAt = Timestamp.fromDate(new Date(Date.now() + durationDays * 86400 * 1000));
  }
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'bans', safeTarget), banPayload);
    batch.update(doc(db, 'players', safeTarget), {
      banned: true,
      banReason: safeReason,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bans/${safeTarget}`);
  }
}

export async function adminUnbanPlayer(targetId: string): Promise<void> {
  const safeTarget = sanitizeTelegramId(targetId);
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'bans', safeTarget));
    batch.update(doc(db, 'players', safeTarget), {
      banned: false,
      banReason: '',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bans/${safeTarget}`);
  }
}

export async function adminSendBroadcast(adminId: string, message: string): Promise<string> {
  const trimmed = message.trim().slice(0, 500);
  if (!trimmed) throw new Error('Empty broadcast message');
  const ref = doc(collection(db, 'broadcasts'));
  try {
    await setDoc(ref, {
      message: trimmed,
      senderId: sanitizeTelegramId(adminId),
      isActive: true,
      viewCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `broadcasts/${ref.id}`);
  }
}

export async function adminResolveReport(reportId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status: 'resolved',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function adminResolveBug(bugId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'bug_reports', bugId), {
      status: 'resolved',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bug_reports/${bugId}`);
  }
}

export async function adminDeleteBroadcast(broadcastId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'broadcasts', broadcastId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `broadcasts/${broadcastId}`);
  }
}
