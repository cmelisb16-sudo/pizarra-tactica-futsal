import { COURT_SPEC } from '../config/courtSpec.js';

/**
 * Sistema de coordenadas bidireccional entre el espacio reglamentario en metros
 * (pista 40x20m + márgenes de seguridad) y píxeles CSS/Canvas con soporte DPR.
 *
 * Soporta vista Pista Completa (40x20m) y Media Pista Ofensiva (20x20m),
 * así como orientación Horizontal, Vertical (ataque hacia arriba, ideal móvil)
 * y Automática según la proporción de pantalla.
 */
export class CoordinateSystem {
  constructor() {
    this.viewMode = 'full';          // 'full' | 'half'
    this.orientationMode = 'auto';   // 'auto' | 'vertical' | 'horizontal'
    this.isVertical = false;
    this.cssWidth = 960;
    this.cssHeight = 520;
    this.dpr = 1;
    this.scale = 20;                 // px por metro
    this.offsetX = 0;                // px de referencia horizontal
    this.offsetY = 0;                // px de referencia vertical
    this.worldBounds = this._computeWorldBounds('full');
  }

  _computeWorldBounds(viewMode) {
    const { length, width, marginX, marginY } = COURT_SPEC;
    if (viewMode === 'half') {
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
   * Recalcula escala, orientación efectiva y centrado manteniendo relación 1:1 en metros.
   */
  update(cssWidth, cssHeight, dpr = 1, viewMode = this.viewMode, orientationMode = this.orientationMode) {
    this.cssWidth = Math.max(1, cssWidth);
    this.cssHeight = Math.max(1, cssHeight);
    this.dpr = Math.max(1, dpr);
    this.viewMode = viewMode;
    this.orientationMode = orientationMode;
    this.worldBounds = this._computeWorldBounds(viewMode);

    if (orientationMode === 'vertical') {
      this.isVertical = true;
    } else if (orientationMode === 'horizontal') {
      this.isVertical = false;
    } else {
      // Modo automático: vertical cuando el lienzo es más alto que ancho (móviles en retrato)
      this.isVertical = this.cssHeight > this.cssWidth;
    }

    const rawW = this.worldBounds.maxX - this.worldBounds.minX;
    const rawH = this.worldBounds.maxY - this.worldBounds.minY;

    const pad = Math.min(12, Math.max(6, Math.min(this.cssWidth, this.cssHeight) * 0.02));
    const availW = Math.max(1, this.cssWidth - pad * 2);
    const availH = Math.max(1, this.cssHeight - pad * 2);

    if (this.isVertical) {
      // En vertical: el eje Y de la pista (20m) ocupa el ancho y el eje X (40m) ocupa el alto (ataque hacia arriba)
      this.scale = Math.min(availW / rawH, availH / rawW);
      const drawnW = rawH * this.scale;
      const drawnH = rawW * this.scale;
      const leftEdge = (this.cssWidth - drawnW) / 2;
      const topEdge = (this.cssHeight - drawnH) / 2;

      this.offsetX = leftEdge - this.worldBounds.minY * this.scale;
      this.offsetY = topEdge - (COURT_SPEC.length - this.worldBounds.maxX) * this.scale;
    } else {
      this.scale = Math.min(availW / rawW, availH / rawH);
      const drawnW = rawW * this.scale;
      const drawnH = rawH * this.scale;

      this.offsetX = (this.cssWidth - drawnW) / 2 - this.worldBounds.minX * this.scale;
      this.offsetY = (this.cssHeight - drawnH) / 2 - this.worldBounds.minY * this.scale;
    }
  }

  /** Convierte metros reglamentarios (wx, wy) -> píxeles CSS del canvas */
  worldToScreen(wx, wy) {
    if (this.isVertical) {
      return {
        x: this.offsetX + wy * this.scale,
        y: this.offsetY + (COURT_SPEC.length - wx) * this.scale,
      };
    }
    return {
      x: this.offsetX + wx * this.scale,
      y: this.offsetY + wy * this.scale,
    };
  }

  /** Convierte píxeles CSS del canvas (sx, sy) -> metros reglamentarios */
  screenToWorld(sx, sy) {
    if (this.isVertical) {
      return {
        x: COURT_SPEC.length - (sy - this.offsetY) / this.scale,
        y: (sx - this.offsetX) / this.scale,
      };
    }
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
