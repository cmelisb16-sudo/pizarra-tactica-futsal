import { renderCourt, ensureClubCrestLoaded } from './courtRenderer.js';
import { renderDrawings, hitTestDrawing } from './drawingRenderer.js';
import { renderTokens, hitTestToken } from './tokenRenderer.js';

/**
 * Controlador interactivo del Canvas 40x20m:
 *  - Pointer Events unificados (ratón, táctil, lápiz/stylus en tablet)
 *  - Arrastre fluido de fichas con elevación visual
 *  - Previsualización en tiempo real de flechas, conducciones, bloqueos, zonas y curvas
 *  - Borrador inteligente por clic/arrastre
 *  - Doble clic en jugador para editar dorsal/rol
 */
export class BoardController {
  constructor(canvas, coords, store, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.coords = coords;
    this.store = store;
    this.callbacks = callbacks;

    this.draggingTokenId = null;
    this.dragOffset = { x: 0, y: 0 };
    this.dragMoved = false;
    this.hoveredTokenId = null;
    this.activeDrawing = null;
    this.isErasing = false;
    this.animationFrameOverride = null;
    this._lastTapTime = 0;
    this._lastTapTokenId = null;

    this._bindEvents();
    this._observeResize();
    ensureClubCrestLoaded(() => this.render());
  }

  setAnimationFrame(frameData) {
    this.animationFrameOverride = frameData;
    this.render();
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(240, Math.floor(rect.width));
    const cssH = Math.max(200, Math.floor(rect.height));

    this.canvas.width = Math.floor(cssW * dpr);
    this.canvas.height = Math.floor(cssH * dpr);
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.coords.update(cssW, cssH, dpr, this.store.state.viewMode, this.store.state.orientation);
    if (this.callbacks.onResize) {
      this.callbacks.onResize(this.coords);
    }
    this.render();
  }

  render() {
    const state = this.store.state;
    // Asegurar sincronía si cambió viewMode u orientation
    if (this.coords.viewMode !== state.viewMode || this.coords.orientationMode !== state.orientation) {
      this.coords.update(
        this.coords.cssWidth,
        this.coords.cssHeight,
        this.coords.dpr,
        state.viewMode,
        state.orientation
      );
    }

    const frame = this.animationFrameOverride || this.store.currentFrame;

    // 1. Pista reglamentaria 40x20m
    renderCourt(this.ctx, this.coords, {
      surface: state.surface,
      showZones: state.showZones,
    });

    // 2. Trazos tácticos y vista previa activa
    renderDrawings(this.ctx, this.coords, frame.drawings, this.activeDrawing);

    // 3. Fichas de jugadores, balón y conos
    renderTokens(this.ctx, this.coords, frame.tokens, {
      selectedTokenId: this.animationFrameOverride ? null : state.selectedTokenId,
      draggingTokenId: this.draggingTokenId,
      hoveredTokenId: this.hoveredTokenId,
      showLabels: state.showLabels,
    });
  }

