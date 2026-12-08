/**
 * Demostraciones animadas multi-fase (atacantes + defensores + balón) para los
 * 18 sistemas de juego de Fútbol Sala (FIFA / RFEF 40×20m).
 *
 * Cada demo muestra cómo circula el balón (cierre <-> alas <-> pívot) y cómo
 * basculan, presionan y hacen coberturas los defensores en función del balón.
 */

function angleBetween(ax, ay, bx, by) {
  return Number(Math.atan2(by - ay, bx - ax).toFixed(3));
}

function mirrorAngle(rad) {
  return Number((((Math.PI - rad) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
}

/**
 * Construye una fase completa con dorsales, roles y ángulos de mirada coherentes
 * (los defensores orientan su mirada hacia el balón; los atacantes hacia su objetivo/balón).
 */
function makeFrame(id, name, { home, away, ball, drawings = [] }) {
  const homeNums = ['1', '4', '7', '10', '9'];
  const awayNums = ['1', '5', '8', '11', '6'];

  const buildTeam = (team, list, nums) =>
    list.map((p, idx) => {
      const facing =
        typeof p.facing === 'number'
          ? p.facing
          : angleBetween(p.x, p.y, ball.x, ball.y);
      return {
        id: `${team === 'home' ? 'h' : 'a'}${idx + 1}`,
        team,
        number: nums[idx],
        role: p.role,
        isGK: Boolean(p.isGK),
        isFlyingGK: Boolean(p.isFlyingGK),
        x: Number(p.x.toFixed(2)),
        y: Number(p.y.toFixed(2)),
        facing,
      };
    });

  return {
    id,
    name,
    tokens: [
      ...buildTeam('home', home, homeNums),
      ...buildTeam('away', away, awayNums),
      { id: 'ball', team: 'ball', number: '', role: 'BALÓN', x: Number(ball.x.toFixed(2)), y: Number(ball.y.toFixed(2)) },
    ],
    drawings: drawings.map((d, i) => ({ id: `${id}_d${i + 1}`, width: 3, ...d })),
  };
}

/**
 * Genera una defensa en rombo/caja reactiva al balón (basculación lateral + altura),
 * usada cuando el equipo Local ataca (x -> 40) y el Rival defiende (x -> 40).
 */
function reactiveAwayDefense(ball, { style = 'diamond', depth = 0 } = {}) {
  const by = ball.y;
  const shiftY = (by - 10) * 0.42;
  const gkY = Math.max(8.5, Math.min(11.5, 10 + (by - 10) * 0.16));

  if (style === 'box') {
    // Defensa rival en caja 2-2 basculando hacia el balón
    const frontX = Math.max(19, Math.min(30, ball.x + 6.5 - depth));
    const backX = Math.max(26, Math.min(35.2, frontX + 5.2));
    const topFrontY = Math.max(2.6, Math.min(10.5, 6.4 + shiftY));
    const botFrontY = Math.max(9.5, Math.min(17.4, 13.6 + shiftY));
    const topBackY = Math.max(4.0, Math.min(10.5, 7.2 + shiftY * 0.7));
    const botBackY = Math.max(9.5, Math.min(16.0, 12.8 + shiftY * 0.7));
    return [
      { x: 37.8, y: gkY, role: 'POR', isGK: true },
      { x: backX, y: topBackY, role: 'CIE' },
      { x: backX, y: botBackY, role: 'CIE' },
      { x: frontX, y: topFrontY, role: 'ALA' },
      { x: frontX, y: botFrontY, role: 'ALA' },
    ];
  }

  if (style === 'high') {
    // Presión alta rival sobre salida de balón
    const pressX = Math.max(10.5, Math.min(22, ball.x + 3.4));
    return [
      { x: 36.0, y: gkY, role: 'POR', isGK: true },
      { x: 29.2, y: 10 + shiftY * 0.45, role: 'CIE' },
      { x: pressX + 3.2, y: Math.max(2.5, Math.min(9.5, 5.2 + shiftY)), role: 'ALA' },
      { x: pressX + 3.2, y: Math.max(10.5, Math.min(17.5, 14.8 + shiftY)), role: 'ALA' },
      { x: pressX, y: Math.max(4.5, Math.min(15.5, by)), role: 'PÍV' },
    ];
  }

  // Defensa en rombo 1-2-1 basculando al balón y protegiendo al pívot
  const puntaX = Math.max(16.5, Math.min(26.5, ball.x + 4.8 - depth));
  const wingX = Math.min(31.5, puntaX + 5.8);
  const cierreX = Math.min(34.5, wingX + 5.8);
  const alaTopY = Math.max(2.6, Math.min(9.6, 5.8 + shiftY));
  const alaBotY = Math.max(10.4, Math.min(17.4, 14.2 + shiftY));
  const puntaY = Math.max(4.2, Math.min(15.8, 10 + (by - 10) * 0.65));
  const cierreY = Math.max(6.2, Math.min(13.8, 10 + shiftY * 0.65));

  return [
    { x: 37.8, y: gkY, role: 'POR', isGK: true },
    { x: cierreX, y: cierreY, role: 'CIE' },
    { x: wingX, y: alaTopY, role: 'ALA' },
    { x: wingX, y: alaBotY, role: 'ALA' },
    { x: puntaX, y: puntaY, role: 'PÍV' },
  ];
}

/**
 * Construye una demostración de circulación defensiva (el Rival ataca moviendo el balón
 * cierre -> ala izq -> cierre -> ala der -> intento a pívot, y el Local bascula en bloque).
 */
function buildDefenseBasculationDemo({ title, notes, baseHome, shiftFactor = 0.45, pressAdvance = 1.6 }) {
  // Ataque rival en 3-1 atacando hacia x=0
  const phases = [
    {
      name: 'Fase 1: Balón al Cierre',
      ball: { x: 26.8, y: 10.0 },
      away: [
        { x: 37.8, y: 10.0, role: 'POR', isGK: true, facing: Math.PI },
        { x: 28.0, y: 10.0, role: 'CIE', facing: Math.PI },
        { x: 21.0, y: 3.0, role: 'ALA', facing: Math.PI },
        { x: 21.0, y: 17.0, role: 'ALA', facing: Math.PI },
        { x: 11.2, y: 10.0, role: 'PÍV', facing: 0 },
      ],
      draw: [{ type: 'pass', color: '#FACC15', x1: 26.8, y1: 10.0, x2: 21.5, y2: 3.6 }],
      label: 'BLOQUE CENTRADO',
    },
    {
      name: 'Fase 2: Basculación Banda Izq.',
      ball: { x: 20.6, y: 3.4 },
      away: [
        { x: 37.6, y: 9.6, role: 'POR', isGK: true, facing: Math.PI },
        { x: 27.2, y: 8.6, role: 'CIE', facing: Math.PI },
        { x: 20.4, y: 2.8, role: 'ALA', facing: Math.PI },
        { x: 21.6, y: 16.4, role: 'ALA', facing: Math.PI },
        { x: 11.4, y: 6.4, role: 'PÍV', facing: 0 },
      ],
      draw: [{ type: 'pass', color: '#FACC15', x1: 20.6, y1: 3.4, x2: 26.5, y2: 9.2 }],
      label: 'BASCULA A BANDA',
    },
    {
      name: 'Fase 3: Vuelta al Cierre',
      ball: { x: 26.8, y: 10.0 },
      away: [
        { x: 37.8, y: 10.0, role: 'POR', isGK: true, facing: Math.PI },
        { x: 28.0, y: 10.0, role: 'CIE', facing: Math.PI },
        { x: 21.2, y: 3.4, role: 'ALA', facing: Math.PI },
        { x: 20.8, y: 17.0, role: 'ALA', facing: Math.PI },
        { x: 11.2, y: 10.0, role: 'PÍV', facing: 0 },
      ],
      draw: [{ type: 'pass', color: '#FACC15', x1: 26.8, y1: 10.0, x2: 21.5, y2: 16.4 }],
      label: 'REAJUSTE CENTRO',
    },
    {
      name: 'Fase 4: Basculación Banda Der.',
      ball: { x: 20.6, y: 16.6 },
      away: [
        { x: 37.6, y: 10.4, role: 'POR', isGK: true, facing: Math.PI },
        { x: 27.2, y: 11.4, role: 'CIE', facing: Math.PI },
        { x: 21.6, y: 3.6, role: 'ALA', facing: Math.PI },
        { x: 20.4, y: 17.2, role: 'ALA', facing: Math.PI },
        { x: 11.4, y: 13.6, role: 'PÍV', facing: 0 },
      ],
      draw: [
        { type: 'pass', color: '#FB7185', x1: 20.4, y1: 16.6, x2: 12.2, y2: 13.8 },
        { type: 'text', color: '#4ADE80', x1: 16.0, y1: 12.0, text: 'CERRAR PÍVOT' },
      ],
      label: 'COBERTURA INTERIOR',
    },
    {
      name: 'Fase 5: Cierre al Pívot y Ayuda',
      ball: { x: 12.2, y: 13.6 },
      away: [
        { x: 37.2, y: 10.2, role: 'POR', isGK: true, facing: Math.PI },
        { x: 25.0, y: 11.0, role: 'CIE', facing: Math.PI },
        { x: 19.6, y: 5.0, role: 'ALA', facing: Math.PI },
        { x: 19.0, y: 16.2, role: 'ALA', facing: Math.PI },
        { x: 11.2, y: 13.6, role: 'PÍV', facing: 0 },
      ],
      draw: [{ type: 'zone', color: '#4ADE80', x1: 6.5, y1: 9.0, x2: 14.5, y2: 16.8 }],
      label: 'AYUDA Y 2º PALO',
    },
  ];

  const frames = phases.map((ph, idx) => {
    const dy = (ph.ball.y - 10) * shiftFactor;
    const isPivotBall = idx === 4;
    const home = baseHome.map((h, hi) => {
      if (h.isGK) {
        return { ...h, y: Math.max(8.5, Math.min(11.5, 10 + (ph.ball.y - 10) * 0.18)) };
      }
      const sideMatch = (ph.ball.y < 10 && h.y < 10) || (ph.ball.y > 10 && h.y > 10);
      const advX = isPivotBall ? -1.4 : sideMatch ? pressAdvance : -0.4;
      const ny = Math.max(2.4, Math.min(17.6, h.y + dy * (hi === 1 ? 0.72 : 1.0)));
      const nx = Math.max(3.6, Math.min(34.5, h.x + advX));
      return { ...h, x: nx, y: ny };
    });

    return makeFrame(`def_${idx + 1}`, ph.name, {
      home,
      away: ph.away,
      ball: ph.ball,
      drawings: ph.draw,
    });
  });

  return { title, viewMode: 'full', notes, frames };
}

/**
 * Diccionario de demostraciones animadas para los 18 sistemas de juego.
 */
const DEMO_BUILDERS = {
  '3-1': () => ({
    title: 'Dinámica 3-1 · Circulación y Pase al Pívot',
    viewMode: 'full',
    notes:
      'DINÁMICA DEL SISTEMA 3-1 (ROMBO):\n1. El cierre circula con el ala izquierda; el rombo defensivo rival bascula a banda.\n2. Devolución al cierre y cambio de orientación al ala derecha para desordenar la defensa.\n3. Cuando el ala fija a su par, pase tenso al pívot de espaldas y llegadas de cara y al 2º palo.',
    frames: [
      makeFrame('d31_1', 'Fase 1: Cierre → Ala Izq.', {
        ball: { x: 13.0, y: 10.0 },
        home: [
          { x: 2.2, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 12.0, y: 10.0, role: 'CIE', facing: -0.55 },
          { x: 19.4, y: 3.0, role: 'ALA', facing: 0.35 },
          { x: 19.4, y: 17.0, role: 'ALA', facing: -0.25 },
          { x: 29.6, y: 10.0, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 13.0, y: 10.0 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 13.0, y1: 10.0, x2: 18.8, y2: 3.6 },
          { type: 'text', color: '#38BDF8', x1: 16.0, y1: 1.6, text: 'CIRCULACIÓN BANDA IZQ.' },
        ],
      }),
      makeFrame('d31_2', 'Fase 2: Ala Izq. → Cierre', {
        ball: { x: 19.4, y: 3.4 },
        home: [
          { x: 2.6, y: 9.6, role: 'POR', isGK: true, facing: 0 },
          { x: 13.8, y: 8.6, role: 'CIE', facing: 0 },
          { x: 20.0, y: 2.6, role: 'ALA', facing: 2.2 },
          { x: 20.6, y: 16.4, role: 'ALA', facing: -0.3 },
          { x: 29.8, y: 7.4, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 19.4, y: 3.4 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 19.4, y1: 3.4, x2: 14.4, y2: 8.2 },
          { type: 'run', color: '#38BDF8', x1: 29.8, y1: 7.4, x2: 30.2, y2: 12.6 },
        ],
      }),
      makeFrame('d31_3', 'Fase 3: Cierre → Ala Der.', {
        ball: { x: 14.6, y: 10.2 },
        home: [
          { x: 2.6, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 13.6, y: 10.2, role: 'CIE', facing: 0.65 },
          { x: 19.8, y: 3.2, role: 'ALA', facing: 0.25 },
          { x: 20.4, y: 17.0, role: 'ALA', facing: -0.4 },
          { x: 30.2, y: 12.2, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 14.6, y: 10.2 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 14.6, y1: 10.2, x2: 19.8, y2: 16.4 },
          { type: 'text', color: '#38BDF8', x1: 18.0, y1: 18.6, text: 'CAMBIO DE ORIENTACIÓN' },
        ],
      }),
      makeFrame('d31_4', 'Fase 4: Pase al Pívot', {
        ball: { x: 20.8, y: 16.4 },
        home: [
          { x: 3.2, y: 10.4, role: 'POR', isGK: true, facing: 0 },
          { x: 15.8, y: 11.4, role: 'CIE', facing: 0 },
          { x: 21.8, y: 4.4, role: 'ALA', facing: 0.45 },
          { x: 21.2, y: 17.0, role: 'ALA', facing: -0.4 },
          { x: 30.4, y: 12.4, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 20.8, y: 16.4 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 21.2, y1: 16.2, x2: 29.6, y2: 12.6 },
          { type: 'run', color: '#4ADE80', x1: 21.8, y1: 4.4, x2: 33.4, y2: 7.4 },
          { type: 'run', color: '#F8FAFC', x1: 21.2, y1: 17.0, x2: 28.0, y2: 15.4 },
          { type: 'text', color: '#FACC15', x1: 28.0, y1: 10.5, text: 'CONEXIÓN PÍVOT' },
        ],
      }),
      makeFrame('d31_5', 'Fase 5: Dejada y 2º Palo', {
        ball: { x: 29.6, y: 12.6 },
        home: [
          { x: 4.0, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 20.0, y: 10.8, role: 'CIE', facing: 0 },
          { x: 33.4, y: 7.2, role: 'ALA', facing: 0.4 },
          { x: 27.8, y: 15.4, role: 'ALA', facing: -0.45 },
          { x: 30.6, y: 12.2, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 29.6, y: 12.6 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 29.6, y1: 12.6, x2: 28.2, y2: 14.8 },
          { type: 'shot', color: '#FB7185', x1: 28.5, y1: 15.0, x2: 39.6, y2: 10.6 },
        ],
      }),
    ],
  }),

  '3-1-banda': () => ({
    title: 'Dinámica 3-1 · Pívot en Banda y Carril Central',
    viewMode: 'full',
    notes:
      'PÍVOT EN BANDA:\n1. El pívot se pega a banda arrastrando al cierre rival y vaciando el carril central.\n2. Circulación rápida por fuera y pase al pívot en banda.\n3. Corte diagonal al centro liberado y remate o asistencia al segundo palo.',
    frames: [
      makeFrame('d31b_1', 'Fase 1: Fijación Exterior', {
        ball: { x: 14.0, y: 9.0 },
        home: [
          { x: 2.4, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 13.0, y: 9.0, role: 'CIE', facing: -0.4 },
          { x: 20.5, y: 2.8, role: 'ALA', facing: 0.3 },
          { x: 19.5, y: 16.8, role: 'ALA', facing: -0.2 },
          { x: 31.2, y: 3.0, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 14.0, y: 9.0 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 14.0, y1: 9.0, x2: 20.0, y2: 3.4 },
          { type: 'zone', color: '#4ADE80', x1: 25.0, y1: 6.5, x2: 33.0, y2: 13.5 },
          { type: 'text', color: '#4ADE80', x1: 29.0, y1: 10.0, text: 'CENTRO LIBRE' },
        ],
      }),
      makeFrame('d31b_2', 'Fase 2: Pase al Pívot en Banda', {
        ball: { x: 21.0, y: 3.0 },
        home: [
          { x: 3.0, y: 9.6, role: 'POR', isGK: true, facing: 0 },
          { x: 15.6, y: 8.6, role: 'CIE', facing: 0 },
          { x: 20.6, y: 2.6, role: 'ALA', facing: 0 },
          { x: 22.8, y: 16.0, role: 'ALA', facing: -0.5 },
          { x: 31.4, y: 2.8, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 21.0, y: 3.0 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 21.4, y1: 3.0, x2: 30.6, y2: 2.8 },
          { type: 'run', color: '#F8FAFC', x1: 22.8, y1: 16.0, x2: 31.0, y2: 10.2 },
          { type: 'run', color: '#38BDF8', x1: 20.6, y1: 2.6, x2: 27.6, y2: 5.8 },
        ],
      }),
      makeFrame('d31b_3', 'Fase 3: Diagonal al Centro', {
        ball: { x: 30.8, y: 3.2 },
        home: [
          { x: 3.8, y: 9.8, role: 'POR', isGK: true, facing: 0 },
          { x: 19.6, y: 10.2, role: 'CIE', facing: 0 },
          { x: 27.6, y: 5.8, role: 'ALA', facing: 0.4 },
          { x: 31.2, y: 10.2, role: 'ALA', facing: -0.2 },
          { x: 31.4, y: 2.8, role: 'PÍV', facing: 1.57 },
        ],
        away: reactiveAwayDefense({ x: 30.8, y: 3.2 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 31.2, y1: 3.6, x2: 31.2, y2: 9.4 },
          { type: 'shot', color: '#FB7185', x1: 31.6, y1: 10.2, x2: 39.6, y2: 10.4 },
        ],
      }),
    ],
  }),

  '4-0': () => ({
    title: 'Dinámica 4-0 · Circulación en Línea y Ruptura',
    viewMode: 'full',
    notes:
      'DINÁMICA DEL 4-0:\n1. Los cuatro jugadores mueven el balón de lado a lado en primera línea atrayendo la defensa rival.\n2. Al fijar en una banda, el compañero del centro corta a la espalda de la defensa.\n3. Pase al espacio libre y reemplazo constante.',
    frames: [
      makeFrame('d40_1', 'Fase 1: Circulación Izquierda', {
        ball: { x: 14.0, y: 7.6 },
        home: [
          { x: 2.4, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 14.0, y: 2.8, role: 'ALA', facing: 0.4 },
          { x: 13.0, y: 7.6, role: 'CIE', facing: -0.9 },
          { x: 13.0, y: 12.4, role: 'CIE', facing: 0 },
          { x: 14.0, y: 17.2, role: 'ALA', facing: -0.3 },
        ],
        away: reactiveAwayDefense({ x: 14.0, y: 7.6 }, { style: 'box' }),
        drawings: [{ type: 'pass', color: '#FACC15', x1: 13.6, y1: 7.0, x2: 14.0, y2: 3.6 }],
      }),
      makeFrame('d40_2', 'Fase 2: Vuelta al Centro', {
        ball: { x: 14.4, y: 3.4 },
        home: [
          { x: 2.6, y: 9.6, role: 'POR', isGK: true, facing: 0 },
          { x: 14.2, y: 2.6, role: 'ALA', facing: 1.2 },
          { x: 13.4, y: 7.8, role: 'CIE', facing: 0 },
          { x: 13.6, y: 12.6, role: 'CIE', facing: 0 },
          { x: 14.6, y: 17.2, role: 'ALA', facing: -0.2 },
        ],
        away: reactiveAwayDefense({ x: 14.4, y: 3.4 }, { style: 'box' }),
        drawings: [{ type: 'pass', color: '#FACC15', x1: 14.4, y1: 3.6, x2: 13.6, y2: 11.8 }],
      }),
      makeFrame('d40_3', 'Fase 3: Corte a la Espalda', {
        ball: { x: 14.6, y: 12.4 },
        home: [
          { x: 2.8, y: 10.2, role: 'POR', isGK: true, facing: 0 },
          { x: 14.4, y: 3.6, role: 'ALA', facing: 0.5 },
          { x: 14.2, y: 8.0, role: 'CIE', facing: 0 },
          { x: 13.8, y: 12.4, role: 'CIE', facing: 0.7 },
          { x: 15.2, y: 17.2, role: 'ALA', facing: -0.4 },
        ],
        away: reactiveAwayDefense({ x: 14.6, y: 12.4 }, { style: 'box' }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 14.4, y1: 13.0, x2: 15.2, y2: 16.4 },
          { type: 'run', color: '#F8FAFC', x1: 14.2, y1: 8.0, x2: 28.4, y2: 6.4 },
          { type: 'run', color: '#38BDF8', x1: 14.4, y1: 3.6, x2: 14.2, y2: 8.4 },
          { type: 'text', color: '#4ADE80', x1: 27.6, y1: 4.8, text: 'RUPTURA A ESPALDA' },
        ],
      }),
      makeFrame('d40_4', 'Fase 4: Pase al Espacio', {
        ball: { x: 16.2, y: 16.8 },
        home: [
          { x: 3.5, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 14.4, y: 8.4, role: 'ALA', facing: 0 },
          { x: 28.4, y: 6.4, role: 'CIE', facing: 0.2 },
          { x: 18.8, y: 13.4, role: 'CIE', facing: 0 },
          { x: 15.6, y: 17.0, role: 'ALA', facing: -0.6 },
        ],
        away: reactiveAwayDefense({ x: 16.2, y: 16.8 }, { style: 'box' }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 16.2, y1: 16.4, x2: 27.8, y2: 7.0 },
          { type: 'shot', color: '#FB7185', x1: 29.0, y1: 6.6, x2: 39.6, y2: 9.8 },
        ],
      }),
    ],
  }),

  '2-2': () => ({
    title: 'Dinámica 2-2 · Cuadrado, Cruces y Pared',
    viewMode: 'full',
    notes:
      'SISTEMA 2-2 (CUADRADO):\n1. Circulación segura entre los dos cierres atrayendo la primera línea rival.\n2. Pase a banda con el ala adelantado y pared con cruce diagonal.\n3. Muy didáctico para trabajar líneas de pase y apoyos.',
    frames: [
      makeFrame('d22_1', 'Fase 1: Salida entre Cierres', {
        ball: { x: 13.4, y: 6.2 },
        home: [
          { x: 2.2, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 12.4, y: 6.2, role: 'CIE', facing: 1.4 },
          { x: 12.4, y: 13.8, role: 'CIE', facing: 0 },
          { x: 24.4, y: 5.0, role: 'ALA', facing: Math.PI },
          { x: 24.4, y: 15.0, role: 'ALA', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 13.4, y: 6.2 }, { style: 'box' }),
        drawings: [{ type: 'pass', color: '#FACC15', x1: 12.8, y1: 6.8, x2: 12.6, y2: 13.0 }],
      }),
      makeFrame('d22_2', 'Fase 2: Pase al Ala', {
        ball: { x: 13.4, y: 13.8 },
        home: [
          { x: 2.4, y: 10.2, role: 'POR', isGK: true, facing: 0 },
          { x: 12.8, y: 6.6, role: 'CIE', facing: 0 },
          { x: 12.6, y: 13.8, role: 'CIE', facing: 0.1 },
          { x: 24.8, y: 5.6, role: 'ALA', facing: 0.4 },
          { x: 24.6, y: 15.6, role: 'ALA', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 13.4, y: 13.8 }, { style: 'box' }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 13.4, y1: 14.0, x2: 23.8, y2: 15.4 },
          { type: 'run', color: '#F8FAFC', x1: 12.6, y1: 13.8, x2: 28.0, y2: 11.2 },
        ],
      }),
      makeFrame('d22_3', 'Fase 3: Pared y Cruce', {
        ball: { x: 24.0, y: 15.2 },
        home: [
          { x: 3.4, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 16.2, y: 8.6, role: 'CIE', facing: 0 },
          { x: 28.0, y: 11.2, role: 'CIE', facing: 0 },
          { x: 31.6, y: 6.4, role: 'ALA', facing: 0.4 },
          { x: 24.8, y: 15.8, role: 'ALA', facing: -0.9 },
        ],
        away: reactiveAwayDefense({ x: 24.0, y: 15.2 }, { style: 'box' }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 25.0, y1: 15.0, x2: 27.6, y2: 11.8 },
          { type: 'shot', color: '#FB7185', x1: 28.6, y1: 11.0, x2: 39.6, y2: 10.2 },
        ],
      }),
    ],
  }),

  '1-2-1-y': () => ({
    title: 'Dinámica 1-2-1 (Ataque en Y) · Amplitud Total',
    viewMode: 'full',
    notes:
      'ATAQUE EN Y:\n1. Alas pegados a banda a gran altura estiran la defensa rival.\n2. El cierre bascula el juego de banda a banda hasta abrir línea diagonal con el pívot profundo.',
    frames: [
      makeFrame('d121y_1', 'Fase 1: Apertura a Banda', {
        ball: { x: 11.2, y: 10.0 },
        home: [
          { x: 2.2, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 10.2, y: 10.0, role: 'CIE', facing: -0.5 },
          { x: 22.8, y: 2.2, role: 'ALA', facing: 0.5 },
          { x: 22.8, y: 17.8, role: 'ALA', facing: -0.5 },
          { x: 33.2, y: 10.0, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 11.2, y: 10.0 }),
        drawings: [{ type: 'pass', color: '#FACC15', x1: 11.2, y1: 9.6, x2: 22.0, y2: 2.6 }],
      }),
      makeFrame('d121y_2', 'Fase 2: Basculación y Retorno', {
        ball: { x: 22.4, y: 2.8 },
        home: [
          { x: 2.8, y: 9.6, role: 'POR', isGK: true, facing: 0 },
          { x: 13.6, y: 9.6, role: 'CIE', facing: 0 },
          { x: 23.0, y: 2.2, role: 'ALA', facing: 2.4 },
          { x: 24.4, y: 17.6, role: 'ALA', facing: -0.4 },
          { x: 33.0, y: 12.2, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 22.4, y: 2.8 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 22.4, y1: 3.0, x2: 14.4, y2: 9.2 },
          { type: 'pass', color: '#38BDF8', x1: 14.6, y1: 10.0, x2: 23.8, y2: 17.2 },
        ],
      }),
      makeFrame('d121y_3', 'Fase 3: Diagonal al Pívot', {
        ball: { x: 24.4, y: 17.0 },
        home: [
          { x: 3.6, y: 10.2, role: 'POR', isGK: true, facing: 0 },
          { x: 17.2, y: 11.2, role: 'CIE', facing: 0 },
          { x: 31.0, y: 5.2, role: 'ALA', facing: 0.4 },
          { x: 24.8, y: 17.4, role: 'ALA', facing: -0.5 },
          { x: 33.2, y: 11.8, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 24.4, y: 17.0 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 25.0, y1: 16.8, x2: 32.4, y2: 12.2 },
          { type: 'run', color: '#4ADE80', x1: 31.0, y1: 5.2, x2: 35.6, y2: 8.6 },
        ],
      }),
    ],
  }),

  '2-1-1': () => ({
    title: 'Dinámica 2-1-1 · Triángulos y Enlace Interior',
    viewMode: 'full',
    notes:
      'SISTEMA 2-1-1 ESCALONADO:\n1. Los dos cierres combinan para atraer presión y encontrar al enlace en zona central.\n2. El enlace gira o conecta con el pívot para activar la incorporación de segunda línea.',
    frames: [
      makeFrame('d211_1', 'Fase 1: Salida entre Cierres', {
        ball: { x: 12.2, y: 5.4 },
        home: [
          { x: 2.4, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 11.2, y: 5.4, role: 'CIE', facing: 1.4 },
          { x: 11.2, y: 14.6, role: 'CIE', facing: 0 },
          { x: 21.8, y: 10.0, role: 'ALA', facing: Math.PI },
          { x: 31.8, y: 10.0, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 12.2, y: 5.4 }),
        drawings: [{ type: 'pass', color: '#FACC15', x1: 11.6, y1: 6.2, x2: 11.4, y2: 13.8 }],
      }),
      makeFrame('d211_2', 'Fase 2: Pase al Enlace Interior', {
        ball: { x: 12.2, y: 14.4 },
        home: [
          { x: 2.8, y: 10.2, role: 'POR', isGK: true, facing: 0 },
          { x: 14.8, y: 4.8, role: 'CIE', facing: 0.2 },
          { x: 11.6, y: 14.6, role: 'CIE', facing: -0.4 },
          { x: 21.6, y: 10.6, role: 'ALA', facing: Math.PI },
          { x: 31.8, y: 9.2, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 12.2, y: 14.4 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 12.4, y1: 14.2, x2: 20.8, y2: 10.8 },
          { type: 'run', color: '#38BDF8', x1: 14.8, y1: 4.8, x2: 28.0, y2: 4.0 },
        ],
      }),
      makeFrame('d211_3', 'Fase 3: Conexión Pívot y Banda', {
        ball: { x: 22.0, y: 10.2 },
        home: [
          { x: 3.5, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 28.0, y: 4.0, role: 'CIE', facing: 0.4 },
          { x: 16.0, y: 13.8, role: 'CIE', facing: 0 },
          { x: 22.0, y: 10.2, role: 'ALA', facing: 0 },
          { x: 32.0, y: 9.8, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 22.0, y: 10.2 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 22.8, y1: 10.0, x2: 31.2, y2: 9.8 },
          { type: 'pass', color: '#4ADE80', x1: 31.4, y1: 9.0, x2: 28.6, y2: 4.6 },
        ],
      }),
    ],
  }),

  'salida-presion': () => ({
    title: 'Dinámica Salida de Presión · Superioridad 5v4 Atrás',
    viewMode: 'full',
    notes:
      'SALIDA DE PRESIÓN ALTA:\n1. El portero se incorpora fuera del área generando superioridad numérica.\n2. Al saltar el primer defensor, se libera el ala en banda y se rompe al pívot.',
    frames: [
      makeFrame('dsp_1', 'Fase 1: Portero Fija Presión', {
        ball: { x: 7.8, y: 10.0 },
        home: [
          { x: 6.8, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 11.8, y: 2.4, role: 'ALA', facing: 0.4 },
          { x: 11.8, y: 17.6, role: 'ALA', facing: -0.4 },
          { x: 17.5, y: 10.0, role: 'CIE', facing: 0 },
          { x: 28.5, y: 10.0, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 7.8, y: 10.0 }, { style: 'high' }),
        drawings: [{ type: 'pass', color: '#FACC15', x1: 7.8, y1: 9.6, x2: 11.6, y2: 3.2 }],
      }),
      makeFrame('dsp_2', 'Fase 2: Banda Libre', {
        ball: { x: 12.6, y: 2.8 },
        home: [
          { x: 4.8, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 12.6, y: 2.4, role: 'ALA', facing: 0.1 },
          { x: 16.0, y: 17.2, role: 'ALA', facing: -0.2 },
          { x: 19.6, y: 10.4, role: 'CIE', facing: 0 },
          { x: 27.4, y: 4.6, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 12.6, y: 2.8 }, { style: 'high' }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 13.4, y1: 2.8, x2: 26.6, y2: 4.4 },
          { type: 'run', color: '#4ADE80', x1: 19.6, y1: 10.4, x2: 29.5, y2: 10.0 },
        ],
      }),
      makeFrame('dsp_3', 'Fase 3: Presión Superada', {
        ball: { x: 27.2, y: 5.0 },
        home: [
          { x: 3.2, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 19.8, y: 3.4, role: 'ALA', facing: 0 },
          { x: 25.0, y: 15.8, role: 'ALA', facing: -0.4 },
          { x: 29.8, y: 10.0, role: 'CIE', facing: 0 },
          { x: 27.6, y: 4.6, role: 'PÍV', facing: 1.1 },
        ],
        away: reactiveAwayDefense({ x: 27.2, y: 5.0 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 27.8, y1: 5.4, x2: 29.4, y2: 9.2 },
          { type: 'shot', color: '#FB7185', x1: 30.4, y1: 10.0, x2: 39.6, y2: 10.4 },
        ],
      }),
    ],
  }),

  // --- DEFENSA (BASCULACIONES REALISTAS FRENTE A CIRCULACIÓN RIVAL) ---
  'def-alta': () =>
    buildDefenseBasculationDemo({
      title: 'Dinámica Presión Alta (3/4) · Acoso y Orientación',
      notes:
        'PRESIÓN ALTA:\n1. El punta acosa al cierre rival orientando el pase hacia una banda.\n2. Al llegar el balón a banda, todo el bloque bascula para cerrar pase interior y provocar robo.',
      baseHome: [
        { x: 6.2, y: 10.0, role: 'POR', isGK: true },
        { x: 16.5, y: 10.0, role: 'CIE' },
        { x: 21.5, y: 4.6, role: 'ALA' },
        { x: 21.5, y: 15.4, role: 'ALA' },
        { x: 25.2, y: 10.0, role: 'PÍV' },
      ],
      shiftFactor: 0.42,
      pressAdvance: 1.8,
    }),

  '1-2-1-def': () =>
    buildDefenseBasculationDemo({
      title: 'Dinámica Defensa Rombo (Media) · Basculación 1-2-1',
      notes:
        'DEFENSA EN ROMBO (MEDIA PISTA):\n1. El equipo bascula unido según la posición del balón.\n2. El ala de lado débil cierra la línea de pase interior hacia el pívot rival.',
      baseHome: [
        { x: 2.2, y: 10.0, role: 'POR', isGK: true },
        { x: 8.8, y: 10.0, role: 'CIE' },
        { x: 15.2, y: 5.6, role: 'ALA' },
        { x: 15.2, y: 14.4, role: 'ALA' },
        { x: 20.6, y: 10.0, role: 'PÍV' },
      ],
      shiftFactor: 0.45,
      pressAdvance: 1.6,
    }),

  'def-2-2-media': () =>
    buildDefenseBasculationDemo({
      title: 'Dinámica Defensa 2-2 (Media) · Caja Compacta',
      notes:
        'DEFENSA EN CAJA 2-2 (MEDIA PISTA):\n1. Dos líneas compactas cierran por completo el pasillo central.\n2. Al pase a banda, el ala salta a presionar mientras la línea trasera protege el pívot.',
      baseHome: [
        { x: 2.4, y: 10.0, role: 'POR', isGK: true },
        { x: 10.8, y: 6.6, role: 'CIE' },
        { x: 10.8, y: 13.4, role: 'CIE' },
        { x: 18.6, y: 6.2, role: 'ALA' },
        { x: 18.6, y: 13.8, role: 'ALA' },
      ],
      shiftFactor: 0.44,
      pressAdvance: 1.5,
    }),

  'def-baja-caja': () =>
    buildDefenseBasculationDemo({
      title: 'Dinámica Defensa 2-2 (Baja 10m) · Protección de Área',
      notes:
        'DEFENSA BAJA EN CAJA (10m):\n1. El bloque protege la frontal del área negando disparos francos.\n2. Basculaciones cortas y rápidas manteniendo siempre las distancias entre líneas.',
      baseHome: [
        { x: 1.8, y: 10.0, role: 'POR', isGK: true },
        { x: 6.8, y: 7.0, role: 'CIE' },
        { x: 6.8, y: 13.0, role: 'CIE' },
        { x: 12.2, y: 6.8, role: 'ALA' },
        { x: 12.2, y: 13.2, role: 'ALA' },
      ],
      shiftFactor: 0.36,
      pressAdvance: 1.2,
    }),

  'def-3-1-baja': () =>
    buildDefenseBasculationDemo({
      title: 'Dinámica Defensa 3-1 (Baja) · Cierre Frontal',
      notes:
        'DEFENSA 3-1 BAJA:\n1. Tres jugadores blindan los 6-9 metros frente a remates y diagonales.\n2. El punta incomoda al poseedor exterior y queda preparado para el contragolpe.',
      baseHome: [
        { x: 1.8, y: 10.0, role: 'POR', isGK: true },
        { x: 7.6, y: 10.0, role: 'CIE' },
        { x: 9.8, y: 4.8, role: 'ALA' },
        { x: 9.8, y: 15.2, role: 'ALA' },
        { x: 16.4, y: 10.0, role: 'PÍV' },
      ],
      shiftFactor: 0.38,
      pressAdvance: 1.3,
    }),

  'def-4v5-y': () => ({
    title: 'Dinámica Inferioridad 4v5 (En Y) · Defensa al Portero-Jugador',
    viewMode: 'full',
    notes:
      'DEFENSA EN INFERIORIDAD 4v5 (EN Y):\n1. El rival circula rápido de banda a banda con 5 jugadores.\n2. Los 4 defensores basculan como un acordeón tapando siempre el tiro exterior y el pase al 2º palo.',
    frames: [
      makeFrame('d4v5_1', 'Fase 1: Balón Frontal (PJ)', {
        ball: { x: 15.6, y: 10.0 },
        home: [
          { x: 1.6, y: 10.0, role: 'POR', isGK: true },
          { x: 5.8, y: 10.0, role: 'CIE' },
          { x: 9.8, y: 6.4, role: 'ALA' },
          { x: 9.8, y: 13.6, role: 'ALA' },
          { x: 13.4, y: 10.0, role: 'PÍV' },
        ],
        away: [
          { x: 16.4, y: 10.0, role: 'PJ', isFlyingGK: true, facing: Math.PI },
          { x: 11.4, y: 2.2, role: 'ALA', facing: Math.PI },
          { x: 11.4, y: 17.8, role: 'ALA', facing: Math.PI },
          { x: 3.8, y: 4.4, role: 'PÍV', facing: 0.8 },
          { x: 3.8, y: 15.6, role: 'PÍV', facing: -0.8 },
        ],
        drawings: [{ type: 'pass', color: '#FACC15', x1: 15.6, y1: 9.6, x2: 12.0, y2: 2.8 }],
      }),
      makeFrame('d4v5_2', 'Fase 2: Bascula a Banda Izq.', {
        ball: { x: 11.4, y: 2.8 },
        home: [
          { x: 1.6, y: 8.8, role: 'POR', isGK: true },
          { x: 5.2, y: 11.4, role: 'CIE' },
          { x: 9.6, y: 4.4, role: 'ALA' },
          { x: 8.8, y: 11.6, role: 'ALA' },
          { x: 12.4, y: 7.4, role: 'PÍV' },
        ],
        away: [
          { x: 16.0, y: 8.2, role: 'PJ', isFlyingGK: true, facing: Math.PI },
          { x: 11.2, y: 2.2, role: 'ALA', facing: 1.4 },
          { x: 11.6, y: 17.6, role: 'ALA', facing: Math.PI },
          { x: 3.8, y: 4.2, role: 'PÍV', facing: 0.8 },
          { x: 3.8, y: 14.8, role: 'PÍV', facing: -0.8 },
        ],
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 11.8, y1: 3.2, x2: 15.6, y2: 7.8 },
          { type: 'text', color: '#4ADE80', x1: 6.4, y1: 13.8, text: 'TAPAR 2º PALO' },
        ],
      }),
      makeFrame('d4v5_3', 'Fase 3: Cambio a Banda Der.', {
        ball: { x: 11.4, y: 17.2 },
        home: [
          { x: 1.6, y: 11.2, role: 'POR', isGK: true },
          { x: 5.2, y: 8.6, role: 'CIE' },
          { x: 8.8, y: 8.4, role: 'ALA' },
          { x: 9.6, y: 15.6, role: 'ALA' },
          { x: 12.4, y: 12.6, role: 'PÍV' },
        ],
        away: [
          { x: 16.0, y: 11.8, role: 'PJ', isFlyingGK: true, facing: Math.PI },
          { x: 11.6, y: 2.4, role: 'ALA', facing: Math.PI },
          { x: 11.2, y: 17.8, role: 'ALA', facing: -1.4 },
          { x: 3.8, y: 5.2, role: 'PÍV', facing: 0.8 },
          { x: 3.8, y: 15.8, role: 'PÍV', facing: -0.8 },
        ],
        drawings: [{ type: 'zone', color: '#4ADE80', x1: 4.0, y1: 6.2, x2: 11.0, y2: 13.8 }],
      }),
    ],
  }),

  // --- ESPECIALES (5v4 Y ABP) ---
  '5v4': () => ({
    title: 'Dinámica 5v4 (1-2-2) · Circulación y 2º Palo',
    viewMode: 'half',
    notes:
      'ATAQUE 5v4 EN 1-2-2:\n1. Circulación rápida PJ → Ala Izq → PJ → Ala Der para mover la caja rival.\n2. Cuando salta el defensor al ala, pase diagonal raso al segundo palo.',
    frames: [
      makeFrame('d5v4_1', 'Fase 1: PJ → Ala Izq.', {
        ball: { x: 24.4, y: 10.0 },
        home: [
          { x: 23.4, y: 10.0, role: 'PJ', isFlyingGK: true, facing: -0.6 },
          { x: 28.5, y: 2.2, role: 'ALA', facing: 0.5 },
          { x: 28.5, y: 17.8, role: 'ALA', facing: -0.5 },
          { x: 36.2, y: 4.4, role: 'PÍV', facing: 0.7 },
          { x: 36.2, y: 15.6, role: 'PÍV', facing: -0.7 },
        ],
        away: reactiveAwayDefense({ x: 24.4, y: 10.0 }, { style: 'box', depth: 1.5 }),
        drawings: [{ type: 'pass', color: '#FACC15', x1: 24.4, y1: 9.4, x2: 28.0, y2: 3.0 }],
      }),
      makeFrame('d5v4_2', 'Fase 2: Cambio de Banda', {
        ball: { x: 28.5, y: 3.0 },
        home: [
          { x: 24.0, y: 8.6, role: 'PJ', isFlyingGK: true, facing: 0.4 },
          { x: 28.6, y: 2.2, role: 'ALA', facing: 1.8 },
          { x: 28.6, y: 17.8, role: 'ALA', facing: -0.5 },
          { x: 36.4, y: 4.4, role: 'PÍV', facing: 0.7 },
          { x: 36.2, y: 14.8, role: 'PÍV', facing: -0.7 },
        ],
        away: reactiveAwayDefense({ x: 28.5, y: 3.0 }, { style: 'box', depth: 1.8 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 28.2, y1: 3.2, x2: 24.6, y2: 8.2 },
          { type: 'pass', color: '#38BDF8', x1: 24.6, y1: 9.2, x2: 28.2, y2: 17.0 },
        ],
      }),
      makeFrame('d5v4_3', 'Fase 3: Diagonal al 2º Palo', {
        ball: { x: 28.8, y: 17.0 },
        home: [
          { x: 24.2, y: 11.8, role: 'PJ', isFlyingGK: true, facing: 0 },
          { x: 29.0, y: 2.4, role: 'ALA', facing: 0.5 },
          { x: 28.8, y: 17.6, role: 'ALA', facing: -0.9 },
          { x: 36.2, y: 5.8, role: 'PÍV', facing: 0.7 },
          { x: 36.4, y: 15.2, role: 'PÍV', facing: -0.7 },
        ],
        away: reactiveAwayDefense({ x: 28.8, y: 17.0 }, { style: 'box', depth: 1.8 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 29.2, y1: 16.6, x2: 35.8, y2: 6.4 },
          { type: 'shot', color: '#FB7185', x1: 36.6, y1: 6.2, x2: 39.6, y2: 9.8 },
        ],
      }),
    ],
  }),

  '5v4-2-1-2': () => ({
    title: 'Dinámica 5v4 (2-1-2) · Hombre Entre Líneas',
    viewMode: 'half',
    notes:
      'ATAQUE 5v4 EN 2-1-2:\n1. Los dos jugadores altos mueven el balón buscando pase interior al enlace entre líneas.\n2. El enlace atrae a dos defensores y descarga libre a la esquina del 2º palo.',
    frames: [
      makeFrame('d5212_1', 'Fase 1: Circulación Exterior', {
        ball: { x: 25.6, y: 5.8 },
        home: [
          { x: 24.8, y: 5.5, role: 'PJ', isFlyingGK: true, facing: 1.4 },
          { x: 24.8, y: 14.5, role: 'ALA', facing: 0 },
          { x: 31.0, y: 10.0, role: 'CIE', facing: Math.PI },
          { x: 36.8, y: 3.4, role: 'PÍV', facing: 0.7 },
          { x: 36.8, y: 16.6, role: 'PÍV', facing: -0.7 },
        ],
        away: reactiveAwayDefense({ x: 25.6, y: 5.8 }, { style: 'box', depth: 1.5 }),
        drawings: [{ type: 'pass', color: '#FACC15', x1: 25.0, y1: 6.4, x2: 25.0, y2: 13.6 }],
      }),
      makeFrame('d5212_2', 'Fase 2: Pase al Jugador Interior', {
        ball: { x: 25.6, y: 14.2 },
        home: [
          { x: 25.0, y: 5.8, role: 'PJ', isFlyingGK: true, facing: 0.4 },
          { x: 24.8, y: 14.5, role: 'ALA', facing: -0.6 },
          { x: 31.2, y: 10.4, role: 'CIE', facing: Math.PI },
          { x: 36.8, y: 3.8, role: 'PÍV', facing: 0.8 },
          { x: 36.8, y: 16.2, role: 'PÍV', facing: -0.8 },
        ],
        away: reactiveAwayDefense({ x: 25.6, y: 14.2 }, { style: 'box', depth: 1.6 }),
        drawings: [{ type: 'pass', color: '#FACC15', x1: 25.8, y1: 13.8, x2: 30.6, y2: 10.8 }],
      }),
      makeFrame('d5212_3', 'Fase 3: Descarga al 2º Palo', {
        ball: { x: 31.4, y: 10.2 },
        home: [
          { x: 25.8, y: 6.2, role: 'PJ', isFlyingGK: true, facing: 0.3 },
          { x: 25.8, y: 14.2, role: 'ALA', facing: -0.3 },
          { x: 31.4, y: 10.2, role: 'CIE', facing: -0.8 },
          { x: 36.8, y: 4.8, role: 'PÍV', facing: 0.8 },
          { x: 36.8, y: 15.6, role: 'PÍV', facing: -0.8 },
        ],
        away: reactiveAwayDefense({ x: 31.4, y: 10.2 }, { style: 'box', depth: 2.0 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 31.8, y1: 9.6, x2: 36.2, y2: 5.4 },
          { type: 'shot', color: '#FB7185', x1: 37.0, y1: 5.2, x2: 39.6, y2: 9.8 },
        ],
      }),
    ],
  }),

  'corner': () => ({
    title: 'Dinámica ABP · Córner con Bloqueo y Remate',
    viewMode: 'half',
    notes:
      'CÓRNER OFENSIVO:\n1. El pívot bloquea al defensor del rematador.\n2. El ala ataca libre la frontal de 6m mientras el cierre guarda vigilancias.',
    frames: [
      makeFrame('dcor_1', 'Fase 1: Bloqueo en Área', {
        ball: { x: 39.8, y: 0.2 },
        home: [
          { x: 18.5, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 24.0, y: 10.0, role: 'CIE', facing: 0 },
          { x: 39.6, y: 0.4, role: 'ALA', facing: 2.2 },
          { x: 31.2, y: 14.8, role: 'ALA', facing: -0.8 },
          { x: 34.4, y: 9.8, role: 'PÍV', facing: 1.5 },
        ],
        away: [
          { x: 38.6, y: 9.2, role: 'POR', isGK: true },
          { x: 35.8, y: 7.4, role: 'CIE' },
          { x: 33.4, y: 13.6, role: 'ALA' },
          { x: 34.8, y: 3.4, role: 'ALA' },
          { x: 28.8, y: 9.6, role: 'PÍV' },
        ],
        drawings: [
          { type: 'screen', color: '#FB923C', x1: 34.4, y1: 9.8, x2: 33.8, y2: 12.6 },
          { type: 'run', color: '#F8FAFC', x1: 31.2, y1: 14.8, x2: 33.6, y2: 8.6 },
          { type: 'pass', color: '#FACC15', x1: 39.4, y1: 0.6, x2: 34.0, y2: 8.4 },
        ],
      }),
      makeFrame('dcor_2', 'Fase 2: Remate Frontal', {
        ball: { x: 34.0, y: 8.4 },
        home: [
          { x: 18.5, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 24.8, y: 10.0, role: 'CIE', facing: 0 },
          { x: 38.8, y: 1.6, role: 'ALA', facing: 2.2 },
          { x: 33.6, y: 8.6, role: 'ALA', facing: 0.25 },
          { x: 34.6, y: 12.6, role: 'PÍV', facing: 0 },
        ],
        away: [
          { x: 38.4, y: 9.4, role: 'POR', isGK: true },
          { x: 35.8, y: 9.4, role: 'CIE' },
          { x: 33.4, y: 13.4, role: 'ALA' },
          { x: 34.8, y: 4.4, role: 'ALA' },
          { x: 29.0, y: 9.4, role: 'PÍV' },
        ],
        drawings: [{ type: 'shot', color: '#FB7185', x1: 34.4, y1: 8.6, x2: 39.7, y2: 10.4 }],
      }),
    ],
  }),

  'kickin': () => ({
    title: 'Dinámica ABP · Saque de Banda al 2º Palo',
    viewMode: 'half',
    notes:
      'SAQUE DE BANDA EN FINALIZACIÓN:\n1. Bloqueo interior para liberar disparo exterior del cierre.\n2. Pase-tiro potente al segundo palo donde entra el pívot.',
    frames: [
      makeFrame('dki_1', 'Fase 1: Pantalla y Salida', {
        ball: { x: 31.5, y: 0.0 },
        home: [
          { x: 18.5, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 23.6, y: 11.4, role: 'CIE', facing: -0.4 },
          { x: 31.5, y: 0.2, role: 'ALA', facing: 1.57 },
          { x: 31.0, y: 14.8, role: 'ALA', facing: -0.5 },
          { x: 31.6, y: 9.2, role: 'PÍV', facing: 0 },
        ],
        away: [
          { x: 38.4, y: 9.4, role: 'POR', isGK: true },
          { x: 34.4, y: 10.2, role: 'CIE' },
          { x: 31.8, y: 4.8, role: 'ALA' },
          { x: 34.0, y: 13.8, role: 'ALA' },
          { x: 27.6, y: 10.6, role: 'PÍV' },
        ],
        drawings: [
          { type: 'screen', color: '#FB923C', x1: 31.6, y1: 9.2, x2: 28.6, y2: 10.2 },
          { type: 'run', color: '#F8FAFC', x1: 23.6, y1: 11.4, x2: 29.8, y2: 7.4 },
          { type: 'pass', color: '#FACC15', x1: 31.5, y1: 0.4, x2: 30.2, y2: 7.0 },
        ],
      }),
      makeFrame('dki_2', 'Fase 2: Tiro / 2º Palo', {
        ball: { x: 30.4, y: 7.4 },
        home: [
          { x: 18.5, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 29.8, y: 7.4, role: 'CIE', facing: 0.25 },
          { x: 30.6, y: 1.8, role: 'ALA', facing: 0.5 },
          { x: 35.6, y: 13.2, role: 'ALA', facing: -0.5 },
          { x: 31.6, y: 10.4, role: 'PÍV', facing: 0 },
        ],
        away: [
          { x: 38.4, y: 9.6, role: 'POR', isGK: true },
          { x: 34.4, y: 10.6, role: 'CIE' },
          { x: 31.8, y: 5.4, role: 'ALA' },
          { x: 34.6, y: 13.2, role: 'ALA' },
          { x: 29.0, y: 11.4, role: 'PÍV' },
        ],
        drawings: [
          { type: 'shot', color: '#FB7185', x1: 30.8, y1: 7.6, x2: 39.6, y2: 10.4 },
          { type: 'pass', color: '#4ADE80', x1: 30.6, y1: 8.0, x2: 35.2, y2: 12.8 },
        ],
      }),
    ],
  }),

  'falta-barrera': () => ({
    title: 'Dinámica ABP · Falta Frontal con Amago y Apertura',
    viewMode: 'half',
    notes:
      'FALTA FRONTAL:\n1. Primer lanzador amaga por encima del balón arrastrando a la barrera.\n2. Toque corto al ala libre fuera de la barrera para golpeo franco.',
    frames: [
      makeFrame('dfal_1', 'Fase 1: Amago sobre Barrera', {
        ball: { x: 30.0, y: 10.0 },
        home: [
          { x: 18.5, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 22.0, y: 10.0, role: 'CIE', facing: 0 },
          { x: 29.0, y: 9.6, role: 'ALA', facing: 0 },
          { x: 29.4, y: 11.4, role: 'ALA', facing: -0.3 },
          { x: 32.8, y: 4.4, role: 'PÍV', facing: 0.4 },
        ],
        away: [
          { x: 38.8, y: 9.6, role: 'POR', isGK: true },
          { x: 34.8, y: 9.4, role: 'CIE' },
          { x: 34.8, y: 10.6, role: 'ALA' },
          { x: 34.2, y: 5.4, role: 'ALA' },
          { x: 33.4, y: 14.4, role: 'PÍV' },
        ],
        drawings: [
          { type: 'run', color: '#F8FAFC', x1: 29.0, y1: 9.6, x2: 32.4, y2: 13.8 },
          { type: 'pass', color: '#FACC15', x1: 30.0, y1: 10.0, x2: 32.8, y2: 5.2 },
        ],
      }),
      makeFrame('dfal_2', 'Fase 2: Apertura y Disparo', {
        ball: { x: 33.0, y: 5.2 },
        home: [
          { x: 18.5, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 23.0, y: 10.0, role: 'CIE', facing: 0 },
          { x: 32.4, y: 13.8, role: 'ALA', facing: -0.4 },
          { x: 29.8, y: 10.6, role: 'ALA', facing: -0.6 },
          { x: 33.2, y: 4.8, role: 'PÍV', facing: 0.6 },
        ],
        away: [
          { x: 38.8, y: 9.0, role: 'POR', isGK: true },
          { x: 35.0, y: 8.6, role: 'CIE' },
          { x: 34.8, y: 11.0, role: 'ALA' },
          { x: 34.6, y: 6.2, role: 'ALA' },
          { x: 33.4, y: 13.8, role: 'PÍV' },
        ],
        drawings: [{ type: 'shot', color: '#FB7185', x1: 33.6, y1: 5.2, x2: 39.6, y2: 10.6 }],
      }),
    ],
  }),

  'rotacion-2': () => ({
    title: 'Dinámica Rotación de 2 · Intercambio y Relevo',
    viewMode: 'full',
    notes:
      'ROTACIÓN DE 2 JUGADORES:\n1. El cierre (#4) pasa al ala izquierda (#7) y corta buscando paralela o arrastrando marca.\n2. El ala (#7) conduce hacia el centro ocupando el puesto de cierre mientras #4 releva en banda.\n3. Se repite el intercambio en el lado fuerte hasta liberar pase al pívot (#9) o tiro exterior.',
    frames: [
      makeFrame('dr2_1', 'Fase 1: Pase y Corte', {
        ball: { x: 13.2, y: 8.2 },
        home: [
          { x: 2.2, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 12.2, y: 8.6, role: 'CIE', facing: -0.6 },
          { x: 19.6, y: 2.8, role: 'ALA', facing: 0.4 },
          { x: 20.6, y: 17.0, role: 'ALA', facing: -0.3 },
          { x: 30.2, y: 11.4, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 13.2, y: 8.2 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 13.2, y1: 8.2, x2: 19.0, y2: 3.4 },
          { type: 'run', color: '#38BDF8', x1: 12.2, y1: 8.6, x2: 24.4, y2: 3.0 },
          { type: 'text', color: '#38BDF8', x1: 18.0, y1: 1.4, text: 'INTERCAMBIO DE 2' },
        ],
      }),
      makeFrame('dr2_2', 'Fase 2: Relevo al Centro', {
        ball: { x: 16.0, y: 6.4 },
        home: [
          { x: 2.6, y: 9.8, role: 'POR', isGK: true, facing: 0 },
          { x: 23.6, y: 3.0, role: 'CIE', facing: 0.2 },
          { x: 15.2, y: 6.8, role: 'ALA', facing: 0.2 },
          { x: 21.4, y: 16.8, role: 'ALA', facing: -0.3 },
          { x: 30.4, y: 10.6, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 16.0, y: 6.4 }),
        drawings: [
          { type: 'dribble', color: '#F8FAFC', x1: 15.2, y1: 6.8, x2: 13.2, y2: 9.6 },
          { type: 'pass', color: '#FACC15', x1: 14.0, y1: 9.2, x2: 22.8, y2: 3.6 },
        ],
      }),
      makeFrame('dr2_3', 'Fase 3: Nuevo Relevo', {
        ball: { x: 23.0, y: 3.4 },
        home: [
          { x: 3.0, y: 9.6, role: 'POR', isGK: true, facing: 0 },
          { x: 23.2, y: 3.0, role: 'CIE', facing: 0.4 },
          { x: 13.4, y: 9.6, role: 'ALA', facing: 0 },
          { x: 23.2, y: 16.4, role: 'ALA', facing: -0.4 },
          { x: 30.8, y: 8.8, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 23.0, y: 3.4 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 23.4, y1: 3.8, x2: 30.0, y2: 8.4 },
          { type: 'run', color: '#4ADE80', x1: 23.2, y1: 16.4, x2: 34.0, y2: 13.2 },
        ],
      }),
      makeFrame('dr2_4', 'Fase 4: Conexión Pívot / 2º Palo', {
        ball: { x: 30.2, y: 9.2 },
        home: [
          { x: 3.6, y: 9.8, role: 'POR', isGK: true, facing: 0 },
          { x: 26.8, y: 5.0, role: 'CIE', facing: 0.3 },
          { x: 18.0, y: 10.2, role: 'ALA', facing: 0 },
          { x: 34.0, y: 13.2, role: 'ALA', facing: -0.4 },
          { x: 30.8, y: 9.0, role: 'PÍV', facing: 0.8 },
        ],
        away: reactiveAwayDefense({ x: 30.2, y: 9.2 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 31.0, y1: 9.4, x2: 33.4, y2: 12.6 },
          { type: 'shot', color: '#FB7185', x1: 34.4, y1: 13.0, x2: 39.6, y2: 10.6 },
        ],
      }),
    ],
  }),

  'rotacion-3': () => ({
    title: 'Dinámica Rotación de 3 (Rueda) · Movimiento Continuo',
    viewMode: 'full',
    notes:
      'ROTACIÓN DE 3 (RUEDA EN 3-1):\n1. El cierre (#4) pasa al ala izquierda (#7) y corta; el ala derecha (#10) baja al puesto de cierre.\n2. #7 juega con el nuevo cierre (#10) mientras #4 completa la rueda abriéndose a banda derecha.\n3. #10 pasa a #4 y corta, mientras #7 baja al centro — la rueda desajusta la defensa y abre el pase al pívot (#9).',
    frames: [
      makeFrame('dr3_1', 'Fase 1: Cierre → Ala Izq. y Corte', {
        ball: { x: 13.0, y: 9.8 },
        home: [
          { x: 2.2, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 12.0, y: 10.0, role: 'CIE', facing: -0.6 },
          { x: 19.2, y: 2.8, role: 'ALA', facing: 0.4 },
          { x: 19.2, y: 17.2, role: 'ALA', facing: -0.5 },
          { x: 30.4, y: 10.0, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 13.0, y: 9.8 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 13.0, y1: 9.8, x2: 18.6, y2: 3.4 },
          { type: 'run', color: '#38BDF8', x1: 12.0, y1: 10.0, x2: 20.6, y2: 16.8 },
          { type: 'run', color: '#F8FAFC', x1: 19.2, y1: 17.2, x2: 12.6, y2: 10.4 },
          { type: 'text', color: '#38BDF8', x1: 16.4, y1: 14.0, text: 'RUEDA DE 3' },
        ],
      }),
      makeFrame('dr3_2', 'Fase 2: Nuevo Cierre (#10)', {
        ball: { x: 19.6, y: 3.4 },
        home: [
          { x: 2.6, y: 9.8, role: 'POR', isGK: true, facing: 0 },
          { x: 20.4, y: 16.8, role: 'CIE', facing: -0.4 },
          { x: 19.6, y: 2.8, role: 'ALA', facing: 2.2 },
          { x: 12.6, y: 10.2, role: 'ALA', facing: 0 },
          { x: 30.4, y: 8.6, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 19.6, y: 3.4 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 19.2, y1: 3.6, x2: 13.4, y2: 9.6 },
          { type: 'run', color: '#38BDF8', x1: 19.6, y1: 2.8, x2: 12.8, y2: 10.0 },
        ],
      }),
      makeFrame('dr3_3', 'Fase 3: Cambio a Banda Der.', {
        ball: { x: 13.6, y: 10.4 },
        home: [
          { x: 2.8, y: 10.0, role: 'POR', isGK: true, facing: 0 },
          { x: 20.6, y: 17.2, role: 'CIE', facing: -0.4 },
          { x: 19.6, y: 2.8, role: 'ALA', facing: 0.4 },
          { x: 12.6, y: 10.2, role: 'ALA', facing: 0.6 },
          { x: 30.6, y: 11.4, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 13.6, y: 10.4 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 13.6, y1: 10.4, x2: 20.0, y2: 16.6 },
          { type: 'run', color: '#38BDF8', x1: 12.6, y1: 10.2, x2: 21.0, y2: 3.0 },
          { type: 'run', color: '#F8FAFC', x1: 19.6, y1: 2.8, x2: 13.2, y2: 9.8 },
        ],
      }),
      makeFrame('dr3_4', 'Fase 4: Desajuste y Pase al Pívot', {
        ball: { x: 21.4, y: 16.8 },
        home: [
          { x: 3.4, y: 10.2, role: 'POR', isGK: true, facing: 0 },
          { x: 21.2, y: 17.2, role: 'CIE', facing: -0.4 },
          { x: 14.0, y: 10.0, role: 'ALA', facing: 0 },
          { x: 23.6, y: 3.2, role: 'ALA', facing: 0.5 },
          { x: 30.8, y: 12.0, role: 'PÍV', facing: Math.PI },
        ],
        away: reactiveAwayDefense({ x: 21.4, y: 16.8 }),
        drawings: [
          { type: 'pass', color: '#FACC15', x1: 21.8, y1: 16.4, x2: 30.0, y2: 12.4 },
          { type: 'run', color: '#4ADE80', x1: 23.6, y1: 3.2, x2: 34.4, y2: 7.4 },
        ],
      }),
    ],
  }),
};

