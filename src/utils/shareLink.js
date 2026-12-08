import { TACTICAL_COLORS } from '../config/courtSpec.js';
import { FORMATIONS, SAMPLE_PLAYS } from '../config/formations.js';
import { getFormationDemo } from '../config/formationDemos.js';

export const SHARE_HASH_PREFIX = 'jugada=';

const TEAM_TO_CODE = { home: 'h', away: 'a', ball: 'b', cone: 'c' };
const CODE_TO_TEAM = { h: 'home', a: 'away', b: 'ball', c: 'cone' };

const DRAW_TO_CODE = {
  run: 'r',
  pass: 'p',
  dribble: 'd',
  shot: 's',
  screen: 'b',
  freehand: 'f',
  zone: 'z',
  text: 't',
};
const CODE_TO_DRAW = {
  r: 'run',
  p: 'pass',
  d: 'dribble',
  s: 'shot',
  b: 'screen',
  f: 'freehand',
  z: 'zone',
  t: 'text',
};

const SURFACE_TO_CODE = { blue: 'b', parquet: 'p', green: 'g' };
const CODE_TO_SURFACE = { b: 'blue', p: 'parquet', g: 'green' };
const VALID_CATEGORIES = new Set(['attack', 'defense', 'special']);

const r2 = (n) => Math.round(Number(n) * 100) / 100;
const clampX = (n) => Math.max(-4, Math.min(44, r2(Number.isFinite(Number(n)) ? Number(n) : 20)));
const clampY = (n) => Math.max(-4, Math.min(24, r2(Number.isFinite(Number(n)) ? Number(n) : 10)));

function decimatePoints(points, minDist = 0.22) {
  if (!Array.isArray(points) || points.length === 0) return [];
  const flat = [];
  let lastX = null;
  let lastY = null;
  const maxPts = Math.min(points.length, 240);
  for (let i = 0; i < maxPts; i++) {
    const pt = points[i];
    if (!pt || !Number.isFinite(Number(pt.x)) || !Number.isFinite(Number(pt.y))) continue;
    const x = clampX(pt.x);
    const y = clampY(pt.y);
    const isLast = i === maxPts - 1;
    if (lastX === null || isLast || Math.hypot(x - lastX, y - lastY) >= minDist) {
      flat.push(x, y);
      lastX = x;
      lastY = y;
    }
  }
  return flat;
}

function encodeColor(color) {
  const idx = TACTICAL_COLORS.findIndex((c) => c.value.toLowerCase() === String(color || '').toLowerCase());
  return idx >= 0 ? idx : String(color || '#FACC15');
}

function decodeColor(col) {
  if (typeof col === 'number' && Number.isInteger(col) && TACTICAL_COLORS[col]) {
    return TACTICAL_COLORS[col].value;
  }
  if (typeof col === 'string' && /^#[0-9a-f]{3,8}$/i.test(col)) {
    return col;
  }
  return '#FACC15';
}

function packDrawing(d) {
  if (!d || typeof d !== 'object') return null;
  const code = DRAW_TO_CODE[d.type];
  if (!code) return null;
  const col = encodeColor(d.color);
  const width = Math.max(1, Math.min(10, Math.round(Number(d.width) || 3)));

  if (code === 't') {
    return ['t', col, width, clampX(d.x1), clampY(d.y1), String(d.text || '').slice(0, 40)];
  }
  if (code === 'f') {
    const flat = decimatePoints(d.points);
    if (flat.length < 4) return null;
    return ['f', col, width, flat];
  }
  return [code, col, width, clampX(d.x1), clampY(d.y1), clampX(d.x2), clampY(d.y2)];
}

