import test from 'node:test';
import assert from 'node:assert/strict';

import { COURT_SPEC } from '../src/config/courtSpec.js';
import { FORMATIONS, SAMPLE_PLAYS } from '../src/config/formations.js';
import { getFormationDemo, mirrorSequence } from '../src/config/formationDemos.js';
import { CoordinateSystem } from '../src/core/coordinateSystem.js';
import { TacticalStore } from '../src/core/store.js';
import { interpolateTokens } from '../src/core/animator.js';
import { slugifyTitle } from '../src/utils/io.js';
import {
  encodePlayToShareToken,
  decodePlayFromShareToken,
  extractShareTokenFromHash,
  buildShareUrl,
  buildWhatsAppShareUrl,
  shortenShareUrl,
} from '../src/utils/shareLink.js';
import { hitTestToken } from '../src/canvas/tokenRenderer.js';
import { hitTestDrawing } from '../src/canvas/drawingRenderer.js';

test('COURT_SPEC cumple medidas reglamentarias FIFA / RFEF 40x20m', () => {
  assert.equal(COURT_SPEC.length, 40);
  assert.equal(COURT_SPEC.width, 20);
  assert.equal(COURT_SPEC.goalWidth, 3.0);
  assert.equal(COURT_SPEC.penaltyRadius, 6.0);
  assert.equal(COURT_SPEC.penaltySpotDist, 6.0);
  assert.equal(COURT_SPEC.secondPenaltyDist, 10.0);
  assert.equal(COURT_SPEC.centerCircleRadius, 3.0);
});

test('CoordinateSystem convierte metros <-> píxeles con precisión bidireccional', () => {
  const coords = new CoordinateSystem();
  coords.update(1200, 650, 2, 'full');

  const centerScreen = coords.worldToScreen(20, 10);
  const backToWorld = coords.screenToWorld(centerScreen.x, centerScreen.y);

  assert.ok(Math.abs(backToWorld.x - 20) < 1e-6);
  assert.ok(Math.abs(backToWorld.y - 10) < 1e-6);

  // En contenedores limitados por anchura (p.ej. tablet/800x700), media pista amplía la escala
  coords.update(800, 700, 2, 'full');
  const fullScale = coords.scale;
  coords.update(800, 700, 2, 'half');
  assert.ok(coords.scale > fullScale);

  const penSpot = coords.worldToScreen(34, 10);
  const backPen = coords.screenToWorld(penSpot.x, penSpot.y);
  assert.ok(Math.abs(backPen.x - 34) < 1e-6);
  assert.ok(Math.abs(backPen.y - 10) < 1e-6);

  // Modo automático en pantalla móvil vertical (390x640): debe activar orientación vertical
  coords.update(390, 640, 2, 'full', 'auto');
  assert.equal(coords.isVertical, true);
  // Portería rival (x=40) arriba (menor Y de pantalla) y portería local (x=0) abajo
  const topGoal = coords.worldToScreen(40, 10);
  const botGoal = coords.worldToScreen(0, 10);
  assert.ok(topGoal.y < botGoal.y, 'En vertical el ataque (x=40) debe quedar en la parte superior');
  // Banda izquierda (y=0) a la izquierda y banda derecha (y=20) a la derecha
  const leftWing = coords.worldToScreen(20, 0);
  const rightWing = coords.worldToScreen(20, 20);
  assert.ok(leftWing.x < rightWing.x, 'En vertical la banda izquierda (y=0) debe quedar a la izquierda');
  // Precisión bidireccional en vertical (incluyendo media pista)
  const vPt = coords.worldToScreen(28.5, 4.2);
  const vBack = coords.screenToWorld(vPt.x, vPt.y);
  assert.ok(Math.abs(vBack.x - 28.5) < 1e-6);
  assert.ok(Math.abs(vBack.y - 4.2) < 1e-6);

  coords.update(390, 640, 2, 'half', 'vertical');
  assert.equal(coords.isVertical, true);
  const hvPt = coords.worldToScreen(34, 10);
  const hvBack = coords.screenToWorld(hvPt.x, hvPt.y);
  assert.ok(Math.abs(hvBack.x - 34) < 1e-6);
  assert.ok(Math.abs(hvBack.y - 10) < 1e-6);
});

