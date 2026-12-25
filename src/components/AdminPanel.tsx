import { useEffect, useState } from 'react';
import {
  Ban,
  Bug,
  Check,
  Flag,
  Megaphone,
  RefreshCw,
  Server,
  Shield,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  adminBanPlayer,
  adminDeleteBroadcast,
  adminFetchDashboard,
  adminResolveBug,
  adminResolveReport,
  adminSaveServerUrl,
  adminSendBroadcast,
  adminUnbanPlayer,
  adminUpdatePlayerElo,
} from '../services/firestoreService';
import type {
  BanRecord,
  BroadcastMessage,
  BugReport,
  PlayerProfile,
  PlayerReport,
} from '../types/game';
import { LevelBadge } from './BadgesAndHud';

interface AdminPanelProps {
  adminUid: string;
  currentServerUrl: string;
  onServerUrlSaved: (url: string) => void;
  onClose: () => void;
  notify: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

type TabKey = 'players' | 'bans' | 'reports' | 'bugs' | 'broadcast' | 'server';

function EloEditor({
  initialElo,
  onSave,
}: {
  initialElo: number;
  onSave: (elo: number) => void;
}) {
  const [val, setVal] = useState(String(initialElo));
  return (
    <div className="flex items-center gap-1.5">
      <input
        type="number"
        min={0}
        max={100000}
        value={val}
        onChange={(e) => setVal(e.target.value)}
        className="w-20 px-2 py-1 rounded-lg bg-black/50 border border-white/15 text-amber-300 text-xs font-mono font-bold text-center focus:outline-none focus:border-amber-400"
      />
      <button
        type="button"
        onClick={() => onSave(parseInt(val, 10) || 0)}
        className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-black text-[11px] uppercase"
      >
        Kaydet
      </button>
    </div>
  );
}

export function AdminPanel({
  adminUid,
  currentServerUrl,
  onServerUrlSaved,
  onClose,
  notify,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('players');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [broadcastInput, setBroadcastInput] = useState('');
  const [serverInput, setServerInput] = useState(currentServerUrl);
  const [banTarget, setBanTarget] = useState<PlayerProfile | null>(null);
  const [banReason, setBanReason] = useState('');
  const [banDays, setBanDays] = useState('7');

  const [data, setData] = useState<{
    users: PlayerProfile[];
    bans: BanRecord[];
    reports: PlayerReport[];
    bugs: BugReport[];
    broadcasts: BroadcastMessage[];
    totalUsers: number;
    totalMatches: number;
  }>({
    users: [],
    bans: [],
    reports: [],
    bugs: [],
    broadcasts: [],
    totalUsers: 0,
    totalMatches: 0,
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await adminFetchDashboard();
      setData(res);
    } catch (err) {
      notify((err as Error)?.message || 'Admin panel verisi yüklenemedi.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredUsers = data.users.filter((u) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return u.username.toLowerCase().includes(q) || u.ownerId.toLowerCase().includes(q);
  });

  const handleSaveElo = async (uid: string, elo: number) => {
    try {
      await adminUpdatePlayerElo(uid, elo);
      notify('ELO güncellendi!', 'success');
      await loadData();
    } catch (err) {
      notify((err as Error)?.message || 'ELO güncellenemedi.', 'error');
    }
  };

  const handleConfirmBan = async () => {
    if (!banTarget) return;
    try {
      const days = parseInt(banDays, 10);
      await adminBanPlayer(
        adminUid,
        banTarget.ownerId,
        banReason || 'Rule violation',
        Number.isFinite(days) && days > 0 ? days : undefined
      );
      notify(`${banTarget.username} yasaklandı.`, 'warning');
      setBanTarget(null);
      setBanReason('');
      await loadData();
    } catch (err) {
      notify((err as Error)?.message || 'Yasaklama başarısız.', 'error');
    }
  };

  const handleUnban = async (uid: string) => {
    try {
      await adminUnbanPlayer(uid);
      notify('Yasak kaldırıldı.', 'success');
      await loadData();
    } catch (err) {
      notify((err as Error)?.message || 'Yasak kaldırılamadı.', 'error');
    }
  };

  const handleSendBroadcast = async () => {
    if (!broadcastInput.trim()) return;
    try {
      await adminSendBroadcast(adminUid, broadcastInput);
      setBroadcastInput('');
      notify('Duyuru tüm oyunculara gönderildi!', 'success');
      await loadData();
    } catch (err) {
      notify((err as Error)?.message || 'Duyuru gönderilemedi.', 'error');
    }
  };

  const handleSaveServer = async () => {
    try {
      const saved = await adminSaveServerUrl(adminUid, serverInput);
      onServerUrlSaved(saved);
      notify(saved ? 'Render sunucu adresi kaydedildi!' : 'Sunucu adresi temizlendi.', 'success');
    } catch (err) {
      notify((err as Error)?.message || 'Sunucu adresi kaydedilemedi.', 'error');
    }
  };

  const tabs: { id: TabKey; label: string; icon: typeof Users }[] = [
    { id: 'players', label: 'Oyuncular', icon: Users },
    { id: 'bans', label: 'Banlar', icon: Ban },
    { id: 'reports', label: 'Raporlar', icon: Flag },
    { id: 'bugs', label: 'Hatalar', icon: Bug },
    { id: 'broadcast', label: 'Duyuru', icon: Megaphone },
    { id: 'server', label: 'Render URL', icon: Server },
  ];

  return (
    <div className="fixed inset-0 z-[9000] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-[#0d1f19] border border-emerald-400/25 rounded-3xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-black/40 border-b border-white/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-600/30 border border-purple-400/40 flex items-center justify-center text-purple-300">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-white font-black text-lg tracking-wider">ADMIN PANEL</h2>
              <p className="text-white/50 text-xs">
                Toplam Oyuncu: <strong className="text-amber-300">{data.totalUsers}</strong> ·
                Toplam Maç: <strong className="text-emerald-300">{data.totalMatches}</strong>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
              title="Yenile"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-red-500/20 hover:bg-red-500/40 text-red-200 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-4 py-2.5 bg-black/25 border-b border-white/10 flex gap-2 overflow-x-auto hide-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shrink-0 transition ${
                  active
                    ? 'bg-amber-400 text-black'
                    : 'bg-white/5 text-white/70 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {activeTab === 'players' && (
            <>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Oyuncu adı veya UID ara..."
                className="w-full px-4 py-2.5 rounded-xl bg-black/40 border border-white/15 text-white text-sm placeholder-white/40 focus:outline-none focus:border-amber-400"
              />
              <div className="space-y-2.5">
                {filteredUsers.map((u) => (
                  <div
                    key={u.ownerId}
                    className="p-3.5 rounded-2xl bg-black/35 border border-white/10 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-emerald-700/60 border border-white/20 flex items-center justify-center font-black text-white overflow-hidden shrink-0">
                        {u.photoUrl ? (
                          <img src={u.photoUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          u.username.slice(0, 1).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-white font-bold text-sm truncate">
                            {u.username}
                          </span>
                          <LevelBadge level={u.level} />
                          {u.banned && (
                            <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-black">
                              BANLI
                            </span>
                          )}
                        </div>
                        <p className="text-white/40 text-[11px] font-mono truncate">
                          {u.ownerId} · {u.wins}W / {u.losses}L
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <EloEditor
                        initialElo={u.elo}
                        onSave={(newElo) => handleSaveElo(u.ownerId, newElo)}
                      />
                      {u.banned ? (
                        <button
                          type="button"
                          onClick={() => handleUnban(u.ownerId)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs"
                        >
                          Banı Kaldır
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setBanTarget(u)}
                          className="px-3 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-500 text-white font-black text-xs"
                        >
                          Banla
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeTab === 'bans' && (
            <div className="space-y-2.5">
              {data.bans.length === 0 ? (
                <p className="text-white/50 text-sm text-center py-8">Aktif yasak yok.</p>
              ) : (
                data.bans.map((b) => (
                  <div
                    key={b.id}
                    className="p-4 rounded-2xl bg-red-950/35 border border-red-500/30 flex items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-white font-mono text-xs">{b.targetId}</p>
                      <p className="text-red-200 text-sm font-bold mt-0.5">{b.reason}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUnban(b.targetId)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs"
                    >
                      Banı Kaldır
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="space-y-2.5">
              {data.reports.length === 0 ? (
                <p className="text-white/50 text-sm text-center py-8">Şikayet kaydı yok.</p>
              ) : (
                data.reports.map((r) => (
                  <div
                    key={r.id}
                    className="p-4 rounded-2xl bg-black/35 border border-white/10 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-white font-black text-sm">{r.reportedName}</span>
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded ${
                            r.status === 'resolved'
                              ? 'bg-emerald-600/40 text-emerald-200'
                              : 'bg-amber-500/40 text-amber-200'
                          }`}
                        >
                          {r.status.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-white/80 text-sm mt-1">{r.reason}</p>
                      <p className="text-white/40 text-[11px] font-mono mt-1">
                        Raporlayan: {r.reporterId} · Hedef: {r.reportedId}
                      </p>
                    </div>
                    {r.status === 'open' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminResolveReport(r.id);
                          notify('Rapor çözüldü olarak işaretlendi.', 'success');
                          loadData();
                        }}
                        className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Çözüldü
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'bugs' && (
            <div className="space-y-2.5">
              {data.bugs.length === 0 ? (
                <p className="text-white/50 text-sm text-center py-8">Hata bildirimi yok.</p>
              ) : (
                data.bugs.map((bug) => (
                  <div
                    key={bug.id}
                    className="p-4 rounded-2xl bg-black/35 border border-white/10 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-white font-bold text-sm">{bug.username}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/10 text-white/70 uppercase">
                          {bug.language}
                        </span>
                      </div>
                      <p className="text-white/85 text-sm mt-1">{bug.message}</p>
                    </div>
                    {bug.status === 'open' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminResolveBug(bug.id);
                          notify('Hata çözüldü olarak işaretlendi.', 'success');
                          loadData();
                        }}
                        className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Kapat
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'broadcast' && (
            <div className="space-y-4">
              <div className="bg-black/35 border border-white/10 rounded-2xl p-4 space-y-3">
                <textarea
                  value={broadcastInput}
                  onChange={(e) => setBroadcastInput(e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="Tüm oyunculara gönderilecek duyuru mesajı..."
                  className="w-full px-4 py-3 rounded-xl bg-black/40 border border-white/15 text-white text-sm placeholder-white/40 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={handleSendBroadcast}
                  className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-xs uppercase tracking-wider"
                >
                  Duyuru Gönder
                </button>
              </div>
              <div className="space-y-2">
                {data.broadcasts.map((bc) => (
                  <div
                    key={bc.id}
                    className="p-4 rounded-2xl bg-black/30 border border-white/10 flex items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-white text-sm">{bc.message}</p>
                      <p className="text-white/45 text-xs mt-1">
                        Görüntülenme: <strong className="text-amber-300">{bc.viewCount}</strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminDeleteBroadcast(bc.id);
                        notify('Duyuru silindi.', 'info');
                        loadData();
                      }}
                      className="p-2 rounded-xl bg-red-500/20 hover:bg-red-500/40 text-red-200"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'server' && (
            <div className="bg-black/35 border border-white/10 rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="text-white font-black text-base mb-1">
                  Render WebSocket Sunucu Linki
                </h3>
                <p className="text-white/60 text-xs leading-relaxed">
                  Yeni Render sunucunuzu deploy ettikten sonra URL adresini buraya yapıştırın (örnek:
                  <code className="text-amber-300 ml-1">https://domino-server.onrender.com</code>
                  ). Kaydedildiği anda tüm oyuncular bu sunucuya bağlanır.
                </p>
              </div>
              <input
                type="url"
                value={serverInput}
                onChange={(e) => setServerInput(e.target.value)}
                placeholder="https://your-domino-server.onrender.com"
                className="w-full px-4 py-3 rounded-xl bg-black/50 border border-white/15 text-white text-sm font-mono placeholder-white/35 focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={handleSaveServer}
                className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs uppercase tracking-wider"
              >
                Sunucu Adresini Kaydet
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Inline Ban Modal (no window.prompt) */}
      {banTarget && (
        <div className="fixed inset-0 z-[9100] bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#122720] border border-red-400/40 rounded-3xl p-6 space-y-4">
            <h3 className="text-white font-black text-lg">
              {banTarget.username} yasaklansın mı?
            </h3>
            <input
              type="text"
              value={banReason}
              onChange={(e) => setBanReason(e.target.value)}
              placeholder="Yasaklama sebebi..."
              className="w-full px-4 py-2.5 rounded-xl bg-black/40 border border-white/15 text-white text-sm"
            />
            <input
              type="number"
              min={0}
              value={banDays}
              onChange={(e) => setBanDays(e.target.value)}
              placeholder="Gün sayısı (0 = süresiz)"
              className="w-full px-4 py-2.5 rounded-xl bg-black/40 border border-white/15 text-white text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                className="flex-1 py-2.5 rounded-xl bg-white/10 text-white font-bold text-xs"
              >
                İptal
              </button>
              <button
                type="button"
                onClick={handleConfirmBan}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs"
              >
                Yasakla
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
