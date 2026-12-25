import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Bug,
  Copy,
  Edit3,
  Flag,
  LogOut,
  Mic,
  MicOff,
  Play,
  Plus,
  RefreshCw,
  Shield,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { testConnection } from '../firebase';
import { getEnvServerUrl, toWebSocketUrl } from '../config/server';
import { translations } from '../config/translations';
import {
  checkIsAdmin,
  fetchConfiguredServerUrl,
  fetchLatestBroadcast,
  fetchLeaderboard,
  fetchMyMatches,
  getOrCreateTelegramPlayer,
  markBroadcastViewed,
  recordMatchResult,
  submitBugReport,
  submitPlayerReport,
  updatePlayerMetadata,
} from '../services/firestoreService';
import type {
  ActiveEmote,
  BroadcastMessage,
  CalculationLobbyData,
  EndInfo,
  GameState,
  Language,
  MatchRecord,
  NotificationState,
  PlayerProfile,
  RoomPlayer,
  ScreenType,
  TelegramIdentity,
  TileValues,
} from '../types/game';
import { TARGET_SCORE_101, TURN_DURATION_MS } from '../types/game';
import { AudioEngine } from '../utils/audio';
import {
  applyMoveToBoard,
  calculateElo,
  calculateLayout,
  calculateLevel,
  calculateValidMoves,
  createLocalBotGame,
  handTotal,
  hasAnyPlayableTile,
  isGameBlocked,
  pickBotMove,
} from '../utils/domino';
import { AdminPanel } from './AdminPanel';
import { AuthScreen } from './AuthScreen';
import { AnnouncementPopup, GameTimer, LevelBadge, Toast } from './BadgesAndHud';
import { DominoTile } from './DominoTile';

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready: () => void;
        expand: () => void;
        BackButton?: { hide: () => void };
        MainButton?: { hide: () => void };
        SettingsButton?: { hide: () => void };
        enableClosingConfirmation?: boolean;
        initDataUnsafe?: {
          user?: {
            id?: number;
            first_name?: string;
            last_name?: string;
            username?: string;
            photo_url?: string;
          };
        };
      };
    };
  }
}

const EMOTES = ['😂', '😡', '👏', '❤️', '🔥'];
const SESSION_KEY = 'domino_tg_session';

