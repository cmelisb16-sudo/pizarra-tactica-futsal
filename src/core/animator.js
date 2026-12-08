/**
 * Motor de interpolación fluida a 60fps entre fases de una jugada táctica.
 * Interpola las coordenadas de cada jugador y del balón usando easing cúbico.
 */

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * t;
}

export function interpolateTokens(fromTokens, toTokens, progress) {
  const eased = easeInOutCubic(Math.max(0, Math.min(1, progress)));
  const targetMap = new Map(toTokens.map((t) => [t.id, t]));

  return fromTokens.map((token) => {
    const dest = targetMap.get(token.id);
    if (!dest) return token;
    const defaultAngle = token.team === 'away' ? Math.PI : 0;
    const a0 = typeof token.facing === 'number' ? token.facing : defaultAngle;
    const a1 = typeof dest.facing === 'number' ? dest.facing : defaultAngle;
    return {
      ...token,
      x: token.x + (dest.x - token.x) * eased,
      y: token.y + (dest.y - token.y) * eased,
      facing: typeof token.facing === 'number' || typeof dest.facing === 'number' ? lerpAngle(a0, a1, eased) : undefined,
      isGK: eased > 0.5 ? dest.isGK : token.isGK,
      isFlyingGK: eased > 0.5 ? dest.isFlyingGK : token.isFlyingGK,
      role: eased > 0.5 ? dest.role : token.role,
    };
  });
}

export class PlayAnimator {
  constructor(store, onTick) {
    this.store = store;
    this.onTick = onTick;
    this.rafId = null;
    this.segmentIndex = 0;
    this.segmentStart = 0;
    this.baseDurationMs = 1500;
    this.pauseBetweenMs = 450;
  }

  get isPlaying() {
    return this.rafId !== null;
  }

  start() {
    const { frames } = this.store.state;
    if (frames.length < 2) return false;

    this.stop(false);
    this.segmentIndex = 0;
    this.segmentStart = performance.now();
    this.store.setFrameIndex(0);
    this.store.setPlaying(true);

    const loop = (now) => {
      const state = this.store.state;
      const totalSegments = state.frames.length - 1;
      if (totalSegments < 1) {
        this.stop();
        return;
      }

      const speed = state.playbackSpeed || 1;
      const moveDuration = this.baseDurationMs / speed;
      const holdDuration = this.pauseBetweenMs / speed;
      const elapsed = now - this.segmentStart;

      if (elapsed < moveDuration) {
        const progress = elapsed / moveDuration;
        const fromFrame = state.frames[this.segmentIndex];
        const toFrame = state.frames[this.segmentIndex + 1];
        const tokens = interpolateTokens(fromFrame.tokens, toFrame.tokens, progress);
        this.onTick({
          tokens,
          drawings: fromFrame.drawings,
          frameIndex: this.segmentIndex,
          progress,
        });
      } else if (elapsed < moveDuration + holdDuration) {
        const toFrame = state.frames[this.segmentIndex + 1];
        this.onTick({
          tokens: toFrame.tokens,
          drawings: toFrame.drawings,
          frameIndex: this.segmentIndex + 1,
          progress: 1,
        });
      } else {
        this.segmentIndex += 1;
        if (this.segmentIndex >= totalSegments) {
          this.store.setFrameIndex(totalSegments);
          this.stop();
          return;
        }
        this.store.setFrameIndex(this.segmentIndex);
        this.segmentStart = now;
      }

      this.rafId = requestAnimationFrame(loop);
    };

    this.rafId = requestAnimationFrame(loop);
    return true;
  }

  stop(notify = true) {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (notify) {
      this.store.setPlaying(false);
      this.onTick(null);
    }
  }

  toggle() {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    return this.start();
  }
}
