import test from 'node:test';
import assert from 'node:assert/strict';

import { COURT_SPEC } from '../src/config/courtSpec.js';
import { FORMATIONS, SAMPLE_PLAYS } from '../src/config/formations.js';
import { getFormationDemo, mirrorSequence } from '../src/config/formationDemos.js';
import { CoordinateSystem } from '../src/core/coordinateSystem.js';
import { TacticalStore } from '../src/core/store.js';
import { interpolateTokens } from '../src/core/animator.js';
import { slugifyTitle } from '../src/utils/io.js';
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

  // Variantes: crear variante desde inicio (Fase 1 limpia) y desde fase actual, cambiar, deshacer/rehacer y borrar
  store.moveToken('h2', 22.5, 4.5, true);
  store.addDrawing({ type: 'run', color: '#38BDF8', width: 3, x1: 12, y1: 10, x2: 20, y2: 5 });
  const branch2 = store.addBranch({ name: 'Variante 2 · Paralela', source: 'start' });
  assert.equal(store.state.branches.length, 2);
  assert.equal(store.state.currentBranchIndex, 1);
  assert.equal(branch2.name, 'Variante 2 · Paralela');
  assert.equal(store.currentFrame.drawings.length, 0, 'La nueva variante empieza limpia sin flechas previas');
  assert.equal(store.state.frames.length, 1);
  const rootH2 = store.state.branches[0].frames[0].tokens.find((t) => t.id === 'h2');
  const b2H2 = store.currentFrame.tokens.find((t) => t.id === 'h2');
  assert.equal(b2H2.x, rootH2.x, 'Variante desde inicio conserva colocación de Fase 1');
  store.addFrame(false);
  assert.equal(store.state.frames.length, 2);

  // Variante 3 desde fase actual de Variante 2
  store.moveToken('h3', 31.0, 15.0, true);
  store.addBranch({ name: 'Variante 3 · Actual', source: 'current' });
  assert.equal(store.state.branches.length, 3);
  assert.equal(store.currentFrame.tokens.find((t) => t.id === 'h3').x, 31.0);

  // Exportar/importar JSON con 3 variantes
  const multiJson = store.exportPlaybookJSON();
  const storeMulti = new TacticalStore();
  storeMulti.importPlaybookJSON(multiJson);
  assert.equal(storeMulti.state.branches.length, 3);
  assert.equal(storeMulti.state.branches[1].name, 'Variante 2 · Paralela');

  // Importar JSON legado (solo frames sin branches)
  const legacyJson = JSON.stringify({ title: 'Legada', frames: store.state.branches[0].frames });
  storeMulti.importPlaybookJSON(legacyJson);
  assert.equal(storeMulti.state.branches.length, 1);
  assert.equal(storeMulti.state.branches[0].name, 'Variante 1');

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
  assert.ok(SAMPLE_PLAYS.length >= 10, 'Debe incluir al menos 10 jugadas maestras');
});
