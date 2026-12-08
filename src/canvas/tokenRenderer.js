import { COURT_SPEC } from '../config/courtSpec.js';

/**
 * Renderizador de fichas arrastrables:
 *  - Jugadores locales y visitantes con diferenciación de Portero (POR) y Portero-Jugador (PJ)
 *  - Balón reglamentario de Fútbol Sala (62cm)
 *  - Conos de entrenamiento
 */
export function renderTokens(
  ctx,
  coords,
  tokens,
  { selectedTokenId = null, draggingTokenId = null, hoveredTokenId = null, showLabels = true } = {}
) {
  // Orden visual: conos -> jugadores -> balón (siempre visible arriba) -> ficha arrastrada arriba del todo
  const ordered = [...tokens].sort((a, b) => {
    if (a.id === draggingTokenId) return 1;
    if (b.id === draggingTokenId) return -1;
    const rank = { cone: 0, home: 1, away: 1, ball: 2 };
    return (rank[a.team] ?? 1) - (rank[b.team] ?? 1);
  });

  for (const token of ordered) {
    const isDragging = token.id === draggingTokenId;
    const isSelected = token.id === selectedTokenId;
    const isHovered = token.id === hoveredTokenId;

    if (token.team === 'ball') {
      _drawBall(ctx, coords, token, { isDragging, isSelected, isHovered });
    } else if (token.team === 'cone') {
      _drawCone(ctx, coords, token, { isDragging, isSelected, isHovered });
    } else {
      _drawPlayer(ctx, coords, token, { isDragging, isSelected, isHovered, showLabels });
    }
  }
}

function _getDefaultFacing(token) {
  return token.team === 'away' ? Math.PI : 0;
}

function _getScreenFacingAngle(coords, token) {
  const worldAngle = typeof token.facing === 'number' && Number.isFinite(token.facing)
    ? token.facing
    : _getDefaultFacing(token);
  return coords.isVertical ? worldAngle - Math.PI / 2 : worldAngle;
}

function _drawPlayer(ctx, coords, token, { isDragging, isSelected, isHovered, showLabels }) {
  const pt = coords.worldToScreen(token.x, token.y);
  const baseR = Math.max(12, coords.metersToPx(COURT_SPEC.playerRadius));
  const r = isDragging ? baseR * 1.12 : baseR;
  const liftY = isDragging ? -3 : 0;

  ctx.save();

  // Sombra proyectada sobre la pista
  ctx.beginPath();
  ctx.arc(pt.x, pt.y + (isDragging ? 7 : 3), r * 0.96, 0, Math.PI * 2);
  ctx.fillStyle = isDragging ? 'rgba(2, 6, 23, 0.45)' : 'rgba(2, 6, 23, 0.30)';
  ctx.fill();

  // Halo de selección o hover
  if (isSelected || isHovered || isDragging) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y + liftY, r + 4.5, 0, Math.PI * 2);
    ctx.strokeStyle = isSelected || isDragging ? '#FACC15' : 'rgba(248, 250, 252, 0.72)';
    ctx.lineWidth = isSelected || isDragging ? 2.4 : 1.6;
    ctx.stroke();
  }

  // Halo discontinuo fluorescente para Portero-Jugador (5v4 con peto)
  if (token.isFlyingGK) {
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y + liftY, r + 3.5, 0, Math.PI * 2);
    ctx.strokeStyle = '#BEF264';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }

  // Paleta según equipo / rol
  const style = _getPlayerColors(token);

  // Flecha direccional de ataque / mirada del jugador en el borde de la ficha
  const screenAngle = _getScreenFacingAngle(coords, token);
  const tipDist = r + Math.max(5.5, r * 0.42);
  const baseDist = r - 1;
  const spread = 0.42;
  const cy = pt.y + liftY;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pt.x + Math.cos(screenAngle) * tipDist, cy + Math.sin(screenAngle) * tipDist);
  ctx.lineTo(pt.x + Math.cos(screenAngle + spread) * baseDist, cy + Math.sin(screenAngle + spread) * baseDist);
  ctx.lineTo(pt.x + Math.cos(screenAngle - spread) * baseDist, cy + Math.sin(screenAngle - spread) * baseDist);
  ctx.closePath();
  ctx.fillStyle = style.arrow;
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, r * 0.09);
  ctx.strokeStyle = '#0F172A';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // Cuerpo de ficha con gradiente sutil 3D táctil
  const grad = ctx.createRadialGradient(
    pt.x - r * 0.3,
    pt.y + liftY - r * 0.35,
    r * 0.12,
    pt.x,
    pt.y + liftY,
    r
  );
  grad.addColorStop(0, style.fillTop);
  grad.addColorStop(1, style.fillBottom);

  ctx.beginPath();
  ctx.arc(pt.x, pt.y + liftY, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Borde exterior de alto contraste
  ctx.lineWidth = Math.max(2, r * 0.13);
  ctx.strokeStyle = style.border;
  ctx.stroke();

  // Dorsal
  const fontSize = Math.max(10, Math.round(r * 0.88));
  ctx.font = `800 ${fontSize}px Inter, system-ui, sans-serif`;
  ctx.fillStyle = style.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(token.number || '', pt.x, pt.y + liftY + 0.5);

  // Etiqueta de rol debajo de la ficha (POR, CIE, ALA, PÍV, PJ)
  if (showLabels && token.role) {
    const labelSize = Math.max(9, Math.min(11, Math.round(r * 0.56)));
    ctx.font = `700 ${labelSize}px Inter, system-ui, sans-serif`;
    const textW = ctx.measureText(token.role).width;
    const pillW = textW + 8;
    const pillH = labelSize + 4;
    const pillY = pt.y + liftY + r + pillH / 2 + 4;

    ctx.fillStyle = token.isFlyingGK ? 'rgba(132, 204, 22, 0.92)' : 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.roundRect(pt.x - pillW / 2, pillY - pillH / 2, pillW, pillH, 4);
    ctx.fill();

    ctx.fillStyle = token.isFlyingGK ? '#0F172A' : '#F1F5F9';
    ctx.fillText(token.role, pt.x, pillY + 0.5);
  }

  ctx.restore();
}

