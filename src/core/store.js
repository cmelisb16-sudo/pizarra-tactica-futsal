import { createDefaultTokens, FORMATIONS, SAMPLE_PLAYS } from '../config/formations.js';

const STORAGE_KEY = 'pizarra_futsal_40x20_state_v1';
const LIBRARY_STORAGE_KEY = 'pizarra_futsal_40x20_library_v1';
const MAX_HISTORY = 50;

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Almacén de estado reactivo para la pizarra táctica:
 * gestiona fases (keyframes), trazos, herramientas activas,
 * pila Undo/Redo y persistencia automática en localStorage.
 */
export class TacticalStore {
  constructor() {
    this.listeners = new Set();
    this.undoStack = [];
    this.redoStack = [];
    this.library = this._loadLibrary();
    this.state = this._createInitialState();
    this._hydrateFromStorage();
  }

  _loadLibrary() {
    if (typeof localStorage === 'undefined') return { customPlays: [], customSystems: [] };
    try {
      const raw = localStorage.getItem(LIBRARY_STORAGE_KEY);
      if (!raw) return { customPlays: [], customSystems: [] };
      const parsed = JSON.parse(raw);
      return {
        customPlays: Array.isArray(parsed?.customPlays) ? parsed.customPlays : [],
        customSystems: Array.isArray(parsed?.customSystems) ? parsed.customSystems : [],
      };
    } catch {
      return { customPlays: [], customSystems: [] };
    }
  }

