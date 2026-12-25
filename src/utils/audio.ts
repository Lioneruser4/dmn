type SoundKey = 'found' | 'start' | 'lose' | 'win' | 'pass' | 'place6' | 'place7' | 'place8' | 'click';

const SOUND_FILES: Record<SoundKey, string> = {
  found: '/sound1found.mp3',
  start: '/sound2oyunbasladi.mp3',
  lose: '/sound3lose.mp3',
  win: '/sound4win.mp3',
  pass: '/sound5bel.mp3',
  place6: '/sound6.mp3',
  place7: '/sound7.mp3',
  place8: '/sound8.mp3',
  click: '/sound1.mp3',
};

class SoundManager {
  private ctx: AudioContext | null = null;
  private buffers: Partial<Record<SoundKey, AudioBuffer>> = {};
  private loading = false;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public async preload(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    const ctx = this.ensureContext();
    if (!ctx) return;
    await Promise.all(
      (Object.entries(SOUND_FILES) as [SoundKey, string][]).map(async ([key, url]) => {
        if (this.buffers[key]) return;
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          this.buffers[key] = await ctx.decodeAudioData(arr);
        } catch {
          // Audio preload failure is non-fatal
        }
      })
    );
  }

  public play(type: SoundKey | 'place', lastIndexRef?: { current: number }): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    let key: SoundKey;
    if (type === 'place') {
      const placeKeys: SoundKey[] = ['place6', 'place7', 'place8'];
      let idx = Math.floor(Math.random() * placeKeys.length);
      if (lastIndexRef && idx === lastIndexRef.current) {
        idx = (idx + 1) % placeKeys.length;
      }
      if (lastIndexRef) lastIndexRef.current = idx;
      key = placeKeys[idx];
    } else {
      key = type;
    }

    const buffer = this.buffers[key];
    if (buffer) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        // Ignore playback errors
      }
      return;
    }

    // Fallback to HTMLAudioElement if buffer isn't decoded yet
    try {
      const audio = new Audio(SOUND_FILES[key]);
      audio.volume = 0.7;
      audio.play().catch(() => {});
    } catch {
      // Ignore autoplay errors
    }
  }
}

export const AudioEngine = new SoundManager();