test('TacticalStore gestiona Undo/Redo, sistemas reflejados para el rival y fases', () => {
  const store = new TacticalStore();
  const initialTokens = store.currentFrame.tokens.length;
  assert.equal(initialTokens, 11); // 5 local + 5 rival + 1 balón

  // Añadir dibujo y deshacer/rehacer
  store.addDrawing({ type: 'pass', color: '#FACC15', width: 3, x1: 12, y1: 10, x2: 20, y2: 4 });
  assert.equal(store.currentFrame.drawings.length, 1);
  assert.equal(store.canUndo, true);

  store.undo();
  assert.equal(store.currentFrame.drawings.length, 0);
  assert.equal(store.canRedo, true);

  store.redo();
  assert.equal(store.currentFrame.drawings.length, 1);

  // Aplicar formación 3-1 al equipo rival (espejado sobre 40m, pívot mirando a sus compañeros -> facing 0)
  store.applyFormation('3-1', 'away');
  const awayGK = store.currentFrame.tokens.find((t) => t.id === 'a1');
  const awayPivot = store.currentFrame.tokens.find((t) => t.id === 'a5');
  assert.ok(awayGK.x > 35, 'El portero rival debe situarse en la portería derecha (x > 35m)');
  assert.ok(Math.abs(awayGK.facing - Math.PI) < 1e-4, 'Portero rival mira hacia la portería local (PI)');
  assert.ok(Math.abs(awayPivot.facing - 0) < 1e-4, 'Pívot rival en 3-1 mira hacia sus compañeros (0)');

  // Girar orientación de mirada de un jugador
  assert.equal(store.rotateToken('h2', Math.PI / 4), true);
  const rotatedCie = store.currentFrame.tokens.find((t) => t.id === 'h2');
  assert.ok(Math.abs(rotatedCie.facing - Math.PI / 4) < 1e-3);
  assert.equal(store.rotateToken('ball', Math.PI / 4), false);

  // Alternar Portero-Jugador 5v4
  store.toggleFlyingGK('home');
  const homePJ = store.currentFrame.tokens.find((t) => t.id === 'h1');
  assert.equal(homePJ.isFlyingGK, true);
  assert.equal(homePJ.role, 'PJ');

  // Añadir / eliminar jugadores y conos (protegiendo siempre el balón)
  const newPlayer = store.addPlayer('home');
  assert.equal(newPlayer.team, 'home');
  assert.equal(store.state.selectedTokenId, newPlayer.id);
  const newCone = store.addCone();
  assert.equal(newCone.team, 'cone');
  assert.equal(store.state.selectedTokenId, newCone.id);
  assert.equal(store.removeToken(newCone.id), true);
  assert.equal(store.removeToken(newPlayer.id), true);
  assert.equal(store.removeToken('ball'), false);

  // Gestión de fases
  store.addFrame(false);
  assert.equal(store.state.frames.length, 2);
  assert.equal(store.state.currentFrameIndex, 1);
  assert.equal(store.currentFrame.drawings.length, 0);

  // Exportar e importar JSON (incluyendo múltiples ramas y compatibilidad con formato antiguo)
  const exported = store.exportPlaybookJSON();
  const store2 = new TacticalStore();
  store2.importPlaybookJSON(exported);
  assert.equal(store2.state.frames.length, 2);

  // Variantes desde Fase inicial: añadir Fase 2 en Fase inicial y crear Variante 1 desde el final de Fase inicial
  assert.equal(store.state.branches[0].name, 'Fase inicial');
  store.setBranchIndex(0);
  store.moveToken('h2', 14.5, 9.0, true);
  store.addFrame(false);
  store.moveToken('h2', 22.5, 4.5, true);
  store.addDrawing({ type: 'run', color: '#38BDF8', width: 3, x1: 12, y1: 10, x2: 20, y2: 5 });
  const branch2 = store.addBranch({ source: 'initialEnd' });
  assert.equal(store.state.branches.length, 2);
  assert.equal(store.state.currentBranchIndex, 1);
  assert.equal(branch2.name, 'Variante 1', 'Tras Fase inicial, la primera variante se numera como Variante 1');
  assert.equal(store.currentFrame.drawings.length, 0, 'La nueva variante empieza limpia sin flechas previas');
  assert.equal(store.state.frames.length, 1);
  const initialEndH2 = store.state.branches[0].frames[store.state.branches[0].frames.length - 1].tokens.find((t) => t.id === 'h2');
  const b2H2 = store.currentFrame.tokens.find((t) => t.id === 'h2');
  assert.equal(b2H2.x, initialEndH2.x, 'Variante desde final de Fase inicial conserva última colocación');
  store.addFrame(false);
  assert.equal(store.state.frames.length, 2);

  // Variante 2 desde fase actual
  store.moveToken('h3', 31.0, 15.0, true);
  const branch3 = store.addBranch({ name: 'Variante 2 · Actual', source: 'current' });
  assert.equal(branch3.name, 'Variante 2 · Actual');
  assert.equal(store.state.branches.length, 3);
  assert.equal(store.currentFrame.tokens.find((t) => t.id === 'h3').x, 31.0);

  // Exportar/importar JSON con 3 secuencias (Fase inicial + 2 variantes)
  const multiJson = store.exportPlaybookJSON();
  const storeMulti = new TacticalStore();
  storeMulti.importPlaybookJSON(multiJson);
  assert.equal(storeMulti.state.branches.length, 3);
  assert.equal(storeMulti.state.branches[1].name, 'Variante 1');
  assert.equal(storeMulti.state.branches[2].name, 'Variante 2 · Actual');

  // Importar JSON legado (solo frames sin branches)
  const legacyJson = JSON.stringify({ title: 'Legada', frames: store.state.branches[0].frames });
  storeMulti.importPlaybookJSON(legacyJson);
  assert.equal(storeMulti.state.branches.length, 1);
  assert.equal(storeMulti.state.branches[0].name, 'Fase inicial');

  // Secuencia de previsualización para sistema estático
  const sysSeq = store.buildSystemPreviewSequence('3-1', 'away');
  assert.equal(sysSeq?.kind, 'system');
  assert.equal(sysSeq?.branches[0]?.frames?.length, 1);

  // Cambiar, eliminar rama y comprobar Undo/Redo
  assert.equal(store.deleteCurrentBranch(), true);
  assert.equal(store.state.branches.length, 2);
  store.setBranchIndex(0);
  assert.equal(store.state.currentBranchIndex, 0);
  assert.equal(store.state.frames, store.state.branches[0].frames);
  assert.equal(store.undo(), true);
  assert.equal(store.state.branches.length, 3);
  assert.equal(store.redo(), true);
  assert.equal(store.state.branches.length, 2);

  // slugifyTitle genera nombres de fichero limpios sin acentos ni símbolos
  assert.equal(slugifyTitle('Salida 3-1 · Paralela al Pívot!'), 'salida-3-1-paralela-al-pivot');
  assert.equal(slugifyTitle('', 'jugada-futsal'), 'jugada-futsal');

  // Guardar jugada propia en Jugadas Maestras y sistema propio (con demo animada) en Sistemas de Juego
  const savedPlay = store.saveCurrentAsPlay({ title: 'Mi Jugada Personal' });
  assert.equal(store.customPlays.length, 1);
  assert.equal(savedPlay.branches.length, 2);
  store.resetBoard();
  assert.equal(store.loadCustomPlay(savedPlay.id), true);
  assert.equal(store.state.title, 'Mi Jugada Personal');
  assert.equal(store.state.branches.length, 2);
  assert.equal(store.deleteCustomPlay(savedPlay.id), true);
  assert.equal(store.customPlays.length, 0);

  const savedSystem = store.saveCurrentAsSystem({ name: 'Mi Rombo Especial', category: 'defense' });
  assert.equal(store.customSystems.length, 1);
  assert.equal(savedSystem.category, 'defense');
  assert.equal(savedSystem.featured, true);
  assert.ok(savedSystem.demo && savedSystem.demo.branches.length === 2, 'Sistema propio conserva animación multi-variante');
  const mirroredCustom = mirrorSequence(savedSystem.demo);
  assert.ok(mirroredCustom && mirroredCustom.title.includes('(Rival)'));
  store.applyFormation(savedSystem.id, 'away');
  assert.equal(store.deleteCustomSystem(savedSystem.id), true);
  assert.equal(store.customSystems.length, 0);
});