function unpackDrawing(entry, idx) {
  if (!Array.isArray(entry) || entry.length < 4) return null;
  const type = CODE_TO_DRAW[entry[0]];
  if (!type) return null;
  const color = decodeColor(entry[1]);
  const rawWidth = Number(entry[2]);
  const width = Number.isFinite(rawWidth) ? Math.max(1, Math.min(10, rawWidth)) : 3;
  const id = `sh_d_${idx}`;

  if (type === 'text') {
    return {
      id,
      type: 'text',
      color,
      width,
      x1: clampX(entry[3]),
      y1: clampY(entry[4]),
      text: String(entry[5] || '').slice(0, 40),
    };
  }
  if (type === 'freehand') {
    const flat = Array.isArray(entry[3]) ? entry[3] : [];
    const points = [];
    const limit = Math.min(flat.length, 480);
    for (let i = 0; i + 1 < limit; i += 2) {
      points.push({ x: clampX(flat[i]), y: clampY(flat[i + 1]) });
    }
    if (points.length < 2) return null;
    return { id, type: 'freehand', color, width, points };
  }
  if (entry.length < 7) return null;
  return {
    id,
    type,
    color,
    width,
    x1: clampX(entry[3]),
    y1: clampY(entry[4]),
    x2: clampX(entry[5]),
    y2: clampY(entry[6]),
  };
}

/**
 * Empaqueta una jugada o sistema (multi-variante y multi-fase) en un objeto compacto.
 */
export function packPlayData(play) {
  const sourceBranches =
    Array.isArray(play?.branches) && play.branches.length > 0
      ? play.branches
      : Array.isArray(play?.frames) && play.frames.length > 0
        ? [{ name: 'Fase inicial', frames: play.frames }]
        : [];

  if (sourceBranches.length === 0) {
    throw new Error('La jugada no tiene fases para compartir.');
  }

  const dict = [];
  const dictIndex = new Map();

  const registerTokenMeta = (tok, fallbackIdx) => {
    const team = CODE_TO_TEAM[TEAM_TO_CODE[tok.team]] || 'home';
    const teamCode = TEAM_TO_CODE[team];
    const id = String(tok.id || `${teamCode}${fallbackIdx}`).slice(0, 24);
    const number = tok.number == null ? '' : String(tok.number).slice(0, 4);
    const role = tok.role == null ? '' : String(tok.role).slice(0, 6);
    const flags = (tok.isGK ? 1 : 0) | (tok.isFlyingGK ? 2 : 0);
    const key = `${id}|${teamCode}|${number}|${role}|${flags}`;
    if (dictIndex.has(key)) return dictIndex.get(key);
    const idx = dict.length;
    dict.push([id, teamCode, number, role, flags]);
    dictIndex.set(key, idx);
    return idx;
  };

  const branches = sourceBranches.slice(0, 20).map((branch, bIdx) => {
    const bName = String(branch?.name || `Variante ${bIdx + 1}`).trim().slice(0, 36);
    const framesRaw = Array.isArray(branch?.frames) ? branch.frames.slice(0, 40) : [];
    const frames = framesRaw.map((frame, fIdx) => {
      const fName = String(frame?.name || `Fase ${fIdx + 1}`).trim().slice(0, 32);
      const tokensRaw = Array.isArray(frame?.tokens) ? frame.tokens.slice(0, 40) : [];
      const tokens = tokensRaw.map((tok, tIdx) => {
        const metaIdx = registerTokenMeta(tok || {}, tIdx + 1);
        const x = clampX(tok?.x);
        const y = clampY(tok?.y);
        if (typeof tok?.facing === 'number' && Number.isFinite(tok.facing)) {
          const defaultFacing = tok.team === 'away' ? Math.PI : 0;
          if (Math.abs(tok.facing - defaultFacing) >= 0.02) {
            return [metaIdx, x, y, r2(tok.facing)];
          }
        }
        return [metaIdx, x, y];
      });
      const drawingsRaw = Array.isArray(frame?.drawings) ? frame.drawings.slice(0, 120) : [];
      const drawings = drawingsRaw.map(packDrawing).filter(Boolean);
      return [fName, tokens, drawings];
    });
    return [bName, frames];
  });

  const packed = {
    v: 1,
    t: String(play?.title || 'Jugada compartida').trim().slice(0, 64),
    m: play?.viewMode === 'half' ? 'h' : 'f',
    s: SURFACE_TO_CODE[play?.surface] || 'b',
    k: dict,
    b: branches,
  };

  const notes = typeof play?.notes === 'string' ? play.notes.trim().slice(0, 600) : '';
  if (notes) packed.n = notes;
  if (play?.kind === 'system') {
    packed.g = 's';
    if (VALID_CATEGORIES.has(play?.category)) {
      packed.c = play.category;
    }
  }
  return packed;
}

