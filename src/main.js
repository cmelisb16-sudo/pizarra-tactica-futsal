import { DRAWING_TOOLS, TACTICAL_COLORS } from './config/courtSpec.js';
import { FORMATIONS, SAMPLE_PLAYS } from './config/formations.js';
import { CoordinateSystem } from './core/coordinateSystem.js';
import { TacticalStore } from './core/store.js';
import { PlayAnimator } from './core/animator.js';
import { BoardController } from './canvas/boardController.js';
import { exportBoardPNG, downloadPlaybookJSON } from './utils/io.js';
import { initPWA } from './pwa/registerSW.js';

const TOOL_ICONS = {
  select: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 3l14 9-6.5 1.5L9 20 5 3z"/></svg>`,
  run: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><line x1="4" y1="19" x2="19" y2="5"/><polyline points="11 5 19 5 19 13"/></svg>`,
  pass: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><line x1="4" y1="19" x2="18" y2="6" stroke-dasharray="3.5 3"/><polyline points="11 5 19 5 19 13"/></svg>`,
  dribble: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 17c2-3 4 1 6-2s4 1 6-2 3-2 4-4"/><polyline points="14 6 20 7 19 13"/></svg>`,
  shot: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><line x1="4" y1="17" x2="15" y2="6"/><line x1="7" y1="20" x2="18" y2="9"/><polyline points="11 5 19 5 19 13"/></svg>`,
  screen: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="4" y1="18" x2="16" y2="8"/><line x1="12" y1="4" x2="20" y2="12"/></svg>`,
  freehand: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 18c1-9 9-12 15-8"/><polyline points="14 6 20 10 15 14"/></svg>`,
  zone: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="5" width="16" height="14" rx="2" stroke-dasharray="3.5 2.5" fill="currentColor" fill-opacity="0.18"/></svg>`,
  text: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="4 7 4 4 20 4 20 7"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="9" y1="20" x2="15" y2="20"/></svg>`,
  eraser: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m7 21-4.3-4.3a2 2 0 0 1 0-2.8L13.6 3a2 2 0 0 1 2.8 0l4.9 4.9a2 2 0 0 1 0 2.8L11 21H7Z"/><line x1="12" y1="21" x2="21" y2="21"/></svg>`,
};

class FutsalBoardApp {
  constructor() {
    this.store = new TacticalStore();
    this.coords = new CoordinateSystem();
    this.targetTeam = 'home';
    this.editingTokenId = null;
    this.pendingTextWorldPt = null;
    this.toastTimer = null;

    this._cacheElements();
    this._buildStaticControls();

    this.board = new BoardController(this.els.canvas, this.coords, this.store, {
      onCursorMove: (pt) => this._updateCoordsHUD(pt),
      onEditToken: (token) => this._openTokenModal(token),
      onRequestText: (pt) => this._openTextModal(pt),
      onStopPlayback: () => this.animator.stop(),
      onResize: () => this._syncOrientationLabel(),
    });

    this.animator = new PlayAnimator(this.store, (animFrame) => {
      this.board.setAnimationFrame(animFrame);
    });

    this._bindUIEvents();
    this._bindKeyboardShortcuts();

    this.store.subscribe((state) => {
      this._syncUI(state);
      this.board.render();
    });

    // En móvil y tablet iniciar con el panel cerrado para mostrar la pista completa
    if (window.innerWidth <= 1024) {
      this.els.workspace.classList.add('drawer-collapsed');
      this.els.toggleDrawerBtn.classList.remove('is-active');
    }

    this._syncUI(this.store.state);
    this.board.resize();
    window.addEventListener('resize', () => this._syncUI(this.store.state));

    initPWA({
      installBtn: document.getElementById('install-pwa-btn'),
      onNotify: (msg) => this._toast(msg),
    });
  }