test('interpolateTokens interpola suavemente las posiciones entre fases', () => {
  const from = [{ id: 'h2', x: 10, y: 5, role: 'CIE', isGK: false, isFlyingGK: false }];
  const to = [{ id: 'h2', x: 30, y: 15, role: 'CIE', isGK: false, isFlyingGK: false }];

  const mid = interpolateTokens(from, to, 0.5);
  assert.equal(mid[0].x, 20);
  assert.equal(mid[0].y, 10);

  const end = interpolateTokens(from, to, 1);
  assert.equal(end[0].x, 30);
  assert.equal(end[0].y, 15);
});

test('hitTestToken y hitTestDrawing detectan fichas y trazos en metros', () => {
  const tokens = [
    { id: 'h2', team: 'home', x: 14, y: 10 },
    { id: 'ball', team: 'ball', x: 14.3, y: 10 },
  ];
  // El balón tiene prioridad si está encima/muy próximo al jugador
  const hitBall = hitTestToken({ x: 14.3, y: 10 }, tokens);
  assert.equal(hitBall?.id, 'ball');

  // En móvil (escala pequeña + radio táctil mínimo 22px) facilita agarrar el balón cerca
  const touchHit = hitTestToken({ x: 15.5, y: 10 }, [{ id: 'ball', team: 'ball', x: 14.3, y: 10 }], {
    scale: 14,
    minScreenRadiusPx: 22,
  });
  assert.equal(touchHit?.id, 'ball');

  const drawings = [
    { id: 'd1', type: 'pass', x1: 10, y1: 10, x2: 20, y2: 10 },
    { id: 'd2', type: 'zone', x1: 25, y1: 5, x2: 30, y2: 12 },
  ];
  assert.equal(hitTestDrawing({ x: 15, y: 10.2 }, drawings)?.id, 'd1');
  assert.equal(hitTestDrawing({ x: 27, y: 8 }, drawings)?.id, 'd2');
  assert.equal(hitTestDrawing({ x: 2, y: 2 }, drawings), null);
});

