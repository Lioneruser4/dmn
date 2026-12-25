import type { Language } from '../types/game';

export interface TranslationPack {
  ranked: string;
  practiceBot: string;
  createRoom: string;
  joinRoom: string;
  roomCode: string;
  copy: string;
  copied: string;
  leaderboard: string;
  matchHistory: string;
  searchingOpponent: string;
  cancel: string;
  opponentFound: string;
  matchStarting: string;
  leaveGame: string;
  confirmLeave: string;
  confirmLeaveDesc: string;
  cancelBtn: string;
  leaveBtn: string;
  yourTurn: string;
  opponentTurn: string;
  drawTile: string;
  passTurn: string;
  yourHand: string;
  winner: string;
  loser: string;
  draw: string;
  eloChange: string;
  returningLobby: string;
  playAgain: string;
  backToLobby: string;
  waitingOpponent: string;
  enter: string;
  calculationTitle: string;
  calculationSubtitle: string;
  you: string;
  handTotal: string;
  winnerAnnouncing: string;
  noValidMove: string;
  roundSystem: string;
  startEarly: string;
  waitingPlayers: string;
  hostStarted: string;
  minPlayersRequired: string;
  mustStartWithDouble: string;
  roundEnded: string;
  scores: string;
  nextRoundPreparing: string;
  points: string;
  seconds: string;
  voiceRequestBtn: string;
  voiceRequestMsg: string;
  voiceRequestSent: string;
  waitCooldown: string;
  serverConnected: string;
  serverNotConfigured: string;
  serverOfflineBotTip: string;
  micOpened: string;
  micClosed: string;
  micError: string;
  playerJoined: string;
  playerLeft: string;
  nowHost: string;
  gameStarted: string;
  opponentDisconnected: string;
  opponentReconnected: string;
  opponentPassed: string;
  drawTileBtn: string;
  reportBug: string;
  reportUser: string;
  signOut: string;
  profile: string;
  wins: string;
  losses: string;
  streak: string;
  onlineReady: string;
  botModeLabel: string;
  playLeft: string;
  playRight: string;
  chooseSide: string;
  adminPanel: string;
  market: string;
  noMatchesYet: string;
  bannedTitle: string;
  bannedDesc: string;
  saveNickname: string;
  nicknameLabel: string;
  renderPending: string;
}