/**
 * Reconstruye y valida un objeto secuencia listo para `store.loadSequence(...)`.
 */
export function unpackPlayData(packed) {
  if (!packed || typeof packed !== 'object' || packed.v !== 1) return null;
  if (!Array.isArray(packed.k) || !Array.isArray(packed.b) || packed.b.length === 0) return null;

  const dict = packed.k.slice(0, 80).map((entry, idx) => {
    if (!Array.isArray(entry) || entry.length < 2) return null;
    const team = CODE_TO_TEAM[entry[1]];
    if (!team) return null;
    const flags = Number(entry[4]) || 0;
    return {
      id: String(entry[0] || `tk_${idx}`).slice(0, 24),
      team,
      number: entry[2] == null ? '' : String(entry[2]).slice(0, 4),
      role: entry[3] == null ? '' : String(entry[3]).slice(0, 6),
      isGK: Boolean(flags & 1),
      isFlyingGK: Boolean(flags & 2),
    };
  });
  if (dict.some((item) => item === null)) return null;

  let drawCounter = 0;
  const branches = [];
  for (let bIdx = 0; bIdx < Math.min(packed.b.length, 20); bIdx++) {
    const rawBranch = packed.b[bIdx];
    if (!Array.isArray(rawBranch) || !Array.isArray(rawBranch[1]) || rawBranch[1].length === 0) continue;
    const branchName = String(rawBranch[0] || `Variante ${bIdx + 1}`).trim().slice(0, 36) || `Variante ${bIdx + 1}`;
    const frames = [];
    for (let fIdx = 0; fIdx < Math.min(rawBranch[1].length, 40); fIdx++) {
      const rawFrame = rawBranch[1][fIdx];
      if (!Array.isArray(rawFrame) || !Array.isArray(rawFrame[1])) continue;
      const frameName = String(rawFrame[0] || `Fase ${fIdx + 1}`).trim().slice(0, 32) || `Fase ${fIdx + 1}`;
      const tokens = [];
      for (const tokEntry of rawFrame[1].slice(0, 40)) {
        if (!Array.isArray(tokEntry) || tokEntry.length < 3) continue;
        const meta = dict[tokEntry[0]];
        if (!meta) continue;
        const tok = {
          ...meta,
          x: clampX(tokEntry[1]),
          y: clampY(tokEntry[2]),
        };
        if (typeof tokEntry[3] === 'number' && Number.isFinite(tokEntry[3])) {
          tok.facing = tokEntry[3];
        }
        tokens.push(tok);
      }
      if (tokens.length === 0) continue;

      const drawings = [];
      const rawDrawings = Array.isArray(rawFrame[2]) ? rawFrame[2].slice(0, 120) : [];
      for (const dEntry of rawDrawings) {
        const d = unpackDrawing(dEntry, ++drawCounter);
        if (d) drawings.push(d);
      }
      frames.push({ id: `sh_f_${bIdx}_${fIdx}`, name: frameName, tokens, drawings });
    }
    if (frames.length > 0) {
      branches.push({ id: `sh_b_${bIdx}`, name: branchName, frames });
    }
  }

  if (branches.length === 0) return null;

  return {
    title: String(packed.t || 'Jugada compartida').trim().slice(0, 64) || 'Jugada compartida',
    notes: typeof packed.n === 'string' ? packed.n.slice(0, 600) : '',
    viewMode: packed.m === 'h' ? 'half' : 'full',
    surface: CODE_TO_SURFACE[packed.s] || 'blue',
    kind: packed.g === 's' ? 'system' : 'play',
    category: VALID_CATEGORIES.has(packed.c) ? packed.c : 'attack',
    branches,
    frames: branches[0].frames,
  };
}