test('FORMATIONS, getFormationDemo y SAMPLE_PLAYS contienen catálogo amplio y coordenadas válidas', () => {
  const formations = Object.values(FORMATIONS);
  assert.ok(formations.length >= 20, 'Debe incluir al menos 20 sistemas de juego');
  const featured = formations.filter((f) => f.featured);
  assert.equal(featured.length, 8, 'Debe destacar los 8 sistemas principales de base (Rombo, Cuadrado, Portero-Jugador, Rotación de 2 y 3)');

  for (const f of formations) {
    assert.ok(['attack', 'defense', 'special'].includes(f.category), `Categoría válida en ${f.id}`);
    assert.equal(f.positions.length, 5, `${f.id} debe definir 5 jugadores`);
    for (const p of f.positions) {
      assert.ok(p.x >= 0 && p.x <= 40 && p.y >= 0 && p.y <= 20, `Posición dentro de 40x20m en ${f.id}`);
    }
    const demoHome = getFormationDemo(f.id, 'home');
    assert.ok(demoHome && demoHome.frames.length >= 2, `Demo animada válida (Local) para ${f.id}`);
    const demoAway = getFormationDemo(f.id, 'away');
    assert.ok(demoAway && demoAway.frames.length === demoHome.frames.length, `Demo espejada válida (Rival) para ${f.id}`);
  }
  assert.ok(SAMPLE_PLAYS.length >= 11, 'Debe incluir al menos 11 jugadas maestras incluyendo Variantes Corte de Ala');
  assert.equal(SAMPLE_PLAYS[0].id, 'play-variantes-corte-ala-usuario');
  assert.equal(SAMPLE_PLAYS[0].branches.length, 4);
  assert.equal(SAMPLE_PLAYS[0].branches[0].name, 'Fase inicial');
});