  _cacheElements() {
    this.els = {
      workspace: document.getElementById('workspace'),
      canvas: document.getElementById('tactical-canvas'),
      titleInput: document.getElementById('play-title-input'),
      mobileTitleInput: document.getElementById('mobile-title-input'),
      mobileOrientBtn: document.getElementById('mobile-orient-btn'),
      mobileOrientLabel: document.getElementById('mobile-orient-label'),
      orientationBtns: [...document.querySelectorAll('[data-orientation]')],
      viewFullBtn: document.getElementById('view-full-btn'),
      viewHalfBtn: document.getElementById('view-half-btn'),
      surfaceSelect: document.getElementById('surface-select'),
      mobileSurfaceSelect: document.getElementById('mobile-surface-select'),
      toggleZonesBtn: document.getElementById('toggle-zones-btn'),
      mobileZonesBtn: document.getElementById('mobile-zones-btn'),
      toggleLabelsBtn: document.getElementById('toggle-labels-btn'),
      mobileLabelsBtn: document.getElementById('mobile-labels-btn'),
      undoBtn: document.getElementById('undo-btn'),
      redoBtn: document.getElementById('redo-btn'),
      exportPngBtn: document.getElementById('export-png-btn'),
      mobilePngBtn: document.getElementById('mobile-png-btn'),
      exportJsonBtn: document.getElementById('export-json-btn'),
      mobileJsonBtn: document.getElementById('mobile-json-btn'),
      importJsonBtn: document.getElementById('import-json-btn'),
      mobileOpenBtn: document.getElementById('mobile-open-btn'),
      importJsonInput: document.getElementById('import-json-input'),
      toggleDrawerBtn: document.getElementById('toggle-drawer-btn'),
      closeDrawerBtn: document.getElementById('close-drawer-btn'),
      drawerBackdrop: document.getElementById('drawer-backdrop'),
      toolsContainer: document.getElementById('tool-buttons-container'),
      colorsContainer: document.getElementById('color-swatches-container'),
      strokeContainer: document.getElementById('stroke-buttons-container'),
      clearDrawingsBtn: document.getElementById('clear-drawings-btn'),
      hudToolName: document.getElementById('hud-tool-name'),
      hudToolHint: document.getElementById('hud-tool-hint'),
      hudCoords: document.getElementById('hud-coords'),
      teamHomeBtn: document.getElementById('team-home-btn'),
      teamAwayBtn: document.getElementById('team-away-btn'),
      formationsContainer: document.getElementById('formations-container'),
      togglePjBtn: document.getElementById('toggle-pj-btn'),
      addConeBtn: document.getElementById('add-cone-btn'),
      resetBoardBtn: document.getElementById('reset-board-btn'),
      playbookContainer: document.getElementById('playbook-container'),
      notesInput: document.getElementById('coach-notes-input'),
      playPauseBtn: document.getElementById('play-pause-btn'),
      playIcon: document.getElementById('play-icon'),
      playLabel: document.getElementById('play-label'),
      speedSelect: document.getElementById('speed-select'),
      framesStrip: document.getElementById('frames-strip'),
      addFrameBtn: document.getElementById('add-frame-btn'),
      dupFrameBtn: document.getElementById('dup-frame-btn'),
      delFrameBtn: document.getElementById('del-frame-btn'),
      tokenModal: document.getElementById('token-modal'),
      tokenForm: document.getElementById('token-form'),
      tokenNumberInput: document.getElementById('token-number-input'),
      tokenRoleInput: document.getElementById('token-role-input'),
      tokenCancelBtn: document.getElementById('token-cancel-btn'),
      textModal: document.getElementById('text-modal'),
      textForm: document.getElementById('text-form'),
      textInput: document.getElementById('tactical-text-input'),
      textCancelBtn: document.getElementById('text-cancel-btn'),
      toast: document.getElementById('toast'),
    };
  }

