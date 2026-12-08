import { COURT_SPEC, COURT_SURFACES, TACTICAL_ZONES } from '../config/courtSpec.js';

const CLUB_CREST_SRC = './icons/club-crest.png';
const CREST_WATERMARK_ALPHA = Object.freeze({
  blue: 0.26,
  green: 0.25,
  parquet: 0.22,
});

let crestImage = null;
let crestLoadPromise = null;
const crestLoadListeners = new Set();

/**
 * Precarga el escudo del club de forma segura (no-op en Node.js sin DOM).
 * Notifica a los suscriptores cuando la imagen termina de cargar.
 */
export function ensureClubCrestLoaded(onLoad) {
  if (typeof onLoad === 'function') {
    if (crestImage && crestImage.complete && crestImage.naturalWidth > 0) {
      onLoad(crestImage);
    } else {
      crestLoadListeners.add(onLoad);
    }
  }

  if (typeof Image === 'undefined') {
    return Promise.resolve(null);
  }
  if (crestImage && crestImage.complete && crestImage.naturalWidth > 0) {
    return Promise.resolve(crestImage);
  }
  if (crestLoadPromise) {
    return crestLoadPromise;
  }

  crestLoadPromise = new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      crestImage = img;
      for (const listener of crestLoadListeners) {
        try {
          listener(img);
        } catch {
          // Ignorar errores de suscriptores tras carga del escudo
        }
      }
      crestLoadListeners.clear();
      resolve(img);
    };
    img.onerror = () => {
      crestLoadPromise = null;
      crestLoadListeners.clear();
      resolve(null);
    };
    img.src = CLUB_CREST_SRC;
  });

  return crestLoadPromise;
}

/**
 * Devuelve la instancia cargada del escudo del club si está lista para dibujar en Canvas.
 */
export function getClubCrestImage() {
  if (crestImage && crestImage.complete && crestImage.naturalWidth > 0) {
    return crestImage;
  }
  return null;
}

/**
 * Renderizador de pista reglamentaria de Fútbol Sala 40m × 20m (normativa FIFA / RFEF).
 * Soporta orientación horizontal (40x20) y vertical (20x40 atacando hacia arriba)
 * aplicando una rotación rígida exacta de -90° alineada al subpíxel con CoordinateSystem.
 */
