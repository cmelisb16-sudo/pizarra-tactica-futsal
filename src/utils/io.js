import { CoordinateSystem } from '../core/coordinateSystem.js';
import { interpolateTokens } from '../core/animator.js';
import { renderCourt, ensureClubCrestLoaded, getClubCrestImage } from '../canvas/courtRenderer.js';
import { renderDrawings } from '../canvas/drawingRenderer.js';
import { renderTokens } from '../canvas/tokenRenderer.js';

export function slugifyTitle(title, fallback = 'pizarra-futsal') {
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
 * Graba la animación completa de la jugada (todas las ramas con >=2 fases o la rama activa)
 * en vídeo HD (1280×720 o 720×1280) usando Canvas captureStream + MediaRecorder.
 */
export async function recordPlayVideo(store, isVertical = false, { onProgress, allBranches = true } = {}) {
  const state = store.state;
  const activeBranch = store.currentBranch || { name: 'Variante 1', frames: state.frames || [] };
  const allAnimBranches = Array.isArray(state.branches)
    ? state.branches.filter((b) => Array.isArray(b.frames) && b.frames.length >= 2)
    : [];
  const sourceBranches =
    allBranches && Array.isArray(state.branches) && state.branches.length > 1
      ? allAnimBranches.length > 0
        ? allAnimBranches
        : [activeBranch]
      : [activeBranch];

  if (!sourceBranches.some((b) => Array.isArray(b.frames) && b.frames.length >= 2)) {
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
  const multiBranch = sourceBranches.length > 1;
  const cardMs = multiBranch ? 900 : 0;
  const introMs = 500;
  const moveMs = 1500 / speed;
  const holdMs = 450 / speed;
  const outroMs = 750;
  const viewLabel = state.viewMode === 'half' ? '20×20m' : '40×20m';

  // Construir línea temporal secuencial por ramas con cortes limpios
  let cursorMs = 0;
  const timeline = sourceBranches.map((branch) => {
    const segments = Math.max(1, branch.frames.length - 1);
    const branchDur = cardMs + introMs + segments * (moveMs + holdMs) + outroMs;
    const item = { branch, startMs: cursorMs, endMs: cursorMs + branchDur, segments };
    cursorMs += branchDur;
    return item;
  });
  const totalDurationMs = cursorMs;

  const drawBranchTitleCard = (branchName) => {
    ctx.save();
    ctx.fillStyle = 'rgba(9, 16, 29, 0.72)';
    ctx.fillRect(0, headerH, width, height - headerH);

    const cardW = Math.min(width - 80, isVertical ? 520 : 620);
    const cardH = 128;
    const cardX = (width - cardW) / 2;
    const cardY = headerH + (height - headerH - cardH) / 2;

    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#38BDF8';
    ctx.font = `700 ${isVertical ? 14 : 15}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((state.title || 'PIZARRA FUTSAL 40×20M').toUpperCase(), width / 2, cardY + 38, cardW - 48);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = `800 ${isVertical ? 28 : 32}px Inter, system-ui, sans-serif`;
    ctx.fillText(branchName, width / 2, cardY + 84, cardW - 48);
    ctx.restore();
  };

  const renderSnapshot = (tokens, drawings, rightMeta, ratio, overlayBranchName = null) => {
    const titleText = state.title || 'Pizarra Táctica Fútbol Sala 40×20m';
    _drawExportHeader(ctx, {
      width,
      headerH,
      title: titleText,
      rightMeta,
      titleFontSize: isVertical ? 19 : 22,
      metaFontSize: isVertical ? 14 : 15,
      crestH: isVertical ? 34 : 38,
      padX: 20,
      metaReserve: 230,
      progressRatio: ratio,
    });

    ctx.save();
    ctx.translate(0, headerH);
    renderCourt(ctx, coords, { surface: state.surface, showZones: state.showZones });
    renderDrawings(ctx, coords, drawings);
    renderTokens(ctx, coords, tokens, { showLabels: state.showLabels });
    ctx.restore();

    if (overlayBranchName) {
      drawBranchTitleCard(overlayBranchName);
    }
  };

  // Asegurar que el escudo esté cargado antes de pintar el primer fotograma
  await ensureClubCrestLoaded();

  const renderAtTime = (elapsed, ratio) => {
    const entry = timeline.find((item) => elapsed < item.endMs) || timeline[timeline.length - 1];
    const { branch, segments } = entry;
    const frames = branch.frames;
    const localElapsed = Math.max(0, elapsed - entry.startMs);
    const metaLabel = (phaseName) => (multiBranch ? `${branch.name} · ${phaseName}` : `${phaseName}  ·  ${viewLabel}`);

    if (cardMs > 0 && localElapsed < cardMs) {
      renderSnapshot(frames[0].tokens, [], metaLabel(frames[0].name), ratio, branch.name);
      return;
    }

    const postCard = localElapsed - cardMs;
    const bodyDuration = segments * (moveMs + holdMs);

    if (postCard <= introMs) {
      renderSnapshot(frames[0].tokens, frames[0].drawings, metaLabel(frames[0].name), ratio);
    } else if (postCard < introMs + bodyDuration) {
      const animElapsed = postCard - introMs;
      const segLen = moveMs + holdMs;
      const segIdx = Math.min(segments - 1, Math.floor(animElapsed / segLen));
      const inSeg = animElapsed - segIdx * segLen;
      const fromFrame = frames[segIdx];
      const toFrame = frames[segIdx + 1];

      if (inSeg < moveMs) {
        const p = inSeg / moveMs;
        const tokens = interpolateTokens(fromFrame.tokens, toFrame.tokens, p);
        renderSnapshot(tokens, fromFrame.drawings, metaLabel(fromFrame.name), ratio);
      } else {
        renderSnapshot(toFrame.tokens, toFrame.drawings, metaLabel(toFrame.name), ratio);
      }
    } else {
      const last = frames[frames.length - 1];
      renderSnapshot(last.tokens, last.drawings, metaLabel(last.name), ratio);
    }
  };

  // Pintar el primer fotograma antes de iniciar la captura para evitar fotograma negro
  renderAtTime(0, 0);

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
      resolve({
        blob,
        url,
        file,
        filename,
        mimeType: finalMime,
        ext,
        durationMs: totalDurationMs,
        branchCount: sourceBranches.length,
      });
    };
  });

  recorder.start(100);
  const startedAt = performance.now();

  await new Promise((resolveAnim) => {
    const tick = (now) => {
      const elapsed = now - startedAt;
      const ratio = Math.min(1, elapsed / totalDurationMs);
      if (onProgress) onProgress(ratio);

      renderAtTime(elapsed, ratio);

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

  // Cabecera táctica con escudo del club
  const metaText = `${frame.name}  ·  ${state.viewMode === 'half' ? 'Media Pista 20×20m' : '40×20m'}`;
  _drawExportHeader(ctx, {
    width,
    headerH,
    title: state.title || 'Pizarra Táctica Fútbol Sala 40×20m',
    rightMeta: metaText,
    titleFontSize: isVertical ? 24 : 28,
    metaFontSize: isVertical ? 16 : 18,
    crestH: isVertical ? 42 : 48,
    padX: 28,
    metaReserve: 290,
  });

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

/**
 * Dibuja la cabecera táctica compartida de exportaciones PNG y vídeo,
 * integrando el escudo del club a la izquierda cuando está disponible.
 */
function _drawExportHeader(
  ctx,
  { width, headerH, title, rightMeta, titleFontSize, metaFontSize, crestH, padX, metaReserve, progressRatio = null }
) {
  ctx.save();
  ctx.fillStyle = '#0B1324';
  ctx.fillRect(0, 0, width, headerH);

  if (progressRatio === null) {
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(0, headerH - 3, width, 3);
  } else {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, headerH - 3, width, 3);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(0, headerH - 3, Math.max(0, Math.min(1, progressRatio)) * width, 3);
  }

  let titleX = padX;
  const crest = getClubCrestImage();
  if (crest) {
    const aspect = crest.naturalWidth / crest.naturalHeight || 1;
    const crestW = crestH * aspect;
    const crestY = Math.round((headerH - 3 - crestH) / 2);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(crest, padX, crestY, crestW, crestH);
    titleX = Math.round(padX + crestW + 14);
  }

  const centerY = Math.round((headerH - 3) / 2);
  const titleMaxW = Math.max(120, width - titleX - padX - metaReserve);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `700 ${titleFontSize}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, titleX, centerY, titleMaxW);

  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 ${metaFontSize}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText(rightMeta, width - padX, centerY, metaReserve - 10);
  ctx.restore();
}
