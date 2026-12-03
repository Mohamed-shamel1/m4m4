let lastChimeTimestamp = 0;

/**
 * Plays a gentle two-tone Web Audio API chime for 5-minute PS warnings without network/asset dependencies.
 */
export function playWarningChime(): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  // Throttle to avoid overlapping chimes
  if (now - lastChimeTimestamp < 30_000) return;
  lastChimeTimestamp = now;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
      gain.gain.exponentialRampToValueAtTime(
        0.12,
        ctx.currentTime + startOffset + 0.02,
      );
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + startOffset + duration,
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + duration);
    };

    playTone(880, 0, 0.18);
    playTone(1174.66, 0.16, 0.24);
  } catch {
    // Ignore autoplay blocks gracefully
  }
}
