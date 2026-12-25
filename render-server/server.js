/**
 * DOMINO 101 — Standalone Real-Time WebSocket & WebRTC Signaling Server
 * Zero MongoDB / zero hardcoded secrets — persistent data lives in Firebase Firestore.
 */
const http = require('http');
const express = require('express');
const cors = require('cors');
const WebSocket = require('ws');

const PORT = process.env.PORT || 10000;
const TURN_TIME_LIMIT = 22000;
const TARGET_SCORE = 101;

const app = express();
app.use(cors());
app.use(express.json());

const rooms = new Map(); // roomCode -> Room
const matchQueues = { '2': [], '4': [] };
const clients = new Map(); // playerId -> { ws, playerId, username, elo, level, photoUrl, roomCode }

app.get('/', (_req, res) => {
  res.json({
    service: 'DOMINO 101 WebSocket Server',
    status: 'ok',
    onlinePlayers: clients.size,
    activeRooms: rooms.size,
    queues: { '2p': matchQueues['2'].length, '4p': matchQueues['4'].length },
  });
});

app.get('/health', (_req, res) => res.status(200).send('OK'));

function generateRoomCode() {
  let code = '';
  do {
    code = Math.random().toString(36).substring(2, 6).toUpperCase();
  } while (rooms.has(code));
  return code;
}

function createDominoSet() {
  const tiles = [];
  for (let i = 0; i <= 6; i++) {
    for (let j = i; j <= 6; j++) tiles.push([i, j]);
  }
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  return tiles;
}

function handTotal(hand) {
  return hand.reduce((sum, [a, b]) => sum + a + b, 0);
}

function validMoves(board, tile) {
  if (!board.length) return ['start'];
  const left = board[0][0];
  const right = board[board.length - 1][1];
  const out = [];
  if (tile[0] === left || tile[1] === left) out.push('left');
  if (tile[0] === right || tile[1] === right) out.push('right');
  return out;
}

function hasPlayable(gameState, pid) {
  const hand = gameState.players[pid]?.hand || [];
  if (gameState.moves === 0 && gameState.firstMoveTile) {
    const [d1, d2] = gameState.firstMoveTile;
    return hand.some((t) => (t[0] === d1 && t[1] === d2) || (t[0] === d2 && t[1] === d1));
  }
  return hand.some((t) => validMoves(gameState.board, t).length > 0);
}

function safeSend(ws, payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room, payload) {
  room.playerOrder.forEach((pid) => {
    const c = clients.get(pid);
    if (c) safeSend(c.ws, payload);
  });
}

function serializeRoomPlayers(room) {
  return room.playerOrder.map((pid) => ({
    id: pid,
    username: room.players[pid].name,
    photoUrl: room.players[pid].photoUrl || '',
    elo: room.players[pid].elo || 0,
    level: room.players[pid].level || '1',
  }));
}

function startRound(room, previousWinnerId = null) {
  const tiles = createDominoSet();
  const players = {};
  room.playerOrder.forEach((pid, idx) => {
    players[pid] = {
      hand: tiles.slice(idx * 7, (idx + 1) * 7),
      name: room.players[pid].name,
      score: room.players[pid].score || 0,
      photoUrl: room.players[pid].photoUrl || '',
      level: room.players[pid].level || '1',
      elo: room.players[pid].elo || 0,
      micEnabled: room.players[pid].micEnabled || false,
      speakerEnabled: room.players[pid].speakerEnabled || false,
    };
  });

  const market = tiles.slice(room.playerOrder.length * 7);
  let startingPlayer = room.playerOrder[0];
  let firstMoveTile = null;

  if (!previousWinnerId) {
    outer: for (let d = 1; d <= 6; d++) {
      for (const pid of room.playerOrder) {
        if (players[pid].hand.some((t) => t[0] === d && t[1] === d)) {
          startingPlayer = pid;
          firstMoveTile = [d, d];
          break outer;
        }
      }
    }
  } else if (players[previousWinnerId]) {
    startingPlayer = previousWinnerId;
  }

  room.round = (room.round || 0) + 1;
  room.gameState = {
    board: [],
    players,
    playerOrder: room.playerOrder,
    market,
    currentPlayer: startingPlayer,
    firstMoveTile,
    moves: 0,
    turn: 1,
    round: room.round,
    lastMove: null,
    turnStartTime: Date.now(),
    turnTimeLimit: TURN_TIME_LIMIT,
  };

  room.playerOrder.forEach((pid) => {
    const c = clients.get(pid);
    if (c) {
      safeSend(c.ws, {
        type: 'gameStart',
        playerId: pid,
        gameType: room.gameType,
        gameState: room.gameState,
      });
    }
  });
}