function bytesToBase64Url(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, chunk);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url) {
  if (typeof b64url !== 'string' || !/^[A-Za-z0-9_-]+$/.test(b64url)) {
    throw new Error('Base64url inválido');
  }
  let base64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4 !== 0) base64 += '=';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function runByteStreamTransform(bytes, stream) {
  const writer = stream.writable.getWriter();
  const writePromise = writer.write(bytes).then(() => writer.close());
  const chunks = [];
  const reader = stream.readable.getReader();
  let totalLen = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value && value.byteLength > 0) {
      chunks.push(value);
      totalLen += value.byteLength;
      if (totalLen > 1_000_000) {
        throw new Error('Carga útil demasiado grande');
      }
    }
  }
  await writePromise;
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Codifica y comprime (deflate-raw + base64url) una jugada para incrustarla en un enlace URL.
 * Si corresponde sin cambios a una jugada o sistema oficial del catálogo, genera un enlace ultracorto.
 */
export async function encodePlayToShareToken(play, { useCompression = true } = {}) {
  if (play?.catalogPlayId && SAMPLE_PLAYS.some((p) => p.id === play.catalogPlayId)) {
    return `p.${play.catalogPlayId}`;
  }
  if (play?.catalogSystemId && FORMATIONS[play.catalogSystemId]) {
    const teamCode = play.catalogTeam === 'away' ? 'a' : 'h';
    return `s.${play.catalogSystemId}.${teamCode}`;
  }
  const packed = packPlayData(play);
  const rawBytes = new TextEncoder().encode(JSON.stringify(packed));
  if (useCompression && typeof CompressionStream === 'function') {
    const compressed = await runByteStreamTransform(rawBytes, new CompressionStream('deflate-raw'));
    return `z1.${bytesToBase64Url(compressed)}`;
  }
  return `j1.${bytesToBase64Url(rawBytes)}`;
}

/**
 * Decodifica un token de enlace compartido (`p.*`, `s.*`, `z1.*` o `j1.*`). Devuelve `null` si está corrupto.
 */
export async function decodePlayFromShareToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  try {
    const trimmed = token.trim();
    const dotIdx = trimmed.indexOf('.');
    const prefix = trimmed.slice(0, dotIdx);
    const payload = trimmed.slice(dotIdx + 1);

    if (prefix === 'p') {
      const sample = SAMPLE_PLAYS.find((p) => p.id === payload);
      if (!sample) return null;
      const branches =
        Array.isArray(sample.branches) && sample.branches.length > 0
          ? JSON.parse(JSON.stringify(sample.branches))
          : [{ id: 'sh_b_0', name: 'Fase inicial', frames: JSON.parse(JSON.stringify(sample.frames || [])) }];
      return {
        title: sample.title,
        notes: sample.notes || '',
        viewMode: sample.viewMode === 'half' ? 'half' : 'full',
        surface: 'blue',
        kind: 'play',
        category: 'attack',
        branches,
        frames: branches[0].frames,
      };
    }

    if (prefix === 's') {
      const lastDot = payload.lastIndexOf('.');
      const sysId = lastDot > 0 ? payload.slice(0, lastDot) : payload;
      const teamCode = lastDot > 0 ? payload.slice(lastDot + 1) : 'h';
      const formation = FORMATIONS[sysId];
      if (!formation) return null;
      const team = teamCode === 'a' ? 'away' : 'home';
      const demo = getFormationDemo(sysId, team);
      if (!demo) return null;
      const branches =
        Array.isArray(demo.branches) && demo.branches.length > 0
          ? JSON.parse(JSON.stringify(demo.branches))
          : [{ id: 'sh_b_0', name: 'Fase inicial', frames: JSON.parse(JSON.stringify(demo.frames || [])) }];
      return {
        title: demo.title || formation.name,
        notes: demo.notes || formation.tip || formation.description || '',
        viewMode: demo.viewMode === 'half' ? 'half' : 'full',
        surface: 'blue',
        kind: 'system',
        category: formation.category || 'attack',
        branches,
        frames: branches[0].frames,
      };
    }

    const rawBytes = base64UrlToBytes(payload);

    let jsonBytes;
    if (prefix === 'z1') {
      if (typeof DecompressionStream !== 'function') return null;
      jsonBytes = await runByteStreamTransform(rawBytes, new DecompressionStream('deflate-raw'));
    } else if (prefix === 'j1') {
      jsonBytes = rawBytes;
    } else {
      return null;
    }

    const parsed = JSON.parse(new TextDecoder().decode(jsonBytes));
    return unpackPlayData(parsed);
  } catch {
    return null;
  }
}

