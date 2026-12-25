import { useState, type FormEvent } from 'react';
import { Send, User } from 'lucide-react';
import type { Language, TelegramIdentity } from '../types/game';
import { DominoTile } from './DominoTile';

interface AuthScreenProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  onTelegramLogin: (identity: TelegramIdentity) => Promise<void>;
}

const COPY: Record<
  Language,
  {
    subtitle: string;
    notice: string;
    tgIdLabel: string;
    tgIdPlaceholder: string;
    nameLabel: string;
    namePlaceholder: string;
    usernameLabel: string;
    usernamePlaceholder: string;
    submit: string;
    invalidId: string;
  }
> = {
  az: {
    subtitle: '3D Online Dərəcəli Domino · Telegram WebApp',
    notice: 'Telegram içindən açıldıqda avtomatik daxil olur. Brauzerdə sınaq üçün Telegram məlumatlarınızı yazın:',
    tgIdLabel: 'Telegram ID',
    tgIdPlaceholder: 'Məs: 976640409',
    nameLabel: 'Ad',
    namePlaceholder: 'Məs: Əli',
    usernameLabel: 'Username',
    usernamePlaceholder: 'Məs: @ali_domino',
    submit: 'Oyuna Daxil Ol',
    invalidId: 'Zəhmət olmasa etibarlı Telegram ID daxil edin (yalnız rəqəm).',
  },
  en: {
    subtitle: '3D Online Ranked Domino · Telegram WebApp',
    notice: 'Logs in automatically inside Telegram. For browser testing, enter your Telegram details:',
    tgIdLabel: 'Telegram ID',
    tgIdPlaceholder: 'e.g. 976640409',
    nameLabel: 'First Name',
    namePlaceholder: 'e.g. Ali',
    usernameLabel: 'Username',
    usernamePlaceholder: 'e.g. @ali_domino',
    submit: 'Enter Game',
    invalidId: 'Please enter a valid numeric Telegram ID.',
  },
  tr: {
    subtitle: '3D Online Dereceli Domino · Telegram WebApp',
    notice: 'Telegram içinden açıldığında otomatik giriş yapılır. Tarayıcıda denemek için Telegram bilgilerinizi girin:',
    tgIdLabel: 'Telegram ID',
    tgIdPlaceholder: 'Örn: 976640409',
    nameLabel: 'İsim',
    namePlaceholder: 'Örn: Ali',
    usernameLabel: 'Kullanıcı Adı (Username)',
    usernamePlaceholder: 'Örn: @ali_domino',
    submit: 'Oyuna Gir',
    invalidId: 'Lütfen geçerli bir Telegram ID girin (rakam).',
  },
};

export function AuthScreen({ language, onLanguageChange, onTelegramLogin }: AuthScreenProps) {
  const [telegramId, setTelegramId] = useState('');
  const [firstName, setFirstName] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const c = COPY[language];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanId = telegramId.trim().replace(/[^0-9]/g, '');
    if (!cleanId) {
      setError(c.invalidId);
      return;
    }
    const cleanName = firstName.trim() || username.replace(/^@/, '').trim() || `Player_${cleanId.slice(-4)}`;
    const cleanUser = username.replace(/^@/, '').trim() || cleanName;

    setLoading(true);
    try {
      await onTelegramLogin({
        telegramId: cleanId,
        firstName: cleanName,
        username: cleanUser,
      });
    } catch (err) {
      setError((err as Error)?.message || 'Giriş zamanı xəta baş verdi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-5 relative">
      {/* Language Toggle */}
      <div className="absolute top-5 right-5 flex bg-black/35 border border-white/15 rounded-xl p-1 backdrop-blur-md">
        {(['az', 'tr', 'en'] as Language[]).map((lang) => (
          <button
            key={lang}
            type="button"
            onClick={() => onLanguageChange(lang)}
            className={`px-3 py-1 rounded-lg text-xs font-black uppercase transition ${
              language === lang
                ? 'bg-amber-400 text-black shadow'
                : 'text-white/70 hover:text-white'
            }`}
          >
            {lang}
          </button>
        ))}
      </div>

      {/* Hero Title */}
      <div className="text-center mb-8 animate-float">
        <div className="flex items-center justify-center gap-3 mb-4">
          <div className="-rotate-12">
            <DominoTile values={[6, 6]} vertical scale={0.85} />
          </div>
          <div className="rotate-6 -mt-2">
            <DominoTile values={[1, 0]} vertical scale={0.95} />
          </div>
          <div className="rotate-12">
            <DominoTile values={[5, 4]} vertical scale={0.85} />
          </div>
        </div>
        <h1
          className="text-6xl font-black text-white drop-shadow-2xl tracking-tight"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          DOMINO <span className="text-amber-400">101</span>
        </h1>
        <p className="text-emerald-100/75 tracking-wider uppercase text-xs font-bold mt-2">
          {c.subtitle}
        </p>
      </div>

      {/* Pure Telegram Entry Card (No Google, No Email/Password) */}
      <div className="w-full max-w-md bg-black/45 backdrop-blur-xl rounded-3xl p-7 border border-white/15 shadow-2xl">
        <div className="flex items-center gap-3 mb-5 p-3.5 rounded-2xl bg-sky-500/15 border border-sky-400/30">
          <div className="w-10 h-10 rounded-xl bg-sky-500 flex items-center justify-center text-white shrink-0">
            <Send className="w-5 h-5" />
          </div>
          <p className="text-sky-100 text-xs leading-relaxed font-medium">{c.notice}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-white/70 mb-1.5">
              {c.tgIdLabel}
            </label>
            <input
              type="text"
              inputMode="numeric"
              required
              value={telegramId}
              onChange={(e) => setTelegramId(e.target.value)}
              placeholder={c.tgIdPlaceholder}
              className="w-full px-4 py-3 rounded-xl bg-black/35 border border-white/15 text-white placeholder-white/35 text-sm font-mono focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-white/70 mb-1.5">
              {c.nameLabel}
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                maxLength={32}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder={c.namePlaceholder}
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-black/35 border border-white/15 text-white placeholder-white/35 text-sm focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-white/70 mb-1.5">
              {c.usernameLabel}
            </label>
            <input
              type="text"
              required
              maxLength={32}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={c.usernamePlaceholder}
              className="w-full px-4 py-3 rounded-xl bg-black/35 border border-white/15 text-white placeholder-white/35 text-sm focus:outline-none focus:border-amber-400"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/20 border border-red-400/40 text-red-100 text-xs">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-black font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            <span>{c.submit}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