function finishRound(room, roundWinnerId) {
  const gs = room.gameState;
  let awarded = 0;
  gs.playerOrder.forEach((pid) => {
    if (pid !== roundWinnerId) awarded += handTotal(gs.players[pid].hand);
  });

  const scores = {};
  gs.playerOrder.forEach((pid) => {
    const added = pid === roundWinnerId ? awarded : 0;
    const total = (room.players[pid].score || 0) + added;
    room.players[pid].score = total;
    gs.players[pid].score = total;
    scores[pid] = {
      name: room.players[pid].name,
      score: total,
      handTotal: handTotal(gs.players[pid].hand),
      added,
    };
  });

  const topId = gs.playerOrder.reduce((best, id) =>
    room.players[id].score > room.players[best].score ? id : best
  );

  if (room.players[topId].score >= TARGET_SCORE) {
    gs.playerOrder.forEach((pid) => {
      const oppId = gs.playerOrder.find((id) => id !== pid) || '';
      const c = clients.get(pid);
      if (c) {
        safeSend(c.ws, {
          type: 'gameEnd',
          winnerId: topId,
          winnerName: room.players[topId].name,
          opponentId: oppId,
          opponentName: room.players[oppId]?.name || 'Opponent',
          moves: gs.moves,
          gameType: room.gameType,
        });
      }
    });
    room.gameState = null;
    room.round = 0;
    gs.playerOrder.forEach((pid) => {
      room.players[pid].score = 0;
    });
    return;
  }

  broadcastRoom(room, {
    type: 'calculationLobby',
    round: room.round,
    roundWinnerId,
    roundWinnerName: room.players[roundWinnerId].name,
    pointsAwarded: awarded,
    scores,
    countdown: 5,
  });

  setTimeout(() => {
    if (rooms.has(room.code) && room.playerOrder.length >= 2) {
      startRound(room, roundWinnerId);
    }
  }, 5000);
}

function removeFromQueues(pid) {
  ['2', '4'].forEach((m) => {
    matchQueues[m] = matchQueues[m].filter((id) => id !== pid);
  });
}

function createRoomWithPlayers(playerIds, capacity, gameType) {
  const code = generateRoomCode();
  const room = {
    code,
    capacity,
    gameType,
    host: playerIds[0],
    playerOrder: [...playerIds],
    players: {},
    round: 0,
    gameState: null,
  };
  playerIds.forEach((pid) => {
    const c = clients.get(pid);
    room.players[pid] = {
      name: c?.username || 'Player',
      photoUrl: c?.photoUrl || '',
      elo: c?.elo || 0,
      level: c?.level || '1',
      score: 0,
    };
    if (c) c.roomCode = code;
  });
  rooms.set(code, room);
  return room;
}

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

