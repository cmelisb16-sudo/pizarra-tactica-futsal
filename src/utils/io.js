import { CoordinateSystem } from '../core/coordinateSystem.js';
import { interpolateTokens } from '../core/animator.js';
import { renderCourt } from '../canvas/courtRenderer.js';
import { renderDrawings } from '../canvas/drawingRenderer.js';
import { renderTokens } from '../canvas/tokenRenderer.js';

function slugifyTitle(title, fallback = 'pizarra-futsal') {
  return (
    (title || fallback)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/(^-|-$)/g, '') || fallback
  );
}

/**
 * Selecciona el formato de vídeo más compatible con el navegador y WhatsApp (MP4 > WebM).
 */
export function pickSupportedVideoMime() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

/**
 * Graba la animación completa de la jugada (todas las fases) en vídeo HD (1280×720 o 720×1280)
 * usando Canvas captureStream + MediaRecorder, listo para compartir por WhatsApp o descargar.
 */
export async function recordPlayVideo(store, isVertical = false, { onProgress } = {}) {
  const state = store.state;
  const frames = state.frames;
  if (!frames || frames.length < 2) {
    throw new Error('Añade al menos 2 fases (+ Fase) para grabar un vídeo de la jugada.');
  }
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined') {
    throw new Error('Tu navegador no soporta la grabación de vídeo en Canvas.');
  }

  const offscreen = document.createElement('canvas');
  if (typeof offscreen.captureStream !== 'function') {
    throw new Error('Tu navegador no soporta captura de vídeo desde el lienzo.');
  }

  const width = isVertical ? 720 : 1280;
  const height = isVertical ? 1280 : 720;
  const headerH = 62;
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d');

  const coords = new CoordinateSystem();
  coords.update(width, height - headerH, 1, state.viewMode, isVertical ? 'vertical' : 'horizontal');

  const speed = state.playbackSpeed || 1;
  const introMs = 550;
  const moveMs = 1500 / speed;
  const holdMs = 450 / speed;
  const outroMs = 850;
  const segments = frames.length - 1;
  const totalDurationMs = introMs + segments * (moveMs + holdMs) + outroMs;

  const renderSnapshot = (tokens, drawings, phaseLabel, ratio) => {
    // Cabecera táctica
    ctx.fillStyle = '#0B1324';
    ctx.fillRect(0, 0, width, headerH);

    // Barra de progreso de la jugada en el borde inferior de la cabecera
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, headerH - 3, width, 3);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(0, headerH - 3, Math.max(0, Math.min(1, ratio)) * width, 3);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = `700 ${isVertical ? 19 : 22}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const titleText = state.title || 'Pizarra Táctica Fútbol Sala 40×20m';
    ctx.fillText(titleText, 24, headerH / 2 - 1, width - 210);

    ctx.fillStyle = '#94A3B8';
    ctx.font = `600 ${isVertical ? 14 : 15}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(
      `${phaseLabel}  ·  ${state.viewMode === 'half' ? '20×20m' : '40×20m'}`,
      width - 24,
      headerH / 2 - 1
    );
    ctx.textAlign = 'left';

    ctx.save();
    ctx.translate(0, headerH);
    renderCourt(ctx, coords, { surface: state.surface, showZones: state.showZones });
    renderDrawings(ctx, coords, drawings);
    renderTokens(ctx, coords, tokens, { showLabels: state.showLabels });
    ctx.restore();
  };

  // Pintar el primer fotograma antes de iniciar la captura para evitar fotograma negro
  renderSnapshot(frames[0].tokens, frames[0].drawings, frames[0].name, 0);

  const mimeType = pickSupportedVideoMime();
  const stream = offscreen.captureStream(30);
  const recorderOptions = { videoBitsPerSecond: 3_500_000 };
  if (mimeType) recorderOptions.mimeType = mimeType;

  const recorder = new MediaRecorder(stream, recorderOptions);
  const chunks = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise((resolve, reject) => {
    recorder.onerror = (ev) => reject(ev.error || new Error('Error al grabar el vídeo.'));
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const finalMime = recorder.mimeType || mimeType || 'video/webm';
      const isMp4 = finalMime.includes('mp4');
      const ext = isMp4 ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: finalMime });
      const filename = `${slugifyTitle(state.title, 'jugada-futsal')}.${ext}`;
      const file = typeof File !== 'undefined' ? new File([blob], filename, { type: finalMime }) : null;
      const url = URL.createObjectURL(blob);
      resolve({ blob, url, file, filename, mimeType: finalMime, ext, durationMs: totalDurationMs });
    };
  });

  recorder.start(100);
  const startedAt = performance.now();

  await new Promise((resolveAnim) => {
    const tick = (now) => {
      const elapsed = now - startedAt;
      const ratio = Math.min(1, elapsed / totalDurationMs);
      if (onProgress) onProgress(ratio);

      if (elapsed <= introMs) {
        renderSnapshot(frames[0].tokens, frames[0].drawings, frames[0].name, ratio);
      } else if (elapsed < totalDurationMs - outroMs) {
        const animElapsed = elapsed - introMs;
        const segLen = moveMs + holdMs;
        const segIdx = Math.min(segments - 1, Math.floor(animElapsed / segLen));
        const inSeg = animElapsed - segIdx * segLen;
        const fromFrame = frames[segIdx];
        const toFrame = frames[segIdx + 1];

        if (inSeg < moveMs) {
          const p = inSeg / moveMs;
          const tokens = interpolateTokens(fromFrame.tokens, toFrame.tokens, p);
          renderSnapshot(tokens, fromFrame.drawings, fromFrame.name, ratio);
        } else {
          renderSnapshot(toFrame.tokens, toFrame.drawings, toFrame.name, ratio);
        }
      } else {
        const last = frames[frames.length - 1];
        renderSnapshot(last.tokens, last.drawings, last.name, 1);
      }

      if (elapsed < totalDurationMs) {
        requestAnimationFrame(tick);
      } else {
        resolveAnim();
      }
    };
    requestAnimationFrame(tick);
  });

  if (recorder.state !== 'inactive') {
    recorder.stop();
  }
  return stopPromise;
}