export function renderCourt(ctx, coords, { surface = 'blue', showZones = false, showCrest = true } = {}) {
  if (showCrest) {
    ensureClubCrestLoaded();
  }
  const palette = COURT_SURFACES[surface] || COURT_SURFACES.blue;
  const S = COURT_SPEC;
  const scale = coords.scale;
  const m = (meters) => meters * scale;

  ctx.save();

  // 1. Fondo general de pabellón (siempre en coordenadas de pantalla)
  ctx.fillStyle = palette.surround;
  ctx.fillRect(0, 0, coords.cssWidth, coords.cssHeight);

  // Transformación rígida de la geometría de pista:
  // En vertical, (wx * scale, wy * scale) -> (offsetX + wy * scale, offsetY + (L - wx) * scale)
  ctx.save();
  if (coords.isVertical) {
    ctx.translate(coords.offsetX, coords.offsetY + S.length * scale);
    ctx.rotate(-Math.PI / 2);
  } else {
    ctx.translate(coords.offsetX, coords.offsetY);
  }

  const p = (wx, wy) => ({ x: wx * scale, y: wy * scale });
  const localCoords = {
    worldToScreen: p,
    metersToPx: m,
    viewMode: coords.viewMode,
    isVertical: coords.isVertical,
  };

  // Marco exterior del pabellón (zona de seguridad)
  const surTL = p(-S.marginX, -S.marginY);
  const surW = m(S.length + S.marginX * 2);
  const surH = m(S.width + S.marginY * 2);

  ctx.fillStyle = palette.surroundAccent;
  ctx.beginPath();
  ctx.roundRect(surTL.x, surTL.y, surW, surH, Math.max(6, m(0.45)));
  ctx.fill();

  // 2. Superficie de juego (40m x 20m)
  const pitchTL = p(0, 0);
  const pitchW = m(S.length);
  const pitchH = m(S.width);

  ctx.save();
  ctx.beginPath();
  ctx.rect(pitchTL.x, pitchTL.y, pitchW, pitchH);
  ctx.clip();

  if (surface === 'parquet') {
    _drawParquetSurface(ctx, pitchTL.x, pitchTL.y, pitchW, pitchH, palette, m);
  } else {
    const stripCount = 10;
    const stripW = pitchW / stripCount;
    for (let i = 0; i < stripCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? palette.pitchA : palette.pitchB;
      ctx.fillRect(pitchTL.x + i * stripW, pitchTL.y, stripW + 0.5, pitchH);
    }
  }

  // Relleno sutil en ambas áreas de penalti (6m)
  ctx.fillStyle = palette.areaFill;
  _tracePenaltyArea(ctx, localCoords, 'left');
  ctx.fill();
  _tracePenaltyArea(ctx, localCoords, 'right');
  ctx.fill();

  // Brillo sutil de iluminación de pabellón
  const center = p(S.length / 2, S.width / 2);
  const sheen = ctx.createRadialGradient(center.x, center.y, m(2), center.x, center.y, m(22));
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0.08)');
  ctx.fillStyle = sheen;
  ctx.fillRect(pitchTL.x, pitchTL.y, pitchW, pitchH);

  // Marca de agua corporativa del club en el círculo central (siempre derecha, bajo las líneas)
  const crestImg = showCrest ? getClubCrestImage() : null;
  if (crestImg) {
    _drawCourtCrestWatermark(ctx, crestImg, center, m, surface, coords.isVertical);
  }

  // Líneas divisorias de zonas tácticas dentro del clip de pista
  if (showZones) {
    _drawTacticalZoneLines(ctx, localCoords, palette);
  }

  ctx.restore();

  // 4. Líneas reglamentarias (8 cm reales con grosor mínimo legible)
  const lw = Math.max(1.5, m(S.lineWidth));
  ctx.strokeStyle = palette.line;
  ctx.fillStyle = palette.line;
  ctx.lineWidth = lw;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';

  // Perímetro de pista
  ctx.strokeRect(pitchTL.x, pitchTL.y, pitchW, pitchH);

  // Línea de medio campo (X = 20m)
  const midTop = p(S.length / 2, 0);
  const midBot = p(S.length / 2, S.width);
  ctx.beginPath();
  ctx.moveTo(midTop.x, midTop.y);
  ctx.lineTo(midBot.x, midBot.y);
  ctx.stroke();

  // Círculo central (radio 3m) y punto central
  ctx.beginPath();
  ctx.arc(center.x, center.y, m(S.centerCircleRadius), 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(center.x, center.y, Math.max(2.4, m(S.spotRadius * 1.15)), 0, Math.PI * 2);
  ctx.fill();

  // Áreas de penalti reglamentarias (cuartos de círculo de 6m + recta de 3m)
  _tracePenaltyArea(ctx, localCoords, 'left');
  ctx.stroke();
  _tracePenaltyArea(ctx, localCoords, 'right');
  ctx.stroke();

  // Puntos de penalti (6m), doble penalti (10m) y marcas de 5m para portero
  _drawPenaltyMarks(ctx, localCoords, lw);

  // Cuadrantes de saque de esquina (0.25m) y marcas exteriores de 5m
  _drawCornersAndMarks(ctx, localCoords, lw);

  // Zonas de sustituciones (5m desde línea media, marcas de 80cm)
  _drawSubstitutionZones(ctx, localCoords, palette, lw);

  // Porterías reglamentarias (3m × 1m) con postes y red
  _drawGoal(ctx, localCoords, 'left', lw);
  _drawGoal(ctx, localCoords, 'right', lw);

  ctx.restore();

  // 5. Etiquetas de zonas tácticas siempre horizontales y legibles (en coordenadas de pantalla)
  if (showZones) {
    _drawTacticalZoneLabels(ctx, coords, palette);
  }

  ctx.restore();
}

function _drawParquetSurface(ctx, x, y, w, h, palette, m) {
  ctx.fillStyle = palette.pitchA;
  ctx.fillRect(x, y, w, h);

  const plankH = Math.max(5, m(0.55));
  for (let py = y, row = 0; py < y + h; py += plankH, row++) {
    ctx.fillStyle = row % 2 === 0 ? palette.pitchA : palette.pitchB;
    ctx.fillRect(x, py, w, plankH);
    ctx.fillStyle = 'rgba(72, 42, 16, 0.08)';
    ctx.fillRect(x, py, w, 1);

    const offset = (row % 3) * m(1.6);
    const step = m(4.8);
    ctx.fillStyle = 'rgba(72, 42, 16, 0.09)';
    for (let px = x + offset; px < x + w; px += step) {
      ctx.fillRect(px, py, 1, plankH);
    }
  }
}

