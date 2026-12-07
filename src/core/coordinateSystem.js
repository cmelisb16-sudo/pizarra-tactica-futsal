import { COURT_SPEC } from '../config/courtSpec.js';

/**
 * Sistema de coordenadas bidireccional entre el espacio reglamentario en metros
 * (pista 40x20m + márgenes de seguridad) y píxeles CSS/Canvas con soporte DPR.
 *
 * Permite cambiar fluidamente entre vista de Pista Completa (40x20m) y
 * Media Pista Ofensiva (20x20m) sin recalcular posiciones de jugadores o trazos.
 */
export class CoordinateSystem {
  constructor() {
    this.viewMode = 'full'; // 'full' | 'half'
    this.cssWidth = 960;
    this.cssHeight = 520;
    this.dpr = 1;
    this.scale = 20;        // px por metro
    this.offsetX = 0;       // px del origen X=0 en el canvas
    this.offsetY = 0;       // px del origen Y=0 en el canvas
    this.worldBounds = this._computeWorldBounds('full');
  }

  _computeWorldBounds(viewMode) {
    const { length, width, marginX, marginY } = COURT_SPEC;
    if (viewMode === 'half') {
      // Media pista ofensiva derecha: X de 18.5m a 40m + margen derecho
      return {
        minX: 18.2,
        maxX: length + marginX,
        minY: -marginY,
        maxY: width + marginY,
      };
    }
    return {
      minX: -marginX,
      maxX: length + marginX,
      minY: -marginY,
      maxY: width + marginY,
    };
  }

  /**
   * Recalcula escala y centrado manteniendo la relación de aspecto exacta 1:1 en metros.
   */
  update(cssWidth, cssHeight, dpr = 1, viewMode = this.viewMode) {
    this.cssWidth = Math.max(1, cssWidth);
    this.cssHeight = Math.max(1, cssHeight);
    this.dpr = Math.max(1, dpr);
    this.viewMode = viewMode;
    this.worldBounds = this._computeWorldBounds(viewMode);

    const worldW = this.worldBounds.maxX - this.worldBounds.minX;
    const worldH = this.worldBounds.maxY - this.worldBounds.minY;

    const pad = 12; // margen visual limpio respecto al contenedor
    const availW = Math.max(1, this.cssWidth - pad * 2);
    const availH = Math.max(1, this.cssHeight - pad * 2);

    this.scale = Math.min(availW / worldW, availH / worldH);

    const drawnW = worldW * this.scale;
    const drawnH = worldH * this.scale;

    this.offsetX = (this.cssWidth - drawnW) / 2 - this.worldBounds.minX * this.scale;
    this.offsetY = (this.cssHeight - drawnH) / 2 - this.worldBounds.minY * this.scale;
  }

  /** Convierte metros reglamentarios (x, y) -> píxeles CSS del canvas */
  worldToScreen(wx, wy) {
    return {
      x: this.offsetX + wx * this.scale,
      y: this.offsetY + wy * this.scale,
    };
  }

  /** Convierte píxeles CSS del canvas (sx, sy) -> metros reglamentarios */
  screenToWorld(sx, sy) {
    return {
      x: (sx - this.offsetX) / this.scale,
      y: (sy - this.offsetY) / this.scale,
    };
  }

  /** Convierte una longitud en metros a píxeles CSS */
  metersToPx(m) {
    return m * this.scale;
  }

  /** Limita una posición en metros dentro del perímetro de pista + márgenes */
  clampWorld(wx, wy) {
    const { length, width, marginX, marginY } = COURT_SPEC;
    return {
      x: Math.max(-marginX + 0.5, Math.min(length + marginX - 0.5, wx)),
      y: Math.max(-marginY + 0.5, Math.min(width + marginY - 0.5, wy)),
    };
  }
}