export const translations: Record<Language, TranslationPack> = {
  az: {
    ranked: 'Dərəcəli (Online)',
    practiceBot: 'Botla Oyna (Məşq)',
    createRoom: 'Otaq Yarat',
    joinRoom: 'Otağa Qoşul',
    roomCode: 'Otaq Kodu',
    copy: 'KOPYALA',
    copied: 'Kopyalandı!',
    leaderboard: 'Liderlər Lövhəsi',
    matchHistory: 'Oyun Tarixçəsi',
    searchingOpponent: 'Rəqib Axtarılır...',
    cancel: 'İMTİNA ET',
    opponentFound: 'RƏQİB TAPILDI!',
    matchStarting: 'Matç Başlayır...',
    leaveGame: 'Oyundan Çıx',
    confirmLeave: 'Oyundan çıxmaq istədiyinizə əminsiniz?',
    confirmLeaveDesc: 'Çıxsanız matçı uduzacaqsınız.',
    cancelBtn: 'İMTİNA',
    leaveBtn: 'ÇIX',
    yourTurn: 'Sizin Növbəniz',
    opponentTurn: 'Rəqibin Növbəsi',
    drawTile: 'Daş Çək',
    passTurn: 'Pas Ver',
    yourHand: 'Əliniz',
    winner: 'QALİB',
    loser: 'MƏĞLUB',
    draw: 'HEÇ-HEÇƏ',
    eloChange: 'ELO Dəyişikliyi',
    returningLobby: 'Lobiyə qayıt',
    playAgain: 'Yenidən Oyna',
    backToLobby: 'Lobiyə Qayıt',
    waitingOpponent: 'Rəqib Gözlənilir',
    enter: 'DAXİL OL',
    calculationTitle: 'XAL HESABLANIR',
    calculationSubtitle: '101 xala ilk çatan qazanır!',
    you: 'Siz',
    handTotal: 'Əlindəki Daşların Cəmi',
    winnerAnnouncing: 'Qalib açıqlanır...',
    noValidMove: 'Gediş yoxdur, pas keçildi',
    roundSystem: '101 Sistemi · 2P / 4P · Firebase ELO',
    startEarly: 'Oyuna Başla',
    waitingPlayers: 'Oyunçular gözlənilir...',
    hostStarted: 'Oyun sahibi oyunu başlatdı!',
    minPlayersRequired: 'Ən azı 2 nəfər lazımdır',
    mustStartWithDouble: 'Oyun {tile} daşı ilə başlamalıdır!',
    roundEnded: 'RAUND BİTDİ',
    scores: 'XALLAR',
    nextRoundPreparing: 'NÖVBƏTİ RAUND HAZIRLANIR',
    points: 'XAL',
    seconds: 'SAN',
    voiceRequestBtn: 'Səsli Söhbət',
    voiceRequestMsg: 'danışmaq istəyir, mikrofonu və hoparloru aç!',
    voiceRequestSent: 'İstək göndərildi',
    waitCooldown: 'Biraz gözləyin...',
    serverConnected: 'Online serverə qoşuldu!',
    serverNotConfigured: 'Online Render server linki hələ əlavə edilməyib.',
    serverOfflineBotTip: 'İndi botlara qarşı oynayıb ELO toplaya bilərsiniz!',
    micOpened: 'Mikrofon açıldı',
    micClosed: 'Mikrofon qapadıldı',
    micError: 'Mikrofon xətası: ',
    playerJoined: 'otağa qoşuldu!',
    playerLeft: 'otaqdan çıxdı!',
    nowHost: 'Artıq otaq sahibisiniz!',
    gameStarted: 'Oyun Başladı!',
    opponentDisconnected: 'Rəqib bağlantısı kəsildi, gözlənilir...',
    opponentReconnected: 'geri döndü!',
    opponentPassed: 'pas keçdi',
    drawTileBtn: 'DAŞI ÇƏK',
    reportBug: 'HATA BİLDİR',
    reportUser: 'Şikayət et',
    signOut: 'Çıxış',
    profile: 'Profil',
    wins: 'Qələbə',
    losses: 'Məğlub',
    streak: 'Seriya',
    onlineReady: 'Online Server Aktiv',
    botModeLabel: 'Məşq Modu (Bot)',
    playLeft: 'SOLA QOY',
    playRight: 'SAĞA QOY',
    chooseSide: 'Tərəf seçin',
    adminPanel: 'ADMIN PANEL',
    market: 'Bazar',
    noMatchesYet: 'Hələ tamamlanmış oyun yoxdur.',
    bannedTitle: 'Hesab Bloklanıb',
    bannedDesc: 'Bu hesab admin tərəfindən müvəqqəti olaraq bloklanıb.',
    saveNickname: 'Yadda saxla',
    nicknameLabel: 'Oyunçu adı',
    renderPending: 'Render serveri qoşulmayıb',
  },
  en: {
    ranked: 'Ranked (Online)',
    practiceBot: 'Play vs Bots',
    createRoom: 'Create Room',
    joinRoom: 'Join Room',
    roomCode: 'Room Code',
    copy: 'COPY',
    copied: 'Copied!',
    leaderboard: 'LEADERBOARD',
    matchHistory: 'Match History',
    searchingOpponent: 'Searching Opponent...',
    cancel: 'CANCEL',
    opponentFound: 'OPPONENT FOUND!',
    matchStarting: 'Match Starting...',
    leaveGame: 'Leave Game',
    confirmLeave: 'Are you sure you want to leave?',
    confirmLeaveDesc: 'You will forfeit this match if you leave.',
    cancelBtn: 'CANCEL',
    leaveBtn: 'LEAVE',
    yourTurn: 'Your Turn',
    opponentTurn: 'Opponent Turn',
    drawTile: 'Draw Tile',
    passTurn: 'Pass Turn',
    yourHand: 'Your Hand',
    winner: 'WINNER',
    loser: 'DEFEAT',
    draw: 'DRAW',
    eloChange: 'ELO Change',
    returningLobby: 'Back to Lobby',
    playAgain: 'Play Again',
    backToLobby: 'Back to Lobby',
    waitingOpponent: 'Waiting Opponent',
    enter: 'ENTER',
    calculationTitle: 'SCORE CALCULATION',
    calculationSubtitle: 'First to reach 101 points wins!',
    you: 'You',
    handTotal: 'Points in Hand',
    winnerAnnouncing: 'Announcing winner...',
    noValidMove: 'No valid move, auto-passed',
    roundSystem: '101 System · 2P / 4P · Firebase ELO',
    startEarly: 'Start Game',
    waitingPlayers: 'Waiting for players...',
    hostStarted: 'Host started the game!',
    minPlayersRequired: 'At least 2 players required',
    mustStartWithDouble: 'Game must start with {tile}!',
    roundEnded: 'ROUND ENDED',
    scores: 'SCORES',
    nextRoundPreparing: 'NEXT ROUND PREPARING',
    points: 'PTS',
    seconds: 'SEC',
    voiceRequestBtn: 'Voice Chat',
    voiceRequestMsg: 'wants to talk, open mic and speaker!',
    voiceRequestSent: 'Request sent',
    waitCooldown: 'Please wait...',
    serverConnected: 'Connected to online server!',
    serverNotConfigured: 'Online Render server URL is not configured yet.',
    serverOfflineBotTip: 'Play against smart bots right now and climb the leaderboard!',
    micOpened: 'Microphone opened',
    micClosed: 'Microphone closed',
    micError: 'Microphone error: ',
    playerJoined: 'joined the room!',
    playerLeft: 'left the room!',
    nowHost: 'You are now the host!',
    gameStarted: 'Game Started!',
    opponentDisconnected: 'Opponent disconnected, waiting...',
    opponentReconnected: 'reconnected!',
    opponentPassed: 'passed their turn',
    drawTileBtn: 'DRAW TILE',
    reportBug: 'REPORT BUG',
    reportUser: 'Report',
    signOut: 'Sign Out',
    profile: 'Profile',
    wins: 'Wins',
    losses: 'Losses',
    streak: 'Streak',
    onlineReady: 'Online Server Connected',
    botModeLabel: 'Practice vs Bots',
    playLeft: 'PLAY LEFT',
    playRight: 'PLAY RIGHT',
    chooseSide: 'Choose side',
    adminPanel: 'ADMIN PANEL',
    market: 'Boneyard',
    noMatchesYet: 'No completed matches yet.',
    bannedTitle: 'Account Banned',
    bannedDesc: 'This account has been suspended by an administrator.',
    saveNickname: 'Save',
    nicknameLabel: 'Nickname',
    renderPending: 'Render server not connected',
  },
  tr: {
    ranked: 'Dereceli (Online)',
    practiceBot: 'Botlara Karşı Oyna',
    createRoom: 'Oda Oluştur',
    joinRoom: 'Odaya Katıl',
    roomCode: 'Oda Kodu',
    copy: 'KOPYALA',
    copied: 'Kopyalandı!',
    leaderboard: 'Liderlik Tablosu',
    matchHistory: 'Maç Geçmişi',
    searchingOpponent: 'Rakip Aranıyor...',
    cancel: 'İPTAL ET',
    opponentFound: 'RAKİP BULUNDU!',
    matchStarting: 'Maç Başlıyor...',
    leaveGame: 'Oyundan Çık',
    confirmLeave: 'Oyundan çıkmak istediğinize emin misiniz?',
    confirmLeaveDesc: 'Çıkarsanız maçı kaybedersiniz.',
    cancelBtn: 'İPTAL',
    leaveBtn: 'ÇIK',
    yourTurn: 'Sizin Sıranız',
    opponentTurn: 'Rakibin Sırası',
    drawTile: 'Taş Çek',
    passTurn: 'Pas Geç',
    yourHand: 'Eliniz',
    winner: 'KAZANAN',
    loser: 'KAYBETTİN',
    draw: 'BERABERE',
    eloChange: 'ELO Değişimi',
    returningLobby: 'Lobiye dön',
    playAgain: 'Tekrar Oyna',
    backToLobby: 'Lobiye Dön',
    waitingOpponent: 'Rakip Bekleniyor',
    enter: 'GİRİŞ',
    calculationTitle: 'PUAN HESAPLANIYOR',
    calculationSubtitle: '101 puana ilk ulaşan kazanır!',
    you: 'Siz',
    handTotal: 'Eldeki Taş Toplamı',
    winnerAnnouncing: 'Kazanan açıklanıyor...',
    noValidMove: 'Hamle yok, otomatik pas geçildi',
    roundSystem: '101 Sistemi · 2P / 4P · Firebase ELO',
    startEarly: 'Oyunu Başlat',
    waitingPlayers: 'Oyuncular bekleniyor...',
    hostStarted: 'Oda sahibi oyunu başlattı!',
    minPlayersRequired: 'En az 2 oyuncu gerekli',
    mustStartWithDouble: 'Oyun {tile} taşı ile başlamalıdır!',
    roundEnded: 'TUR BİTTİ',
    scores: 'PUANLAR',
    nextRoundPreparing: 'SONRAKİ TUR HAZIRLANIYOR',
    points: 'PUAN',
    seconds: 'SN',
    voiceRequestBtn: 'Sesli Sohbet',
    voiceRequestMsg: 'konuşmak istiyor, mikrofon ve hoparlörü aç!',
    voiceRequestSent: 'İstek gönderildi',
    waitCooldown: 'Biraz bekleyin...',
    serverConnected: 'Online sunucuya bağlanıldı!',
    serverNotConfigured: 'Render sunucu linki henüz eklenmedi.',
    serverOfflineBotTip: 'Şimdilik botlara karşı oynayıp Firebase sıralamasında yükselebilirsiniz!',
    micOpened: 'Mikrofon açıldı',
    micClosed: 'Mikrofon kapatıldı',
    micError: 'Mikrofon hatası: ',
    playerJoined: 'odaya katıldı!',
    playerLeft: 'odadan ayrıldı!',
    nowHost: 'Artık oda sahibisiniz!',
    gameStarted: 'Oyun Başladı!',
    opponentDisconnected: 'Rakip bağlantısı koptu, bekleniyor...',
    opponentReconnected: 'geri döndü!',
    opponentPassed: 'pas geçti',
    drawTileBtn: 'TAŞ ÇEK',
    reportBug: 'HATA BİLDİR',
    reportUser: 'Şikayet et',
    signOut: 'Çıkış Yap',
    profile: 'Profil',
    wins: 'Galibiyet',
    losses: 'Mağlubiyet',
    streak: 'Seri',
    onlineReady: 'Online Sunucu Aktif',
    botModeLabel: 'Bot Modu',
    playLeft: 'SOLA KOY',
    playRight: 'SAĞA KOY',
    chooseSide: 'Taraf seçin',
    adminPanel: 'ADMİN PANELİ',
    market: 'Pazar',
    noMatchesYet: 'Henüz tamamlanmış maç yok.',
    bannedTitle: 'Hesap Yasaklandı',
    bannedDesc: 'Bu hesap yönetici tarafından engellendi.',
    saveNickname: 'Kaydet',
    nicknameLabel: 'Oyuncu adı',
    renderPending: 'Render sunucusu bağlı değil',
  },
};
