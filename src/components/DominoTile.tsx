import type { TileValues } from '../types/game';

interface RenderPipsProps {
  number: number;
}

const PIP_LAYOUTS: Record<number, number[]> = {
  0: [],
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function RenderPips({ number }: RenderPipsProps) {
  const activePips = PIP_LAYOUTS[number] || [];
  return (
    <div className="pip-grid">
      {Array.from({ length: 9 }).map((_, i) => (
        <div
          key={i}
          className="pip"
          style={{ opacity: activePips.includes(i) ? 1 : 0 }}
        />
      ))}
    </div>
  );
}

interface DominoTileProps {
  values: TileValues;
  onClick?: () => void;
  disabled?: boolean;
  isSelected?: boolean;
  isPlayable?: boolean;
  vertical?: boolean;
  scale?: number;
  isGhost?: boolean;
  animateIn?: boolean;
  isOpponent?: boolean;
}

export function DominoTile({
  values,
  onClick,
  disabled = false,
  isSelected = false,
  isPlayable = false,
  vertical = true,
  scale = 1,
  isGhost = false,
  animateIn = false,
  isOpponent = false,
}: DominoTileProps) {
  const sizeClass = isOpponent
    ? 'w-[30px] h-[54px] bg-gradient-to-br from-slate-800 to-slate-950 border-slate-600/80'
    : vertical
      ? 'flex-col w-[42px] h-[84px] bg-bone-face border-gray-300'
      : 'flex-row w-[80px] h-[40px] bg-bone-face border-gray-300';

  return (
    <div
      onClick={!disabled && onClick ? onClick : undefined}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick && !disabled ? 0 : undefined}
      onKeyDown={
        onClick && !disabled
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={[
        'relative flex overflow-hidden border rounded-md transition-all duration-200 select-none shrink-0',
        sizeClass,
        isGhost ? 'opacity-0 pointer-events-none' : 'shadow-3d',
        isSelected ? '-translate-y-4 ring-2 ring-yellow-400 z-20 animate-celebrate' : '',
        isPlayable && !isSelected ? 'ring-2 ring-amber-400/70 shadow-glow hover:-translate-y-2' : '',
        animateIn ? 'animate-slide-in' : '',
        !disabled && !isGhost && !isOpponent && onClick ? 'cursor-pointer active:translate-y-0.5 hover:brightness-105' : '',
        disabled && !isOpponent ? 'opacity-65 cursor-default' : '',
      ].join(' ')}
      style={{
        transform: isSelected
          ? `translateY(-14px) scale(${scale * 1.08})`
          : `scale(${scale})`,
      }}
    >
      {!isOpponent ? (
        <>
          <div
            className={`flex-1 flex items-center justify-center ${
              vertical ? 'border-b' : 'border-r'
            } border-gray-200/90`}
          >
            <RenderPips number={values[0]} />
          </div>
          <div className="flex-1 flex items-center justify-center">
            <RenderPips number={values[1]} />
          </div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-amber-600/40 border border-amber-700/40 shadow-inner z-10" />
        </>
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          <div className="w-4 h-4 rounded-full bg-gradient-to-br from-slate-700 to-black border border-slate-600" />
        </div>
      )}
    </div>
  );
}