test('shareLink codifica y decodifica jugadas multi-variante con compresión URL-safe', async () => {
  const play = {
    kind: 'system',
    category: 'special',
    title: 'Variantes corte de ala · Pívot y Cañón ñ',
    notes: 'Salimos con portero -> cierre -> V1 pared, V2 paralela, V3 pívot.',
    viewMode: 'full',
    surface: 'parquet',
    branches: [
      {
        name: 'Fase inicial',
        frames: [
          {
            name: 'Fase 1',
            tokens: [
              { id: 'h1', team: 'home', number: '1', role: 'PJ', isGK: false, isFlyingGK: true, x: 18.234, y: 10.111, facing: 0.42 },
              { id: 'cone1', team: 'cone', number: '', role: 'CONO', x: 24.5, y: 8.2 },
              { id: 'ball', team: 'ball', number: '', role: 'BALÓN', x: 19.0, y: 10.0 },
            ],
            drawings: [
              { type: 'run', color: '#38BDF8', width: 3, x1: 18.2, y1: 10.1, x2: 26.4, y2: 3.5 },
              { type: 'pass', color: '#FACC15', width: 3, x1: 19.0, y1: 10.0, x2: 28.1, y2: 16.2 },
              { type: 'dribble', color: '#FB923C', width: 4, x1: 15.0, y1: 4.0, x2: 22.0, y2: 5.0 },
              { type: 'shot', color: '#FB7185', width: 5, x1: 31.0, y1: 12.0, x2: 39.8, y2: 10.2 },
              { type: 'screen', color: '#4ADE80', width: 3, x1: 27.0, y1: 9.0, x2: 28.0, y2: 12.0 },
              { type: 'zone', color: '#38BDF8', width: 2, x1: 25.0, y1: 13.0, x2: 33.0, y2: 18.0 },
              { type: 'freehand', color: '#F8FAFC', width: 3, points: [{ x: 12, y: 5 }, { x: 12.05, y: 5.05 }, { x: 18, y: 9 }, { x: 25, y: 4 }] },
              { type: 'text', color: '#123456', width: 3, x1: 20.0, y1: 2.0, text: 'PARALELA 2º PALO' },
            ],
          },
        ],
      },
      {
        name: 'Variante 1 · Pared',
        frames: [
          {
            name: 'Fase 1',
            tokens: [
              { id: 'h1', team: 'home', number: '1', role: 'PJ', isGK: false, isFlyingGK: true, x: 25.1, y: 4.2, facing: 1.57 },
              { id: 'ball', team: 'ball', number: '', role: 'BALÓN', x: 26.0, y: 4.4 },
            ],
            drawings: [],
          },
        ],
      },
      {
        name: 'Variante 2 · Paralela',
        frames: [
          {
            name: 'Fase 1',
            tokens: [
              { id: 'h1', team: 'home', number: '1', role: 'PJ', isGK: false, isFlyingGK: true, x: 29.3, y: 15.8 },
              { id: 'ball', team: 'ball', number: '', role: 'BALÓN', x: 30.0, y: 15.6 },
            ],
            drawings: [],
          },
        ],
      },
    ],
  };

  const token = await encodePlayToShareToken(play);
  assert.match(token, /^z1\.[A-Za-z0-9_-]+$/);
  assert.ok(token.length < 1500, `Token debe ser compacto (${token.length} chars)`);

  const decoded = await decodePlayFromShareToken(token);
  assert.ok(decoded);
  assert.equal(decoded.kind, 'system');
  assert.equal(decoded.category, 'special');
  assert.equal(decoded.surface, 'parquet');
  assert.equal(decoded.title, play.title);
  assert.equal(decoded.notes, play.notes);
  assert.equal(decoded.branches.length, 3);
  assert.equal(decoded.branches[0].name, 'Fase inicial');
  assert.equal(decoded.branches[1].name, 'Variante 1 · Pared');
  assert.equal(decoded.branches[0].frames[0].drawings.length, 8);
  assert.equal(decoded.branches[0].frames[0].tokens[0].isFlyingGK, true);
  assert.ok(Math.abs(decoded.branches[0].frames[0].tokens[0].x - 18.23) < 0.02);
  assert.equal(decoded.branches[0].frames[0].drawings[7].color, '#123456');
  assert.equal(decoded.branches[0].frames[0].drawings[7].text, 'PARALELA 2º PALO');

  // Respaldo j1 sin compresión
  const plainToken = await encodePlayToShareToken(play, { useCompression: false });
  assert.match(plainToken, /^j1\.[A-Za-z0-9_-]+$/);
  const decodedPlain = await decodePlayFromShareToken(plainToken);
  assert.equal(decodedPlain?.branches.length, 3);

  // URL, hash y enlace WhatsApp
  const built = await buildShareUrl(play, 'https://cmelisb16-sudo.github.io/pizarra-tactica-futsal/#old');
  assert.ok(built.url.startsWith('https://cmelisb16-sudo.github.io/pizarra-tactica-futsal/#jugada='));
  const hashPart = `#${built.url.split('#')[1]}`;
  assert.equal(extractShareTokenFromHash(hashPart), built.token);

  const waUrl = buildWhatsAppShareUrl({ title: play.title, url: built.url, branchCount: 3, kind: 'system', hasInitialBase: true });
  assert.ok(waUrl.startsWith('https://wa.me/?text='));
  assert.ok(waUrl.includes('este%20sistema%20de%20juego'));
  assert.ok(waUrl.includes('%C3%81brelo'));
  assert.ok(waUrl.includes('Fase%20inicial%20%2B%202%20variantes'));

  const waPlayUrl = buildWhatsAppShareUrl({
    title: 'Variantes Corte de Ala',
    url: 'https://cmelisb16-sudo.github.io/pizarra-tactica-futsal/#jugada=p.play-variantes-corte-ala-usuario',
    branchCount: 4,
    kind: 'play',
    hasInitialBase: true,
  });
  assert.ok(waPlayUrl.includes('esta%20jugada'));
  assert.ok(waPlayUrl.includes('%C3%81brela'));
  assert.ok(waPlayUrl.includes('Fase%20inicial%20%2B%203%20variantes'));

  // Enlaces ultracortos para jugadas y sistemas oficiales del catálogo
  const shortPlay = await buildShareUrl(
    { catalogPlayId: 'play-variantes-corte-ala-usuario', title: 'Variantes', branches: play.branches },
    'https://cmelisb16-sudo.github.io/pizarra-tactica-futsal/'
  );
  assert.equal(shortPlay.token, 'p.play-variantes-corte-ala-usuario');
  assert.ok(shortPlay.url.length < 110, `Enlace corto de catálogo debe tener <110 chars (${shortPlay.url.length})`);
  const decodedShortPlay = await decodePlayFromShareToken(shortPlay.token);
  assert.equal(decodedShortPlay?.branches.length, 4);
  assert.equal(decodedShortPlay?.branches[0].name, 'Fase inicial');

  const shortSys = await buildShareUrl(
    { catalogSystemId: '3-1', catalogTeam: 'away', title: 'Rombo 3-1', branches: play.branches },
    'https://cmelisb16-sudo.github.io/pizarra-tactica-futsal/'
  );
  assert.equal(shortSys.token, 's.3-1.a');
  const decodedShortSys = await decodePlayFromShareToken(shortSys.token);
  assert.equal(decodedShortSys?.kind, 'system');
  assert.ok(decodedShortSys?.frames.length >= 2);

  // Entradas inválidas o corruptas devuelven null sin lanzar excepción
  assert.equal(await decodePlayFromShareToken(''), null);
  assert.equal(await decodePlayFromShareToken('z1.!!!invalid!!!'), null);
  assert.equal(await decodePlayFromShareToken('xx.abc'), null);
  assert.equal(extractShareTokenFromHash('#otra=123'), null);
});