wss.on('connection', (ws) => {
  let activePlayerId = null;

  ws.on('message', (raw) => {
    let data;
    try {
      data = JSON.parse(raw.toString());
    } catch {
      return;
    }

    const bindClient = () => {
      const pid = String(data.telegramId || data.playerId || activePlayerId || '');
      if (!pid) return null;
      activePlayerId = pid;
      const existing = clients.get(pid) || {};
      clients.set(pid, {
        ...existing,
        ws,
        playerId: pid,
        username: String(data.username || existing.username || 'Player').slice(0, 32),
        photoUrl: String(data.photoUrl || existing.photoUrl || '').slice(0, 500),
        elo: Number(data.elo ?? existing.elo ?? 0),
        level: String(data.level || existing.level || '1'),
      });
      return pid;
    };

    switch (data.type) {
      case 'ping':
        safeSend(ws, { type: 'pong' });
        break;

      case 'rejoin': {
        const pid = bindClient();
        if (!pid) break;
        const c = clients.get(pid);
        if (c?.roomCode && rooms.has(c.roomCode)) {
          const room = rooms.get(c.roomCode);
          if (room.gameState) {
            safeSend(ws, {
              type: 'gameState',
              playerId: pid,
              gameState: room.gameState,
            });
          } else {
            safeSend(ws, {
              type: 'roomUpdated',
              roomCode: room.code,
              capacity: room.capacity,
              host: room.host,
              players: serializeRoomPlayers(room),
            });
          }
        }
        break;
      }

      case 'findMatch': {
        const pid = bindClient();
        if (!pid) break;
        const mode = data.mode === '4' ? '4' : '2';
        const needed = Number(mode);
        removeFromQueues(pid);
        matchQueues[mode].push(pid);

        if (matchQueues[mode].length >= needed) {
          const matched = matchQueues[mode].splice(0, needed);
          const room = createRoomWithPlayers(matched, needed, 'ranked');
          broadcastRoom(room, { type: 'matchFound', roomCode: room.code });
          setTimeout(() => startRound(room), 2500);
        }
        break;
      }

      case 'cancelSearch':
        if (activePlayerId) removeFromQueues(activePlayerId);
        break;

      case 'createRoom': {
        const pid = bindClient();
        if (!pid) break;
        const cap = data.capacity === 4 ? 4 : 2;
        const room = createRoomWithPlayers([pid], cap, 'private');
        safeSend(ws, {
          type: 'roomCreated',
          roomCode: room.code,
          capacity: room.capacity,
          host: room.host,
          players: serializeRoomPlayers(room),
        });
        break;
      }

      case 'joinRoom': {
        const pid = bindClient();
        if (!pid) break;
        const code = String(data.roomCode || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) return safeSend(ws, { type: 'error', message: 'Room not found' });
        if (room.playerOrder.length >= room.capacity && !room.playerOrder.includes(pid)) {
          return safeSend(ws, { type: 'error', message: 'Room is full' });
        }
        if (!room.playerOrder.includes(pid)) {
          const c = clients.get(pid);
          room.playerOrder.push(pid);
          room.players[pid] = {
            name: c?.username || 'Player',
            photoUrl: c?.photoUrl || '',
            elo: c?.elo || 0,
            level: c?.level || '1',
            score: 0,
          };
          if (c) c.roomCode = code;
          broadcastRoom(room, { type: 'playerJoinedRoom', player: { username: room.players[pid].name } });
        }
        broadcastRoom(room, {
          type: 'roomUpdated',
          roomCode: room.code,
          capacity: room.capacity,
          host: room.host,
          players: serializeRoomPlayers(room),
        });
        if (room.playerOrder.length === room.capacity && !room.gameState) {
          setTimeout(() => startRound(room), 1200);
        }
        break;
      }

      case 'startGameEarly': {
        const c = clients.get(activePlayerId);
        const room = c?.roomCode ? rooms.get(c.roomCode) : null;
        if (!room || room.host !== activePlayerId) break;
        if (room.playerOrder.length < 2) {
          return safeSend(ws, { type: 'error', message: 'At least 2 players required' });
        }
        startRound(room);
        break;
      }

      case 'playTile': {
        const c = clients.get(activePlayerId);
        const room = c?.roomCode ? rooms.get(c.roomCode) : null;
        const gs = room?.gameState;
        if (!gs || gs.currentPlayer !== activePlayerId) break;
        const idx = Number(data.tileIndex);
        const side = data.side;
        const hand = gs.players[activePlayerId].hand;
        const tile = hand[idx];
        if (!tile) break;

        if (gs.board.length === 0 || side === 'start') {
          gs.board.push([tile[0], tile[1]]);
        } else if (side === 'left') {
          const left = gs.board[0][0];
          if (tile[1] === left) gs.board.unshift([tile[0], tile[1]]);
          else if (tile[0] === left) gs.board.unshift([tile[1], tile[0]]);
          else return safeSend(ws, { type: 'error', message: 'Invalid move' });
        } else if (side === 'right') {
          const right = gs.board[gs.board.length - 1][1];
          if (tile[0] === right) gs.board.push([tile[0], tile[1]]);
          else if (tile[1] === right) gs.board.push([tile[1], tile[0]]);
          else return safeSend(ws, { type: 'error', message: 'Invalid move' });
        } else break;

        hand.splice(idx, 1);
        gs.moves += 1;
        gs.firstMoveTile = null;
        gs.lastMove = { playerId: activePlayerId, tile, side };

        if (hand.length === 0) {
          finishRound(room, activePlayerId);
          break;
        }

        const nextIdx = (gs.playerOrder.indexOf(activePlayerId) + 1) % gs.playerOrder.length;
        gs.currentPlayer = gs.playerOrder[nextIdx];
        gs.turn += 1;
        gs.turnStartTime = Date.now();
        broadcastRoom(room, { type: 'gameUpdate', gameState: gs });
        break;
      }

      case 'drawFromMarket': {
        const c = clients.get(activePlayerId);
        const room = c?.roomCode ? rooms.get(c.roomCode) : null;
        const gs = room?.gameState;
        if (!gs || gs.currentPlayer !== activePlayerId || !gs.market.length) break;
        if (hasPlayable(gs, activePlayerId)) {
          return safeSend(ws, { type: 'error', message: 'You have playable tiles' });
        }
        gs.players[activePlayerId].hand.push(gs.market.pop());
        gs.turnStartTime = Date.now();
        broadcastRoom(room, { type: 'gameUpdate', gameState: gs });
        break;
      }

      case 'passTurn': {
        const c = clients.get(activePlayerId);
        const room = c?.roomCode ? rooms.get(c.roomCode) : null;
        const gs = room?.gameState;
        if (!gs || gs.currentPlayer !== activePlayerId) break;
        if (gs.market.length || hasPlayable(gs, activePlayerId)) break;

        const nextIdx = (gs.playerOrder.indexOf(activePlayerId) + 1) % gs.playerOrder.length;
        gs.currentPlayer = gs.playerOrder[nextIdx];
        gs.turn += 1;
        gs.turnStartTime = Date.now();
        broadcastRoom(room, { type: 'turnPassed', playerName: gs.players[activePlayerId].name });

        const blocked = gs.playerOrder.every((id) => !hasPlayable(gs, id));
        if (blocked) {
          const winnerId = gs.playerOrder.reduce((best, id) =>
            handTotal(gs.players[id].hand) < handTotal(gs.players[best].hand) ? id : best
          );
          finishRound(room, winnerId);
        } else {
          broadcastRoom(room, { type: 'gameUpdate', gameState: gs });
        }
        break;
      }

      case 'leaveGame': {
        const c = clients.get(activePlayerId);
        if (!c?.roomCode) break;
        const room = rooms.get(c.roomCode);
        if (!room) break;
        const leavingName = room.players[activePlayerId]?.name || 'Player';
        room.playerOrder = room.playerOrder.filter((id) => id !== activePlayerId);
        delete room.players[activePlayerId];
        c.roomCode = null;
        if (room.playerOrder.length === 0) {
          rooms.delete(room.code);
        } else {
          if (room.host === activePlayerId) room.host = room.playerOrder[0];
          broadcastRoom(room, { type: 'playerLeftRoom', player: { username: leavingName } });
          if (room.gameState && room.playerOrder.length === 1) {
            const winnerId = room.playerOrder[0];
            safeSend(clients.get(winnerId)?.ws, {
              type: 'gameEnd',
              winnerId,
              winnerName: room.players[winnerId].name,
              opponentId: activePlayerId,
              opponentName: leavingName,
              moves: room.gameState.moves,
              gameType: room.gameType,
              reason: 'Opponent left',
            });
            rooms.delete(room.code);
          } else {
            broadcastRoom(room, {
              type: 'roomUpdated',
              roomCode: room.code,
              capacity: room.capacity,
              host: room.host,
              players: serializeRoomPlayers(room),
            });
          }
        }
        break;
      }

      case 'playAgain': {
        const c = clients.get(activePlayerId);
        const room = c?.roomCode ? rooms.get(c.roomCode) : null;
        if (room && !room.gameState && room.playerOrder.length >= 2) {
          startRound(room);
        }
        break;
      }

      case 'voiceSignal': {
        const target = clients.get(String(data.to || ''));
        if (target) {
          safeSend(target.ws, {
            type: 'voiceSignal',
            from: activePlayerId,
            signal: data.signal,
          });
        }
        break;
      }

      case 'updateAudioStatus': {
        const c = clients.get(activePlayerId);
        const room = c?.roomCode ? rooms.get(c.roomCode) : null;
        if (!room || !room.players[activePlayerId]) break;
        room.players[activePlayerId].micEnabled = Boolean(data.micEnabled);
        room.players[activePlayerId].speakerEnabled = Boolean(data.speakerEnabled);
        broadcastRoom(room, {
          type: 'audioStatusUpdate',
          playerId: activePlayerId,
          micEnabled: Boolean(data.micEnabled),
          speakerEnabled: Boolean(data.speakerEnabled),
        });
        break;
      }

      case 'requestVoice': {
        const c = clients.get(activePlayerId);
        const room = c?.roomCode ? rooms.get(c.roomCode) : null;
        if (!room) break;
        broadcastRoom(room, {
          type: 'voiceRequest',
          senderId: activePlayerId,
          senderName: room.players[activePlayerId]?.name || 'Player',
        });
        break;
      }

      case 'emote': {
        const c = clients.get(activePlayerId);
        const room = c?.roomCode ? rooms.get(c.roomCode) : null;
        if (!room) break;
        room.playerOrder.forEach((pid) => {
          if (pid === activePlayerId) return;
          safeSend(clients.get(pid)?.ws, {
            type: 'emote',
            senderId: activePlayerId,
            emoji: String(data.emoji || '👏').slice(0, 8),
          });
        });
        break;
      }

      default:
        break;
    }
  });

  ws.on('close', () => {
    if (activePlayerId) {
      removeFromQueues(activePlayerId);
    }
  });
});

server.listen(PORT, () => {
  console.log(`DOMINO 101 WebSocket server running on port ${PORT}`);
});