  _observeResize() {
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(this.canvas.parentElement);
    }
    window.addEventListener('resize', () => this.resize());
  }

  _getCanvasWorldPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    return this.coords.screenToWorld(sx, sy);
  }

  _bindEvents() {
    this.canvas.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    this.canvas.addEventListener('pointermove', (e) => this._onPointerMove(e));
    this.canvas.addEventListener('pointerup', (e) => this._onPointerUp(e));
    this.canvas.addEventListener('pointercancel', (e) => this._onPointerUp(e));
    this.canvas.addEventListener('dblclick', (e) => this._onDoubleClick(e));
    this.canvas.addEventListener('pointerleave', () => {
      this.hoveredTokenId = null;
      if (this.callbacks.onCursorMove) this.callbacks.onCursorMove(null);
      this.render();
    });
  }

  _onPointerDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.store.state.isPlaying && this.callbacks.onStopPlayback) {
      this.callbacks.onStopPlayback();
    }

    const worldPt = this._getCanvasWorldPos(e);
    const tool = this.store.state.activeTool;
    const frame = this.store.currentFrame;

    // Permitir arrastrar fichas directamente en modo 'select', o si se pulsa Alt
    if (tool === 'select' || e.altKey) {
      const hitOpts = {
        scale: this.coords.scale,
        minScreenRadiusPx: e.pointerType === 'touch' ? 22 : 14,
      };
      const hit = hitTestToken(worldPt, frame.tokens, hitOpts);
      if (hit) {
        this.canvas.setPointerCapture(e.pointerId);
        this.draggingTokenId = hit.id;
        this.dragMoved = false;
        this.dragOffset = { x: hit.x - worldPt.x, y: hit.y - worldPt.y };
        this.store.pushSnapshot();
        this.store.selectToken(hit.id);
        this._updateCursor('grabbing');
        this.render();
        return;
      }
      this.store.selectToken(null);
      return;
    }

    if (tool === 'eraser') {
      this.canvas.setPointerCapture(e.pointerId);
      this.isErasing = true;
      this._eraseAt(worldPt);
      return;
    }

    if (tool === 'text') {
      if (this.callbacks.onRequestText) {
        this.callbacks.onRequestText(worldPt);
      }
      return;
    }

    // Herramientas de dibujo táctico (run, pass, dribble, shot, screen, freehand, zone)
    this.canvas.setPointerCapture(e.pointerId);
    const base = {
      type: tool,
      color: this.store.state.activeColor,
      width: this.store.state.strokeWidth,
    };

    if (tool === 'freehand') {
      this.activeDrawing = { ...base, points: [{ x: worldPt.x, y: worldPt.y }] };
    } else {
      this.activeDrawing = {
        ...base,
        x1: worldPt.x,
        y1: worldPt.y,
        x2: worldPt.x,
        y2: worldPt.y,
      };
    }
    this.render();
  }

  _onPointerMove(e) {
    const worldPt = this._getCanvasWorldPos(e);
    if (this.callbacks.onCursorMove) {
      this.callbacks.onCursorMove(worldPt);
    }

    if (this.draggingTokenId) {
      const clamped = this.coords.clampWorld(
        worldPt.x + this.dragOffset.x,
        worldPt.y + this.dragOffset.y
      );
      this.dragMoved = true;
      this.store.moveToken(this.draggingTokenId, clamped.x, clamped.y, false);
      this.render();
      return;
    }

    if (this.isErasing) {
      this._eraseAt(worldPt);
      return;
    }

    if (this.activeDrawing) {
      if (this.activeDrawing.type === 'freehand') {
        const pts = this.activeDrawing.points;
        const prev = pts[pts.length - 1];
        if (Math.hypot(worldPt.x - prev.x, worldPt.y - prev.y) >= 0.25) {
          pts.push({ x: worldPt.x, y: worldPt.y });
        }
      } else {
        this.activeDrawing.x2 = worldPt.x;
        this.activeDrawing.y2 = worldPt.y;
      }
      this.render();
      return;
    }

    // Hover feedback
    const tool = this.store.state.activeTool;
    if (tool === 'select') {
      const hit = hitTestToken(worldPt, this.store.currentFrame.tokens);
      const nextHover = hit ? hit.id : null;
      if (nextHover !== this.hoveredTokenId) {
        this.hoveredTokenId = nextHover;
        this._updateCursor(hit ? 'grab' : 'default');
        this.render();
      }
    } else if (tool === 'eraser') {
      this._updateCursor('cell');
    } else if (tool === 'text') {
      this._updateCursor('text');
    } else {
      this._updateCursor('crosshair');
    }
  }

  _onPointerUp(e) {
    if (this.canvas.hasPointerCapture && this.canvas.hasPointerCapture(e.pointerId)) {
      this.canvas.releasePointerCapture(e.pointerId);
    }

    if (this.draggingTokenId) {
      const releasedId = this.draggingTokenId;
      const moved = this.dragMoved;
      if (moved) {
        this.store.notify(true);
      } else {
        // Si no hubo desplazamiento real, descartar snapshot vacío
        this.store.undoStack.pop();
      }
      this.draggingTokenId = null;
      this.dragMoved = false;
      this._updateCursor('grab');
      this.render();

      // Doble toque en pantallas táctiles para editar dorsal / rol sin depender de dblclick nativo
      if (!moved && e.pointerType !== 'mouse') {
        const now = performance.now();
        if (this._lastTapTokenId === releasedId && now - this._lastTapTime <= 340) {
          this._lastTapTime = 0;
          this._lastTapTokenId = null;
          const token = this.store.currentFrame.tokens.find((t) => t.id === releasedId);
          if (token && (token.team === 'home' || token.team === 'away') && this.callbacks.onEditToken) {
            this.callbacks.onEditToken(token);
          }
        } else {
          this._lastTapTime = now;
          this._lastTapTokenId = releasedId;
        }
      }
      return;
    }

    if (this.isErasing) {
      this.isErasing = false;
      return;
    }

    if (this.activeDrawing) {
      const d = this.activeDrawing;
      this.activeDrawing = null;

      let valid = false;
      if (d.type === 'freehand') {
        valid = d.points.length >= 3;
      } else {
        valid = Math.hypot(d.x2 - d.x1, d.y2 - d.y1) >= 0.45;
      }

      if (valid) {
        this.store.addDrawing(d);
      } else {
        this.render();
      }
    }
  }

  _onDoubleClick(e) {
    const worldPt = this._getCanvasWorldPos(e);
    const hit = hitTestToken(worldPt, this.store.currentFrame.tokens);
    if (hit && (hit.team === 'home' || hit.team === 'away')) {
      if (this.callbacks.onEditToken) {
        this.callbacks.onEditToken(hit);
      }
    }
  }

  _eraseAt(worldPt) {
    const hit = hitTestDrawing(worldPt, this.store.currentFrame.drawings);
    if (hit) {
      this.store.removeDrawing(hit.id);
    }
  }

  _updateCursor(cursor) {
    this.canvas.style.cursor = cursor;
  }
}