/**
 * Descarga cualquier archivo a partir de su ObjectURL.
 */
export function triggerDownload(url, filename) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
}

/**
 * Exporta la vista actual de la pizarra en PNG de alta resolución (1920×1080 o 1080×1920)
 * incluyendo cabecera táctica con el nombre de la jugada y la fase activa.
 */
export function exportBoardPNG(store, isVertical = false) {
  const state = store.state;
  const frame = store.currentFrame;

  const width = isVertical ? 1080 : 1920;
  const height = isVertical ? 1920 : 1080;
  const headerH = 74;

  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d');

  // Cabecera táctica
  ctx.fillStyle = '#0B1324';
  ctx.fillRect(0, 0, width, headerH);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(0, headerH - 3, width, 3);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = `700 ${isVertical ? 24 : 28}px Inter, system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(state.title || 'Pizarra Táctica Fútbol Sala 40×20m', 32, headerH / 2);

  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 ${isVertical ? 16 : 18}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'right';
  const metaText = `${frame.name}  ·  ${state.viewMode === 'half' ? 'Media Pista 20×20m' : '40×20m'}`;
  ctx.fillText(metaText, width - 32, headerH / 2);
  ctx.textAlign = 'left';

  // Renderizado limpio del tablero debajo de la cabecera
  ctx.save();
  ctx.translate(0, headerH);
  const coords = new CoordinateSystem();
  coords.update(width, height - headerH, 1, state.viewMode, isVertical ? 'vertical' : 'horizontal');

  renderCourt(ctx, coords, { surface: state.surface, showZones: state.showZones });
  renderDrawings(ctx, coords, frame.drawings);
  renderTokens(ctx, coords, frame.tokens, { showLabels: state.showLabels });
  ctx.restore();

  const link = document.createElement('a');
  link.download = `${slugifyTitle(state.title, 'jugada-futsal')}.png`;
  link.href = offscreen.toDataURL('image/png');
  link.click();
}

/**
 * Descarga el playbook completo (todas las fases, dibujos y notas) en formato JSON.
 */
export function downloadPlaybookJSON(store) {
  const json = store.exportPlaybookJSON();
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  triggerDownload(url, `${slugifyTitle(store.state.title, 'playbook-futsal')}.json`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