  _persistLibrary() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(this.library));
    } catch {
      // Sin espacio o modo privado
    }
  }

  get customPlays() {
    return this.library.customPlays;
  }

  get customSystems() {
    return this.library.customSystems;
  }

  getSystemById(systemId) {
    return FORMATIONS[systemId] || this.library.customSystems.find((s) => s.id === systemId) || null;
  }

  _createInitialState() {
    const initialFrames = [
      {
        id: uid('frame'),
        name: 'Fase 1',
        tokens: createDefaultTokens(),
        drawings: [],
      },
    ];
    return {
      title: 'Pizarra Libre · 40×20m',
      notes: 'Usa las herramientas de la izquierda para dibujar desmarques, pases, conducciones o bloqueos. Añade fases en la barra inferior para animar la jugada.',
      viewMode: 'full',       // 'full' | 'half'
      orientation: 'auto',    // 'auto' | 'vertical' | 'horizontal'
      surface: 'blue',        // 'blue' | 'parquet' | 'green'
      showZones: false,       // Superposición de zonas funcionales y carriles
      showLabels: true,       // Mostrar roles (POR, CIE, ALA, PÍV)
      activeTool: 'select',
      activeColor: '#FACC15',
      strokeWidth: 3,
      selectedTokenId: null,
      playbackSpeed: 1,
      isPlaying: false,
      currentBranchIndex: 0,
      branches: [
        {
          id: uid('branch'),
          name: 'Fase inicial',
          frames: initialFrames,
        },
      ],
      currentFrameIndex: 0,
      frames: initialFrames,
    };
  }

  _normalizeBranches(rawBranches, fallbackFrames) {
    if (Array.isArray(rawBranches) && rawBranches.length > 0) {
      const valid = rawBranches
        .filter((b) => b && Array.isArray(b.frames) && b.frames.length > 0)
        .map((b, idx) => {
          const rawName =
            typeof b.name === 'string' && b.name.trim() ? b.name.trim().slice(0, 36) : `Variante ${idx + 1}`;
          return {
            id: b.id || uid('branch'),
            name: rawName.replace(/^Rama(\s+\d+)$/i, 'Variante$1'),
            frames: deepClone(b.frames),
          };
        });
      if (valid.length > 0) return valid;
    }
    if (Array.isArray(fallbackFrames) && fallbackFrames.length > 0) {
      return [
        {
          id: uid('branch'),
          name: 'Fase inicial',
          frames: deepClone(fallbackFrames),
        },
      ];
    }
    return null;
  }

  _syncActiveFrames() {
    if (!Array.isArray(this.state.branches) || this.state.branches.length === 0) {
      this.state.branches = [
        {
          id: uid('branch'),
          name: 'Fase inicial',
          frames: [
            {
              id: uid('frame'),
              name: 'Fase 1',
              tokens: createDefaultTokens(),
              drawings: [],
            },
          ],
        },
      ];
    }
    const maxB = this.state.branches.length - 1;
    this.state.currentBranchIndex = Math.max(0, Math.min(this.state.currentBranchIndex || 0, maxB));
    const activeBranch = this.state.branches[this.state.currentBranchIndex];
    this.state.frames = activeBranch.frames;
    const maxF = Math.max(0, this.state.frames.length - 1);
    this.state.currentFrameIndex = Math.max(0, Math.min(this.state.currentFrameIndex || 0, maxF));
  }

  _hydrateFromStorage() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      const branches = this._normalizeBranches(saved?.branches, saved?.frames);
      if (saved && branches) {
        this.state = {
          ...this.state,
          ...saved,
          branches,
          isPlaying: false,
          selectedTokenId: null,
        };
        this._syncActiveFrames();
      }
    } catch {
      // Ignorar datos corruptos en localStorage
    }
  }

  _persist() {
    if (typeof localStorage === 'undefined') return;
    try {
      const toSave = {
        title: this.state.title,
        notes: this.state.notes,
        viewMode: this.state.viewMode,
        orientation: this.state.orientation,
        surface: this.state.surface,
        showZones: this.state.showZones,
        showLabels: this.state.showLabels,
        activeColor: this.state.activeColor,
        strokeWidth: this.state.strokeWidth,
        currentBranchIndex: this.state.currentBranchIndex,
        branches: this.state.branches,
        currentFrameIndex: this.state.currentFrameIndex,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch {
      // Sin espacio o modo privado
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(persist = true) {
    if (persist) this._persist();
    for (const fn of this.listeners) {
      fn(this.state);
    }
  }

  get currentBranch() {
    return this.state.branches[this.state.currentBranchIndex];
  }

  get currentFrame() {
    return this.state.frames[this.state.currentFrameIndex];
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }

  get canRedo() {
    return this.redoStack.length > 0;
  }

  /** Guarda una instantánea reversible antes de una mutación táctica */
  pushSnapshot() {
    this.undoStack.push({
      branches: deepClone(this.state.branches),
      currentBranchIndex: this.state.currentBranchIndex,
      currentFrameIndex: this.state.currentFrameIndex,
      title: this.state.title,
      notes: this.state.notes,
    });
    if (this.undoStack.length > MAX_HISTORY) {
      this.undoStack.shift();
    }
    this.redoStack.length = 0;
  }

  undo() {
    if (!this.canUndo) return false;
    this.redoStack.push({
      branches: deepClone(this.state.branches),
      currentBranchIndex: this.state.currentBranchIndex,
      currentFrameIndex: this.state.currentFrameIndex,
      title: this.state.title,
      notes: this.state.notes,
    });
    const prev = this.undoStack.pop();
    this.state.branches = prev.branches;
    this.state.currentBranchIndex = prev.currentBranchIndex ?? 0;
    this.state.currentFrameIndex = prev.currentFrameIndex ?? 0;
    this._syncActiveFrames();
    this.state.title = prev.title;
    this.state.notes = prev.notes;
    this.state.selectedTokenId = null;
    this.notify();
    return true;
  }

  redo() {
    if (!this.canRedo) return false;
    this.undoStack.push({
      branches: deepClone(this.state.branches),
      currentBranchIndex: this.state.currentBranchIndex,
      currentFrameIndex: this.state.currentFrameIndex,
      title: this.state.title,
      notes: this.state.notes,
    });
    const next = this.redoStack.pop();
    this.state.branches = next.branches;
    this.state.currentBranchIndex = next.currentBranchIndex ?? 0;
    this.state.currentFrameIndex = next.currentFrameIndex ?? 0;
    this._syncActiveFrames();
    this.state.title = next.title;
    this.state.notes = next.notes;
    this.state.selectedTokenId = null;
    this.notify();
    return true;
  }

  // --- Ajustes de interfaz y pista ---

  setTool(toolId) {
    this.state.activeTool = toolId;
    this.notify(false);
  }

  setColor(color) {
    this.state.activeColor = color;
    this.notify();
  }

  setStrokeWidth(width) {
    this.state.strokeWidth = Number(width);
    this.notify();
  }

  setViewMode(mode) {
    this.state.viewMode = mode === 'half' ? 'half' : 'full';
    this.notify();
  }

  setOrientation(mode) {
    if (mode === 'vertical' || mode === 'horizontal' || mode === 'auto') {
      this.state.orientation = mode;
      this.notify();
    }
  }

  setSurface(surface) {
    this.state.surface = surface;
    this.notify();
  }

  toggleZones() {
    this.state.showZones = !this.state.showZones;
    this.notify();
  }

  toggleLabels() {
    this.state.showLabels = !this.state.showLabels;
    this.notify();
  }

  setTitle(title) {
    this.state.title = title;
    this.notify();
  }

  setNotes(notes) {
    this.state.notes = notes;
    this.notify();
  }

  setPlaybackSpeed(speed) {
    this.state.playbackSpeed = Number(speed);
    this.notify(false);
  }

  setPlaying(isPlaying) {
    this.state.isPlaying = isPlaying;
    this.notify(false);
  }

  selectToken(tokenId) {
    this.state.selectedTokenId = tokenId;
    this.notify(false);
  }

  // --- Gestión de fichas (jugadores, balón, material) ---

  moveToken(tokenId, x, y, recordSnapshot = false) {
    if (recordSnapshot) this.pushSnapshot();
    const token = this.currentFrame.tokens.find((t) => t.id === tokenId);
    if (!token) return;
    token.x = Number(x.toFixed(2));
    token.y = Number(y.toFixed(2));
    this.notify(recordSnapshot);
  }

  updateTokenMeta(tokenId, { number, role, isGK, isFlyingGK }) {
    this.pushSnapshot();
    const token = this.currentFrame.tokens.find((t) => t.id === tokenId);
    if (!token) return;
    if (typeof number === 'string') token.number = number.slice(0, 3);
    if (typeof role === 'string') token.role = role.toUpperCase().slice(0, 4);
    if (typeof isGK === 'boolean') token.isGK = isGK;
    if (typeof isFlyingGK === 'boolean') token.isFlyingGK = isFlyingGK;
    // Propagar dorsal/rol al mismo jugador en todas las fases para consistencia
    for (const frame of this.state.frames) {
      const sibling = frame.tokens.find((t) => t.id === tokenId);
      if (sibling) {
        sibling.number = token.number;
        sibling.role = token.role;
      }
    }
    this.notify();
  }

  toggleFlyingGK(team = 'home') {
    this.pushSnapshot();
    const gk = this.currentFrame.tokens.find((t) => t.team === team && (t.isGK || t.isFlyingGK));
    if (!gk) return;
    if (gk.isFlyingGK) {
      gk.isFlyingGK = false;
      gk.isGK = true;
      gk.role = 'POR';
      gk.x = team === 'home' ? 2.4 : 37.6;
      gk.y = 10.0;
    } else {
      gk.isFlyingGK = true;
      gk.isGK = false;
      gk.role = 'PJ';
      gk.x = team === 'home' ? 23.0 : 17.0;
      gk.y = 10.0;
    }
    this.notify();
  }

  rotateToken(tokenId, deltaRadians) {
    const token = this.currentFrame.tokens.find((t) => t.id === tokenId);
    if (!token || token.team === 'ball' || token.team === 'cone') return false;
    this.pushSnapshot();
    const base = typeof token.facing === 'number' ? token.facing : (token.team === 'away' ? Math.PI : 0);
    let next = (base + deltaRadians) % (Math.PI * 2);
    if (next < 0) next += Math.PI * 2;
    token.facing = Number(next.toFixed(4));
    this.notify();
    return true;
  }

  addPlayer(team = 'home') {
    this.pushSnapshot();
    const teamKey = team === 'away' ? 'away' : 'home';
    const existing = this.currentFrame.tokens.filter((t) => t.team === teamKey);
    const usedNums = new Set(existing.map((t) => Number(t.number)).filter((n) => Number.isFinite(n) && n > 0));
    let nextNum = 2;
    while (usedNums.has(nextNum)) nextNum += 1;

    const slot = existing.length % 5;
    const baseX = teamKey === 'home' ? 16 : 24;
    const x = Number((baseX + (slot - 2) * 1.3).toFixed(2));
    const y = Number((6 + slot * 2.1).toFixed(2));

    const token = {
      id: uid(teamKey === 'home' ? 'h' : 'a'),
      team: teamKey,
      number: String(nextNum),
      role: 'ALA',
      isGK: false,
      isFlyingGK: false,
      x: Math.max(2, Math.min(38, x)),
      y: Math.max(2, Math.min(18, y)),
    };
    this.currentFrame.tokens.push(token);
    this.state.selectedTokenId = token.id;
    this.notify();
    return token;
  }

  addCone() {
    this.pushSnapshot();
    const offset = (this.currentFrame.tokens.filter((t) => t.team === 'cone').length % 5) * 1.4;
    const token = {
      id: uid('cone'),
      team: 'cone',
      number: '',
      role: 'CONO',
      x: Number((20 + offset - 2.8).toFixed(2)),
      y: 10,
    };
    this.currentFrame.tokens.push(token);
    this.state.selectedTokenId = token.id;
    this.notify();
    return token;
  }

  removeToken(tokenId) {
    if (!tokenId) return false;
    const target = this.currentFrame.tokens.find((t) => t.id === tokenId);
    if (!target || target.team === 'ball') return false;
    this.pushSnapshot();
    this.currentFrame.tokens = this.currentFrame.tokens.filter((t) => t.id !== tokenId);
    if (this.state.selectedTokenId === tokenId) {
      this.state.selectedTokenId = null;
    }
    this.notify();
    return true;
  }

  // --- Sistemas tácticos (Formaciones) ---

  _applyFormationToTokens(tokens, formation, team = 'home') {
    const teamTokens = tokens.filter((t) => t.team === team);
    formation.positions.forEach((pos, idx) => {
      const token = teamTokens[idx];
      if (!token) return;
      token.x = team === 'home' ? pos.x : Number((40 - pos.x).toFixed(2));
      token.y = team === 'home' ? pos.y : Number((20 - pos.y).toFixed(2));
      token.role = pos.role;
      token.isGK = pos.isGK;
      token.isFlyingGK = pos.isFlyingGK;
      const localFacing = typeof pos.facing === 'number' ? pos.facing : 0;
      token.facing =
        team === 'home'
          ? localFacing
          : Number((((Math.PI - localFacing) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
    });

    if (formation.ball && team === 'home') {
      const ball = tokens.find((t) => t.team === 'ball');
      if (ball) {
        ball.x = formation.ball.x;
        ball.y = formation.ball.y;
      }
    }
  }

  buildSystemPreviewSequence(formationId, team = 'home') {
    const formation = this.getSystemById(formationId);
    if (!formation) return null;
    const baseTokens = deepClone(this.currentFrame?.tokens || createDefaultTokens());
    this._applyFormationToTokens(baseTokens, formation, team);
    const frame = { id: uid('frame'), name: 'Colocación base', tokens: baseTokens, drawings: [] };
    return {
      title: `${formation.name}${team === 'away' ? ' (Rival)' : ''}`,
      notes: formation.tip || formation.description || '',
      viewMode: formation.viewMode === 'half' ? 'half' : 'full',
      surface: this.state.surface,
      kind: 'system',
      category: formation.category || 'attack',
      branches: [{ id: uid('branch'), name: 'Fase inicial', frames: [frame] }],
      frames: [frame],
    };
  }

  applyFormation(formationId, team = 'home') {
    const formation = this.getSystemById(formationId);
    if (!formation) return;
    this.pushSnapshot();

    this._applyFormationToTokens(this.currentFrame.tokens, formation, team);

    if (formation.viewMode && team === 'home') {
      this.state.viewMode = formation.viewMode;
    }

    this.notify();
  }

  // --- Biblioteca personal (Jugadas Maestras y Sistemas guardados en la Web App) ---

  saveCurrentAsPlay({ title } = {}) {
    const playTitle =
      typeof title === 'string' && title.trim()
        ? title.trim().slice(0, 64)
        : (this.state.title || 'Mi jugada táctica').trim().slice(0, 64);
    const branches = deepClone(this.state.branches);
    const play = {
      id: uid('uplay'),
      isCustom: true,
      title: playTitle,
      notes: this.state.notes || '',
      viewMode: this.state.viewMode,
      surface: this.state.surface,
      branches,
      frames: branches[0].frames,
      createdAt: new Date().toISOString(),
    };
    this.library.customPlays.unshift(play);
    this._persistLibrary();
    this.notify(false);
    return play;
  }

  loadCustomPlay(playId) {
    const play = this.library.customPlays.find((p) => p.id === playId);
    if (!play) return false;
    this.loadSequence(play);
    return true;
  }

  deleteCustomPlay(playId) {
    const prevLen = this.library.customPlays.length;
    this.library.customPlays = this.library.customPlays.filter((p) => p.id !== playId);
    if (this.library.customPlays.length === prevLen) return false;
    this._persistLibrary();
    this.notify(false);
    return true;
  }

  saveCurrentAsSystem({ name, category = 'attack', description, team = 'home' } = {}) {
    const systemName =
      typeof name === 'string' && name.trim()
        ? name.trim().slice(0, 40)
        : (this.state.title || 'Mi sistema táctico').trim().slice(0, 40);
    const validCategory = ['attack', 'defense', 'special'].includes(category) ? category : 'attack';
    const baseFrame = this.state.branches[0]?.frames[0] || this.currentFrame;
    const targetKey = team === 'away' ? 'away' : 'home';
    const teamTokens = baseFrame.tokens.filter((t) => t.team === targetKey);
    const positions = teamTokens.map((t) => {
      const rawFacing = typeof t.facing === 'number' ? t.facing : (targetKey === 'away' ? Math.PI : 0);
      const facing =
        targetKey === 'home'
          ? rawFacing
          : Number((((Math.PI - rawFacing) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
      return {
        x: targetKey === 'home' ? t.x : Number((40 - t.x).toFixed(2)),
        y: targetKey === 'home' ? t.y : Number((20 - t.y).toFixed(2)),
        role: t.role || 'ALA',
        isGK: Boolean(t.isGK),
        isFlyingGK: Boolean(t.isFlyingGK),
        facing,
      };
    });
    const ballToken = baseFrame.tokens.find((t) => t.team === 'ball');
    const ball = ballToken
      ? {
          x: targetKey === 'home' ? ballToken.x : Number((40 - ballToken.x).toFixed(2)),
          y: targetKey === 'home' ? ballToken.y : Number((20 - ballToken.y).toFixed(2)),
        }
      : null;

    const hasAnimation = this.state.branches.some((b) => Array.isArray(b.frames) && b.frames.length >= 2);
    const demo = hasAnimation
      ? {
          title: systemName,
          notes: this.state.notes || '',
          viewMode: this.state.viewMode,
          branches: deepClone(this.state.branches),
          frames: deepClone(this.state.branches[0].frames),
        }
      : null;

    const desc =
      typeof description === 'string' && description.trim()
        ? description.trim()
        : hasAnimation
          ? 'Sistema propio con movimiento animado guardado.'
          : 'Colocación táctica propia guardada.';

    const system = {
      id: uid('usys'),
      isCustom: true,
      featured: true,
      category: validCategory,
      viewMode: this.state.viewMode,
      name: systemName,
      description: desc,
      tip: this.state.notes ? this.state.notes : desc,
      positions,
      ball,
      demo,
      createdAt: new Date().toISOString(),
    };
    this.library.customSystems.unshift(system);
    this._persistLibrary();
    this.notify(false);
    return system;
  }

  deleteCustomSystem(systemId) {
    const prevLen = this.library.customSystems.length;
    this.library.customSystems = this.library.customSystems.filter((s) => s.id !== systemId);
    if (this.library.customSystems.length === prevLen) return false;
    this._persistLibrary();
    this.notify(false);
    return true;
  }

  // --- Dibujos y trazos tácticos ---

  addDrawing(drawing) {
    this.pushSnapshot();
    const item = { id: uid('draw'), ...drawing };
    this.currentFrame.drawings.push(item);
    this.notify();
    return item;
  }

  removeDrawing(drawingId) {
    const exists = this.currentFrame.drawings.some((d) => d.id === drawingId);
    if (!exists) return;
    this.pushSnapshot();
    this.currentFrame.drawings = this.currentFrame.drawings.filter((d) => d.id !== drawingId);
    this.notify();
  }

  clearDrawings() {
    if (this.currentFrame.drawings.length === 0) return;
    this.pushSnapshot();
    this.currentFrame.drawings = [];
    this.notify();
  }

  resetBoard() {
    this.pushSnapshot();
    const initialFrames = [
      {
        id: uid('frame'),
        name: 'Fase 1',
        tokens: createDefaultTokens(),
        drawings: [],
      },
    ];
    this.state.title = 'Pizarra Libre · 40×20m';
    this.state.notes = '';
    this.state.viewMode = 'full';
    this.state.branches = [
      {
        id: uid('branch'),
        name: 'Fase inicial',
        frames: initialFrames,
      },
    ];
    this.state.currentBranchIndex = 0;
    this.state.currentFrameIndex = 0;
    this._syncActiveFrames();
    this.state.selectedTokenId = null;
    this.notify();
  }

  // --- Gestión de variantes y fases (Playbook / Animación) ---

  setBranchIndex(index) {
    if (index < 0 || index >= this.state.branches.length) return;
    this.state.currentBranchIndex = index;
    this.state.currentFrameIndex = 0;
    this._syncActiveFrames();
    this.state.selectedTokenId = null;
    this.notify();
  }

  addBranch({ name, source = 'initialEnd' } = {}) {
    this.pushSnapshot();
    const initBranch = this.state.branches[0];
    const rootFrame = initBranch?.frames[0] || this.currentFrame;
    const initialEndFrame = initBranch?.frames[initBranch.frames.length - 1] || this.currentFrame;
    const baseFrame =
      source === 'current' ? this.currentFrame : source === 'initialEnd' ? initialEndFrame : rootFrame;
    const hasInitialBase = initBranch?.name === 'Fase inicial';
    const nextNum = hasInitialBase ? this.state.branches.length : this.state.branches.length + 1;
    const branchName = typeof name === 'string' && name.trim() ? name.trim().slice(0, 36) : `Variante ${nextNum}`;
    const newBranch = {
      id: uid('branch'),
      name: branchName,
      frames: [
        {
          id: uid('frame'),
          name: 'Fase 1',
          tokens: deepClone(baseFrame.tokens),
          drawings: [],
        },
      ],
    };
    this.state.branches.push(newBranch);
    this.state.currentBranchIndex = this.state.branches.length - 1;
    this.state.currentFrameIndex = 0;
    this._syncActiveFrames();
    this.state.selectedTokenId = null;
    this.notify();
    return newBranch;
  }

  renameBranch(index, name) {
    const branch = this.state.branches[index];
    if (!branch || typeof name !== 'string' || !name.trim()) return false;
    this.pushSnapshot();
    branch.name = name.trim().slice(0, 36);
    this.notify();
    return true;
  }

  deleteCurrentBranch() {
    if (this.state.branches.length <= 1) return false;
    this.pushSnapshot();
    this.state.branches.splice(this.state.currentBranchIndex, 1);
    this.state.currentBranchIndex = Math.max(0, this.state.currentBranchIndex - 1);
    this.state.currentFrameIndex = 0;
    this._syncActiveFrames();
    this.state.selectedTokenId = null;
    this.notify();
    return true;
  }

  setFrameIndex(index) {
    if (index < 0 || index >= this.state.frames.length) return;
    this.state.currentFrameIndex = index;
    this.state.selectedTokenId = null;
    this.notify();
  }

  addFrame(copyDrawings = false) {
    this.pushSnapshot();
    const base = this.currentFrame;
    const nextNum = this.state.frames.length + 1;
    const newFrame = {
      id: uid('frame'),
      name: `Fase ${nextNum}`,
      tokens: deepClone(base.tokens),
      drawings: copyDrawings ? deepClone(base.drawings) : [],
    };
    this.state.frames.splice(this.state.currentFrameIndex + 1, 0, newFrame);
    this.state.currentFrameIndex += 1;
    this.notify();
  }

  deleteCurrentFrame() {
    if (this.state.frames.length <= 1) return;
    this.pushSnapshot();
    this.state.frames.splice(this.state.currentFrameIndex, 1);
    this.state.currentFrameIndex = Math.max(0, this.state.currentFrameIndex - 1);
    this.notify();
  }

  loadSamplePlay(playId) {
    const play = SAMPLE_PLAYS.find((p) => p.id === playId);
    if (!play) return;
    this.loadSequence(play);
  }

  loadSequence(seq) {
    const branches = this._normalizeBranches(seq?.branches, seq?.frames);
    if (!seq || !branches) return;
    this.pushSnapshot();
    this.state.title = seq.title || this.state.title;
    this.state.notes = seq.notes || '';
    this.state.viewMode = seq.viewMode === 'half' ? 'half' : 'full';
    if (seq.surface === 'blue' || seq.surface === 'parquet' || seq.surface === 'green') {
      this.state.surface = seq.surface;
    }
    this.state.branches = branches;
    this.state.currentBranchIndex = 0;
    this.state.currentFrameIndex = 0;
    this._syncActiveFrames();
    this.state.selectedTokenId = null;
    this.notify();
  }

  exportPlaybookJSON() {
    return JSON.stringify(
      {
        schema: 'pizarra-futsal-40x20/v2',
        exportedAt: new Date().toISOString(),
        title: this.state.title,
        notes: this.state.notes,
        viewMode: this.state.viewMode,
        surface: this.state.surface,
        currentBranchIndex: this.state.currentBranchIndex,
        branches: this.state.branches,
        frames: this.state.frames,
      },
      null,
      2
    );
  }

  importPlaybookJSON(jsonString) {
    const data = JSON.parse(jsonString);
    const branches = this._normalizeBranches(data?.branches, data?.frames);
    if (!data || !branches) {
      throw new Error('Archivo JSON no válido: faltan las fases de la jugada.');
    }
    this.pushSnapshot();
    this.state.title = data.title || 'Jugada importada';
    this.state.notes = data.notes || '';
    if (data.viewMode === 'full' || data.viewMode === 'half') {
      this.state.viewMode = data.viewMode;
    }
    if (data.surface) this.state.surface = data.surface;
    this.state.branches = branches;
    this.state.currentBranchIndex = 0;
    this.state.currentFrameIndex = 0;
    this._syncActiveFrames();
    this.state.selectedTokenId = null;
    this.notify();
  }
}