  _buildStaticControls() {
    // 1. Botones de herramientas tácticas
    this.els.toolsContainer.innerHTML = DRAWING_TOOLS.map(
      (t) => `
      <button
        class="tool-btn"
        data-tool="${t.id}"
        type="button"
        title="${t.label} (${t.shortcut}) — ${t.hint}"
        aria-label="${t.label}"
      >
        ${TOOL_ICONS[t.id] || ''}
        <span class="tool-kbd">${t.shortcut}</span>
      </button>
    `
    ).join('');

    // 2. Paleta de tintas
    this.els.colorsContainer.innerHTML = TACTICAL_COLORS.map(
      (c) => `
      <button
        class="color-swatch"
        data-color="${c.value}"
        type="button"
        title="${c.label}"
        aria-label="${c.label}"
        style="background:${c.value}"
      ></button>
    `
    ).join('');

    // 3. Sistemas de juego reglamentarios
    this.els.formationsContainer.innerHTML = Object.values(FORMATIONS)
      .map(
        (f) => `
      <button class="formation-btn" data-formation="${f.id}" type="button" title="${f.description}">
        <span class="formation-name">${f.name}</span>
        <span class="formation-sub">${f.description}</span>
      </button>
    `
      )
      .join('');

    // 4. Jugadas maestras precargadas
    this.els.playbookContainer.innerHTML = SAMPLE_PLAYS.map(
      (p) => `
      <button class="play-card" data-play="${p.id}" type="button">
        <span>
          <span class="play-card-title">${p.title}</span>
          <span class="play-card-meta">${p.frames.length} fases · ${p.viewMode === 'half' ? 'Media pista' : '40×20m'}</span>
        </span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
          <polygon points="6 4 20 12 6 20 6 4" />
        </svg>
      </button>
    `
    ).join('');
  }