/**
 * Extrae el token de jugada de un fragmento URL `#jugada=...`.
 */
export function extractShareTokenFromHash(hash) {
  if (typeof hash !== 'string' || !hash) return null;
  const clean = hash.startsWith('#') ? hash.slice(1) : hash;
  for (const part of clean.split('&')) {
    if (part.startsWith(SHARE_HASH_PREFIX)) {
      const value = part.slice(SHARE_HASH_PREFIX.length);
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return null;
}

/**
 * Construye el enlace completo compartible con fragmento `#jugada=...`.
 */
export async function buildShareUrl(play, baseUrl) {
  const cleanBase = String(baseUrl || '').split('#')[0];
  const token = await encodePlayToShareToken(play);
  const url = `${cleanBase}#${SHARE_HASH_PREFIX}${token}`;
  return {
    url,
    token,
    length: url.length,
    isLong: url.length > 6500,
  };
}

/**
 * Construye el enlace directo a WhatsApp (`wa.me`) con mensaje descriptivo en español.
 */
export function buildWhatsAppShareUrl({
  title,
  url,
  branchCount = 1,
  frameCount = 1,
  kind = 'play',
  hasInitialBase = false,
}) {
  const isSystem = kind === 'system';
  const intro = isSystem ? 'Te comparto este sistema de juego:' : 'Te comparto esta jugada:';
  const openLine = isSystem
    ? 'Ábrelo directamente en Pizarra Futsal Altius:'
    : 'Ábrela directamente en Pizarra Futsal Altius:';

  let detail = '';
  if (branchCount > 1 && hasInitialBase) {
    const vCount = branchCount - 1;
    detail = ` (Fase inicial + ${vCount} ${vCount === 1 ? 'variante' : 'variantes'})`;
  } else if (branchCount > 1) {
    detail = ` (${branchCount} variantes)`;
  } else if (frameCount > 1) {
    detail = ` (${frameCount} fases)`;
  }

  const cleanTitle = (title || 'Pizarra Fútbol Sala').trim();
  const message = `📋 ${intro} *${cleanTitle}*${detail}\n\n${openLine}\n${url}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

const shortUrlCache = new Map();

/**
 * Acorta enlaces largos HTTPS mediante spoo.me (CORS abierto y conservación de #fragmento),
 * devolviendo silenciosamente la URL original si no hay conexión o la API falla.
 */
export async function shortenShareUrl(longUrl, { fetchImpl = globalThis.fetch, timeoutMs = 4500 } = {}) {
  if (typeof longUrl !== 'string' || !longUrl.startsWith('https://') || longUrl.length <= 140) {
    return { url: longUrl, shortened: false };
  }
  if (shortUrlCache.has(longUrl)) {
    return { url: shortUrlCache.get(longUrl), shortened: true };
  }
  if (typeof fetchImpl !== 'function') {
    return { url: longUrl, shortened: false };
  }

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl('https://spoo.me/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: `url=${encodeURIComponent(longUrl)}`,
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!res || !res.ok) {
      return { url: longUrl, shortened: false };
    }
    const data = await res.json();
    const rawShort = typeof data?.short_url === 'string' ? data.short_url.trim() : '';
    if (!/^https?:\/\/spoo\.me\/[A-Za-z0-9_-]+$/i.test(rawShort)) {
      return { url: longUrl, shortened: false };
    }
    const shortHttps = rawShort.replace(/^http:/i, 'https:');
    shortUrlCache.set(longUrl, shortHttps);
    return { url: shortHttps, shortened: true };
  } catch {
    return { url: longUrl, shortened: false };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
