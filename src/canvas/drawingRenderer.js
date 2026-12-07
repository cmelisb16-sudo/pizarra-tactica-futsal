/**
 * Motor de dibujo táctico con simbología estándar de Fútbol Sala (RFEF / FIFA):
 *  - run:      Desplazamiento sin balón (flecha continua)
 *  - pass:     Pase (flecha discontinua)
 *  - dribble:  Conducción (flecha sinusoidal ondulada)
 *  - shot:     Disparo a portería (doble rail paralelo + flecha)
 *  - screen:   Bloqueo / pantalla (línea con tope perpendicular en T)
 *  - freehand: Trayectoria libre suavizada con flecha
 *  - zone:     Zona táctica sombreada (rectángulo redondeado translúcido)
 *  - text:     Consigna / etiqueta táctica
 */

export function renderDrawings(ctx, coords, drawings, previewDrawing = null) {
  // Primero renderizamos zonas sombreadas para que queden debajo de flechas y textos
  for (const d of drawings) {
    if (d.type === 'zone') _renderSingle(ctx, coords, d, false);
  }
  if (previewDrawing && previewDrawing.type === 'zone') {
    _renderSingle(ctx, coords, previewDrawing, true);
  }

  // Después renderizamos trazos tácticos y etiquetas
  for (const d of drawings) {
    if (d.type !== 'zone') _renderSingle(ctx, coords, d, false);
  }
  if (previewDrawing && previewDrawing.type !== 'zone') {
    _renderSingle(ctx, coords, previewDrawing, true);
  }
}

function _renderSingle(ctx, coords, d, isPreview) {
  ctx.save();
  if (isPreview) ctx.globalAlpha = 0.82;

  const baseWidth = Math.max(1.8, (d.width || 3) * (coords.scale / 22));
  ctx.strokeStyle = d.color || '#FACC15';
  ctx.fillStyle = d.color || '#FACC15';
  ctx.lineWidth = baseWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Sombra sutil para legibilidad sobre cualquier color de pista
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;

  switch (d.type) {
    case 'run':
      _drawRunArrow(ctx, coords, d, baseWidth);
      break;
    case 'pass':
      _drawPassArrow(ctx, coords, d, baseWidth);
      break;
    case 'dribble':
      _drawWavyDribble(ctx, coords, d, baseWidth);
      break;
    case 'shot':
      _drawShotArrow(ctx, coords, d, baseWidth);
      break;
    case 'screen':
      _drawScreenSymbol(ctx, coords, d, baseWidth);
      break;
    case 'freehand':
      _drawFreehandArrow(ctx, coords, d, baseWidth);
      break;
    case 'zone':
      _drawTacticalZone(ctx, coords, d, baseWidth);
      break;
    case 'text':
      _drawTacticalLabel(ctx, coords, d);
      break;
  }

  ctx.restore();
}

function _drawArrowHead(ctx, tipX, tipY, angle, size) {
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, -size * 0.56);
  ctx.lineTo(-size * 0.78, 0);
  ctx.lineTo(-size, size * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function _drawRunArrow(ctx, coords, d, lw) {
  const a = coords.worldToScreen(d.x1, d.y1);
  const b = coords.worldToScreen(d.x2, d.y2);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return;
  const angle = Math.atan2(dy, dx);
  const headSize = Math.max(10, lw * 4.2);

  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x - Math.cos(angle) * headSize * 0.65, b.y - Math.sin(angle) * headSize * 0.65);
  ctx.stroke();

  _drawArrowHead(ctx, b.x, b.y, angle, headSize);
}

function _drawPassArrow(ctx, coords, d, lw) {
  const a = coords.worldToScreen(d.x1, d.y1);
  const b = coords.worldToScreen(d.x2, d.y2);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return;
  const angle = Math.atan2(dy, dx);
  const headSize = Math.max(10, lw * 4.2);

  ctx.save();
  ctx.setLineDash([Math.max(7, lw * 3), Math.max(5, lw * 2.2)]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x - Math.cos(angle) * headSize * 0.7, b.y - Math.sin(angle) * headSize * 0.7);
  ctx.stroke();
  ctx.restore();

  _drawArrowHead(ctx, b.x, b.y, angle, headSize);
}

function _drawWavyDribble(ctx, coords, d, lw) {
  const a = coords.worldToScreen(d.x1, d.y1);
  const b = coords.worldToScreen(d.x2, d.y2);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 6) return;

  const angle = Math.atan2(dy, dx);
  const headSize = Math.max(10, lw * 4.2);
  const usable = Math.max(4, dist - headSize * 0.8);
  const wavelength = Math.max(12, lw * 5.2);
  const amplitude = Math.max(3.6, lw * 1.6);
  const steps = Math.max(16, Math.ceil(usable / 2.5));

  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(angle);
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = t * usable;
    // Atenuar suavemente en inicio y final para conexión limpia con la flecha
    const envelope = Math.sin(Math.min(1, t * 5) * (Math.PI / 2)) * Math.sin(Math.min(1, (1 - t) * 5) * (Math.PI / 2));
    const y = Math.sin((x / wavelength) * Math.PI * 2) * amplitude * envelope;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();

  _drawArrowHead(ctx, b.x, b.y, angle, headSize);
}