  _bindUIEvents() {
    // Título y notas
    this.els.titleInput.addEventListener('input', (e) => this.store.setTitle(e.target.value));
    if (this.els.mobileTitleInput) {
      this.els.mobileTitleInput.addEventListener('input', (e) => this.store.setTitle(e.target.value));
    }
    this.els.notesInput.addEventListener('input', (e) => this.store.setNotes(e.target.value));

    // Orientación de la pista (Auto / Vertical / Horizontal)
    const setOrient = (mode) => {
      this.store.setOrientation(mode);
      const names = { auto: 'Orientación automática', vertical: 'Pista en vertical (20×40m)', horizontal: 'Pista en horizontal (40×20m)' };
      this._toast(names[mode] || mode);
    };
    this.els.orientationBtns.forEach((btn) => {
      btn.addEventListener('click', () => setOrient(btn.dataset.orientation));
    });
    if (this.els.mobileOrientBtn) {
      this.els.mobileOrientBtn.addEventListener('click', () => {
        const next = this.coords.isVertical ? 'horizontal' : 'vertical';
        setOrient(next);
      });
    }

    // Vista y superficie
    this.els.viewFullBtn.addEventListener('click', () => this.store.setViewMode('full'));
    this.els.viewHalfBtn.addEventListener('click', () => this.store.setViewMode('half'));
    this.els.surfaceSelect.addEventListener('change', (e) => this.store.setSurface(e.target.value));
    if (this.els.mobileSurfaceSelect) {
      this.els.mobileSurfaceSelect.addEventListener('change', (e) => this.store.setSurface(e.target.value));
    }
    this.els.toggleZonesBtn.addEventListener('click', () => this.store.toggleZones());
    if (this.els.mobileZonesBtn) {
      this.els.mobileZonesBtn.addEventListener('click', () => this.store.toggleZones());
    }
    this.els.toggleLabelsBtn.addEventListener('click', () => this.store.toggleLabels());
    if (this.els.mobileLabelsBtn) {
      this.els.mobileLabelsBtn.addEventListener('click', () => this.store.toggleLabels());
    }

    // Historial
    this.els.undoBtn.addEventListener('click', () => {
      this.animator.stop();
      if (this.store.undo()) this._toast('Acción deshecha');
    });
    this.els.redoBtn.addEventListener('click', () => {
      this.animator.stop();
      if (this.store.redo()) this._toast('Acción rehecha');
    });

    // Exportar / Importar
    const handleExportPng = () => {
      exportBoardPNG(this.store, this.coords.isVertical);
      this._toast(`Imagen PNG exportada (${this.coords.isVertical ? '1080×1920' : '1920×1080'})`);
    };
    const handleExportJson = () => {
      downloadPlaybookJSON(this.store);
      this._toast('Playbook JSON guardado');
    };
    this.els.exportPngBtn.addEventListener('click', handleExportPng);
    if (this.els.mobilePngBtn) this.els.mobilePngBtn.addEventListener('click', handleExportPng);
    this.els.exportJsonBtn.addEventListener('click', handleExportJson);
    if (this.els.mobileJsonBtn) this.els.mobileJsonBtn.addEventListener('click', handleExportJson);
    this.els.importJsonBtn.addEventListener('click', () => this.els.importJsonInput.click());
    if (this.els.mobileOpenBtn) this.els.mobileOpenBtn.addEventListener('click', () => this.els.importJsonInput.click());
    this.els.importJsonInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        this.animator.stop();
        this.store.importPlaybookJSON(text);
        this._toast(`Jugada "${this.store.state.title}" cargada`);
      } catch (err) {
        this._toast(err.message || 'Error al importar JSON');
      }
      e.target.value = '';
    });

    // Panel lateral
    this._toggleDrawer = (forceCollapse) => {
      const collapsed =
        typeof forceCollapse === 'boolean'
          ? this.els.workspace.classList.toggle('drawer-collapsed', forceCollapse)
          : this.els.workspace.classList.toggle('drawer-collapsed');
      this.els.toggleDrawerBtn.classList.toggle('is-active', !collapsed);
      setTimeout(() => this.board.resize(), 40);
    };
    this.els.toggleDrawerBtn.addEventListener('click', () => this._toggleDrawer());
    if (this.els.closeDrawerBtn) {
      this.els.closeDrawerBtn.addEventListener('click', () => this._toggleDrawer(true));
    }
    if (this.els.drawerBackdrop) {
      this.els.drawerBackdrop.addEventListener('click', () => this._toggleDrawer(true));
    }

    // Dock de herramientas
    this.els.toolsContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tool]');
      if (btn) this.store.setTool(btn.dataset.tool);
    });

    this.els.colorsContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-color]');
      if (btn) this.store.setColor(btn.dataset.color);
    });

    this.els.strokeContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-stroke]');
      if (btn) this.store.setStrokeWidth(Number(btn.dataset.stroke));
    });

    this.els.clearDrawingsBtn.addEventListener('click', () => {
      this.store.clearDrawings();
      this._toast('Trazos de la fase borrados');
    });

    // Sistemas tácticos
    this.els.teamHomeBtn.addEventListener('click', () => {
      this.targetTeam = 'home';
      this.els.teamHomeBtn.classList.add('is-active');
      this.els.teamAwayBtn.classList.remove('is-active');
    });
    this.els.teamAwayBtn.addEventListener('click', () => {
      this.targetTeam = 'away';
      this.els.teamAwayBtn.classList.add('is-active');
      this.els.teamHomeBtn.classList.remove('is-active');
    });

    this.els.formationsContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-formation]');
      if (!btn) return;
      this.animator.stop();
      this.store.applyFormation(btn.dataset.formation, this.targetTeam);
      const teamLabel = this.targetTeam === 'home' ? 'Local' : 'Rival';
      this._toast(`Sistema ${FORMATIONS[btn.dataset.formation].name} aplicado (${teamLabel})`);
      if (window.innerWidth <= 1024) this._toggleDrawer(true);
    });

    this.els.togglePjBtn.addEventListener('click', () => {
      this.animator.stop();
      this.store.toggleFlyingGK(this.targetTeam);
      this._toast(`Portero-Jugador alternado (${this.targetTeam === 'home' ? 'Local' : 'Rival'})`);
    });

    this.els.addConeBtn.addEventListener('click', () => {
      this.store.addCone();
      this._toast('Cono añadido al centro de la pista');
    });

    this.els.resetBoardBtn.addEventListener('click', () => {
      this.animator.stop();
      this.store.resetBoard();
      this._toast('Pizarra restablecida');
    });

    // Jugadas maestras
    this.els.playbookContainer.addEventListener('click', (e) => {
      const card = e.target.closest('[data-play]');
      if (!card) return;
      this.animator.stop();
      this.store.loadSamplePlay(card.dataset.play);
      this._toast(`Jugada cargada: ${this.store.state.title}`);
      if (window.innerWidth <= 1024) this._toggleDrawer(true);
    });

    // Timeline y reproducción
    this.els.playPauseBtn.addEventListener('click', () => {
      if (this.store.state.frames.length < 2) {
        this._toast('Añade al menos 2 fases (+ Fase) para reproducir la jugada');
        return;
      }
      this.animator.toggle();
    });

    this.els.speedSelect.addEventListener('change', (e) => {
      this.store.setPlaybackSpeed(Number(e.target.value));
    });

    this.els.framesStrip.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-frame-index]');
      if (!chip) return;
      this.animator.stop();
      this.store.setFrameIndex(Number(chip.dataset.frameIndex));
    });

    this.els.addFrameBtn.addEventListener('click', () => {
      this.animator.stop();
      this.store.addFrame(false);
      this._toast(`Fase ${this.store.state.currentFrameIndex + 1} añadida`);
    });

    this.els.dupFrameBtn.addEventListener('click', () => {
      this.animator.stop();
      this.store.addFrame(true);
      this._toast('Fase duplicada con trazos');
    });

    this.els.delFrameBtn.addEventListener('click', () => {
      if (this.store.state.frames.length <= 1) return;
      this.animator.stop();
      this.store.deleteCurrentFrame();
      this._toast('Fase eliminada');
    });

    // Modal edición de ficha
    this.els.tokenCancelBtn.addEventListener('click', () => this._closeModals());
    this.els.tokenModal.addEventListener('click', (e) => {
      if (e.target === this.els.tokenModal) this._closeModals();
    });
    this.els.tokenModal.querySelectorAll('.role-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        this.els.tokenRoleInput.value = chip.dataset.role;
      });
    });
    this.els.tokenForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!this.editingTokenId) return;
      const role = this.els.tokenRoleInput.value.trim().toUpperCase();
      this.store.updateTokenMeta(this.editingTokenId, {
        number: this.els.tokenNumberInput.value.trim(),
        role,
        isGK: role === 'POR',
        isFlyingGK: role === 'PJ',
      });
      this._closeModals();
    });

    // Modal etiqueta táctica
    this.els.textCancelBtn.addEventListener('click', () => this._closeModals());
    this.els.textModal.addEventListener('click', (e) => {
      if (e.target === this.els.textModal) this._closeModals();
    });
    this.els.textForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.els.textInput.value.trim();
      if (text && this.pendingTextWorldPt) {
        this.store.addDrawing({
          type: 'text',
          color: this.store.state.activeColor,
          width: this.store.state.strokeWidth,
          x1: this.pendingTextWorldPt.x,
          y1: this.pendingTextWorldPt.y,
          text: text.toUpperCase(),
        });
      }
      this._closeModals();
    });
  }

  _bindKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') this._closeModals();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) this.store.redo();
        else this.store.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        this.store.redo();
        return;
      }

      if (e.key === 'Escape') {
        this._closeModals();
        if (window.innerWidth <= 1024 && !this.els.workspace.classList.contains('drawer-collapsed')) {
          this._toggleDrawer(true);
        }
        this.store.setTool('select');
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (this.store.state.frames.length >= 2) this.animator.toggle();
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        const selected = this.store.state.selectedTokenId;
        if (selected) {
          const token = this.store.currentFrame.tokens.find((t) => t.id === selected);
          if (token && token.team === 'cone') {
            this.store.removeToken(selected);
            this._toast('Cono eliminado');
          }
        }
        return;
      }

      const key = e.key.toUpperCase();
      if (key === 'R') {
        const next = this.coords.isVertical ? 'horizontal' : 'vertical';
        this.store.setOrientation(next);
        this._toast(next === 'vertical' ? 'Pista en vertical (20×40m)' : 'Pista en horizontal (40×20m)');
        return;
      }

      const matched = DRAWING_TOOLS.find((t) => t.shortcut === key);
      if (matched) {
        this.store.setTool(matched.id);
      }
    });
  }

  _syncUI(state) {
    if (document.activeElement !== this.els.titleInput) {
      this.els.titleInput.value = state.title;
    }
    if (this.els.mobileTitleInput && document.activeElement !== this.els.mobileTitleInput) {
      this.els.mobileTitleInput.value = state.title;
    }
    if (document.activeElement !== this.els.notesInput) {
      this.els.notesInput.value = state.notes;
    }

    this.els.orientationBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.orientation === state.orientation);
    });
    this._syncOrientationLabel(state.orientation);

    this.els.viewFullBtn.classList.toggle('is-active', state.viewMode === 'full');
    this.els.viewHalfBtn.classList.toggle('is-active', state.viewMode === 'half');
    this.els.surfaceSelect.value = state.surface;
    if (this.els.mobileSurfaceSelect) this.els.mobileSurfaceSelect.value = state.surface;
    this.els.toggleZonesBtn.classList.toggle('is-active', state.showZones);
    if (this.els.mobileZonesBtn) this.els.mobileZonesBtn.classList.toggle('is-active', state.showZones);
    this.els.toggleLabelsBtn.classList.toggle('is-active', state.showLabels);
    if (this.els.mobileLabelsBtn) this.els.mobileLabelsBtn.classList.toggle('is-active', state.showLabels);

    this.els.undoBtn.disabled = !this.store.canUndo;
    this.els.redoBtn.disabled = !this.store.canRedo;

    // Herramienta activa + HUD
    this.els.toolsContainer.querySelectorAll('[data-tool]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tool === state.activeTool);
    });
    const activeToolMeta = DRAWING_TOOLS.find((t) => t.id === state.activeTool);
    if (activeToolMeta) {
      this.els.hudToolName.textContent = `${activeToolMeta.label} (${activeToolMeta.shortcut})`;
      this.els.hudToolHint.textContent = activeToolMeta.hint;
    }

    // Color y grosor activos
    this.els.colorsContainer.querySelectorAll('[data-color]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.color === state.activeColor);
    });
    this.els.strokeContainer.querySelectorAll('[data-stroke]').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.stroke) === state.strokeWidth);
    });

    // Timeline de fases
    this.els.framesStrip.innerHTML = state.frames
      .map(
        (f, i) => `
      <button
        class="frame-chip ${i === state.currentFrameIndex ? 'is-active' : ''}"
        data-frame-index="${i}"
        type="button"
        role="tab"
        aria-selected="${i === state.currentFrameIndex}"
      >
        <span>${f.name}</span>
      </button>
    `
      )
      .join('');

    this.els.delFrameBtn.disabled = state.frames.length <= 1;

    // Botón Play/Pause
    if (state.isPlaying) {
      this.els.playLabel.textContent = 'Pausar';
      this.els.playIcon.innerHTML = `<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>`;
    } else {
      this.els.playLabel.textContent = 'Reproducir';
      this.els.playIcon.innerHTML = `<polygon points="6 4 20 12 6 20 6 4"/>`;
    }
  }

  _syncOrientationLabel(orientation = this.store.state.orientation) {
    if (!this.els.mobileOrientLabel) return;
    const effectiveVertical =
      orientation === 'vertical' ||
      (orientation === 'auto' &&
        (this.coords.cssWidth > 0 && this.coords.cssHeight > 0
          ? this.coords.cssHeight > this.coords.cssWidth
          : window.innerHeight > window.innerWidth));
    this.els.mobileOrientLabel.textContent = effectiveVertical ? '↕ Vert' : '↔ Horiz';
  }

  _updateCoordsHUD(worldPt) {
    if (!worldPt) {
      this.els.hudCoords.textContent = '40.0m × 20.0m';
      return;
    }
    const inPitch = worldPt.x >= 0 && worldPt.x <= 40 && worldPt.y >= 0 && worldPt.y <= 20;
    const x = worldPt.x.toFixed(1);
    const y = worldPt.y.toFixed(1);
    this.els.hudCoords.textContent = inPitch ? `X: ${x}m · Y: ${y}m` : `Fuera (${x}m, ${y}m)`;
  }

  _openTokenModal(token) {
    this.editingTokenId = token.id;
    this.els.tokenNumberInput.value = token.number || '';
    this.els.tokenRoleInput.value = token.role || '';
    this.els.tokenModal.classList.remove('hidden');
    this.els.tokenNumberInput.focus();
    this.els.tokenNumberInput.select();
  }

  _openTextModal(worldPt) {
    this.pendingTextWorldPt = worldPt;
    this.els.textInput.value = '';
    this.els.textModal.classList.remove('hidden');
    this.els.textInput.focus();
  }

  _closeModals() {
    this.els.tokenModal.classList.add('hidden');
    this.els.textModal.classList.add('hidden');
    this.editingTokenId = null;
    this.pendingTextWorldPt = null;
  }

  _toast(message) {
    this.els.toast.textContent = message;
    this.els.toast.classList.add('is-visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.els.toast.classList.remove('is-visible');
    }, 2200);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new FutsalBoardApp();
});
