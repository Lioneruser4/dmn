export type Language = 'az' | 'en' | 'tr';

export type ScreenType =
  | 'loading'
  | 'auth'
  | 'lobby'
  | 'searching'
  | 'matching_lobby'
  | 'room_lobby'
  | 'game'
  | 'calculation'
  | 'end'
  | 'leaderboard';

export type TileValues = [number, number];

export interface TelegramIdentity {
  telegramId: string;
  firstName: string;
  lastName?: string;
  username: string;
  photoUrl?: string;
}

export interface PlayerProfile {
  ownerId: string;
  telegramId: string;
  username: string;
  firstName?: string;
  lastName?: string;
  photoUrl?: string;
  elo: number;
  level: string;
  wins: number;
  losses: number;
  draws: number;
  totalGames: number;
  winStreak: number;
  bestWinStreak: number;
  language: Language;
  banned: boolean;
  banReason?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoomPlayer {
  id: string;
  username: string;
  photoUrl?: string;
  elo: number;
  level: string;
  isBot?: boolean;
}

export interface GamePlayerState {
  hand: TileValues[];
  name: string;
  score: number;
  photoUrl?: string;
  level: string;
  elo: number;
  micEnabled?: boolean;
  speakerEnabled?: boolean;
  isBot?: boolean;
}

export interface GameState {
  playerId: string;
  mode: 'online' | 'bot';
  gameType: 'ranked' | 'private' | 'bot';
  board: TileValues[];
  players: Record<string, GamePlayerState>;
  playerOrder: string[];
  market: TileValues[];
  currentPlayer: string;
  firstMoveTile: TileValues | null;
  moves: number;
  turn: number;
  round: number;
  lastMove: { playerId: string; tile: TileValues; side: 'left' | 'right' | 'start' } | null;
  turnStartTime: number;
  turnTimeLimit: number;
  isPaused?: boolean;
  pausedPlayerName?: string;
}

export interface CalculationLobbyData {
  round: number;
  roundWinnerId: string;
  roundWinnerName: string;
  pointsAwarded: number;
  scores: Record<string, { name: string; score: number; handTotal: number; added: number }>;
  countdown: number;
}

export interface EndInfo {
  title: string;
  isWinner: boolean;
  isDraw?: boolean;
  winnerName: string;
  eloChange: number;
  newElo: number;
  newLevel: string;
  gameType: 'ranked' | 'private' | 'bot';
  reason?: string;
  moves: number;
  duration: number;
  scores?: Record<string, { name: string; score: number }>;
}

export interface MatchRecord {
  id?: string;
  ownerId: string;
  player1Id: string;
  player1Name: string;
  player2Id: string;
  player2Name: string;
  winnerId: string;
  winnerName: string;
  player1EloChange: number;
  player2EloChange: number;
  moves: number;
  duration: number;
  isDraw: boolean;
  gameType: 'ranked' | 'private' | 'bot';
  createdAt?: unknown;
}

export interface BroadcastMessage {
  id: string;
  message: string;
  senderId: string;
  isActive: boolean;
  viewCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlayerReport {
  id: string;
  reporterId: string;
  reportedId: string;
  reportedName: string;
  reason: string;
  status: 'open' | 'resolved';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BugReport {
  id: string;
  userId: string;
  username: string;
  message: string;
  language: Language;
  status: 'open' | 'resolved';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BanRecord {
  id: string;
  targetId: string;
  adminId: string;
  reason: string;
  active: boolean;
  expiresAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BoardTileLayout {
  tile: TileValues;
  x: number;
  y: number;
  isDouble: boolean;
  rotation: number;
  w: number;
  h: number;
}

export interface ActiveEmote {
  id: string;
  emoji: string;
  senderId: string;
}

export interface NotificationState {
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

// Original owner Telegram ID from beta.github.io
export const ADMIN_TELEGRAM_ID = '976640409';
export const TARGET_SCORE_101 = 101;
export const TURN_DURATION_MS = 22000;