function _getPlayerColors(token) {
  if (token.isFlyingGK) {
    return {
      fillTop: '#D9F99D',
      fillBottom: '#84CC16',
      border: '#0F172A',
      text: '#0F172A',
      arrow: '#BEF264',
    };
  }
  if (token.team === 'home') {
    if (token.isGK) {
      return {
        fillTop: '#FDE047',
        fillBottom: '#CA8A04',
        border: '#FFFFFF',
        text: '#0F172A',
        arrow: '#FEF08A',
      };
    }
    return {
      fillTop: '#38BDF8',
      fillBottom: '#0284C7',
      border: '#F8FAFC',
      text: '#FFFFFF',
      arrow: '#F8FAFC',
    };
  }
  // Equipo rival
  if (token.isGK) {
    return {
      fillTop: '#34D399',
      fillBottom: '#059669',
      border: '#FFFFFF',
      text: '#052E16',
      arrow: '#A7F3D0',
    };
  }
  return {
    fillTop: '#FB7185',
    fillBottom: '#BE123C',
    border: '#F8FAFC',
    text: '#FFFFFF',
    arrow: '#F8FAFC',
  };
}

function _drawBall(ctx, coords, token, { isDragging, isSelected, isHovered }) {
  const pt = coords.worldToScreen(token.x, token.y);
  const baseR = Math.max(9.5, coords.metersToPx(COURT_SPEC.ballRadius));
  const r = isDragging ? baseR * 1.18 : baseR;
  const cx = pt.x;
  const cy = pt.y + (isDragging ? -3 : 0);

  ctx.save();

  // Sombra
  ctx.beginPath();
  ctx.arc(cx, pt.y + (isDragging ? 6 : 2.5), r * 0.95, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
  ctx.fill();

  if (isSelected || isHovered || isDragging) {
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Esfera blanca del balón de fútbol sala con sombreado 3D
  const grad = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.34, r * 0.1, cx, cy, r);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.7, '#F1F5F9');
  grad.addColorStop(1, '#94A3B8');

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Patrón clásico de pentágonos (1 central + 5 perimetrales) recortado a la esfera
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
  ctx.clip();

  const drawPentagon = (px, py, radius, rotOffset) => {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 + rotOffset;
      const vx = px + Math.cos(a) * radius;
      const vy = py + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();
  };

  const innerR = r * 0.35;
  const outerDist = r * 0.96;
  const outerR = r * 0.35;

  // Costuras entre el pentágono central y los 5 pentágonos exteriores
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
  ctx.lineWidth = Math.max(0.8, r * 0.08);
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
    ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
    ctx.lineTo(cx + Math.cos(a) * (outerDist - outerR * 0.72), cy + Math.sin(a) * (outerDist - outerR * 0.72));
  }
  ctx.stroke();

  // Pentágono central + 5 pentágonos en el contorno
  ctx.fillStyle = '#0F172A';
  drawPentagon(cx, cy, innerR, -Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
    const ox = cx + Math.cos(a) * outerDist;
    const oy = cy + Math.sin(a) * outerDist;
    drawPentagon(ox, oy, outerR, a + Math.PI);
  }

  // Brillo especular sutil
  const shine = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, 0, cx - r * 0.35, cy - r * 0.35, r * 0.55);
  shine.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
  shine.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Contorno exterior definido
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = Math.max(1.3, r * 0.11);
  ctx.stroke();

  ctx.restore();
}