function mirrorFramesList(frames) {
  return frames.map((f) => ({
    ...f,
    tokens: f.tokens.map((t) => {
      if (t.team === 'ball' || t.team === 'cone') {
        return { ...t, x: Number((40 - t.x).toFixed(2)), y: Number((20 - t.y).toFixed(2)) };
      }
      const swappedTeam = t.team === 'home' ? 'away' : 'home';
      const idx = t.id.slice(1);
      return {
        ...t,
        id: `${swappedTeam === 'home' ? 'h' : 'a'}${idx}`,
        team: swappedTeam,
        x: Number((40 - t.x).toFixed(2)),
        y: Number((20 - t.y).toFixed(2)),
        facing: typeof t.facing === 'number' ? mirrorAngle(t.facing) : undefined,
      };
    }),
    drawings: (f.drawings || []).map((d) => ({
      ...d,
      x1: typeof d.x1 === 'number' ? Number((40 - d.x1).toFixed(2)) : d.x1,
      y1: typeof d.y1 === 'number' ? Number((20 - d.y1).toFixed(2)) : d.y1,
      x2: typeof d.x2 === 'number' ? Number((40 - d.x2).toFixed(2)) : d.x2,
      y2: typeof d.y2 === 'number' ? Number((20 - d.y2).toFixed(2)) : d.y2,
      points: Array.isArray(d.points)
        ? d.points.map((pt) => ({ x: Number((40 - pt.x).toFixed(2)), y: Number((20 - pt.y).toFixed(2)) }))
        : d.points,
    })),
  }));
}

/**
 * Espeja una secuencia completa (fases y variantes) para verla ejecutada por el equipo Rival.
 */
export function mirrorSequence(seq) {
  if (!seq) return null;
  const branches = Array.isArray(seq.branches) && seq.branches.length > 0
    ? seq.branches.map((b) => ({ ...b, frames: mirrorFramesList(b.frames) }))
    : null;
  const frames = branches ? branches[0].frames : mirrorFramesList(seq.frames || []);
  return {
    ...seq,
    title: `${seq.title} (Rival)`,
    viewMode: 'full',
    branches,
    frames,
  };
}

/**
 * Devuelve la demostración animada completa para un sistema de juego.
 * Si team === 'away', espeja horizontalmente toda la pista e intercambia roles Local/Rival.
 */
export function getFormationDemo(formationId, team = 'home') {
  const builder = DEMO_BUILDERS[formationId];
  if (!builder) return null;
  const demo = builder();
  if (team !== 'away') return demo;
  return mirrorSequence(demo);
}