function _tracePenaltyArea(ctx, coords, side) {
  const S = COURT_SPEC;
  const p = (x, y) => coords.worldToScreen(x, y);
  const r = coords.metersToPx(S.penaltyRadius);
  const topPostY = S.width / 2 - S.goalWidth / 2;
  const botPostY = S.width / 2 + S.goalWidth / 2;

  ctx.beginPath();
  if (side === 'left') {
    const cTop = p(0, topPostY);
    const cBot = p(0, botPostY);
    const startEdge = p(0, topPostY - S.penaltyRadius);
    ctx.moveTo(startEdge.x, startEdge.y);
    ctx.arc(cTop.x, cTop.y, r, -Math.PI / 2, 0, false);
    ctx.lineTo(cBot.x + r, cBot.y);
    ctx.arc(cBot.x, cBot.y, r, 0, Math.PI / 2, false);
  } else {
    const cTop = p(S.length, topPostY);
    const cBot = p(S.length, botPostY);
    const startEdge = p(S.length, topPostY - S.penaltyRadius);
    ctx.moveTo(startEdge.x, startEdge.y);
    ctx.arc(cTop.x, cTop.y, r, -Math.PI / 2, Math.PI, true);
    ctx.lineTo(cBot.x - r, cBot.y);
    ctx.arc(cBot.x, cBot.y, r, Math.PI, Math.PI / 2, true);
  }
}