test('shortenShareUrl acorta URLs largas HTTPS con caché y fallback silencioso', async () => {
  let calls = 0;
  const okFetch = async (endpoint, opts) => {
    calls += 1;
    assert.equal(endpoint, 'https://spoo.me/');
    assert.equal(opts.method, 'POST');
    return {
      ok: true,
      async json() {
        return { short_url: 'http://spoo.me/futsal99' };
      },
    };
  };

  // URL corta o localhost no invoca la API
  const shortCatalog = 'https://cmelisb16-sudo.github.io/pizarra-tactica-futsal/#jugada=p.play-1';
  const rShort = await shortenShareUrl(shortCatalog, { fetchImpl: okFetch });
  assert.equal(rShort.shortened, false);
  assert.equal(rShort.url, shortCatalog);
  assert.equal(calls, 0);

  const localLong = `http://localhost:8080/#jugada=z1.${'a'.repeat(300)}`;
  const rLocal = await shortenShareUrl(localLong, { fetchImpl: okFetch });
  assert.equal(rLocal.shortened, false);
  assert.equal(calls, 0);

  // URL HTTPS larga acortada y cacheada
  const prodLong = `https://cmelisb16-sudo.github.io/pizarra-tactica-futsal/#jugada=z1.${'b'.repeat(300)}`;
  const rProd1 = await shortenShareUrl(prodLong, { fetchImpl: okFetch });
  assert.equal(rProd1.shortened, true);
  assert.equal(rProd1.url, 'https://spoo.me/futsal99');
  assert.equal(calls, 1);

  const rProd2 = await shortenShareUrl(prodLong, { fetchImpl: okFetch });
  assert.equal(rProd2.shortened, true);
  assert.equal(rProd2.url, 'https://spoo.me/futsal99');
  assert.equal(calls, 1, 'Segunda llamada debe reutilizar caché en memoria');

  // Fallback silencioso ante fallo de red o respuesta inesperada
  const prodFail = `https://cmelisb16-sudo.github.io/pizarra-tactica-futsal/#jugada=z1.${'c'.repeat(300)}`;
  const rFail = await shortenShareUrl(prodFail, {
    fetchImpl: async () => {
      throw new Error('offline');
    },
  });
  assert.equal(rFail.shortened, false);
  assert.equal(rFail.url, prodFail);
});
