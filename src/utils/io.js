import { CoordinateSystem } from '../core/coordinateSystem.js';
import { renderCourt } from '../canvas/courtRenderer.js';
import { renderDrawings } from '../canvas/drawingRenderer.js';
import { renderTokens } from '../canvas/tokenRenderer.js';

/**
 * Exporta la vista actual de la pizarra en PNG de alta resolución (1920×1080)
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

  const slug = (state.title || 'jugada-futsal')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/(^-|-$)/g, '');

  const link = document.createElement('a');
  link.download = `${slug || 'pizarra-futsal'}.png`;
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
  const slug = (store.state.title || 'playbook-futsal')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/(^-|-$)/g, '');

  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug || 'playbook-futsal'}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