export function DominoGame() {
  const [authReady, setAuthReady] = useState(false);
  const [player, setPlayer] = useState<PlayerProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [screen, setScreen] = useState<ScreenType>('loading');
  const [language, setLanguage] = useState<Language>('tr');
  const [muted, setMuted] = useState(false);

  // Server URL (Firestore app_config/server or .env VITE_SERVER_URL)
  const [serverUrl, setServerUrl] = useState<string>(getEnvServerUrl());
  const [wsConnected, setWsConnected] = useState(false);

  // Notifications & Modals
  const [notification, setNotification] = useState<NotificationState | null>(null);
  const [broadcast, setBroadcast] = useState<BroadcastMessage | null>(null);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showBugModal, setShowBugModal] = useState(false);
  const [bugText, setBugText] = useState('');
  const [reportTarget, setReportTarget] = useState<{ id: string; name: string } | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState('');
  const [showSideChoice, setShowSideChoice] = useState<{ index: number; tile: TileValues } | null>(null);

  // Lobby / Room
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [roomPlayers, setRoomPlayers] = useState<RoomPlayer[]>([]);
  const [roomCapacity, setRoomCapacity] = useState(2);
  const [isHost, setIsHost] = useState(false);
  const [matchFoundCountdown, setMatchFoundCountdown] = useState(3);

  // Game state
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [selectedTileIdx, setSelectedTileIdx] = useState<number | null>(null);
  const [calculationLobby, setCalculationLobby] = useState<CalculationLobbyData | null>(null);
  const [endInfo, setEndInfo] = useState<EndInfo | null>(null);
  const [activeEmotes, setActiveEmotes] = useState<ActiveEmote[]>([]);
  const [boardScale, setBoardScale] = useState(1);
  const [boardOffset, setBoardOffset] = useState({ x: 0, y: 0 });

  // Leaderboard & History
  const [leaderboardTab, setLeaderboardTab] = useState<'rank' | 'history'>('rank');
  const [leaderboard, setLeaderboard] = useState<PlayerProfile[]>([]);
  const [myMatches, setMyMatches] = useState<MatchRecord[]>([]);
  const [leaderboardSearch, setLeaderboardSearch] = useState('');
  const [loadingBoard, setLoadingBoard] = useState(false);

  // Voice chat
  const [localMicEnabled, setLocalMicEnabled] = useState(false);
  const [localSpeakerEnabled, setLocalSpeakerEnabled] = useState(false);
  const localSpeakerEnabledRef = useRef(false);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionsRef = useRef<
    Record<string, { pc: RTCPeerConnection; makingOffer: boolean; ignoreOffer: boolean }>
  >({});
  const lastVoiceReqRef = useRef(0);

  // Refs
  const wsRef = useRef<WebSocket | null>(null);
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const lastSoundIdxRef = useRef(-1);
  const matchStartTimeRef = useRef<number>(Date.now());
  const roundTimerRef = useRef<number | null>(null);
  const botTimerRef = useRef<number | null>(null);
  const playerRef = useRef<PlayerProfile | null>(null);
  const langRef = useRef<Language>('tr');
  const screenRef = useRef<ScreenType>('loading');

  const t = translations[language];

  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  useEffect(() => {
    langRef.current = language;
  }, [language]);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  useEffect(() => {
    localSpeakerEnabledRef.current = localSpeakerEnabled;
    document.querySelectorAll<HTMLAudioElement>('audio[data-domino-voice="true"]').forEach((a) => {
      a.muted = !localSpeakerEnabled;
      if (localSpeakerEnabled) {
        a.play().catch(() => {});
      }
    });
  }, [localSpeakerEnabled]);

  const notify = useCallback(
    (message: string, type: NotificationState['type'] = 'info') => {
      setNotification({ message, type });
      window.setTimeout(() => {
        setNotification((prev) => (prev?.message === message ? null : prev));
      }, 3200);
    },
    []
  );

  // Telegram WebApp bootstrap + Audio preload + Firestore connection check
  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    if (tg) {
      tg.ready?.();
      tg.expand?.();
      tg.BackButton?.hide();
      tg.MainButton?.hide();
      tg.SettingsButton?.hide();
      tg.enableClosingConfirmation = false;
    }
    testConnection();
    AudioEngine.preload();
  }, []);

  // Login with Telegram identity (auto in Telegram WebView or saved session)
  const loginWithTelegram = useCallback(
    async (identity: TelegramIdentity) => {
      try {
        const [profile, adminFlag, remoteServer, latestBc] = await Promise.all([
          getOrCreateTelegramPlayer(identity, langRef.current),
          checkIsAdmin(identity.telegramId),
          fetchConfiguredServerUrl(),
          fetchLatestBroadcast(),
        ]);

        localStorage.setItem(
          SESSION_KEY,
          JSON.stringify({
            telegramId: profile.telegramId,
            firstName: profile.firstName || identity.firstName,
            lastName: profile.lastName || identity.lastName,
            username: profile.username,
            photoUrl: profile.photoUrl,
          })
        );

        setPlayer(profile);
        setNicknameDraft(profile.username);
        setLanguage(profile.language || 'tr');
        setIsAdmin(adminFlag);
        const resolvedServer = remoteServer || getEnvServerUrl();
        setServerUrl(resolvedServer);

        if (latestBc) {
          const readKey = `announcement_read_${latestBc.id}`;
          if (!localStorage.getItem(readKey)) {
            setBroadcast(latestBc);
          }
        }
        setScreen('lobby');
      } catch (err) {
        notify((err as Error)?.message || 'Profil yüklenemedi.', 'error');
        setScreen('auth');
        throw err;
      } finally {
        setAuthReady(true);
      }
    },
    [notify]
  );

  const handleLogoutSession = () => {
    localStorage.removeItem(SESSION_KEY);
    setPlayer(null);
    setIsAdmin(false);
    setScreen('auth');
  };

  // Auto-detect Telegram WebView user or restore saved session
  useEffect(() => {
    const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
    if (tgUser?.id) {
      const firstName = tgUser.first_name || tgUser.username || 'Player';
      const lastName = tgUser.last_name || '';
      const username =
        tgUser.username ||
        [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ').trim() ||
        firstName;
      loginWithTelegram({
        telegramId: String(tgUser.id),
        firstName,
        lastName,
        username,
        photoUrl: tgUser.photo_url,
      }).catch(() => {});
      return;
    }

    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as TelegramIdentity;
        if (saved?.telegramId) {
          loginWithTelegram(saved).catch(() => {});
          return;
        }
      }
    } catch {
      localStorage.removeItem(SESSION_KEY);
    }

    setScreen('auth');
    setAuthReady(true);
  }, [loginWithTelegram]);

  // --- Voice Chat Helpers ---
  const sendWsMessage = useCallback((msg: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  const createPeerConnection = useCallback(
    (targetPid: string) => {
      const existing = peerConnectionsRef.current[targetPid];
      if (existing) return existing.pc;

      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      const entry = { pc, makingOffer: false, ignoreOffer: false };
      peerConnectionsRef.current[targetPid] = entry;

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWsMessage({ type: 'voiceSignal', to: targetPid, signal: { candidate: event.candidate } });
        }
      };

      pc.onnegotiationneeded = async () => {
        try {
          entry.makingOffer = true;
          await pc.setLocalDescription();
          sendWsMessage({
            type: 'voiceSignal',
            to: targetPid,
            signal: { description: pc.localDescription },
          });
        } catch (err) {
          console.error('Negotiation error:', err);
        } finally {
          entry.makingOffer = false;
        }
      };

      pc.ontrack = (event) => {
        const remoteStream = event.streams[0];
        let audio = document.getElementById(`audio-${targetPid}`) as HTMLAudioElement | null;
        if (!audio) {
          audio = document.createElement('audio');
          audio.id = `audio-${targetPid}`;
          audio.setAttribute('data-domino-voice', 'true');
          audio.autoplay = true;
          audio.setAttribute('playsinline', 'true');
          document.body.appendChild(audio);
        }
        if (audio.srcObject !== remoteStream) audio.srcObject = remoteStream;
        audio.muted = !localSpeakerEnabledRef.current;
        if (!audio.muted) audio.play().catch(() => {});
      };

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }
      return pc;
    },
    [sendWsMessage]
  );

  const handleWebRTCSignal = useCallback(
    async (fromPid: string, signal: Record<string, unknown>) => {
      const pc = createPeerConnection(fromPid);
      const entry = peerConnectionsRef.current[fromPid];
      if (!entry) return;
      const myId = playerRef.current?.ownerId || '';
      const isPolite = myId < fromPid;

      try {
        const description = (signal.description || signal.offer || signal.answer) as
          | RTCSessionDescriptionInit
          | undefined;
        if (description) {
          const type = description.type || (signal.offer ? 'offer' : 'answer');
          const offerCollision =
            type === 'offer' && (entry.makingOffer || pc.signalingState !== 'stable');
          entry.ignoreOffer = !isPolite && offerCollision;
          if (entry.ignoreOffer) return;
          await pc.setRemoteDescription(new RTCSessionDescription({ type, sdp: description.sdp }));
          if (type === 'offer') {
            await pc.setLocalDescription();
            sendWsMessage({
              type: 'voiceSignal',
              to: fromPid,
              signal: { description: pc.localDescription },
            });
          }
        } else if (signal.candidate) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate as RTCIceCandidateInit));
          } catch (err) {
            if (!entry.ignoreOffer) throw err;
          }
        }
      } catch (err) {
        console.error('WebRTC signal error:', err);
      }
    },
    [createPeerConnection, sendWsMessage]
  );

  const cleanupVoiceChat = useCallback(() => {
    Object.values(peerConnectionsRef.current).forEach(({ pc }) => pc.close());
    peerConnectionsRef.current = {};
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((tr) => tr.stop());
      localStreamRef.current = null;
    }
    document.querySelectorAll('audio[data-domino-voice="true"]').forEach((el) => el.remove());
    setLocalMicEnabled(false);
  }, []);

  const showEmote = useCallback((senderId: string, emoji: string) => {
    const id = `${Date.now()}_${Math.random()}`;
    setActiveEmotes((prev) => [...prev, { id, emoji, senderId }]);
    window.setTimeout(() => {
      setActiveEmotes((prev) => prev.filter((e) => e.id !== id));
    }, 2200);
  }, []);

  // --- Finish match & persist to Firestore ---
  const finishMatchAndPersist = useCallback(
    async (params: {
      winnerId: string;
      winnerName: string;
      opponentId: string;
      opponentName: string;
      isDraw?: boolean;
      moves: number;
      gameType: 'ranked' | 'private' | 'bot';
      scores?: Record<string, { name: string; score: number }>;
      reason?: string;
    }) => {
      const current = playerRef.current;
      if (!current) return;
      const isWinner = !params.isDraw && params.winnerId === current.ownerId;
      const durationSec = Math.max(1, Math.round((Date.now() - matchStartTimeRef.current) / 1000));

      let eloDelta = 0;
      if (!params.isDraw) {
        const calc = calculateElo(current.elo, 200, current.level);
        eloDelta = isWinner ? calc.winnerChange : calc.loserChange;
      }

      const nextElo = Math.max(0, current.elo + eloDelta);
      const nextLevel = calculateLevel(nextElo);

      if (isWinner) {
        AudioEngine.play('win');
        confetti({ particleCount: 140, spread: 80, origin: { y: 0.6 } });
      } else {
        AudioEngine.play('lose');
      }

      setEndInfo({
        title: params.isDraw
          ? translations[langRef.current].draw
          : isWinner
            ? translations[langRef.current].winner
            : translations[langRef.current].loser,
        isWinner,
        isDraw: params.isDraw,
        winnerName: params.winnerName,
        eloChange: eloDelta,
        newElo: nextElo,
        newLevel: nextLevel,
        gameType: params.gameType,
        reason: params.reason,
        moves: params.moves,
        duration: durationSec,
        scores: params.scores,
      });
      setScreen('end');
      cleanupVoiceChat();

      try {
        const updated = await recordMatchResult({
          player: current,
          opponentId: params.opponentId,
          opponentName: params.opponentName,
          isWinner,
          isDraw: Boolean(params.isDraw),
          eloChange: eloDelta,
          moves: params.moves,
          durationSec,
          gameType: params.gameType,
        });
        setPlayer(updated);
      } catch (err) {
        console.error('Match save error:', err);
      }
    },
    [cleanupVoiceChat]
  );

  // --- Online WebSocket connection when serverUrl is configured ---
  useEffect(() => {
    if (!player || !serverUrl) {
      setWsConnected(false);
      return;
    }

    const wsUrl = `${toWebSocketUrl(serverUrl)}?lang=${language}`;
    let closedByEffect = false;
    let pingInterval: number | null = null;
    let reconnectTimeout: number | null = null;

    const connect = () => {
      if (closedByEffect) return;
      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          setWsConnected(true);
          notify(translations[langRef.current].serverConnected, 'success');
          pingInterval = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'ping' }));
          }, 25000);
          ws.send(
            JSON.stringify({
              type: 'rejoin',
              telegramId: player.ownerId,
              playerId: player.ownerId,
              username: player.username,
              language: langRef.current,
            })
          );
        };

        ws.onmessage = (event) => {
          let data: Record<string, unknown>;
          try {
            data = JSON.parse(event.data);
          } catch {
            return;
          }
          const curT = translations[langRef.current];

          switch (data.type) {
            case 'roomCreated':
              setRoomCode(String(data.roomCode || ''));
              setRoomPlayers((data.players as RoomPlayer[]) || []);
              setRoomCapacity(Number(data.capacity) || 2);
              setIsHost(true);
              setScreen('room_lobby');
              break;
            case 'roomJoined':
            case 'roomUpdated':
              setRoomCode(String(data.roomCode || ''));
              setRoomPlayers((data.players as RoomPlayer[]) || []);
              setRoomCapacity(Number(data.capacity) || 2);
              if (data.host) setIsHost(String(data.host) === playerRef.current?.ownerId);
              if (screenRef.current !== 'game') setScreen('room_lobby');
              break;
            case 'playerJoinedRoom':
              notify(`${(data.player as { username?: string })?.username || ''} ${curT.playerJoined}`, 'info');
              break;
            case 'playerLeftRoom':
              notify(`${(data.player as { username?: string })?.username || ''} ${curT.playerLeft}`, 'info');
              break;
            case 'matchFound':
              AudioEngine.play('found');
              setMatchFoundCountdown(3);
              setScreen('matching_lobby');
              break;
            case 'gameStart':
              AudioEngine.play('start');
              matchStartTimeRef.current = Date.now();
              setGameState({
                ...(data.gameState as GameState),
                playerId: String(data.playerId || playerRef.current?.ownerId || ''),
                mode: 'online',
                gameType: (data.gameType as 'ranked' | 'private') || 'ranked',
              });
              setSelectedTileIdx(null);
              setScreen('game');
              notify(curT.gameStarted, 'success');
              break;
            case 'gameUpdate':
            case 'gameState':
              AudioEngine.play('place', lastSoundIdxRef);
              setGameState((prev) => ({
                ...(data.gameState as GameState),
                playerId: prev?.playerId || String(data.playerId || playerRef.current?.ownerId || ''),
                mode: 'online',
                gameType: prev?.gameType || 'ranked',
              }));
              setScreen('game');
              break;
            case 'turnPassed':
              AudioEngine.play('pass');
              notify(`${String(data.playerName || '')} ${curT.opponentPassed}`, 'info');
              break;
            case 'calculationLobby':
              setCalculationLobby(data as unknown as CalculationLobbyData);
              setScreen('calculation');
              break;
            case 'gameEnd': {
              const winnerId = String(data.winnerId || '');
              const winnerName = String(data.winnerName || '');
              finishMatchAndPersist({
                winnerId,
                winnerName,
                opponentId: String(data.opponentId || 'online_opponent'),
                opponentName: String(data.opponentName || 'Opponent'),
                isDraw: Boolean(data.isDraw),
                moves: Number(data.moves) || 0,
                gameType: (data.gameType as 'ranked' | 'private') || 'ranked',
                reason: data.reason ? String(data.reason) : undefined,
              });
              break;
            }
            case 'voiceSignal':
              handleWebRTCSignal(String(data.from || ''), (data.signal as Record<string, unknown>) || {});
              break;
            case 'voiceRequest':
              notify(`${String(data.senderName || '')} ${curT.voiceRequestMsg}`, 'info');
              break;
            case 'emote':
              showEmote(String(data.senderId || ''), String(data.emoji || '👏'));
              break;
            case 'error':
              notify(String(data.message || 'Server error'), 'error');
              break;
            default:
              break;
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          if (pingInterval) window.clearInterval(pingInterval);
          if (!closedByEffect) {
            reconnectTimeout = window.setTimeout(connect, 5000);
          }
        };

        ws.onerror = () => {
          setWsConnected(false);
        };
      } catch {
        setWsConnected(false);
      }
    };

    connect();

    return () => {
      closedByEffect = true;
      if (pingInterval) window.clearInterval(pingInterval);
      if (reconnectTimeout) window.clearTimeout(reconnectTimeout);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [player?.ownerId, serverUrl, language, notify, handleWebRTCSignal, showEmote, finishMatchAndPersist]);

  // --- LOCAL BOT GAME ENGINE ---
  const concludeBotRound = useCallback(
    (state: GameState, roundWinnerId: string) => {
      const winnerName = state.players[roundWinnerId]?.name || 'Winner';
      const scoresBreakdown: CalculationLobbyData['scores'] = {};
      let addedPoints = 0;

      state.playerOrder.forEach((pid) => {
        if (pid !== roundWinnerId) {
          addedPoints += handTotal(state.players[pid].hand);
        }
      });

      const updatedScores: Record<string, number> = {};
      state.playerOrder.forEach((pid) => {
        const handPts = handTotal(state.players[pid].hand);
        const added = pid === roundWinnerId ? addedPoints : 0;
        const total = (state.players[pid].score || 0) + added;
        updatedScores[pid] = total;
        scoresBreakdown[pid] = {
          name: state.players[pid].name,
          score: total,
          handTotal: handPts,
          added,
        };
      });

      const maxPlayerId = state.playerOrder.reduce((best, pid) =>
        updatedScores[pid] > updatedScores[best] ? pid : best
      );

      if (updatedScores[maxPlayerId] >= TARGET_SCORE_101) {
        const firstOpponent = state.playerOrder.find((id) => id !== state.playerId) || 'bot_1';
        finishMatchAndPersist({
          winnerId: maxPlayerId,
          winnerName: state.players[maxPlayerId].name,
          opponentId: firstOpponent,
          opponentName: state.players[firstOpponent]?.name || 'Bot',
          moves: state.moves,
          gameType: 'bot',
          scores: Object.fromEntries(
            Object.entries(scoresBreakdown).map(([k, v]) => [k, { name: v.name, score: v.score }])
          ),
        });
        return;
      }

      setCalculationLobby({
        round: state.round,
        roundWinnerId,
        roundWinnerName: winnerName,
        pointsAwarded: addedPoints,
        scores: scoresBreakdown,
        countdown: 5,
      });
      setScreen('calculation');

      if (roundTimerRef.current) window.clearTimeout(roundTimerRef.current);
      roundTimerRef.current = window.setTimeout(() => {
        const curPlayer = playerRef.current;
        if (!curPlayer) return;
        const nextGame = createLocalBotGame(
          {
            id: curPlayer.ownerId,
            name: curPlayer.username,
            photoUrl: curPlayer.photoUrl,
            level: curPlayer.level,
            elo: curPlayer.elo,
          },
          state.playerOrder.length === 4 ? 4 : 2,
          state.round + 1,
          updatedScores,
          roundWinnerId
        );
        AudioEngine.play('start');
        setGameState(nextGame);
        setSelectedTileIdx(null);
        setScreen('game');
      }, 5000);
    },
    [finishMatchAndPersist]
  );

  const advanceBotGame = useCallback(
    (state: GameState, action: { type: 'play'; index: number; side: 'left' | 'right' | 'start' } | { type: 'draw' } | { type: 'pass' }) => {
      const pid = state.currentPlayer;
      const pState = state.players[pid];
      if (!pState) return;

      const nextPlayers = {
        ...state.players,
        [pid]: { ...pState, hand: [...pState.hand] },
      };
      let nextBoard = state.board;
      let nextMarket = [...state.market];
      let nextMoves = state.moves;
      let nextLastMove = state.lastMove;
      let nextPlayerIdx = state.playerOrder.indexOf(pid);
      let nextTurn = state.turn;
      let nextFirstMoveTile = state.firstMoveTile;

      if (action.type === 'play') {
        const tile = nextPlayers[pid].hand[action.index];
        if (!tile) return;
        const updatedBoard = applyMoveToBoard(state.board, tile, action.side);
        if (!updatedBoard) return;
        nextBoard = updatedBoard;
        nextPlayers[pid].hand.splice(action.index, 1);
        nextMoves += 1;
        nextFirstMoveTile = null;
        nextLastMove = { playerId: pid, tile, side: action.side };
        AudioEngine.play('place', lastSoundIdxRef);

        if (nextPlayers[pid].hand.length === 0) {
          concludeBotRound({ ...state, board: nextBoard, players: nextPlayers, moves: nextMoves }, pid);
          return;
        }
        nextPlayerIdx = (nextPlayerIdx + 1) % state.playerOrder.length;
        nextTurn += 1;
      } else if (action.type === 'draw') {
        if (nextMarket.length === 0) return;
        const drawn = nextMarket.pop()!;
        nextPlayers[pid].hand.push(drawn);
        AudioEngine.play('click');
      } else {
        AudioEngine.play('pass');
        if (pid !== state.playerId) {
          notify(`${pState.name} ${translations[langRef.current].opponentPassed}`, 'info');
        }
        nextPlayerIdx = (nextPlayerIdx + 1) % state.playerOrder.length;
        nextTurn += 1;
      }

      const updatedState: GameState = {
        ...state,
        board: nextBoard,
        players: nextPlayers,
        market: nextMarket,
        moves: nextMoves,
        turn: nextTurn,
        firstMoveTile: nextFirstMoveTile,
        lastMove: nextLastMove,
        currentPlayer: state.playerOrder[nextPlayerIdx],
        turnStartTime: Date.now(),
      };

      if (isGameBlocked(updatedState)) {
        const winnerPid = updatedState.playerOrder.reduce((best, id) =>
          handTotal(updatedState.players[id].hand) < handTotal(updatedState.players[best].hand)
            ? id
            : best
        );
        concludeBotRound(updatedState, winnerPid);
        return;
      }

      setGameState(updatedState);
    },
    [concludeBotRound, notify]
  );

  // Bot turn automation
  useEffect(() => {
    if (screen !== 'game' || !gameState || gameState.mode !== 'bot') return;
    const currentPid = gameState.currentPlayer;
    if (currentPid === gameState.playerId) return;

    botTimerRef.current = window.setTimeout(() => {
      const move = pickBotMove(gameState, currentPid);
      if (move) {
        advanceBotGame(gameState, { type: 'play', index: move.index, side: move.side });
      } else if (gameState.market.length > 0) {
        advanceBotGame(gameState, { type: 'draw' });
      } else {
        advanceBotGame(gameState, { type: 'pass' });
      }
    }, 950);

    return () => {
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
    };
  }, [screen, gameState, advanceBotGame]);

  // Countdown tick in calculation lobby
  useEffect(() => {
    if (screen !== 'calculation' || !calculationLobby) return;
    if (calculationLobby.countdown <= 0) return;
    const id = window.setTimeout(() => {
      setCalculationLobby((prev) =>
        prev ? { ...prev, countdown: Math.max(0, prev.countdown - 1) } : null
      );
    }, 1000);
    return () => window.clearTimeout(id);
  }, [screen, calculationLobby]);

  // --- Board snake layout & camera centering ---
  const boardLayout = useMemo(() => calculateLayout(gameState?.board || []), [gameState?.board]);

  useEffect(() => {
    if (!boardContainerRef.current) return;
    const cWidth = boardContainerRef.current.clientWidth;
    const cHeight = boardContainerRef.current.clientHeight;
    if (boardLayout.length === 0) {
      setBoardOffset({ x: cWidth / 2, y: cHeight / 2 });
      setBoardScale(1);
      return;
    }
    const xs = boardLayout.map((l) => l.x);
    const ys = boardLayout.map((l) => l.y);
    const minX = Math.min(...xs) - 85;
    const maxX = Math.max(...xs) + 85;
    const minY = Math.min(...ys) - 85;
    const maxY = Math.max(...ys) + 85;
    const bWidth = maxX - minX;
    const bHeight = maxY - minY;
    const scale = Math.min(cWidth / bWidth, (cHeight * 0.78) / bHeight, 1.15);
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    setBoardScale(scale);
    setBoardOffset({
      x: cWidth / 2 - centerX * scale,
      y: cHeight / 2 - centerY * scale,
    });
  }, [boardLayout]);

  // --- Actions ---
  const startBotMatch = (count: 2 | 4) => {
    if (!player) return;
    AudioEngine.play('start');
    matchStartTimeRef.current = Date.now();
    const g = createLocalBotGame(
      {
        id: player.ownerId,
        name: player.username,
        photoUrl: player.photoUrl,
        level: player.level,
        elo: player.elo,
      },
      count
    );
    setGameState(g);
    setSelectedTileIdx(null);
    setScreen('game');
    notify(t.gameStarted, 'success');
  };

  const handleFindRanked = (mode: '2' | '4') => {
    if (!player) return;
    if (!serverUrl || !wsConnected) {
      notify(`${t.serverNotConfigured} ${t.serverOfflineBotTip}`, 'warning');
      return;
    }
    sendWsMessage({
      type: 'findMatch',
      mode,
      telegramId: player.ownerId,
      username: player.username,
      photoUrl: player.photoUrl,
      elo: player.elo,
      level: player.level,
      language,
    });
    setScreen('searching');
  };

  const handleCreateRoom = (capacity: 2 | 4) => {
    if (!player) return;
    if (!serverUrl || !wsConnected) {
      notify(`${t.serverNotConfigured} ${t.serverOfflineBotTip}`, 'warning');
      return;
    }
    sendWsMessage({
      type: 'createRoom',
      capacity,
      telegramId: player.ownerId,
      username: player.username,
      photoUrl: player.photoUrl,
      elo: player.elo,
      level: player.level,
      language,
    });
  };

  const handleJoinRoom = () => {
    if (!player) return;
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) return;
    if (!serverUrl || !wsConnected) {
      notify(`${t.serverNotConfigured} ${t.serverOfflineBotTip}`, 'warning');
      return;
    }
    sendWsMessage({
      type: 'joinRoom',
      roomCode: code,
      telegramId: player.ownerId,
      username: player.username,
      photoUrl: player.photoUrl,
      elo: player.elo,
      level: player.level,
      language,
    });
  };

  const executePlayTile = (index: number, tile: TileValues, side: 'left' | 'right' | 'start') => {
    if (!gameState) return;
    setSelectedTileIdx(null);
    setShowSideChoice(null);
    if (gameState.mode === 'bot') {
      advanceBotGame(gameState, { type: 'play', index, side });
    } else {
      sendWsMessage({ type: 'playTile', tileIndex: index, tile, side });
    }
  };

  const handleTileClick = (index: number, tile: TileValues) => {
    if (!gameState) return;
    const myId = gameState.playerId;
    if (gameState.currentPlayer !== myId) return;

    if (gameState.moves === 0 && gameState.firstMoveTile) {
      const [d1, d2] = gameState.firstMoveTile;
      const isReq = (tile[0] === d1 && tile[1] === d2) || (tile[0] === d2 && tile[1] === d1);
      if (!isReq) {
        notify(t.mustStartWithDouble.replace('{tile}', `[${d1}|${d2}]`), 'warning');
        return;
      }
      executePlayTile(index, tile, 'start');
      return;
    }

    const valid = calculateValidMoves(gameState.board, tile);
    if (valid.length === 0) {
      notify(t.noValidMove, 'warning');
      return;
    }
    if (valid.length === 1) {
      executePlayTile(index, tile, valid[0]);
      return;
    }
    setSelectedTileIdx(index);
    setShowSideChoice({ index, tile });
  };

  const handleDrawTile = () => {
    if (!gameState || gameState.currentPlayer !== gameState.playerId) return;
    if (hasAnyPlayableTile(gameState, gameState.playerId)) {
      notify(t.chooseSide, 'warning');
      return;
    }
    if (gameState.mode === 'bot') {
      advanceBotGame(gameState, { type: 'draw' });
    } else {
      sendWsMessage({ type: 'drawFromMarket' });
    }
  };

  const handlePassTurn = () => {
    if (!gameState || gameState.currentPlayer !== gameState.playerId) return;
    if (hasAnyPlayableTile(gameState, gameState.playerId)) return;
    if (gameState.market.length > 0) return;
    if (gameState.mode === 'bot') {
      advanceBotGame(gameState, { type: 'pass' });
    } else {
      sendWsMessage({ type: 'passTurn' });
    }
  };

  const handleLeaveConfirmed = () => {
    setShowLeaveModal(false);
    if (roundTimerRef.current) window.clearTimeout(roundTimerRef.current);
    if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
    if (gameState?.mode === 'online') {
      sendWsMessage({ type: 'leaveGame' });
    }
    cleanupVoiceChat();
    setGameState(null);
    setScreen('lobby');
  };

  const openLeaderboard = async () => {
    setScreen('leaderboard');
    setLoadingBoard(true);
    try {
      const [ranks, history] = await Promise.all([
        fetchLeaderboard(50),
        player ? fetchMyMatches(player.ownerId, 25) : Promise.resolve([]),
      ]);
      setLeaderboard(ranks);
      setMyMatches(history);
    } catch (err) {
      notify((err as Error)?.message || 'Liderlik tablosu yüklenemedi.', 'error');
    } finally {
      setLoadingBoard(false);
    }
  };

  const toggleMic = async () => {
    if (!gameState || gameState.mode !== 'online') {
      notify(t.serverOfflineBotTip, 'info');
      return;
    }
    const next = !localMicEnabled;
    if (next) {
      try {
        if (!localStreamRef.current) {
          localStreamRef.current = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
        } else {
          localStreamRef.current.getTracks().forEach((tr) => (tr.enabled = true));
        }
        setLocalMicEnabled(true);
        notify(t.micOpened, 'success');
      } catch (err) {
        notify(`${t.micError}${(err as Error)?.message || ''}`, 'error');
        return;
      }
    } else {
      localStreamRef.current?.getTracks().forEach((tr) => (tr.enabled = false));
      setLocalMicEnabled(false);
      notify(t.micClosed, 'info');
    }
    sendWsMessage({ type: 'updateAudioStatus', micEnabled: next, speakerEnabled: localSpeakerEnabled });
  };

  const requestVoice = () => {
    if (Date.now() - lastVoiceReqRef.current < 15000) {
      notify(t.waitCooldown, 'warning');
      return;
    }
    lastVoiceReqRef.current = Date.now();
    if (gameState?.mode === 'online') {
      sendWsMessage({ type: 'requestVoice' });
      notify(t.voiceRequestSent, 'success');
    }
  };

  const handleLanguageChange = async (lang: Language) => {
    setLanguage(lang);
    if (player) {
      try {
        await updatePlayerMetadata(player.telegramId, { language: lang });
        setPlayer({ ...player, language: lang });
      } catch {
        // Non-blocking
      }
    }
  };

  const handleSaveNickname = async () => {
    if (!player) return;
    const cleaned = nicknameDraft.trim().slice(0, 32);
    if (cleaned.length < 1) return;
    try {
      await updatePlayerMetadata(player.telegramId, { username: cleaned });
      const updated = { ...player, username: cleaned };
      setPlayer(updated);
      localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({
          telegramId: updated.telegramId,
          firstName: updated.firstName || cleaned,
          lastName: updated.lastName,
          username: cleaned,
          photoUrl: updated.photoUrl,
        })
      );
      setShowProfileModal(false);
      notify('Profil yenilendi!', 'success');
    } catch (err) {
      notify((err as Error)?.message || 'Yenilenemedi', 'error');
    }
  };

  const handleBugSubmit = async () => {
    if (!player || !bugText.trim()) return;
    try {
      await submitBugReport({
        userId: player.ownerId,
        username: player.username,
        message: bugText,
        language,
      });
      setBugText('');
      setShowBugModal(false);
      notify('Raporunuz gönderildi!', 'success');
    } catch (err) {
      notify((err as Error)?.message || 'Gönderilemedi', 'error');
    }
  };

  const handleReportSubmit = async () => {
    if (!player || !reportTarget || !reportReason.trim()) return;
    try {
      await submitPlayerReport({
        reporterId: player.ownerId,
        reportedId: reportTarget.id,
        reportedName: reportTarget.name,
        reason: reportReason,
      });
      setReportTarget(null);
      setReportReason('');
      notify('Şikayetiniz gönderildi!', 'success');
    } catch (err) {
      notify((err as Error)?.message || 'Gönderilemedi', 'error');
    }
  };

  // --- SCREENS ---
  if (!authReady || screen === 'loading') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <div className="flex gap-2 animate-bounce">
          <DominoTile values={[6, 6]} vertical scale={0.75} />
          <DominoTile values={[1, 0]} vertical scale={0.75} />
        </div>
        <div className="text-white font-black tracking-widest uppercase text-sm animate-pulse">
          DOMINO 101...
        </div>
      </div>
    );
  }

  if (screen === 'auth' || !player) {
    return (
      <AuthScreen
        language={language}
        onLanguageChange={handleLanguageChange}
        onTelegramLogin={loginWithTelegram}
      />
    );
  }

  if (player.banned && !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-black/60 backdrop-blur-xl border border-red-500/40 rounded-3xl p-8 text-center shadow-2xl space-y-4">
          <h2 className="text-2xl font-black text-red-400">{t.bannedTitle}</h2>
          <p className="text-white/80 text-sm">{t.bannedDesc}</p>
          {player.banReason && (
            <p className="text-red-200 text-xs bg-red-950/50 rounded-xl p-3 border border-red-500/30">
              {player.banReason}
            </p>
          )}
          <button
            type="button"
            onClick={handleLogoutSession}
            className="px-6 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs uppercase"
          >
            {t.signOut}
          </button>
        </div>
      </div>
    );
  }

  // --- LOBBY ---
  if (screen === 'lobby') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 relative">
        {notification && <Toast {...notification} />}
        {broadcast && (
          <AnnouncementPopup
            broadcast={broadcast}
            onClose={() => {
              localStorage.setItem(`announcement_read_${broadcast.id}`, 'true');
              markBroadcastViewed(broadcast.id, player.ownerId);
              setBroadcast(null);
            }}
          />
        )}
        {showAdmin && (
          <AdminPanel
            adminUid={player.ownerId}
            currentServerUrl={serverUrl}
            onServerUrlSaved={(url) => setServerUrl(url)}
            onClose={() => setShowAdmin(false)}
            notify={notify}
          />
        )}

        {/* Top Utility Bar */}
        <div className="w-full max-w-md flex items-center justify-between gap-2 mb-5">
          <div className="flex items-center gap-1.5 bg-black/35 border border-white/15 rounded-xl p-1 backdrop-blur-md">
            {(['az', 'tr', 'en'] as Language[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => handleLanguageChange(lang)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase transition ${
                  language === lang ? 'bg-amber-400 text-black' : 'text-white/70 hover:text-white'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                AudioEngine.muted = !muted;
                setMuted(!muted);
              }}
              className="p-2 rounded-xl bg-black/35 border border-white/15 text-white hover:bg-black/55 transition"
              title="Ses"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowBugModal(true)}
              className="px-3 py-2 rounded-xl bg-black/35 border border-white/15 text-white text-[11px] font-black flex items-center gap-1.5 hover:bg-black/55 transition"
            >
              <Bug className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">{t.reportBug}</span>
            </button>
            <button
              type="button"
              onClick={handleLogoutSession}
              className="p-2 rounded-xl bg-red-500/20 border border-red-400/30 text-red-100 hover:bg-red-500/35 transition"
              title={t.signOut}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Admin Button */}
        {isAdmin && (
          <div className="w-full max-w-md flex justify-end mb-2">
            <button
              type="button"
              onClick={() => setShowAdmin(true)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-black tracking-widest border border-purple-300/40 shadow-lg flex items-center gap-2 transition"
            >
              <Shield className="w-3.5 h-3.5" />
              {t.adminPanel}
            </button>
          </div>
        )}

        {/* Title */}
        <div className="text-center mb-5 animate-float">
          <h1
            className="text-5xl sm:text-6xl font-black text-white drop-shadow-2xl tracking-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            DOMINO <span className="text-amber-400">101</span>
          </h1>
          <p className="text-emerald-100/70 tracking-widest uppercase text-[11px] font-bold mt-1">
            {t.roundSystem}
          </p>
        </div>

        {/* Main Card */}
        <div className="w-full max-w-md bg-black/45 backdrop-blur-xl rounded-3xl p-6 border border-white/15 shadow-2xl space-y-5">
          {/* Player Profile Strip */}
          <div className="flex flex-col items-center text-center">
            <div className="relative mb-2.5">
              {player.photoUrl ? (
                <img
                  src={player.photoUrl}
                  alt={player.username}
                  className="w-20 h-20 rounded-full border-4 border-amber-400 p-0.5 object-cover shadow-xl"
                />
              ) : (
                <div className="w-20 h-20 rounded-full border-4 border-amber-400 bg-gradient-to-br from-emerald-600 to-teal-900 flex items-center justify-center text-3xl font-black text-white shadow-xl">
                  {player.username.slice(0, 1).toUpperCase()}
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setNicknameDraft(player.username);
                  setShowProfileModal(true);
                }}
                className="absolute -right-1 -bottom-1 p-1.5 rounded-full bg-amber-400 text-black shadow-md hover:bg-amber-300 transition"
                title={t.profile}
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-white text-xl font-black">{player.username}</span>
              {isAdmin && (
                <span className="owner-badge text-[9px] font-black px-2 py-0.5 rounded-full uppercase">
                  OWNER
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 mt-2 bg-gradient-to-r from-blue-600/85 to-indigo-700/85 px-4 py-1.5 rounded-full border border-white/20 shadow-lg">
              <LevelBadge level={player.level} />
              <div className="w-px h-3.5 bg-white/25" />
              <span className="text-amber-300 text-xs font-black">{player.elo} ELO</span>
            </div>

            <div className="grid grid-cols-3 gap-2 w-full mt-4">
              <div className="bg-white/5 border border-white/10 rounded-xl py-2">
                <p className="text-emerald-300 font-black text-base">{player.wins}</p>
                <p className="text-[10px] text-white/55 uppercase font-bold">{t.wins}</p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl py-2">
                <p className="text-red-300 font-black text-base">{player.losses}</p>
                <p className="text-[10px] text-white/55 uppercase font-bold">{t.losses}</p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl py-2">
                <p className="text-amber-300 font-black text-base">{player.winStreak}</p>
                <p className="text-[10px] text-white/55 uppercase font-bold">{t.streak}</p>
              </div>
            </div>
          </div>

          {/* Connection status line (subtle & actionable) */}
          <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold">
            {wsConnected ? (
              <span className="text-emerald-300 flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5" /> {t.onlineReady}
              </span>
            ) : (
              <span className="text-amber-200/80 flex items-center gap-1.5">
                <WifiOff className="w-3.5 h-3.5" /> {t.renderPending}
              </span>
            )}
          </div>

          {/* Primary Play Buttons — Play vs Bots works instantly */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => startBotMatch(2)}
                className="py-3.5 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-black font-black text-xs uppercase tracking-wider shadow-lg flex flex-col items-center justify-center gap-1 transition active:scale-[0.98]"
              >
                <Play className="w-4 h-4 fill-black" />
                <span>{t.practiceBot} (2P)</span>
              </button>
              <button
                type="button"
                onClick={() => startBotMatch(4)}
                className="py-3.5 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-black text-xs uppercase tracking-wider shadow-lg flex flex-col items-center justify-center gap-1 transition active:scale-[0.98]"
              >
                <Users className="w-4 h-4" />
                <span>{t.practiceBot} (4P)</span>
              </button>
            </div>

            {/* Online Ranked (Render Server) */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleFindRanked('2')}
                className="py-3 rounded-2xl bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-500 hover:to-blue-600 text-white font-black text-xs uppercase tracking-wider border border-sky-300/25 shadow transition"
              >
                {t.ranked} · 2P
              </button>
              <button
                type="button"
                onClick={() => handleFindRanked('4')}
                className="py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-700 hover:from-indigo-500 hover:to-purple-600 text-white font-black text-xs uppercase tracking-wider border border-indigo-300/25 shadow transition"
              >
                {t.ranked} · 4P
              </button>
            </div>

            {/* Custom Room */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleCreateRoom(2)}
                className="py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" /> {t.createRoom}
              </button>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  maxLength={6}
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="KOD"
                  className="w-full min-w-0 px-2.5 py-2 rounded-xl bg-black/40 border border-white/15 text-white text-xs font-mono font-bold text-center placeholder-white/35 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={handleJoinRoom}
                  className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-xs shrink-0"
                >
                  {t.enter}
                </button>
              </div>
            </div>

            {/* Leaderboard */}
            <button
              type="button"
              onClick={openLeaderboard}
              className="w-full py-3.5 rounded-2xl bg-black/40 hover:bg-black/60 border border-amber-400/35 text-amber-300 font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition"
            >
              <Trophy className="w-4 h-4" />
              {t.leaderboard}
            </button>
          </div>
        </div>

        {/* Profile Edit Modal */}
        {showProfileModal && (
          <div className="fixed inset-0 z-[8500] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-[#102920] border border-white/15 rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-white font-black text-lg">{t.profile}</h3>
                <button type="button" onClick={() => setShowProfileModal(false)} className="text-white/60 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <input
                type="text"
                maxLength={32}
                value={nicknameDraft}
                onChange={(e) => setNicknameDraft(e.target.value)}
                placeholder={t.nicknameLabel}
                className="w-full px-4 py-3 rounded-xl bg-black/40 border border-white/15 text-white text-sm focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={handleSaveNickname}
                className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-sm uppercase"
              >
                {t.saveNickname}
              </button>
            </div>
          </div>
        )}

        {/* Bug Report Modal */}
        {showBugModal && (
          <div className="fixed inset-0 z-[8500] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-[#102920] border border-white/15 rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-white font-black text-lg">{t.reportBug}</h3>
                <button type="button" onClick={() => setShowBugModal(false)} className="text-white/60 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <textarea
                rows={4}
                maxLength={500}
                value={bugText}
                onChange={(e) => setBugText(e.target.value)}
                placeholder="..."
                className="w-full px-4 py-3 rounded-xl bg-black/40 border border-white/15 text-white text-sm focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={handleBugSubmit}
                className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-sm uppercase"
              >
                OK
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- SEARCHING ---
  if (screen === 'searching') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center gap-6">
        {notification && <Toast {...notification} />}
        <div className="w-24 h-24 rounded-full border-4 border-amber-400/30 border-t-amber-400 animate-spin" />
        <h2 className="text-3xl font-black text-white">{t.searchingOpponent}</h2>
        <button
          type="button"
          onClick={() => {
            sendWsMessage({ type: 'cancelSearch' });
            setScreen('lobby');
          }}
          className="px-8 py-3 rounded-2xl bg-red-600/80 hover:bg-red-500 text-white font-black text-sm uppercase tracking-wider"
        >
          {t.cancel}
        </button>
      </div>
    );
  }

  // --- MATCHING LOBBY ---
  if (screen === 'matching_lobby') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center gap-4">
        <h2 className="text-4xl font-black text-amber-400 animate-bounce">{t.opponentFound}</h2>
        <p className="text-white/80 font-bold">{t.matchStarting} {matchFoundCountdown}...</p>
      </div>
    );
  }

  // --- ROOM LOBBY ---
  if (screen === 'room_lobby') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        {notification && <Toast {...notification} />}
        <div className="w-full max-w-md bg-black/45 backdrop-blur-xl rounded-3xl p-7 border border-white/15 shadow-2xl space-y-5 text-center">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                sendWsMessage({ type: 'leaveGame' });
                setScreen('lobby');
              }}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <span className="text-white/70 text-xs font-black uppercase tracking-widest">
              {t.roomCode}
            </span>
            <span className="text-amber-300 text-xs font-black">
              {roomPlayers.length}/{roomCapacity}
            </span>
          </div>

          <div className="flex items-center justify-center gap-3 bg-black/40 border border-amber-400/40 rounded-2xl py-4">
            <span className="text-3xl font-mono font-black tracking-[0.25em] text-amber-300">
              {roomCode}
            </span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(roomCode);
                notify(t.copied, 'success');
              }}
              className="p-2 rounded-xl bg-amber-400 text-black hover:bg-amber-300"
              title={t.copy}
            >
              <Copy className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2">
            {roomPlayers.map((rp) => (
              <div
                key={rp.id}
                className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between"
              >
                <span className="text-white font-bold text-sm">{rp.username}</span>
                <div className="flex items-center gap-2">
                  <LevelBadge level={rp.level} />
                  <span className="text-amber-300 text-xs font-black">{rp.elo}</span>
                </div>
              </div>
            ))}
          </div>

          {isHost ? (
            <button
              type="button"
              onClick={() => {
                if (roomPlayers.length < 2) {
                  notify(t.minPlayersRequired, 'warning');
                  return;
                }
                sendWsMessage({ type: 'startGameEarly' });
              }}
              className="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black font-black uppercase tracking-wider text-sm"
            >
              {t.startEarly}
            </button>
          ) : (
            <p className="text-white/60 text-xs font-bold animate-pulse">{t.waitingPlayers}</p>
          )}
        </div>
      </div>
    );
  }

  // --- LEADERBOARD ---
  if (screen === 'leaderboard') {
    const filteredBoard = leaderboard.filter((p) =>
      !leaderboardSearch.trim()
        ? true
        : p.username.toLowerCase().includes(leaderboardSearch.trim().toLowerCase())
    );
    return (
      <div className="min-h-screen flex flex-col items-center p-4 sm:p-6">
        {notification && <Toast {...notification} />}
        <div className="w-full max-w-2xl bg-black/45 backdrop-blur-xl rounded-3xl border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
          <div className="p-5 border-b border-white/10 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setScreen('lobby')}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="text-xl font-black text-amber-400 uppercase tracking-wider flex items-center gap-2">
              <Trophy className="w-5 h-5" />
              {leaderboardTab === 'rank' ? t.leaderboard : t.matchHistory}
            </h2>
            <button
              type="button"
              onClick={openLeaderboard}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
            >
              <RefreshCw className={`w-4 h-4 ${loadingBoard ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="px-5 pt-4 flex gap-2">
            <button
              type="button"
              onClick={() => setLeaderboardTab('rank')}
              className={`flex-1 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider ${
                leaderboardTab === 'rank'
                  ? 'bg-amber-400 text-black'
                  : 'bg-white/5 text-white/70 hover:text-white'
              }`}
            >
              {t.leaderboard}
            </button>
            <button
              type="button"
              onClick={() => setLeaderboardTab('history')}
              className={`flex-1 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider ${
                leaderboardTab === 'history'
                  ? 'bg-emerald-500 text-black'
                  : 'bg-white/5 text-white/70 hover:text-white'
              }`}
            >
              {t.matchHistory}
            </button>
          </div>

          <div className="p-5 overflow-y-auto flex-1 space-y-2.5">
            {leaderboardTab === 'rank' ? (
              <>
                <input
                  type="text"
                  value={leaderboardSearch}
                  onChange={(e) => setLeaderboardSearch(e.target.value)}
                  placeholder="Ara..."
                  className="w-full px-4 py-2.5 rounded-xl bg-black/40 border border-white/15 text-white text-sm placeholder-white/40 mb-2 focus:outline-none focus:border-amber-400"
                />
                {filteredBoard.map((p, i) => (
                  <div
                    key={p.ownerId}
                    className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                      p.ownerId === player.ownerId
                        ? 'bg-amber-400/15 border-amber-400/50'
                        : 'bg-black/30 border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-8 text-center font-black text-base ${
                          i === 0
                            ? 'text-amber-300'
                            : i === 1
                              ? 'text-slate-200'
                              : i === 2
                                ? 'text-orange-300'
                                : 'text-white/50'
                        }`}
                      >
                        #{i + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-white font-bold text-sm truncate">
                            {p.username}
                          </span>
                          <LevelBadge level={p.level} />
                        </div>
                        <p className="text-[11px] text-white/50">
                          {p.wins}W · {p.losses}L · {t.streak}: {p.bestWinStreak}
                        </p>
                      </div>
                    </div>
                    <span className="text-amber-300 font-black text-base shrink-0">
                      {p.elo} <span className="text-[10px] text-amber-200/70">ELO</span>
                    </span>
                  </div>
                ))}
                {!loadingBoard && filteredBoard.length === 0 && (
                  <p className="text-white/50 text-center py-8 text-sm">Kayıt bulunamadı.</p>
                )}
              </>
            ) : (
              <>
                {myMatches.map((m) => {
                  const won = m.winnerId === player.ownerId;
                  return (
                    <div
                      key={m.id}
                      className="p-3.5 rounded-2xl bg-black/30 border border-white/10 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-white font-bold text-sm">
                          vs {m.player2Name}{' '}
                          <span className="text-[10px] uppercase text-white/45 ml-1">
                            ({m.gameType})
                          </span>
                        </p>
                        <p className="text-[11px] text-white/50">
                          {m.moves} hamle · {m.duration}s
                        </p>
                      </div>
                      <span
                        className={`font-black text-sm ${
                          won ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {m.player1EloChange >= 0 ? '+' : ''}
                        {m.player1EloChange} ELO
                      </span>
                    </div>
                  );
                })}
                {!loadingBoard && myMatches.length === 0 && (
                  <p className="text-white/50 text-center py-8 text-sm">{t.noMatchesYet}</p>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- CALCULATION LOBBY (101 points) ---
  if (screen === 'calculation' && calculationLobby) {
    return (
      <div className="min-h-screen calculation-lobby flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-black/50 backdrop-blur-xl rounded-3xl p-7 border border-amber-400/35 shadow-2xl text-center space-y-5">
          <div>
            <h2 className="text-3xl font-black text-amber-400 tracking-wide">
              {t.calculationTitle}
            </h2>
            <p className="text-white/70 text-xs mt-1">{t.calculationSubtitle}</p>
          </div>
          <div className="bg-emerald-500/15 border border-emerald-400/30 rounded-2xl py-3 px-4">
            <p className="text-emerald-300 font-black text-sm">
              {calculationLobby.roundWinnerName} +{calculationLobby.pointsAwarded} {t.points}
            </p>
          </div>
          <div className="space-y-2">
            {Object.entries(calculationLobby.scores).map(([pid, s]) => (
              <div
                key={pid}
                className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between"
              >
                <div className="text-left">
                  <p className="text-white font-bold text-sm">{s.name}</p>
                  <p className="text-[11px] text-white/50">
                    {t.handTotal}: {s.handTotal}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-amber-300 font-black text-lg">{s.score}</p>
                  {s.added > 0 && (
                    <p className="text-[10px] text-emerald-300 font-black">+{s.added}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
          <p className="text-white/70 text-xs font-black uppercase tracking-widest animate-pulse">
            {t.nextRoundPreparing}: {calculationLobby.countdown} {t.seconds}
          </p>
        </div>
      </div>
    );
  }

  // --- END SCREEN ---
  if (screen === 'end' && endInfo) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-black/55 backdrop-blur-xl rounded-3xl p-8 border border-white/15 shadow-2xl text-center space-y-5 animate-slide-in">
          <div
            className={`text-4xl font-black tracking-wide ${
              endInfo.isWinner ? 'text-amber-400' : 'text-red-400'
            }`}
          >
            {endInfo.title}
          </div>
          <p className="text-white/80 text-sm font-bold">{endInfo.winnerName}</p>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center justify-around">
            <div>
              <p className="text-[10px] text-white/55 uppercase font-bold">{t.eloChange}</p>
              <p
                className={`text-2xl font-black ${
                  endInfo.eloChange >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {endInfo.eloChange >= 0 ? '+' : ''}
                {endInfo.eloChange}
              </p>
            </div>
            <div className="w-px h-10 bg-white/15" />
            <div>
              <p className="text-[10px] text-white/55 uppercase font-bold">ELO</p>
              <p className="text-2xl font-black text-amber-300">{endInfo.newElo}</p>
            </div>
            <div className="w-px h-10 bg-white/15" />
            <LevelBadge level={endInfo.newLevel} />
          </div>

          {endInfo.scores && (
            <div className="space-y-1.5 text-left">
              {Object.entries(endInfo.scores).map(([pid, s]) => (
                <div
                  key={pid}
                  className="px-3.5 py-2 rounded-xl bg-black/30 flex justify-between text-sm"
                >
                  <span className="text-white font-semibold">{s.name}</span>
                  <span className="text-amber-300 font-black">{s.score}</span>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                if (endInfo.gameType === 'bot') {
                  startBotMatch(2);
                } else {
                  sendWsMessage({ type: 'playAgain' });
                }
              }}
              className="py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-black font-black text-xs uppercase tracking-wider"
            >
              {t.playAgain}
            </button>
            <button
              type="button"
              onClick={() => {
                setGameState(null);
                setEndInfo(null);
                setScreen('lobby');
              }}
              className="py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-black text-xs uppercase tracking-wider"
            >
              {t.backToLobby}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- GAME TABLE ---
  if (screen === 'game' && gameState) {
    const myId = gameState.playerId;
    const isMyTurn = gameState.currentPlayer === myId;
    const myState = gameState.players[myId];
    const myHand = myState?.hand || [];
    const opponents = gameState.playerOrder.filter((id) => id !== myId);
    const hasPlayable = isMyTurn && hasAnyPlayableTile(gameState, myId);
    const canDraw = isMyTurn && !hasPlayable && gameState.market.length > 0;
    const canPass = isMyTurn && !hasPlayable && gameState.market.length === 0;
    const remainingTime = Math.max(
      0,
      gameState.turnTimeLimit - (Date.now() - (gameState.turnStartTime || Date.now()))
    );

    return (
      <div className="h-screen w-screen overflow-hidden flex flex-col relative">
        {notification && <Toast {...notification} />}

        {/* Top Bar: Opponents & Controls */}
        <div className="px-3 pt-3 pb-2 flex items-start justify-between gap-2 z-30">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowLeaveModal(true)}
              className="p-2.5 rounded-xl bg-black/45 hover:bg-red-600/70 border border-white/15 text-white transition"
              title={t.leaveGame}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="px-2.5 py-1.5 rounded-xl bg-black/45 border border-white/15 text-amber-300 text-xs font-black">
              R{gameState.round} · {t.market}: {gameState.market.length}
            </div>
          </div>

          {/* Opponents */}
          <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar">
            {opponents.map((oid) => {
              const opp = gameState.players[oid];
              const oppActive = gameState.currentPlayer === oid;
              return (
                <div
                  key={oid}
                  className={`px-3 py-1.5 rounded-2xl border backdrop-blur-md flex items-center gap-2 relative transition ${
                    oppActive
                      ? 'bg-amber-400/25 border-amber-400 shadow-glow'
                      : 'bg-black/45 border-white/15'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-white font-black text-xs max-w-[90px] truncate">
                        {opp.name}
                      </span>
                      <span className="text-amber-300 text-[11px] font-black">{opp.score}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-white/65 font-bold">
                      <span>{opp.hand.length} taş</span>
                      {gameState.mode === 'online' && (
                        <button
                          type="button"
                          onClick={() => setReportTarget({ id: oid, name: opp.name })}
                          className="text-red-300 hover:text-red-200"
                          title={t.reportUser}
                        >
                          <Flag className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  {/* Floating emote above opponent */}
                  {activeEmotes
                    .filter((e) => e.senderId === oid)
                    .map((e) => (
                      <div
                        key={e.id}
                        className="absolute -bottom-8 left-1/2 -translate-x-1/2 text-3xl animate-float-up pointer-events-none"
                      >
                        {e.emoji}
                      </div>
                    ))}
                </div>
              );
            })}
          </div>

          {/* Voice / Audio Controls */}
          <div className="flex items-center gap-1.5">
            {gameState.mode === 'online' && (
              <>
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`p-2.5 rounded-xl border text-white transition ${
                    localMicEnabled
                      ? 'bg-emerald-600 border-emerald-300 voice-pulse'
                      : 'bg-black/45 border-white/15'
                  }`}
                >
                  {localMicEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setLocalSpeakerEnabled((v) => !v)}
                  className={`p-2.5 rounded-xl border text-white transition ${
                    localSpeakerEnabled
                      ? 'bg-sky-600 border-sky-300'
                      : 'bg-black/45 border-white/15'
                  }`}
                >
                  {localSpeakerEnabled ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Turn Status Banner */}
        <div className="flex justify-center z-20 pointer-events-none">
          <div
            className={`px-4 py-1 rounded-full text-xs font-black uppercase tracking-widest shadow-lg border ${
              isMyTurn
                ? 'bg-amber-400 text-black border-amber-200'
                : 'bg-black/45 text-white/80 border-white/15'
            }`}
          >
            {isMyTurn
              ? `${t.yourTurn}${
                  gameState.moves === 0 && gameState.firstMoveTile
                    ? ` · [${gameState.firstMoveTile[0]}|${gameState.firstMoveTile[1]}]`
                    : ''
                }`
              : `${gameState.players[gameState.currentPlayer]?.name || ''} · ${t.opponentTurn}`}
          </div>
        </div>

        {/* Center 3D Domino Board */}
        <div ref={boardContainerRef} className="flex-1 relative overflow-hidden">
          {boardLayout.length === 0 ? (
            <div className="w-full h-full flex items-center justify-center">
              <div className="w-28 h-16 rounded-2xl border-2 border-dashed border-amber-400/40 flex items-center justify-center text-amber-300/60 text-xs font-black uppercase tracking-widest">
                DOMINO 101
              </div>
            </div>
          ) : (
            <div
              className="absolute top-0 left-0 origin-top-left transition-transform duration-500 ease-out"
              style={{
                transform: `translate(${boardOffset.x}px, ${boardOffset.y}px) scale(${boardScale})`,
              }}
            >
              {boardLayout.map((item, idx) => (
                <div
                  key={`${idx}_${item.tile[0]}_${item.tile[1]}`}
                  className="absolute transition-all duration-300"
                  style={{
                    left: `${item.x}px`,
                    top: `${item.y}px`,
                    transform: `translate(-50%, -50%) rotate(${item.rotation}deg)`,
                  }}
                >
                  <DominoTile values={item.tile} vertical={false} animateIn={idx === boardLayout.length - 1} />
                </div>
              ))}
            </div>
          )}

          {/* Side Choice Overlay when tile fits both ends */}
          {showSideChoice && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 bg-black/75 backdrop-blur-md px-5 py-3 rounded-2xl border border-amber-400/50 shadow-2xl">
              <button
                type="button"
                onClick={() => executePlayTile(showSideChoice.index, showSideChoice.tile, 'left')}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-xs uppercase"
              >
                ← {t.playLeft}
              </button>
              <button
                type="button"
                onClick={() => executePlayTile(showSideChoice.index, showSideChoice.tile, 'right')}
                className="px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-black font-black text-xs uppercase"
              >
                {t.playRight} →
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSideChoice(null);
                  setSelectedTileIdx(null);
                }}
                className="p-1.5 rounded-lg bg-white/10 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Floating Emote for Myself */}
          {activeEmotes
            .filter((e) => e.senderId === myId)
            .map((e) => (
              <div
                key={e.id}
                className="absolute bottom-12 right-12 text-5xl animate-float-up pointer-events-none z-40"
              >
                {e.emoji}
              </div>
            ))}
        </div>

        {/* Bottom Dock: Emotes, Draw/Pass, Player Hand */}
        <div className="px-3 pb-4 pt-2 bg-gradient-to-t from-black/75 via-black/45 to-transparent z-30 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-white">
              <span className="font-black text-xs bg-black/45 border border-white/15 px-3 py-1.5 rounded-xl">
                {myState?.name} · <span className="text-amber-300">{myState?.score ?? 0}</span>
              </span>
              {gameState.mode === 'online' && (
                <button
                  type="button"
                  onClick={requestVoice}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[10px] font-black text-white"
                >
                  {t.voiceRequestBtn}
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {canDraw && (
                <button
                  type="button"
                  onClick={handleDrawTile}
                  className="px-4 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-xs uppercase animate-pulse"
                >
                  {t.drawTileBtn} ({gameState.market.length})
                </button>
              )}
              {canPass && (
                <button
                  type="button"
                  onClick={handlePassTurn}
                  className="px-4 py-1.5 rounded-xl bg-red-500 hover:bg-red-400 text-white font-black text-xs uppercase"
                >
                  {t.passTurn}
                </button>
              )}
              <div className="hidden sm:flex items-center bg-black/40 rounded-xl px-1.5 py-0.5 border border-white/10">
                {EMOTES.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      if (gameState.mode === 'online') sendWsMessage({ type: 'emote', emoji });
                      showEmote(myId, emoji);
                    }}
                    className="text-lg hover:scale-125 transition-transform px-1"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div
            className={`hand-container flex items-center justify-center gap-2 p-2.5 rounded-2xl overflow-x-auto hide-scrollbar transition ${
              isMyTurn ? 'my-turn' : 'bg-black/30 border border-white/10'
            }`}
          >
            {myHand.map((tile, idx) => {
              const isRequiredFirst =
                isMyTurn &&
                gameState.moves === 0 &&
                gameState.firstMoveTile &&
                ((tile[0] === gameState.firstMoveTile[0] && tile[1] === gameState.firstMoveTile[1]) ||
                  (tile[0] === gameState.firstMoveTile[1] && tile[1] === gameState.firstMoveTile[0]));
              const isPlayable =
                isMyTurn &&
                (gameState.moves === 0 && gameState.firstMoveTile
                  ? Boolean(isRequiredFirst)
                  : calculateValidMoves(gameState.board, tile).length > 0);
              return (
                <DominoTile
                  key={`${idx}_${tile[0]}_${tile[1]}`}
                  values={tile}
                  vertical
                  isPlayable={isPlayable}
                  isSelected={selectedTileIdx === idx}
                  disabled={!isMyTurn}
                  onClick={() => handleTileClick(idx, tile)}
                />
              );
            })}
          </div>
        </div>

        <GameTimer
          remainingTime={remainingTime}
          duration={gameState.turnTimeLimit}
          isMyTurn={isMyTurn}
          paused={gameState.isPaused}
        />

        {/* Leave Confirmation Modal */}
        {showLeaveModal && (
          <div className="fixed inset-0 z-[9200] bg-black/75 flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-[#102920] border border-white/15 rounded-3xl p-6 text-center space-y-4">
              <h3 className="text-white font-black text-xl">{t.confirmLeave}</h3>
              <p className="text-white/70 text-sm">{t.confirmLeaveDesc}</p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setShowLeaveModal(false)}
                  className="py-3 rounded-xl bg-white/10 text-white font-black text-xs uppercase"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="button"
                  onClick={handleLeaveConfirmed}
                  className="py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs uppercase"
                >
                  {t.leaveBtn}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Player Report Modal */}
        {reportTarget && (
          <div className="fixed inset-0 z-[9200] bg-black/75 flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-[#102920] border border-white/15 rounded-3xl p-6 space-y-4">
              <h3 className="text-white font-black text-lg">
                {t.reportUser}: {reportTarget.name}
              </h3>
              <textarea
                rows={3}
                maxLength={300}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="..."
                className="w-full px-4 py-3 rounded-xl bg-black/40 border border-white/15 text-white text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="py-2.5 rounded-xl bg-white/10 text-white font-bold text-xs"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="button"
                  onClick={handleReportSubmit}
                  className="py-2.5 rounded-xl bg-red-600 text-white font-black text-xs"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
}
