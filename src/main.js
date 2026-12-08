import { DRAWING_TOOLS, TACTICAL_COLORS } from './config/courtSpec.js';
import { FORMATIONS, SAMPLE_PLAYS } from './config/formations.js';
import { getFormationDemo, mirrorSequence } from './config/formationDemos.js';
import { CoordinateSystem } from './core/coordinateSystem.js';
import { TacticalStore } from './core/store.js';
import { PlayAnimator } from './core/animator.js';
import { BoardController } from './canvas/boardController.js';
import { exportBoardPNG, downloadPlaybookJSON, recordPlayVideo, triggerDownload, slugifyTitle } from './utils/io.js';
import {
  buildShareUrl,
  buildWhatsAppShareUrl,
  decodePlayFromShareToken,
  extractShareTokenFromHash,
  shortenShareUrl,
} from './utils/shareLink.js';
import { initPWA } from './pwa/registerSW.js';

function escapeHTML(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SHARE_ICON_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`;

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
    this.formationFilter = 'featured';
    this.activeFormationId = null;
    this.editingTokenId = null;
    this.pendingTextWorldPt = null;
    this.pendingBranchSource = 'initialEnd';
    this.pendingSystemCategory = 'attack';
    this.pendingSharePayload = null;
    this.activeShareInfo = null;
    this.activeCatalogShare = null;
    this.activeCatalogSnapshot = null;
    this.sharedPlayCategory = 'attack';
    this.toastTimer = null;
    this.isRecordingVideo = false;
    this.lastRecordedVideo = null;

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
    this._loadSharedPlayFromHash();
    window.addEventListener('resize', () => this._syncUI(this.store.state));
    window.addEventListener('hashchange', () => this._loadSharedPlayFromHash());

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
      mobileVideoBtn: document.getElementById('mobile-video-btn'),
      shareLinkBtn: document.getElementById('share-link-btn'),
      mobileShareBtn: document.getElementById('mobile-share-btn'),
      timelineShareBtn: document.getElementById('timeline-share-btn'),
      exportJsonBtn: document.getElementById('export-json-btn'),
      mobileJsonBtn: document.getElementById('mobile-json-btn'),
      importJsonBtn: document.getElementById('import-json-btn'),
      mobileOpenBtn: document.getElementById('mobile-open-btn'),
      importJsonInput: document.getElementById('import-json-input'),
      sharedBanner: document.getElementById('shared-banner'),
      sharedBannerTitle: document.getElementById('shared-banner-title'),
      sharedBannerMeta: document.getElementById('shared-banner-meta'),
      sharedBannerPlayBtn: document.getElementById('shared-banner-play-btn'),
      sharedBannerSavePlayBtn: document.getElementById('shared-banner-save-play-btn'),
      sharedBannerSaveSystemBtn: document.getElementById('shared-banner-save-system-btn'),
      sharedBannerCloseBtn: document.getElementById('shared-banner-close-btn'),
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
      selectionBar: document.getElementById('selection-bar'),
      selectionLabel: document.getElementById('selection-label'),
      selectionRotLeftBtn: document.getElementById('selection-rot-left-btn'),
      selectionRotRightBtn: document.getElementById('selection-rot-right-btn'),
      selectionEditBtn: document.getElementById('selection-edit-btn'),
      selectionDeleteBtn: document.getElementById('selection-delete-btn'),
      teamHomeBtn: document.getElementById('team-home-btn'),
      teamAwayBtn: document.getElementById('team-away-btn'),
      formationFilters: document.getElementById('formation-filters'),
      formationsContainer: document.getElementById('formations-container'),
      formationTip: document.getElementById('formation-tip'),
      togglePjBtn: document.getElementById('toggle-pj-btn'),
      addPlayerBtn: document.getElementById('add-player-btn'),
      addConeBtn: document.getElementById('add-cone-btn'),
      resetBoardBtn: document.getElementById('reset-board-btn'),
      saveSystemBtn: document.getElementById('save-system-btn'),
      savePlayBtn: document.getElementById('save-play-btn'),
      playbookContainer: document.getElementById('playbook-container'),
      notesInput: document.getElementById('coach-notes-input'),
      playPauseBtn: document.getElementById('play-pause-btn'),
      playIcon: document.getElementById('play-icon'),
      playLabel: document.getElementById('play-label'),
      recordVideoBtn: document.getElementById('record-video-btn'),
      recordVideoLabel: document.getElementById('record-video-label'),
      speedSelect: document.getElementById('speed-select'),
      branchBar: document.getElementById('branch-bar'),
      branchesStrip: document.getElementById('branches-strip'),
      delBranchBtn: document.getElementById('del-branch-btn'),
      framesStrip: document.getElementById('frames-strip'),
      addFrameBtn: document.getElementById('add-frame-btn'),
      addBranchBtn: document.getElementById('add-branch-btn'),
      dupFrameBtn: document.getElementById('dup-frame-btn'),
      delFrameBtn: document.getElementById('del-frame-btn'),
      tokenModal: document.getElementById('token-modal'),
      tokenForm: document.getElementById('token-form'),
      tokenNumberInput: document.getElementById('token-number-input'),
      tokenRoleInput: document.getElementById('token-role-input'),
      tokenDeleteBtn: document.getElementById('token-delete-btn'),
      tokenCancelBtn: document.getElementById('token-cancel-btn'),
      textModal: document.getElementById('text-modal'),
      textForm: document.getElementById('text-form'),
      textInput: document.getElementById('tactical-text-input'),
      textCancelBtn: document.getElementById('text-cancel-btn'),
      branchModal: document.getElementById('branch-modal'),
      branchForm: document.getElementById('branch-form'),
      branchNameInput: document.getElementById('branch-name-input'),
      branchSourceBtns: [...document.querySelectorAll('[data-branch-source]')],
      branchCancelBtn: document.getElementById('branch-cancel-btn'),
      saveSystemModal: document.getElementById('save-system-modal'),
      saveSystemForm: document.getElementById('save-system-form'),
      systemNameInput: document.getElementById('system-name-input'),
      systemCategoryBtns: [...document.querySelectorAll('[data-system-category]')],
      saveSystemCancelBtn: document.getElementById('save-system-cancel-btn'),
      videoModal: document.getElementById('video-modal'),
      videoPreview: document.getElementById('video-preview'),
      videoMeta: document.getElementById('video-meta'),
      videoNameInput: document.getElementById('video-name-input'),
      videoSavePlayBtn: document.getElementById('video-save-play-btn'),
      videoSaveSystemBtn: document.getElementById('video-save-system-btn'),
      videoCloseBtn: document.getElementById('video-close-btn'),
      videoDownloadBtn: document.getElementById('video-download-btn'),
      videoShareBtn: document.getElementById('video-share-btn'),
      videoShareLinkBtn: document.getElementById('video-share-link-btn'),
      shareModal: document.getElementById('share-modal'),
      shareModalTitle: document.getElementById('share-modal-title'),
      shareModalMeta: document.getElementById('share-modal-meta'),
      shareUrlInput: document.getElementById('share-url-input'),
      shareCopyBtn: document.getElementById('share-copy-btn'),
      shareLengthNote: document.getElementById('share-length-note'),
      shareWhatsappBtn: document.getElementById('share-whatsapp-btn'),
      shareNativeBtn: document.getElementById('share-native-btn'),
      shareRecordVideoBtn: document.getElementById('share-record-video-btn'),
      shareVideoHint: document.getElementById('share-video-hint'),
      shareCloseBtn: document.getElementById('share-close-btn'),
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

    // 3. Sistemas de juego (propios + reglamentarios) y jugadas maestras
    this._renderFormations();
    this._renderPlaybook();
  }

  _renderPlaybook() {
    const allPlays = [...this.store.customPlays, ...SAMPLE_PLAYS];
    this.els.playbookContainer.innerHTML = allPlays
      .map((p) => {
        const branchesCount = Array.isArray(p.branches) ? p.branches.length : 1;
        const hasInitialBase = p.branches?.[0]?.name === 'Fase inicial';
        const variantNum = hasInitialBase && branchesCount > 1 ? branchesCount - 1 : branchesCount;
        const framesCount = Array.isArray(p.branches)
          ? p.branches.reduce((acc, b) => acc + (Array.isArray(b.frames) ? b.frames.length : 0), 0)
          : Array.isArray(p.frames)
            ? p.frames.length
            : 1;
        const variantPart =
          branchesCount > 1 ? `${variantNum} var.${hasInitialBase ? ' (+ inicio)' : ''} · ` : '';
        const viewPart = p.viewMode === 'half' ? 'Media pista' : '40×20m';
        const safeId = escapeHTML(p.id);
        const safeTitle = escapeHTML(p.title);
        const customAttr = p.isCustom ? `data-custom-play="${safeId}"` : `data-play="${safeId}"`;
        const shareBtn = `<button class="play-card-share" data-share-play-id="${safeId}" data-share-is-custom="${p.isCustom ? '1' : '0'}" type="button" title="Compartir enlace (WhatsApp) o vídeo" aria-label="Compartir ${safeTitle}">${SHARE_ICON_SVG}</button>`;
        const delBtn = p.isCustom
          ? `<button class="play-card-del" data-delete-play="${safeId}" type="button" title="Eliminar jugada guardada" aria-label="Eliminar ${safeTitle}">✕</button>`
          : '';
        return `
      <div class="play-row ${p.isCustom ? 'is-custom' : ''}">
        <button class="play-card" ${customAttr} type="button">
          <span>
            <span class="play-card-title">${p.isCustom ? '★ ' : ''}${safeTitle}</span>
            <span class="play-card-meta">${variantPart}${framesCount} fases · ${viewPart}</span>
          </span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <polygon points="6 4 20 12 6 20 6 4" />
          </svg>
        </button>
        ${shareBtn}
        ${delBtn}
      </div>
    `;
      })
      .join('');
  }

  _renderFormations() {
    const allSystems = [...this.store.customSystems, ...Object.values(FORMATIONS)];
    const list = allSystems.filter((f) => {
      if (this.formationFilter === 'featured') return Boolean(f.featured);
      if (this.formationFilter === 'all') return true;
      return f.category === this.formationFilter;
    });
    this.els.formationsContainer.innerHTML = list
      .map((f) => {
        const safeId = escapeHTML(f.id);
        const safeName = escapeHTML(f.name);
        const safeDesc = escapeHTML(f.description);
        const hasDemo = Boolean(f.demo || !f.isCustom);
        const demoBtn = hasDemo
          ? `<button
          class="formation-demo-btn"
          data-formation-demo="${safeId}"
          type="button"
          title="Ver cómo se mueven atacantes y defensores en ${safeName}"
          aria-label="Reproducir movimiento de ${safeName}"
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <polygon points="6 4 20 12 6 20 6 4" />
          </svg>
        </button>`
          : '';
        const delBtn = f.isCustom
          ? `<button class="custom-del-btn" data-delete-system="${safeId}" type="button" title="Eliminar sistema guardado" aria-label="Eliminar ${safeName}">✕</button>`
          : '';
        return `
      <div class="formation-card ${this.activeFormationId === f.id ? 'is-active' : ''}" data-category="${escapeHTML(f.category || 'attack')}">
        <button
          class="formation-btn"
          data-formation="${safeId}"
          type="button"
          title="Colocar ${safeName} — ${safeDesc}"
        >
          <span class="formation-name">${f.isCustom ? '★ ' : ''}${safeName}</span>
          <span class="formation-sub">${safeDesc}</span>
        </button>
        ${demoBtn}
        ${delBtn}
      </div>
    `;
      })
      .join('');
  }

  _playFormationDemo(formationId) {
    const formation = this.store.getSystemById(formationId);
    let demo = getFormationDemo(formationId, this.targetTeam);
    if (!demo && formation?.demo) {
      demo = this.targetTeam === 'away' ? mirrorSequence(formation.demo) : formation.demo;
    }
    if (!formation || !demo) return;
    this.animator.stop();
    this.activeFormationId = formationId;
    this.store.loadSequence(demo);
    if (!formation.isCustom) {
      this._rememberCatalogShare({ catalogSystemId: formationId, catalogTeam: this.targetTeam, kind: 'system' });
    } else {
      this.activeCatalogShare = null;
      this.activeCatalogSnapshot = null;
    }
    this._renderFormations();
    this._showFormationTip(formation);
    this._toast(`Reproduciendo dinámica: ${formation.name}`);
    if (window.innerWidth <= 1024) this._toggleDrawer(true);
    setTimeout(() => this.animator.start(), 80);
  }

  _showFormationTip(formation) {
    if (!this.els.formationTip || !formation) return;
    const safeId = escapeHTML(formation.id);
    const hasDemo = Boolean(formation.demo || !formation.isCustom);
    const demoAction = hasDemo
      ? `<button type="button" class="icon-btn btn-primary formation-tip-action" data-formation-demo="${safeId}">
        ▶ Ver cómo se mueve (animación)
      </button>`
      : '';
    const shareAction = `<button type="button" class="icon-btn btn-share formation-tip-share" data-share-system="${safeId}" title="Compartir enlace (WhatsApp) o vídeo de este sistema">
      ${SHARE_ICON_SVG}
      <span>Compartir</span>
    </button>`;
    this.els.formationTip.innerHTML = `
      <strong>${escapeHTML(formation.name)}</strong>
      <span>${escapeHTML(formation.tip || formation.description)}</span>
      <div class="formation-tip-actions">
        ${demoAction}
        ${shareAction}
      </div>
    `;
    this.els.formationTip.classList.remove('hidden');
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

    // Exportar / Importar / Compartir
    const handleOpenBoardShare = () => {
      this.animator.stop();
      if (window.innerWidth <= 1024 && !this.els.workspace.classList.contains('drawer-collapsed')) {
        this._toggleDrawer(true);
      }
      this._openShareModal(this._buildSharePayloadFromCurrentBoard());
    };
    if (this.els.shareLinkBtn) this.els.shareLinkBtn.addEventListener('click', handleOpenBoardShare);
    if (this.els.mobileShareBtn) this.els.mobileShareBtn.addEventListener('click', handleOpenBoardShare);
    if (this.els.timelineShareBtn) this.els.timelineShareBtn.addEventListener('click', handleOpenBoardShare);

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

    if (this.els.formationFilters) {
      this.els.formationFilters.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-filter]');
        if (!btn) return;
        this.formationFilter = btn.dataset.filter;
        this.els.formationFilters.querySelectorAll('[data-filter]').forEach((b) => {
          const active = b.dataset.filter === this.formationFilter;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        this._renderFormations();
      });
    }

    this.els.formationsContainer.addEventListener('click', (e) => {
      const delSysBtn = e.target.closest('[data-delete-system]');
      if (delSysBtn) {
        if (this.store.deleteCustomSystem(delSysBtn.dataset.deleteSystem)) {
          if (this.activeFormationId === delSysBtn.dataset.deleteSystem) {
            this.activeFormationId = null;
            if (this.els.formationTip) this.els.formationTip.classList.add('hidden');
          }
          this._renderFormations();
          this._toast('Sistema eliminado de tu lista');
        }
        return;
      }
      const demoBtn = e.target.closest('[data-formation-demo]');
      if (demoBtn) {
        this._playFormationDemo(demoBtn.dataset.formationDemo);
        return;
      }
      const btn = e.target.closest('[data-formation]');
      if (!btn) return;
      const formation = this.store.getSystemById(btn.dataset.formation);
      if (!formation) return;
      this.animator.stop();
      this.activeFormationId = formation.id;
      this.store.applyFormation(formation.id, this.targetTeam);
      this._renderFormations();
      this._showFormationTip(formation);
      const teamLabel = this.targetTeam === 'home' ? 'Local' : 'Rival';
      const hasDemo = Boolean(formation.demo || !formation.isCustom);
      this._toast(`Sistema ${formation.name} aplicado (${teamLabel})${hasDemo ? ' · Pulsa ▶ para ver movimiento' : ''}`);
      if (window.innerWidth <= 1024) this._toggleDrawer(true);
    });

    if (this.els.formationTip) {
      this.els.formationTip.addEventListener('click', (e) => {
        const shareSysBtn = e.target.closest('[data-share-system]');
        if (shareSysBtn) {
          this.animator.stop();
          const payload = this._buildSharePayloadForSystem(shareSysBtn.dataset.shareSystem);
          if (payload) this._openShareModal(payload);
          return;
        }
        const demoBtn = e.target.closest('[data-formation-demo]');
        if (demoBtn) this._playFormationDemo(demoBtn.dataset.formationDemo);
      });
    }

    this.els.togglePjBtn.addEventListener('click', () => {
      this.animator.stop();
      this.store.toggleFlyingGK(this.targetTeam);
      this._toast(`Portero-Jugador alternado (${this.targetTeam === 'home' ? 'Local' : 'Rival'})`);
    });

    if (this.els.addPlayerBtn) {
      this.els.addPlayerBtn.addEventListener('click', () => {
        this.animator.stop();
        const player = this.store.addPlayer(this.targetTeam);
        const label = this.targetTeam === 'home' ? 'Local' : 'Rival';
        this._toast(`Jugador #${player.number} añadido (${label})`);
        if (window.innerWidth <= 1024) this._toggleDrawer(true);
      });
    }

    this.els.addConeBtn.addEventListener('click', () => {
      this.animator.stop();
      this.store.addCone();
      this._toast('Cono añadido (tócalo para mover o eliminar)');
      if (window.innerWidth <= 1024) this._toggleDrawer(true);
    });

    // Barra contextual flotante de ficha seleccionada (jugadores y conos)
    if (this.els.selectionRotLeftBtn) {
      this.els.selectionRotLeftBtn.addEventListener('click', () => {
        if (this.store.state.selectedTokenId) {
          this.store.rotateToken(this.store.state.selectedTokenId, -Math.PI / 4);
        }
      });
    }
    if (this.els.selectionRotRightBtn) {
      this.els.selectionRotRightBtn.addEventListener('click', () => {
        if (this.store.state.selectedTokenId) {
          this.store.rotateToken(this.store.state.selectedTokenId, Math.PI / 4);
        }
      });
    }
    if (this.els.selectionEditBtn) {
      this.els.selectionEditBtn.addEventListener('click', () => {
        const token = this.store.currentFrame.tokens.find((t) => t.id === this.store.state.selectedTokenId);
        if (token && (token.team === 'home' || token.team === 'away')) {
          this._openTokenModal(token);
        }
      });
    }
    if (this.els.selectionDeleteBtn) {
      this.els.selectionDeleteBtn.addEventListener('click', () => {
        const token = this.store.currentFrame.tokens.find((t) => t.id === this.store.state.selectedTokenId);
        if (token && token.team !== 'ball') {
          this.animator.stop();
          this.store.removeToken(token.id);
          this._toast(token.team === 'cone' ? 'Cono eliminado' : `Jugador #${token.number || ''} eliminado`);
        }
      });
    }

    this.els.resetBoardBtn.addEventListener('click', () => {
      this.animator.stop();
      this.activeFormationId = null;
      if (this.els.formationTip) this.els.formationTip.classList.add('hidden');
      this._renderFormations();
      this.store.resetBoard();
      this._toast('Pizarra restablecida');
    });

    if (this.els.saveSystemBtn) {
      this.els.saveSystemBtn.addEventListener('click', () => {
        this.animator.stop();
        this._openSaveSystemModal(this.store.state.title);
      });
    }

    if (this.els.savePlayBtn) {
      this.els.savePlayBtn.addEventListener('click', () => {
        this.animator.stop();
        const saved = this.store.saveCurrentAsPlay({ title: this.store.state.title });
        this._renderPlaybook();
        this._toast(`"${saved.title}" añadida a Jugadas Maestras`);
      });
    }

    // Jugadas maestras (guardadas + precargadas)
    this.els.playbookContainer.addEventListener('click', (e) => {
      const sharePlayBtn = e.target.closest('[data-share-play-id]');
      if (sharePlayBtn) {
        this.animator.stop();
        const payload = this._buildSharePayloadForPlay(
          sharePlayBtn.dataset.sharePlayId,
          sharePlayBtn.dataset.shareIsCustom === '1'
        );
        if (payload) this._openShareModal(payload);
        return;
      }
      const delPlayBtn = e.target.closest('[data-delete-play]');
      if (delPlayBtn) {
        if (this.store.deleteCustomPlay(delPlayBtn.dataset.deletePlay)) {
          this._renderPlaybook();
          this._toast('Jugada eliminada de tu lista');
        }
        return;
      }
      const customCard = e.target.closest('[data-custom-play]');
      if (customCard) {
        this.animator.stop();
        this.store.loadCustomPlay(customCard.dataset.customPlay);
        this._toast(`Jugada cargada: ${this.store.state.title}`);
        if (window.innerWidth <= 1024) this._toggleDrawer(true);
        return;
      }
      const card = e.target.closest('[data-play]');
      if (!card) return;
      this.animator.stop();
      this.store.loadSamplePlay(card.dataset.play);
      this._rememberCatalogShare({ catalogPlayId: card.dataset.play, kind: 'play' });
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

    if (this.els.recordVideoBtn) {
      this.els.recordVideoBtn.addEventListener('click', () => this._handleRecordVideo());
    }
    if (this.els.mobileVideoBtn) {
      this.els.mobileVideoBtn.addEventListener('click', () => {
        if (window.innerWidth <= 1024) this._toggleDrawer(true);
        this._handleRecordVideo();
      });
    }

    this.els.speedSelect.addEventListener('change', (e) => {
      this.store.setPlaybackSpeed(Number(e.target.value));
    });

    this.els.framesStrip.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-frame-index]');
      if (!chip) return;
      this.animator.stop();
      this.store.setFrameIndex(Number(chip.dataset.frameIndex));
    });

    if (this.els.branchesStrip) {
      this.els.branchesStrip.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-branch-index]');
        if (!chip) return;
        this.animator.stop();
        this.store.setBranchIndex(Number(chip.dataset.branchIndex));
      });
    }

    if (this.els.addBranchBtn) {
      this.els.addBranchBtn.addEventListener('click', () => {
        this.animator.stop();
        this._openBranchModal();
      });
    }

    if (this.els.delBranchBtn) {
      this.els.delBranchBtn.addEventListener('click', () => {
        this.animator.stop();
        if (this.store.deleteCurrentBranch()) {
          this._toast('Variante eliminada');
        }
      });
    }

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
    if (this.els.tokenDeleteBtn) {
      this.els.tokenDeleteBtn.addEventListener('click', () => {
        if (!this.editingTokenId) return;
        this.animator.stop();
        this.store.removeToken(this.editingTokenId);
        this._closeModals();
        this._toast('Jugador eliminado');
      });
    }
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

    // Modal nueva rama / variante
    if (this.els.branchCancelBtn) {
      this.els.branchCancelBtn.addEventListener('click', () => this._closeModals());
    }
    if (this.els.branchModal) {
      this.els.branchModal.addEventListener('click', (e) => {
        if (e.target === this.els.branchModal) this._closeModals();
      });
    }
    if (this.els.branchSourceBtns) {
      this.els.branchSourceBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.branchSource;
          this.pendingBranchSource = val === 'current' || val === 'start' ? val : 'initialEnd';
          this.els.branchSourceBtns.forEach((b) => {
            b.classList.toggle('is-active', b.dataset.branchSource === this.pendingBranchSource);
          });
        });
      });
    }
    if (this.els.branchForm) {
      this.els.branchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = this.els.branchNameInput?.value.trim() || '';
        const branch = this.store.addBranch({ name, source: this.pendingBranchSource });
        const fromLabel =
          this.pendingBranchSource === 'current'
            ? 'la fase actual'
            : this.pendingBranchSource === 'initialEnd'
              ? 'el final de la Fase inicial'
              : 'el inicio (Fase 1)';
        this._closeModals();
        this._toast(`${branch.name} creada desde ${fromLabel}: mueve fichas y añade fases`);
      });
    }

    // Modal guardar como Sistema de Juego
    if (this.els.saveSystemCancelBtn) {
      this.els.saveSystemCancelBtn.addEventListener('click', () => this._closeModals());
    }
    if (this.els.saveSystemModal) {
      this.els.saveSystemModal.addEventListener('click', (e) => {
        if (e.target === this.els.saveSystemModal) this._closeModals();
      });
    }
    if (this.els.systemCategoryBtns) {
      this.els.systemCategoryBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          this.pendingSystemCategory = btn.dataset.systemCategory || 'attack';
          this.els.systemCategoryBtns.forEach((b) => {
            b.classList.toggle('is-active', b.dataset.systemCategory === this.pendingSystemCategory);
          });
        });
      });
    }
    if (this.els.saveSystemForm) {
      this.els.saveSystemForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = this.els.systemNameInput?.value.trim() || '';
        const saved = this.store.saveCurrentAsSystem({
          name,
          category: this.pendingSystemCategory,
          team: this.targetTeam,
        });
        this.activeFormationId = saved.id;
        this._renderFormations();
        this._showFormationTip(saved);
        this._closeModals();
        this._toast(`"${saved.name}" añadido a Sistemas de Juego`);
      });
    }

    // Modal de vídeo grabado y compartición
    if (this.els.videoNameInput) {
      this.els.videoNameInput.addEventListener('input', (e) => {
        const val = e.target.value.trim();
        if (val) this.store.setTitle(val);
      });
    }
    if (this.els.videoSavePlayBtn) {
      this.els.videoSavePlayBtn.addEventListener('click', () => {
        const customName = this.els.videoNameInput?.value.trim() || this.store.state.title;
        const saved = this.store.saveCurrentAsPlay({ title: customName });
        this._renderPlaybook();
        this._toast(`"${saved.title}" guardada en Jugadas Maestras`);
      });
    }
    if (this.els.videoSaveSystemBtn) {
      this.els.videoSaveSystemBtn.addEventListener('click', () => {
        const customName = this.els.videoNameInput?.value.trim() || this.store.state.title;
        this._closeVideoModal();
        this._openSaveSystemModal(customName);
      });
    }
    if (this.els.videoCloseBtn) {
      this.els.videoCloseBtn.addEventListener('click', () => this._closeVideoModal());
    }
    if (this.els.videoModal) {
      this.els.videoModal.addEventListener('click', (e) => {
        if (e.target === this.els.videoModal) this._closeVideoModal();
      });
    }
    if (this.els.videoDownloadBtn) {
      this.els.videoDownloadBtn.addEventListener('click', () => {
        const resolved = this._getResolvedVideoExport();
        if (!resolved) return;
        triggerDownload(resolved.url, resolved.filename);
        this._toast(`Vídeo descargado: ${resolved.filename}`);
      });
    }
    if (this.els.videoShareLinkBtn) {
      this.els.videoShareLinkBtn.addEventListener('click', () => {
        const customName = this.els.videoNameInput?.value.trim() || this.store.state.title;
        this._closeVideoModal();
        const payload = this._buildSharePayloadFromCurrentBoard();
        if (customName) payload.title = customName;
        this._openShareModal(payload);
      });
    }
    if (this.els.videoShareBtn) {
      this.els.videoShareBtn.addEventListener('click', async () => {
        const resolved = this._getResolvedVideoExport();
        if (!resolved) return;
        if (resolved.file && typeof navigator.share === 'function') {
          try {
            const shareTitle = resolved.title || 'Jugada de Fútbol Sala';
            const shareData = {
              title: shareTitle,
              text: `${shareTitle} — Pizarra Futsal 40×20m`,
              files: [resolved.file],
            };
            if (!navigator.canShare || navigator.canShare({ files: [resolved.file] })) {
              await navigator.share(shareData);
              this._toast('Vídeo compartido');
              return;
            }
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }
        // Fallback seguro si el navegador no soporta compartir archivos directamente
        triggerDownload(resolved.url, resolved.filename);
        this._toast(`Vídeo descargado (${resolved.filename}): ya puedes enviarlo por WhatsApp`);
      });
    }

    // Modal de compartir (enlace interactivo / WhatsApp / vídeo directo)
    if (this.els.shareCloseBtn) {
      this.els.shareCloseBtn.addEventListener('click', () => this._closeModals());
    }
    if (this.els.shareModal) {
      this.els.shareModal.addEventListener('click', (e) => {
        if (e.target === this.els.shareModal) this._closeModals();
      });
    }
    if (this.els.shareCopyBtn) {
      this.els.shareCopyBtn.addEventListener('click', () => this._copyShareUrl());
    }
    if (this.els.shareWhatsappBtn) {
      this.els.shareWhatsappBtn.addEventListener('click', () => {
        if (!this.activeShareInfo?.url || !this.pendingSharePayload) return;
        const p = this.pendingSharePayload;
        const branchCount = p.branches?.length || 1;
        const frameCount = p.branches?.reduce((acc, b) => acc + (b.frames?.length || 0), 0) || 1;
        const hasInitialBase = p.branches?.[0]?.name === 'Fase inicial';
        const waUrl = buildWhatsAppShareUrl({
          title: p.title,
          url: this.activeShareInfo.url,
          branchCount,
          frameCount,
          kind: p.kind,
          hasInitialBase,
        });
        window.open(waUrl, '_blank', 'noopener');
      });
    }
    if (this.els.shareNativeBtn) {
      this.els.shareNativeBtn.addEventListener('click', async () => {
        if (!this.activeShareInfo?.url || !this.pendingSharePayload || typeof navigator.share !== 'function') return;
        const isSys = this.pendingSharePayload.kind === 'system';
        try {
          await navigator.share({
            title: this.pendingSharePayload.title || 'Pizarra Futsal Altius',
            text: `Te comparto ${isSys ? 'este sistema de juego' : 'esta jugada'}: "${this.pendingSharePayload.title || 'Pizarra Futsal Altius'}"`,
            url: this.activeShareInfo.url,
          });
          this._toast('Enlace compartido');
        } catch (err) {
          if (err && err.name !== 'AbortError') {
            this._copyShareUrl();
          }
        }
      });
    }
    if (this.els.shareRecordVideoBtn) {
      this.els.shareRecordVideoBtn.addEventListener('click', () => {
        const payload = this.pendingSharePayload;
        this._closeModals();
        if (!payload) return;
        if (!payload.isFromBoard) {
          this.animator.stop();
          this.store.loadSequence(payload);
        }
        if (window.innerWidth <= 1024 && !this.els.workspace.classList.contains('drawer-collapsed')) {
          this._toggleDrawer(true);
        }
        this._handleRecordVideo();
      });
    }

    // Banner flotante tras abrir un enlace compartido (#jugada=...)
    if (this.els.sharedBannerPlayBtn) {
      this.els.sharedBannerPlayBtn.addEventListener('click', () => {
        if ((this.store.state.frames?.length || 0) < 2) {
          this._toast('Colocación estática de 1 fase: añade + Fase para animarla');
          return;
        }
        this.animator.start();
      });
    }
    if (this.els.sharedBannerSavePlayBtn) {
      this.els.sharedBannerSavePlayBtn.addEventListener('click', () => {
        this.animator.stop();
        const saved = this.store.saveCurrentAsPlay({ title: this.store.state.title });
        this._renderPlaybook();
        if (this.els.sharedBanner) this.els.sharedBanner.classList.add('hidden');
        this._toast(`"${saved.title}" guardada en Jugadas Maestras`);
      });
    }
    if (this.els.sharedBannerSaveSystemBtn) {
      this.els.sharedBannerSaveSystemBtn.addEventListener('click', () => {
        this.animator.stop();
        if (this.els.sharedBanner) this.els.sharedBanner.classList.add('hidden');
        this._openSaveSystemModal(this.store.state.title, this.sharedPlayCategory || 'attack');
      });
    }
    if (this.els.sharedBannerCloseBtn) {
      this.els.sharedBannerCloseBtn.addEventListener('click', () => {
        if (this.els.sharedBanner) this.els.sharedBanner.classList.add('hidden');
      });
    }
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
          if (token && token.team !== 'ball') {
            this.store.removeToken(selected);
            this._toast(token.team === 'cone' ? 'Cono eliminado' : `Jugador #${token.number || ''} eliminado`);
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

    // Barra de ramas (variantes) visible cuando hay 2 o más ramas
    if (this.els.branchBar && this.els.branchesStrip) {
      const branches = state.branches || [];
      this.els.branchBar.classList.toggle('hidden', branches.length <= 1);
      this.els.branchesStrip.innerHTML = branches
        .map(
          (b, i) => `
        <button
          class="branch-chip ${i === state.currentBranchIndex ? 'is-active' : ''}"
          data-branch-index="${i}"
          type="button"
          role="tab"
          aria-selected="${i === state.currentBranchIndex}"
        >
          <span>${escapeHTML(b.name)} (${b.frames.length})</span>
        </button>
      `
        )
        .join('');
      if (this.els.delBranchBtn) {
        this.els.delBranchBtn.disabled = branches.length <= 1;
      }
    }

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
        <span>${escapeHTML(f.name)}</span>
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

    // Barra contextual de ficha seleccionada (jugadores y conos)
    if (this.els.selectionBar) {
      const selected = state.selectedTokenId
        ? this.store.currentFrame.tokens.find((t) => t.id === state.selectedTokenId)
        : null;
      if (selected && selected.team !== 'ball' && !state.isPlaying) {
        this.els.selectionBar.classList.remove('hidden');
        const isPlayer = selected.team === 'home' || selected.team === 'away';
        this.els.selectionEditBtn.hidden = !isPlayer;
        if (this.els.selectionRotLeftBtn) this.els.selectionRotLeftBtn.hidden = !isPlayer;
        if (this.els.selectionRotRightBtn) this.els.selectionRotRightBtn.hidden = !isPlayer;
        if (isPlayer) {
          const teamName = selected.team === 'home' ? 'Local' : 'Rival';
          const rolePart = selected.role ? ` · ${selected.role}` : '';
          this.els.selectionLabel.textContent = `${teamName} #${selected.number || '?'}${rolePart}`;
        } else {
          this.els.selectionLabel.textContent = 'Cono';
        }
      } else {
        this.els.selectionBar.classList.add('hidden');
      }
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

  _openBranchModal() {
    if (!this.els.branchModal || !this.els.branchNameInput) return;
    const branches = this.store.state.branches || [];
    const hasInitialBase = branches[0]?.name === 'Fase inicial';
    const nextNum = hasInitialBase ? branches.length : branches.length + 1;
    const initialFramesLen = branches[0]?.frames?.length || 1;
    if (branches.length === 1 && this.store.state.currentFrameIndex > 0) {
      this.pendingBranchSource = 'current';
    } else if (initialFramesLen > 1) {
      this.pendingBranchSource = 'initialEnd';
    } else {
      this.pendingBranchSource = 'start';
    }
    if (this.els.branchSourceBtns) {
      this.els.branchSourceBtns.forEach((b) => {
        b.classList.toggle('is-active', b.dataset.branchSource === this.pendingBranchSource);
      });
    }
    this.els.branchNameInput.value = `Variante ${nextNum}`;
    this.els.branchModal.classList.remove('hidden');
    this.els.branchNameInput.focus();
    this.els.branchNameInput.select();
  }

  _openSaveSystemModal(suggestedName = '', defaultCategory = 'attack') {
    if (!this.els.saveSystemModal || !this.els.systemNameInput) return;
    this.pendingSystemCategory = ['attack', 'defense', 'special'].includes(defaultCategory)
      ? defaultCategory
      : 'attack';
    if (this.els.systemCategoryBtns) {
      this.els.systemCategoryBtns.forEach((b) => {
        b.classList.toggle('is-active', b.dataset.systemCategory === this.pendingSystemCategory);
      });
    }
    const cleaned = (suggestedName || '').trim();
    this.els.systemNameInput.value =
      cleaned && cleaned !== 'Pizarra Libre · 40×20m'
        ? cleaned.slice(0, 40)
        : `Mi Sistema ${this.store.customSystems.length + 1}`;
    this.els.saveSystemModal.classList.remove('hidden');
    this.els.systemNameInput.focus();
    this.els.systemNameInput.select();
  }

  _getBoardShareSnapshot() {
    const s = this.store.state;
    return JSON.stringify({
      title: s.title,
      notes: s.notes,
      viewMode: s.viewMode,
      surface: s.surface,
      branches: s.branches,
    });
  }

  _rememberCatalogShare(ref) {
    this.activeCatalogShare = ref;
    this.activeCatalogSnapshot = this._getBoardShareSnapshot();
  }

  _buildSharePayloadFromCurrentBoard() {
    const s = this.store.state;
    const isUnmodifiedCatalog =
      this.activeCatalogShare && this._getBoardShareSnapshot() === this.activeCatalogSnapshot;
    return {
      isFromBoard: true,
      kind: isUnmodifiedCatalog && this.activeCatalogShare.kind === 'system' ? 'system' : 'play',
      ...(isUnmodifiedCatalog ? this.activeCatalogShare : {}),
      title: s.title,
      notes: s.notes,
      viewMode: s.viewMode,
      surface: s.surface,
      branches: s.branches,
      frames: s.frames,
    };
  }

  _buildSharePayloadForPlay(playId, isCustom) {
    const source = isCustom ? this.store.customPlays : SAMPLE_PLAYS;
    const play = source.find((p) => p.id === playId);
    if (!play) return null;
    const branches =
      Array.isArray(play.branches) && play.branches.length > 0
        ? play.branches
        : [{ name: 'Fase inicial', frames: play.frames || [] }];
    return {
      isFromBoard: false,
      kind: 'play',
      ...(!isCustom ? { catalogPlayId: playId } : {}),
      title: play.title,
      notes: play.notes || '',
      viewMode: play.viewMode || 'full',
      surface: play.surface || this.store.state.surface,
      branches,
      frames: branches[0].frames,
    };
  }

  _buildSharePayloadForSystem(systemId) {
    const formation = this.store.getSystemById(systemId);
    if (!formation) return null;
    let demo = getFormationDemo(systemId, this.targetTeam);
    if (!demo && formation.demo) {
      demo = this.targetTeam === 'away' ? mirrorSequence(formation.demo) : formation.demo;
    }
    if (demo) {
      const branches =
        Array.isArray(demo.branches) && demo.branches.length > 0
          ? demo.branches
          : [{ name: 'Fase inicial', frames: demo.frames || [] }];
      return {
        isFromBoard: false,
        kind: 'system',
        ...(!formation.isCustom ? { catalogSystemId: systemId, catalogTeam: this.targetTeam } : {}),
        category: formation.category || 'attack',
        title: demo.title || formation.name,
        notes: demo.notes || formation.tip || formation.description || '',
        viewMode: demo.viewMode || formation.viewMode || 'full',
        surface: this.store.state.surface,
        branches,
        frames: branches[0].frames,
      };
    }
    const seq = this.store.buildSystemPreviewSequence(systemId, this.targetTeam);
    return seq ? { ...seq, isFromBoard: false } : null;
  }

  async _openShareModal(payload) {
    if (!payload || !this.els.shareModal) return;
    this.pendingSharePayload = payload;
    this.activeShareInfo = null;

    const isSystem = payload.kind === 'system';
    const branchCount = payload.branches?.length || 1;
    const totalFrames = payload.branches?.reduce((acc, b) => acc + (b.frames?.length || 0), 0) || 1;
    const hasInitialBase = payload.branches?.[0]?.name === 'Fase inicial';
    const variantNum = hasInitialBase && branchCount > 1 ? branchCount - 1 : branchCount;
    const variantLabel = branchCount > 1 ? `${variantNum} var. · ` : '';

    if (this.els.shareModalTitle) {
      this.els.shareModalTitle.textContent = isSystem ? 'Compartir sistema de juego' : 'Compartir jugada';
    }
    if (this.els.shareModalMeta) {
      this.els.shareModalMeta.textContent = `${payload.title || 'Pizarra Futsal'} · ${variantLabel}${totalFrames} fases`;
    }
    if (this.els.shareUrlInput) {
      this.els.shareUrlInput.value = 'Generando enlace compacto...';
    }
    if (this.els.shareLengthNote) {
      this.els.shareLengthNote.classList.add('hidden');
    }
    if (this.els.shareNativeBtn) {
      this.els.shareNativeBtn.classList.toggle('hidden', typeof navigator.share !== 'function');
    }

    const canRecordVideo = (payload.branches || []).some((b) => (b.frames?.length || 0) >= 2);
    if (this.els.shareRecordVideoBtn) {
      this.els.shareRecordVideoBtn.disabled = !canRecordVideo;
    }
    if (this.els.shareVideoHint) {
      this.els.shareVideoHint.textContent = canRecordVideo
        ? 'Genera el vídeo HD (MP4/WebM) listo para enviarlo por WhatsApp.'
        : 'Este sistema tiene 1 sola fase: añade + Fase para poder grabarlo en vídeo.';
    }

    this.els.shareModal.classList.remove('hidden');

    try {
      const baseUrl = `${window.location.origin}${window.location.pathname}`;
      const info = await buildShareUrl(payload, baseUrl);
      if (this.pendingSharePayload !== payload) return;
      this.activeShareInfo = info;
      if (this.els.shareUrlInput) {
        this.els.shareUrlInput.value = info.url;
      }

      if (info.url.startsWith('https://') && info.url.length > 140) {
        if (this.els.shareLengthNote) {
          this.els.shareLengthNote.textContent = 'Acortando enlace para WhatsApp...';
          this.els.shareLengthNote.classList.remove('hidden');
        }
        const shortened = await shortenShareUrl(info.url);
        if (this.pendingSharePayload !== payload) return;
        if (shortened.shortened) {
          this.activeShareInfo = { ...info, url: shortened.url, longUrl: info.url, shortened: true };
          if (this.els.shareUrlInput) {
            this.els.shareUrlInput.value = shortened.url;
          }
          if (this.els.shareLengthNote) {
            this.els.shareLengthNote.textContent = `Enlace abreviado listo para WhatsApp (${shortened.url.length} caracteres).`;
            this.els.shareLengthNote.classList.remove('hidden');
          }
        } else if (this.els.shareLengthNote) {
          this.els.shareLengthNote.textContent =
            'Enlace extenso: si WhatsApp lo recorta en algún móvil, usa «Compartir vídeo» o el botón «JSON».';
          this.els.shareLengthNote.classList.toggle('hidden', !info.isLong);
        }
      } else if (this.els.shareLengthNote) {
        this.els.shareLengthNote.classList.add('hidden');
      }
    } catch {
      if (this.els.shareUrlInput) {
        this.els.shareUrlInput.value = '';
      }
      this._toast('No se pudo generar el enlace de esta jugada');
    }
  }

  async _copyShareUrl() {
    const url = this.activeShareInfo?.url || this.els.shareUrlInput?.value || '';
    if (!url || !url.startsWith('http')) return;
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied && this.els.shareUrlInput) {
      this.els.shareUrlInput.focus();
      this.els.shareUrlInput.select();
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
    }
    this._toast(
      copied
        ? 'Enlace copiado: ya puedes pegarlo en WhatsApp o abrirlo en tu móvil'
        : 'Selecciona el enlace superior y cópialo manualmente'
    );
  }

  async _loadSharedPlayFromHash() {
    const token = extractShareTokenFromHash(window.location.hash);
    if (!token) return;

    const cleanUrl = `${window.location.pathname}${window.location.search}`;
    const decoded = await decodePlayFromShareToken(token);
    if (typeof history?.replaceState === 'function') {
      history.replaceState(null, '', cleanUrl);
    }

    if (!decoded) {
      this._toast('El enlace compartido no es válido o está incompleto');
      return;
    }

    this.animator.stop();
    this.store.loadSequence(decoded);
    this.sharedPlayCategory = decoded.category || 'attack';

    if (this.els.sharedBanner) {
      const branches = decoded.branches?.length || 1;
      const frames = decoded.branches?.reduce((acc, b) => acc + (b.frames?.length || 0), 0) || 1;
      const isSystem = decoded.kind === 'system';
      const kindLabel = isSystem ? 'Sistema recibido' : 'Jugada recibida';
      if (this.els.sharedBannerTitle) {
        this.els.sharedBannerTitle.textContent = `${kindLabel}: ${decoded.title}`;
      }
      if (this.els.sharedBannerMeta) {
        this.els.sharedBannerMeta.textContent = `${branches > 1 ? `${branches} secuencias · ` : ''}${frames} fases · Guárdala para tenerla siempre en tu móvil`;
      }
      if (this.els.sharedBannerPlayBtn) {
        this.els.sharedBannerPlayBtn.hidden = (this.store.state.frames?.length || 0) < 2;
      }
      this.els.sharedBanner.classList.remove('hidden');
    } else {
      this._toast(`Cargado desde enlace: ${decoded.title}`);
    }
  }

  async _handleRecordVideo() {
    if (this.isRecordingVideo) return;
    const hasPlayable = (this.store.state.branches || []).some((b) => b.frames.length >= 2);
    if (!hasPlayable && this.store.state.frames.length < 2) {
      this._toast('Añade al menos 2 fases (+ Fase) para grabar un vídeo de la jugada');
      return;
    }

    this.animator.stop();
    this.isRecordingVideo = true;
    if (this.els.recordVideoBtn) {
      this.els.recordVideoBtn.disabled = true;
      this.els.recordVideoBtn.classList.add('is-recording');
    }
    if (this.els.recordVideoLabel) {
      this.els.recordVideoLabel.textContent = 'Grabando...';
    }
    this._toast('Grabando vídeo de la jugada...');

    try {
      const result = await recordPlayVideo(this.store, this.coords.isVertical, {
        onProgress: (ratio) => {
          if (this.els.recordVideoLabel) {
            this.els.recordVideoLabel.textContent = `Grabando ${Math.round(ratio * 100)}%`;
          }
        },
      });
      this._openVideoModal(result);
    } catch (err) {
      this._toast(err.message || 'No se pudo grabar el vídeo en este navegador');
    } finally {
      this.isRecordingVideo = false;
      if (this.els.recordVideoBtn) {
        this.els.recordVideoBtn.disabled = false;
        this.els.recordVideoBtn.classList.remove('is-recording');
      }
      if (this.els.recordVideoLabel) {
        this.els.recordVideoLabel.textContent = 'Vídeo';
      }
    }
  }

  _openVideoModal(recorded) {
    this._releaseRecordedVideo();
    this.lastRecordedVideo = recorded;
    if (this.els.videoPreview) {
      this.els.videoPreview.src = recorded.url;
      this.els.videoPreview.play().catch(() => {});
    }
    if (this.els.videoMeta) {
      const dims = this.coords.isVertical ? '720×1280 (Vertical)' : '1280×720 (HD)';
      const secs = (recorded.durationMs / 1000).toFixed(1);
      const sizeKb = Math.max(1, Math.round(recorded.blob.size / 1024));
      const branchPart = recorded.branchCount > 1 ? ` · ${recorded.branchCount} variantes` : '';
      this.els.videoMeta.textContent = `${recorded.ext.toUpperCase()} · ${dims}${branchPart} · ${secs}s · ${sizeKb} KB`;
    }
    if (this.els.videoNameInput) {
      this.els.videoNameInput.value = this.store.state.title || '';
    }
    if (this.els.videoShareBtn) {
      const canNativeShare =
        typeof navigator.share === 'function' &&
        recorded.file &&
        (!navigator.canShare || navigator.canShare({ files: [recorded.file] }));
      this.els.videoShareBtn.textContent = canNativeShare ? 'Compartir (WhatsApp...)' : 'Descargar y compartir';
    }
    if (this.els.videoModal) {
      this.els.videoModal.classList.remove('hidden');
    }
  }

  _getResolvedVideoExport() {
    const rec = this.lastRecordedVideo;
    if (!rec) return null;
    const rawName = (this.els.videoNameInput?.value || this.store.state.title || '').trim();
    const filename = `${slugifyTitle(rawName, 'jugada-futsal')}.${rec.ext}`;
    const file =
      typeof File !== 'undefined'
        ? new File([rec.blob], filename, { type: rec.mimeType })
        : rec.file;
    return { ...rec, title: rawName || 'Jugada de Fútbol Sala', filename, file };
  }

  _closeVideoModal() {
    if (this.els.videoPreview) {
      this.els.videoPreview.pause();
      this.els.videoPreview.removeAttribute('src');
      this.els.videoPreview.load();
    }
    if (this.els.videoModal) {
      this.els.videoModal.classList.add('hidden');
    }
    this._releaseRecordedVideo();
  }

  _releaseRecordedVideo() {
    if (this.lastRecordedVideo?.url) {
      URL.revokeObjectURL(this.lastRecordedVideo.url);
    }
    this.lastRecordedVideo = null;
  }

  _closeModals() {
    this.els.tokenModal.classList.add('hidden');
    this.els.textModal.classList.add('hidden');
    if (this.els.branchModal) this.els.branchModal.classList.add('hidden');
    if (this.els.saveSystemModal) this.els.saveSystemModal.classList.add('hidden');
    if (this.els.shareModal) this.els.shareModal.classList.add('hidden');
    this._closeVideoModal();
    this.editingTokenId = null;
    this.pendingTextWorldPt = null;
    this.pendingSharePayload = null;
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