function _drawPenaltyMarks(ctx, coords, lw) {
  const S = COURT_SPEC;
  const p = (x, y) => coords.worldToScreen(x, y);
  const m = (meters) => coords.metersToPx(meters);
  const spotR = Math.max(2.2, m(S.spotRadius));
  const halfTick = Math.max(3, m(0.25));
  const yMid = S.width / 2;

  for (const dist of [S.penaltySpotDist, S.secondPenaltyDist, S.length - S.penaltySpotDist, S.length - S.secondPenaltyDist]) {
    const pt = p(dist, yMid);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, spotR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.lineWidth = Math.max(1.2, lw * 0.85);
  for (const gkX of [S.gkMarkDist, S.length - S.gkMarkDist]) {
    const gk = p(gkX, yMid);
    ctx.beginPath();
    ctx.moveTo(gk.x, gk.y - halfTick);
    ctx.lineTo(gk.x, gk.y + halfTick);
    ctx.stroke();
  }
  ctx.lineWidth = lw;
}

function _drawCornersAndMarks(ctx, coords, lw) {
  const S = COURT_SPEC;
  const p = (x, y) => coords.worldToScreen(x, y);
  const m = (meters) => coords.metersToPx(meters);
  const cr = Math.max(3.5, m(S.cornerRadius));

  const corners = [
    { x: 0, y: 0, a0: 0, a1: Math.PI / 2 },
    { x: S.length, y: 0, a0: Math.PI / 2, a1: Math.PI },
    { x: S.length, y: S.width, a0: Math.PI, a1: Math.PI * 1.5 },
    { x: 0, y: S.width, a0: Math.PI * 1.5, a1: Math.PI * 2 },
  ];
  for (const c of corners) {
    const pt = p(c.x, c.y);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, cr, c.a0, c.a1);
    ctx.stroke();
  }

  ctx.lineWidth = Math.max(1.2, lw * 0.85);
  const refMarks = [
    { x1: -0.18, y1: S.cornerRefDist, x2: -0.6, y2: S.cornerRefDist },
    { x1: -0.18, y1: S.width - S.cornerRefDist, x2: -0.6, y2: S.width - S.cornerRefDist },
    { x1: S.length + 0.18, y1: S.cornerRefDist, x2: S.length + 0.6, y2: S.cornerRefDist },
    { x1: S.length + 0.18, y1: S.width - S.cornerRefDist, x2: S.length + 0.6, y2: S.width - S.cornerRefDist },
    { x1: S.cornerRefDist, y1: -0.18, x2: S.cornerRefDist, y2: -0.6 },
    { x1: S.length - S.cornerRefDist, y1: -0.18, x2: S.length - S.cornerRefDist, y2: -0.6 },
    { x1: S.cornerRefDist, y1: S.width + 0.18, x2: S.cornerRefDist, y2: S.width + 0.6 },
    { x1: S.length - S.cornerRefDist, y1: S.width + 0.18, x2: S.length - S.cornerRefDist, y2: S.width + 0.6 },
  ];

  for (const mk of refMarks) {
    const a = p(mk.x1, mk.y1);
    const b = p(mk.x2, mk.y2);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.lineWidth = lw;
}

function _drawSubstitutionZones(ctx, coords, palette, lw) {
  const S = COURT_SPEC;
  const p = (x, y) => coords.worldToScreen(x, y);
  const m = (meters) => coords.metersToPx(meters);
  const midX = S.length / 2;
  const halfTick = S.subTickLength / 2;

  const xs = [
    midX - S.subZoneStart - S.subZoneLength,
    midX - S.subZoneStart,
    midX + S.subZoneStart,
    midX + S.subZoneStart + S.subZoneLength,
  ];

  ctx.strokeStyle = palette.line;
  ctx.lineWidth = Math.max(1.4, lw * 0.9);
  for (const x of xs) {
    const a = p(x, S.width - halfTick);
    const b = p(x, S.width + halfTick);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  const fontSize = Math.max(8, Math.min(11, m(0.46)));
  ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const badges = [
    { x: 12.5, text: 'SUST. LOCAL', showInHalf: false },
    { x: 20.0, text: 'MESA', showInHalf: true },
    { x: 27.5, text: 'SUST. RIVAL', showInHalf: true },
  ];

  for (const b of badges) {
    if (coords.viewMode === 'half' && !b.showInHalf) continue;
    const pt = p(b.x, S.width + 1.05);
    ctx.fillStyle = 'rgba(248, 250, 252, 0.48)';
    ctx.fillText(b.text, pt.x, pt.y);
  }
}

function _drawGoal(ctx, coords, side, lw) {
  const S = COURT_SPEC;
  const p = (x, y) => coords.worldToScreen(x, y);
  const m = (meters) => coords.metersToPx(meters);

  const yTop = S.width / 2 - S.goalWidth / 2;
  const yBot = S.width / 2 + S.goalWidth / 2;
  const x0 = side === 'left' ? -S.goalDepth : S.length;
  const tl = p(x0, yTop);
  const w = m(S.goalDepth);
  const h = m(S.goalWidth);

  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.fillRect(tl.x, tl.y, w, h);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.32)';
  ctx.lineWidth = 1;
  const step = Math.max(4, m(0.28));
  ctx.beginPath();
  for (let gx = tl.x + step; gx < tl.x + w; gx += step) {
    ctx.moveTo(gx, tl.y);
    ctx.lineTo(gx, tl.y + h);
  }
  for (let gy = tl.y + step; gy < tl.y + h; gy += step) {
    ctx.moveTo(tl.x, gy);
    ctx.lineTo(tl.x + w, gy);
  }
  ctx.stroke();

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = Math.max(2, lw * 1.25);
  ctx.strokeRect(tl.x, tl.y, w, h);

  const postX = side === 'left' ? 0 : S.length;
  const postR = Math.max(2.3, m(0.11));
  for (const py of [yTop, yBot]) {
    const pt = p(postX, py);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, postR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

function _drawTacticalZoneLines(ctx, coords, palette) {
  const S = COURT_SPEC;
  const p = (x, y) => coords.worldToScreen(x, y);

  ctx.save();
  ctx.strokeStyle = palette.zoneOverlay;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([6, 6]);

  for (const x of [12, 28]) {
    const a = p(x, 0);
    const b = p(x, S.width);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  for (const y of [5.5, 14.5]) {
    const a = p(0, y);
    const b = p(S.length, y);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

function _drawTacticalZoneLabels(ctx, coords, palette) {
  ctx.save();
  ctx.fillStyle = palette.zoneText;
  const fontSize = Math.max(9, Math.min(11, coords.metersToPx(0.46)));
  ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const z of TACTICAL_ZONES.longitudinal) {
    if (coords.viewMode === 'half' && z.x1 <= 18.5) continue;
    const drawX = coords.viewMode === 'half' && z.x0 < 18.5 ? (18.5 + z.x1) / 2 : (z.x0 + z.x1) / 2;
    const drawY = coords.isVertical ? 10.0 : 0.7;
    const pt = coords.worldToScreen(drawX, drawY);
    ctx.fillText(z.label, pt.x, pt.y);
  }
  ctx.restore();
}

function _drawCourtCrestWatermark(ctx, img, center, m, surface, isVertical) {
  const aspect = img.naturalWidth / img.naturalHeight || 1;
  const targetH = m(4.85);
  const targetW = targetH * aspect;
  const alpha = CREST_WATERMARK_ALPHA[surface] ?? CREST_WATERMARK_ALPHA.blue;

  ctx.save();
  ctx.translate(center.x, center.y);
  if (isVertical) {
    ctx.rotate(Math.PI / 2);
  }
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
  ctx.restore();
}
