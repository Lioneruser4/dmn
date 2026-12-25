import type { BoardTileLayout, GamePlayerState, GameState, TileValues } from '../types/game';
import { TURN_DURATION_MS } from '../types/game';

export function calculateLevel(elo: number): string {
  if (elo < 200) return '1';
  const lvl = Math.floor(elo / 100);
  if (lvl >= 10) return 'PRO';
  return String(lvl);
}

export function calculateElo(
  winnerElo: number,
  loserElo: number,
  winnerLevel: string
): { winnerElo: number; loserElo: number; winnerChange: number; loserChange: number } {
  const numericLevel = winnerLevel === 'PRO' ? 10 : parseInt(winnerLevel, 10) || 1;
  const winnerChange =
    numericLevel <= 5
      ? Math.floor(Math.random() * 8) + 13 // 13..20
      : Math.floor(Math.random() * 6) + 10; // 10..15
  const loserChange = -Math.floor(winnerChange * 0.7);
  return {
    winnerElo: Math.max(0, winnerElo + winnerChange),
    loserElo: Math.max(0, loserElo + loserChange),
    winnerChange,
    loserChange,
  };
}

export function createDominoSet(): TileValues[] {
  const tiles: TileValues[] = [];
  for (let i = 0; i <= 6; i++) {
    for (let j = i; j <= 6; j++) {
      tiles.push([i, j]);
    }
  }
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  return tiles;
}

export function handTotal(hand: TileValues[]): number {
  return hand.reduce((sum, [a, b]) => sum + a + b, 0);
}

export function calculateValidMoves(board: TileValues[], tile: TileValues): ('left' | 'right' | 'start')[] {
  if (!board || board.length === 0) return ['start'];
  const leftEnd = board[0][0];
  const rightEnd = board[board.length - 1][1];
  const moves: ('left' | 'right')[] = [];
  if (tile[0] === leftEnd || tile[1] === leftEnd) moves.push('left');
  if (tile[0] === rightEnd || tile[1] === rightEnd) moves.push('right');
  return moves;
}

export function hasAnyPlayableTile(state: GameState, playerId: string): boolean {
  const hand = state.players[playerId]?.hand || [];
  if (state.moves === 0 && state.firstMoveTile) {
    const [d1, d2] = state.firstMoveTile;
    return hand.some((t) => (t[0] === d1 && t[1] === d2) || (t[0] === d2 && t[1] === d1));
  }
  return hand.some((t) => calculateValidMoves(state.board, t).length > 0);
}

export function applyMoveToBoard(
  board: TileValues[],
  tile: TileValues,
  side: 'left' | 'right' | 'start'
): TileValues[] | null {
  const next = board.map((t) => [t[0], t[1]] as TileValues);
  if (next.length === 0 || side === 'start') {
    next.push([tile[0], tile[1]]);
    return next;
  }
  if (side === 'left') {
    const leftEnd = next[0][0];
    if (tile[1] === leftEnd) {
      next.unshift([tile[0], tile[1]]);
    } else if (tile[0] === leftEnd) {
      next.unshift([tile[1], tile[0]]);
    } else {
      return null;
    }
    return next;
  }
  const rightEnd = next[next.length - 1][1];
  if (tile[0] === rightEnd) {
    next.push([tile[0], tile[1]]);
  } else if (tile[1] === rightEnd) {
    next.push([tile[1], tile[0]]);
  } else {
    return null;
  }
  return next;
}

/**
 * Snake-wrapping 3D board layout ported verbatim from beta.github.io
 */
export function calculateLayout(board: TileValues[]): BoardTileLayout[] {
  if (!board || board.length === 0) return [];
  const layout: BoardTileLayout[] = [];
  const T_LONG = 80;
  const T_SHORT = 40;
  const OVERLAP = 0;

  let curX = 0;
  let curY = 0;
  let dirX = 1;
  let isVerticalTransition = false;
  let tilesInRow = 0;

  board.forEach((tile, i) => {
    const isDouble = tile[0] === tile[1];
    let rotation = 0;
    let w = T_LONG;
    let h = T_SHORT;

    if (isDouble) {
      rotation = 90;
      w = T_SHORT;
      h = T_LONG;
    } else if (dirX === -1) {
      rotation = 180;
    }

    if (isVerticalTransition) {
      rotation = 90;
      w = T_SHORT;
      h = T_LONG;
      isVerticalTransition = false;
      tilesInRow = 0;
    } else {
      tilesInRow++;
    }

    layout.push({ tile, x: curX, y: curY, isDouble, rotation, w, h });

    const nextTile = board[i + 1];
    if (nextTile) {
      const nextIsDouble = nextTile[0] === nextTile[1];
      const currentIsHorizontal = !isDouble && rotation !== 90;
      const shouldTurn = currentIsHorizontal && tilesInRow >= 5;

      if (shouldTurn) {
        curX += (w / 2 - T_SHORT / 2) * dirX;
        curY += h / 2 + T_LONG / 2 - OVERLAP;
        dirX *= -1;
        isVerticalTransition = true;
      } else {
        const nextRotation = nextIsDouble ? 90 : dirX === -1 ? 180 : 0;
        const nextStepW = nextIsDouble || nextRotation === 90 ? T_SHORT : T_LONG;

        if (rotation === 90 && !isDouble) {
          curX += (T_SHORT / 2 - nextStepW / 2) * (dirX * -1);
          curY += T_LONG / 2 + T_SHORT / 2 - OVERLAP;
        } else {
          curX += (w / 2 + nextStepW / 2 - OVERLAP) * dirX;
        }
      }
    }
  });

  return layout;
}