function _drawCone(ctx, coords, token, { isDragging, isSelected, isHovered }) {
  const pt = coords.worldToScreen(token.x, token.y);
  const r = Math.max(8, coords.metersToPx(COURT_SPEC.coneRadius));
  const liftY = isDragging ? -3 : 0;

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y + 3, r, r * 0.55, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.35)';
  ctx.fill();

  if (isSelected || isHovered || isDragging) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y + liftY, r + 4, 0, Math.PI * 2);
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Triángulo del cono naranja
  ctx.beginPath();
  ctx.moveTo(pt.x, pt.y + liftY - r * 1.15);
  ctx.lineTo(pt.x + r * 0.9, pt.y + liftY + r * 0.65);
  ctx.lineTo(pt.x - r * 0.9, pt.y + liftY + r * 0.65);
  ctx.closePath();
  ctx.fillStyle = '#F97316';
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Franja reflectante blanca
  ctx.beginPath();
  ctx.moveTo(pt.x - r * 0.42, pt.y + liftY - r * 0.12);
  ctx.lineTo(pt.x + r * 0.42, pt.y + liftY - r * 0.12);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(1.8, r * 0.2);
  ctx.stroke();

  ctx.restore();
}

/**
 * Hit-testing de fichas en coordenadas del mundo (metros).
 * Acepta un radio mínimo en píxeles de pantalla (ideal para pantallas táctiles)
 * manteniendo prioridad exacta cuando el toque cae dentro de la ficha.
 */
export function hitTestToken(worldPt, tokens, { scale = 0, minScreenRadiusPx = 0 } = {}) {
  // Prioridad al balón si coincide sobre un jugador, luego jugadores y conos
  const ordered = [...tokens].sort((a, b) => {
    const rank = { ball: 0, home: 1, away: 1, cone: 2 };
    return (rank[a.team] ?? 1) - (rank[b.team] ?? 1);
  });

  const getBaseRadius = (token) =>
    token.team === 'ball'
      ? COURT_SPEC.ballRadius * 1.45
      : token.team === 'cone'
      ? COURT_SPEC.coneRadius * 1.35
      : COURT_SPEC.playerRadius * 1.18;

  // 1. Coincidencia exacta en metros (prioridad balón -> jugador -> cono)
  for (const token of ordered) {
    const dist = Math.hypot(worldPt.x - token.x, worldPt.y - token.y);
    if (dist <= getBaseRadius(token)) return token;
  }

  // 2. Área táctil mínima en píxeles (WCAG 44px en pantallas táctiles): elegir la ficha más cercana
  if (scale > 0 && minScreenRadiusPx > 0) {
    const floorMeters = minScreenRadiusPx / scale;
    let best = null;
    let bestDist = Infinity;
    for (const token of ordered) {
      const dist = Math.hypot(worldPt.x - token.x, worldPt.y - token.y);
      const radius = Math.max(getBaseRadius(token), floorMeters);
      if (dist <= radius && dist < bestDist) {
        best = token;
        bestDist = dist;
      }
    }
    return best;
  }

  return null;
}