function _drawShotArrow(ctx, coords, d, lw) {
  const a = coords.worldToScreen(d.x1, d.y1);
  const b = coords.worldToScreen(d.x2, d.y2);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 6) return;

  const angle = Math.atan2(dy, dx);
  const headSize = Math.max(13, lw * 5.0);
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const offset = Math.max(2.2, lw * 0.9);
  const endX = b.x - Math.cos(angle) * headSize * 0.72;
  const endY = b.y - Math.sin(angle) * headSize * 0.72;

  ctx.lineWidth = Math.max(1.5, lw * 0.82);
  // Rail 1
  ctx.beginPath();
  ctx.moveTo(a.x + nx * offset, a.y + ny * offset);
  ctx.lineTo(endX + nx * offset, endY + ny * offset);
  ctx.stroke();

  // Rail 2
  ctx.beginPath();
  ctx.moveTo(a.x - nx * offset, a.y - ny * offset);
  ctx.lineTo(endX - nx * offset, endY - ny * offset);
  ctx.stroke();

  _drawArrowHead(ctx, b.x, b.y, angle, headSize);
}

function _drawScreenSymbol(ctx, coords, d, lw) {
  const a = coords.worldToScreen(d.x1, d.y1);
  const b = coords.worldToScreen(d.x2, d.y2);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return;

  const angle = Math.atan2(dy, dx);
  const barHalf = Math.max(9, lw * 3.8);
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);

  // Trazo principal
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();

  // Tope perpendicular de bloqueo (símbolo T reglamentario)
  ctx.lineWidth = lw * 1.45;
  ctx.beginPath();
  ctx.moveTo(b.x - nx * barHalf, b.y - ny * barHalf);
  ctx.lineTo(b.x + nx * barHalf, b.y + ny * barHalf);
  ctx.stroke();
}

function _drawFreehandArrow(ctx, coords, d, lw) {
  const pts = d.points;
  if (!pts || pts.length < 2) return;

  const screenPts = pts.map((pt) => coords.worldToScreen(pt.x, pt.y));
  ctx.beginPath();
  ctx.moveTo(screenPts[0].x, screenPts[0].y);

  for (let i = 1; i < screenPts.length - 1; i++) {
    const midX = (screenPts[i].x + screenPts[i + 1].x) / 2;
    const midY = (screenPts[i].y + screenPts[i + 1].y) / 2;
    ctx.quadraticCurveTo(screenPts[i].x, screenPts[i].y, midX, midY);
  }
  const last = screenPts[screenPts.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();

  // Calcular dirección final usando un punto anterior suficientemente separado
  let ref = screenPts[screenPts.length - 2];
  for (let i = screenPts.length - 2; i >= 0; i--) {
    if (Math.hypot(last.x - screenPts[i].x, last.y - screenPts[i].y) > 8) {
      ref = screenPts[i];
      break;
    }
  }
  const angle = Math.atan2(last.y - ref.y, last.x - ref.x);
  _drawArrowHead(ctx, last.x, last.y, angle, Math.max(10, lw * 4.0));
}

function _drawTacticalZone(ctx, coords, d, lw) {
  const a = coords.worldToScreen(d.x1, d.y1);
  const b = coords.worldToScreen(d.x2, d.y2);
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const w = Math.abs(b.x - a.x);
  const h = Math.abs(b.y - a.y);
  if (w < 4 || h < 4) return;

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.save();
  ctx.globalAlpha = (ctx.globalAlpha || 1) * 0.22;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(12, w * 0.2, h * 0.2));
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = Math.max(1.5, lw * 0.75);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(12, w * 0.2, h * 0.2));
  ctx.stroke();
  ctx.restore();
}

function _drawTacticalLabel(ctx, coords, d) {
  if (!d.text) return;
  const pt = coords.worldToScreen(d.x1, d.y1);
  const fontSize = Math.max(11, Math.min(15, coords.metersToPx(0.55)));
  ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const text = d.text.trim();
  const metrics = ctx.measureText(text);
  const padX = 8;
  const padY = 4;
  const boxW = metrics.width + padX * 2;
  const boxH = fontSize + padY * 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 6;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
  ctx.beginPath();
  ctx.roundRect(pt.x - boxW / 2, pt.y - boxH / 2, boxW, boxH, 5);
  ctx.fill();

  ctx.strokeStyle = d.color || '#FACC15';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.fillStyle = d.color || '#FACC15';
  ctx.fillText(text, pt.x, pt.y + 0.5);
  ctx.restore();
}

/**
 * Hit-testing en metros para permitir borrar cualquier trazo con el Borrador (E).
 */
export function hitTestDrawing(worldPt, drawings, toleranceMeters = 0.85) {
  for (let i = drawings.length - 1; i >= 0; i--) {
    const d = drawings[i];
    if (d.type === 'text') {
      const dist = Math.hypot(worldPt.x - d.x1, worldPt.y - d.y1);
      if (dist <= toleranceMeters * 2.2) return d;
    } else if (d.type === 'zone') {
      const minX = Math.min(d.x1, d.x2);
      const maxX = Math.max(d.x1, d.x2);
      const minY = Math.min(d.y1, d.y2);
      const maxY = Math.max(d.y1, d.y2);
      if (
        worldPt.x >= minX - 0.3 &&
        worldPt.x <= maxX + 0.3 &&
        worldPt.y >= minY - 0.3 &&
        worldPt.y <= maxY + 0.3
      ) {
        return d;
      }
    } else if (d.type === 'freehand' && Array.isArray(d.points)) {
      for (let j = 0; j < d.points.length - 1; j++) {
        if (
          _pointToSegmentDist(worldPt, d.points[j], d.points[j + 1]) <=
          toleranceMeters
        ) {
          return d;
        }
      }
    } else if (typeof d.x1 === 'number' && typeof d.x2 === 'number') {
      const dist = _pointToSegmentDist(
        worldPt,
        { x: d.x1, y: d.y1 },
        { x: d.x2, y: d.y2 }
      );
      if (dist <= toleranceMeters) return d;
    }
  }
  return null;
}

function _pointToSegmentDist(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return Math.hypot(p.x - projX, p.y - projY);
}
