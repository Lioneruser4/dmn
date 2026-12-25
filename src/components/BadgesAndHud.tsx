import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCircle2, AlertTriangle, Info, XCircle } from 'lucide-react';
import type { BroadcastMessage, NotificationState } from '../types/game';

export function Toast({ message, type }: NotificationState) {
  const styles = {
    success: 'bg-emerald-600/95 border-emerald-300/40',
    error: 'bg-red-600/95 border-red-300/40',
    info: 'bg-sky-600/95 border-sky-300/40',
    warning: 'bg-amber-600/95 border-amber-300/40',
  };
  const Icon =
    type === 'success'
      ? CheckCircle2
      : type === 'error'
        ? XCircle
        : type === 'warning'
          ? AlertTriangle
          : Info;

  return (
    <div className="fixed top-20 left-0 right-0 flex justify-center z-[9999] pointer-events-none px-4">
      <div
        className={`px-5 py-3 rounded-2xl shadow-2xl text-white font-bold text-sm flex items-center gap-2.5 border backdrop-blur-md pointer-events-auto max-w-md animate-slide-down ${styles[type]}`}
      >
        <Icon className="w-5 h-5 shrink-0" />
        <span className="leading-snug">{message}</span>
      </div>
    </div>
  );
}

export function LevelBadge({ level }: { level: string }) {
  if (level === 'PRO') {
    return (
      <span className="neon-pro text-white border-amber-400 px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wider shadow-sm inline-flex items-center justify-center min-w-[46px] uppercase">
        PRO
      </span>
    );
  }
  const lvl = parseInt(level, 10) || 1;
  let colors = 'bg-sky-500 text-white';
  if (lvl >= 4 && lvl <= 6) {
    colors = 'bg-yellow-400 text-black';
  } else if (lvl >= 7) {
    colors = 'bg-red-600 text-white';
  }
  return (
    <span
      className={`${colors} px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wider shadow-sm inline-flex items-center justify-center min-w-[46px] uppercase`}
    >
      LV.{lvl}
    </span>
  );
}

export function GameTimer({
  remainingTime,
  duration,
  isMyTurn,
  paused,
}: {
  remainingTime: number;
  duration: number;
  isMyTurn: boolean;
  paused?: boolean;
}) {
  const [timeLeft, setTimeLeft] = useState(Math.floor((remainingTime || 22000) / 1000));
  const endTimeRef = useRef(Date.now() + (remainingTime || 22000));

  useEffect(() => {
    endTimeRef.current = Date.now() + (remainingTime || 0);
  }, [remainingTime]);

  useEffect(() => {
    if (paused) return;
    const interval = setInterval(() => {
      setTimeLeft(Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000)));
    }, 200);
    return () => clearInterval(interval);
  }, [paused, remainingTime]);

  const pct = Math.max(0, Math.min(100, (timeLeft / (duration / 1000 || 22)) * 100));

  return (
    <div className="fixed bottom-0 left-0 right-0 h-2 z-[110] bg-black/35 overflow-hidden">
      <div
        className={`h-full transition-all duration-200 ${
          timeLeft <= 6
            ? 'bg-red-500 animate-pulse'
            : isMyTurn
              ? 'bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.9)]'
              : 'bg-sky-400'
        }`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function AnnouncementPopup({
  broadcast,
  onClose,
}: {
  broadcast: BroadcastMessage;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[9500] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-gradient-to-b from-[#173f33] to-[#0d241d] border border-amber-400/50 rounded-3xl p-6 shadow-2xl animate-slide-in">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-2xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-white font-black text-lg tracking-wide">DUYURU</h3>
            <p className="text-amber-300/80 text-xs font-semibold">DOMINO 101 Admin</p>
          </div>
        </div>
        <p className="text-white/90 text-sm leading-relaxed whitespace-pre-wrap bg-black/25 rounded-2xl p-4 border border-white/10 mb-5">
          {broadcast.message}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-sm tracking-wider uppercase transition"
        >
          OK
        </button>
      </div>
    </div>
  );
}