const BOT_NAMES = ['Rəşad PRO', 'Aylin 101', 'Murad X', 'Kənan', 'Nigar', 'Emil'];

export function createLocalBotGame(
  human: { id: string; name: string; photoUrl?: string; level: string; elo: number },
  playerCount: 2 | 4,
  round = 1,
  previousScores?: Record<string, number>,
  previousWinnerId?: string
): GameState {
  const tiles = createDominoSet();
  const players: Record<string, GamePlayerState> = {};
  const playerOrder: string[] = [human.id];

  players[human.id] = {
    hand: tiles.slice(0, 7),
    name: human.name,
    score: previousScores?.[human.id] ?? 0,
    photoUrl: human.photoUrl,
    level: human.level,
    elo: human.elo,
    isBot: false,
  };

  for (let i = 1; i < playerCount; i++) {
    const botId = `bot_${i}`;
    playerOrder.push(botId);
    const botElo = 150 + i * 110;
    players[botId] = {
      hand: tiles.slice(i * 7, (i + 1) * 7),
      name: BOT_NAMES[(i - 1) % BOT_NAMES.length],
      score: previousScores?.[botId] ?? 0,
      level: calculateLevel(botElo),
      elo: botElo,
      isBot: true,
    };
  }

  const market = tiles.slice(playerCount * 7);
  let startingPlayer = human.id;
  let firstMoveTile: TileValues | null = null;

  if (!previousWinnerId) {
    outer: for (let d = 1; d <= 6; d++) {
      for (const pid of playerOrder) {
        if (players[pid].hand.some((t) => t[0] === d && t[1] === d)) {
          startingPlayer = pid;
          firstMoveTile = [d, d];
          break outer;
        }
      }
    }
    if (!firstMoveTile) {
      startingPlayer = playerOrder[0];
    }
  } else {
    startingPlayer = previousWinnerId;
    firstMoveTile = null;
  }

  return {
    playerId: human.id,
    mode: 'bot',
    gameType: 'bot',
    board: [],
    players,
    playerOrder,
    market,
    currentPlayer: startingPlayer,
    firstMoveTile,
    moves: 0,
    turn: 1,
    round,
    lastMove: null,
    turnStartTime: Date.now(),
    turnTimeLimit: TURN_DURATION_MS,
  };
}

export function pickBotMove(
  state: GameState,
  botId: string
): { index: number; side: 'left' | 'right' | 'start' } | null {
  const hand = state.players[botId]?.hand || [];
  if (hand.length === 0) return null;

  if (state.moves === 0 && state.firstMoveTile) {
    const [d1, d2] = state.firstMoveTile;
    const idx = hand.findIndex((t) => (t[0] === d1 && t[1] === d2) || (t[0] === d2 && t[1] === d1));
    if (idx !== -1) return { index: idx, side: 'start' };
  }

  let best: { index: number; side: 'left' | 'right' | 'start'; weight: number } | null = null;
  hand.forEach((tile, index) => {
    const moves = calculateValidMoves(state.board, tile);
    if (moves.length === 0) return;
    const pipWeight = tile[0] + tile[1] + (tile[0] === tile[1] ? 3 : 0);
    if (!best || pipWeight > best.weight) {
      best = { index, side: moves[0], weight: pipWeight };
    }
  });

  return best ? { index: (best as { index: number; side: 'left' | 'right' | 'start' }).index, side: (best as { index: number; side: 'left' | 'right' | 'start' }).side } : null;
}

export function isGameBlocked(state: GameState): boolean {
  if (state.market.length > 0) return false;
  return state.playerOrder.every((pid) => !hasAnyPlayableTile(state, pid));
}
