/**
 * Sistemas tácticos reglamentarios de Fútbol Sala y jugadas maestras precargadas.
 * Coordenadas en metros reales sobre pista FIFA 40x20m:
 *   Equipo Local ataca hacia la derecha (x -> 40)
 *   Equipo Rival ataca hacia la izquierda (x -> 0)
 */

export function createDefaultTokens() {
  return [
    // Equipo Local (Azul eléctrico / Blanco) - Sistema 3-1 inicial
    { id: 'h1', team: 'home', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 2.2, y: 10.0 },
    { id: 'h2', team: 'home', number: '4', role: 'CIE', isGK: false, isFlyingGK: false, x: 11.5, y: 10.0 },
    { id: 'h3', team: 'home', number: '7', role: 'ALA', isGK: false, isFlyingGK: false, x: 18.5, y: 3.4 },
    { id: 'h4', team: 'home', number: '10', role: 'ALA', isGK: false, isFlyingGK: false, x: 18.5, y: 16.6 },
    { id: 'h5', team: 'home', number: '9', role: 'PÍV', isGK: false, isFlyingGK: false, x: 29.0, y: 10.0 },

    // Equipo Rival (Rojo carmesí) - Defensa en caja / rombo medio
    { id: 'a1', team: 'away', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 37.8, y: 10.0 },
    { id: 'a2', team: 'away', number: '5', role: 'CIE', isGK: false, isFlyingGK: false, x: 31.2, y: 10.0 },
    { id: 'a3', team: 'away', number: '8', role: 'ALA', isGK: false, isFlyingGK: false, x: 24.5, y: 5.5 },
    { id: 'a4', team: 'away', number: '11', role: 'ALA', isGK: false, isFlyingGK: false, x: 24.5, y: 14.5 },
    { id: 'a5', team: 'away', number: '6', role: 'PÍV', isGK: false, isFlyingGK: false, x: 16.0, y: 10.0 },

    // Balón reglamentario (62 cm)
    { id: 'ball', team: 'ball', number: '', role: 'BALÓN', x: 12.6, y: 10.0 },
  ];
}

/**
 * Presets de colocación táctica para el equipo Local o Rival.
 * Cada posición se expresa en coordenadas del equipo Local (atacando hacia x=40).
 * Al aplicar al equipo Rival, se espejan horizontalmente (40 - x).
 */
export const FORMATIONS = Object.freeze({
  '3-1': {
    id: '3-1',
    name: '3-1 (Rombo / Pívot)',
    description: 'Cierre distribuidor, dos alas en amplitud y pívot de referencia.',
    positions: [
      { x: 2.2, y: 10.0, role: 'POR', isGK: true, isFlyingGK: false },
      { x: 12.0, y: 10.0, role: 'CIE', isGK: false, isFlyingGK: false },
      { x: 19.2, y: 3.2, role: 'ALA', isGK: false, isFlyingGK: false },
      { x: 19.2, y: 16.8, role: 'ALA', isGK: false, isFlyingGK: false },
      { x: 29.5, y: 10.0, role: 'PÍV', isGK: false, isFlyingGK: false },
    ],
    ball: { x: 13.1, y: 10.0 },
  },
  '4-0': {
    id: '4-0',
    name: '4-0 (En línea)',
    description: 'Cuatro jugadores en primera línea para generar espacios a espalda.',
    positions: [
      { x: 2.4, y: 10.0, role: 'POR', isGK: true, isFlyingGK: false },
      { x: 14.0, y: 3.0, role: 'ALA', isGK: false, isFlyingGK: false },
      { x: 13.0, y: 7.8, role: 'CIE', isGK: false, isFlyingGK: false },
      { x: 13.0, y: 12.2, role: 'CIE', isGK: false, isFlyingGK: false },
      { x: 14.0, y: 17.0, role: 'ALA', isGK: false, isFlyingGK: false },
    ],
    ball: { x: 14.0, y: 7.8 },
  },
  '2-2': {
    id: '2-2',
    name: '2-2 (Cuadrado)',
    description: 'Equilibrio en dos líneas de dos; ideal en defensa en caja o salida.',
    positions: [
      { x: 2.2, y: 10.0, role: 'POR', isGK: true, isFlyingGK: false },
      { x: 12.5, y: 6.2, role: 'CIE', isGK: false, isFlyingGK: false },
      { x: 12.5, y: 13.8, role: 'CIE', isGK: false, isFlyingGK: false },
      { x: 23.5, y: 5.5, role: 'ALA', isGK: false, isFlyingGK: false },
      { x: 23.5, y: 14.5, role: 'ALA', isGK: false, isFlyingGK: false },
    ],
    ball: { x: 13.5, y: 6.2 },
  },
  '1-2-1-def': {
    id: '1-2-1-def',
    name: 'Defensa Rombo (Media)',
    description: 'Presión en media pista protegiendo el pase interior al pívot.',
    positions: [
      { x: 2.2, y: 10.0, role: 'POR', isGK: true, isFlyingGK: false },
      { x: 8.8, y: 10.0, role: 'CIE', isGK: false, isFlyingGK: false },
      { x: 15.2, y: 5.6, role: 'ALA', isGK: false, isFlyingGK: false },
      { x: 15.2, y: 14.4, role: 'ALA', isGK: false, isFlyingGK: false },
      { x: 21.5, y: 10.0, role: 'PÍV', isGK: false, isFlyingGK: false },
    ],
    ball: null,
  },
  '5v4': {
    id: '5v4',
    name: '5v4 (Portero-Jugador)',
    description: 'Superioridad numérica 1-2-2 con peto para atacar defensa cerrada.',
    positions: [
      { x: 23.5, y: 10.0, role: 'PJ', isGK: false, isFlyingGK: true },
      { x: 28.5, y: 2.4, role: 'ALA', isGK: false, isFlyingGK: false },
      { x: 28.5, y: 17.6, role: 'ALA', isGK: false, isFlyingGK: false },
      { x: 36.2, y: 4.5, role: 'PÍV', isGK: false, isFlyingGK: false },
      { x: 36.2, y: 15.5, role: 'PÍV', isGK: false, isFlyingGK: false },
    ],
    ball: { x: 24.5, y: 10.0 },
  },
  'corner': {
    id: 'corner',
    name: 'ABP: Córner Ofensivo',
    description: 'Saque de esquina con bloqueador, rematador al punto y cierre de seguridad.',
    positions: [
      { x: 4.0, y: 10.0, role: 'POR', isGK: true, isFlyingGK: false },
      { x: 23.0, y: 10.0, role: 'CIE', isGK: false, isFlyingGK: false },
      { x: 39.6, y: 0.4, role: 'ALA', isGK: false, isFlyingGK: false },
      { x: 31.8, y: 9.2, role: 'ALA', isGK: false, isFlyingGK: false },
      { x: 34.5, y: 14.2, role: 'PÍV', isGK: false, isFlyingGK: false },
    ],
    ball: { x: 39.8, y: 0.2 },
  },
  'kickin': {
    id: 'kickin',
    name: 'ABP: Saque de Banda',
    description: 'Estrategia en zona de finalización con aclarado al segundo palo.',
    positions: [
      { x: 4.0, y: 10.0, role: 'POR', isGK: true, isFlyingGK: false },
      { x: 22.0, y: 9.5, role: 'CIE', isGK: false, isFlyingGK: false },
      { x: 31.5, y: 0.1, role: 'ALA', isGK: false, isFlyingGK: false },
      { x: 29.0, y: 13.0, role: 'ALA', isGK: false, isFlyingGK: false },
      { x: 35.0, y: 11.5, role: 'PÍV', isGK: false, isFlyingGK: false },
    ],
    ball: { x: 31.5, y: 0.0 },
  },
});

/**
 * Jugadas maestras precargadas (secuencias multi-fase animables).
 */
export const SAMPLE_PLAYS = [
  {
    id: 'play-paralela-31',
    title: '3-1 · Paralela y 2º Palo',
    viewMode: 'full',
    notes: 'CONSIGNAS CLAVE:\n1. El cierre fija por dentro y entrega al ala izquierda.\n2. El pívot arrastra a su marca hacia banda contraria abriendo el carril exterior.\n3. El cierre realiza corte en paralela; el ala derecha ataca el segundo palo tras el pase profundo.',
    frames: [
      {
        id: 'f1',
        name: 'Fase 1: Fijación',
        tokens: [
          { id: 'h1', team: 'home', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 2.5, y: 10.0 },
          { id: 'h2', team: 'home', number: '4', role: 'CIE', isGK: false, isFlyingGK: false, x: 14.0, y: 9.5 },
          { id: 'h3', team: 'home', number: '7', role: 'ALA', isGK: false, isFlyingGK: false, x: 21.0, y: 2.8 },
          { id: 'h4', team: 'home', number: '10', role: 'ALA', isGK: false, isFlyingGK: false, x: 21.5, y: 16.8 },
          { id: 'h5', team: 'home', number: '9', role: 'PÍV', isGK: false, isFlyingGK: false, x: 30.0, y: 9.2 },
          { id: 'a1', team: 'away', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 37.8, y: 10.0 },
          { id: 'a2', team: 'away', number: '5', role: 'CIE', isGK: false, isFlyingGK: false, x: 31.8, y: 9.4 },
          { id: 'a3', team: 'away', number: '8', role: 'ALA', isGK: false, isFlyingGK: false, x: 25.0, y: 5.0 },
          { id: 'a4', team: 'away', number: '11', role: 'ALA', isGK: false, isFlyingGK: false, x: 25.2, y: 14.5 },
          { id: 'a5', team: 'away', number: '6', role: 'PÍV', isGK: false, isFlyingGK: false, x: 18.2, y: 9.6 },
          { id: 'ball', team: 'ball', number: '', role: 'BALÓN', x: 15.1, y: 9.2 },
        ],
        drawings: [
          { id: 'd1', type: 'pass', color: '#FACC15', width: 3, x1: 15.1, y1: 9.2, x2: 20.5, y2: 3.4 },
          { id: 'd2', type: 'run', color: '#38BDF8', width: 3, x1: 30.0, y1: 9.2, x2: 31.0, y2: 14.5 },
          { id: 'd3', type: 'run', color: '#F8FAFC', width: 3, x1: 14.6, y1: 8.8, x2: 28.0, y2: 2.2 },
          { id: 'd4', type: 'text', color: '#FACC15', width: 3, x1: 24.0, y1: 1.4, text: 'PARALELA' },
        ],
      },
      {
        id: 'f2',
        name: 'Fase 2: Paralela',
        tokens: [
          { id: 'h1', team: 'home', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 3.5, y: 10.0 },
          { id: 'h2', team: 'home', number: '4', role: 'CIE', isGK: false, isFlyingGK: false, x: 28.5, y: 2.5 },
          { id: 'h3', team: 'home', number: '7', role: 'ALA', isGK: false, isFlyingGK: false, x: 21.8, y: 3.4 },
          { id: 'h4', team: 'home', number: '10', role: 'ALA', isGK: false, isFlyingGK: false, x: 26.5, y: 16.5 },
          { id: 'h5', team: 'home', number: '9', role: 'PÍV', isGK: false, isFlyingGK: false, x: 30.8, y: 14.6 },
          { id: 'a1', team: 'away', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 37.8, y: 9.0 },
          { id: 'a2', team: 'away', number: '5', role: 'CIE', isGK: false, isFlyingGK: false, x: 32.6, y: 13.6 },
          { id: 'a3', team: 'away', number: '8', role: 'ALA', isGK: false, isFlyingGK: false, x: 24.4, y: 4.8 },
          { id: 'a4', team: 'away', number: '11', role: 'ALA', isGK: false, isFlyingGK: false, x: 28.0, y: 11.8 },
          { id: 'a5', team: 'away', number: '6', role: 'PÍV', isGK: false, isFlyingGK: false, x: 24.0, y: 7.8 },
          { id: 'ball', team: 'ball', number: '', role: 'BALÓN', x: 22.8, y: 3.2 },
        ],
        drawings: [
          { id: 'd5', type: 'pass', color: '#FACC15', width: 3, x1: 22.8, y1: 3.2, x2: 28.0, y2: 2.6 },
          { id: 'd6', type: 'run', color: '#4ADE80', width: 3, x1: 26.5, y1: 16.5, x2: 34.8, y2: 12.6 },
          { id: 'd7', type: 'zone', color: '#4ADE80', width: 2, x1: 33.2, y1: 10.6, x2: 36.8, y2: 14.4 },
          { id: 'd8', type: 'text', color: '#4ADE80', width: 3, x1: 35.0, y1: 15.6, text: '2º PALO' },
        ],
      },
      {
        id: 'f3',
        name: 'Fase 3: Finalización',
        tokens: [
          { id: 'h1', team: 'home', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 4.5, y: 10.0 },
          { id: 'h2', team: 'home', number: '4', role: 'CIE', isGK: false, isFlyingGK: false, x: 32.8, y: 4.2 },
          { id: 'h3', team: 'home', number: '7', role: 'ALA', isGK: false, isFlyingGK: false, x: 21.0, y: 8.5 },
          { id: 'h4', team: 'home', number: '10', role: 'ALA', isGK: false, isFlyingGK: false, x: 35.0, y: 12.4 },
          { id: 'h5', team: 'home', number: '9', role: 'PÍV', isGK: false, isFlyingGK: false, x: 29.0, y: 15.8 },
          { id: 'a1', team: 'away', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 37.6, y: 8.6 },
          { id: 'a2', team: 'away', number: '5', role: 'CIE', isGK: false, isFlyingGK: false, x: 34.8, y: 8.4 },
          { id: 'a3', team: 'away', number: '8', role: 'ALA', isGK: false, isFlyingGK: false, x: 30.2, y: 6.2 },
          { id: 'a4', team: 'away', number: '11', role: 'ALA', isGK: false, isFlyingGK: false, x: 32.2, y: 13.4 },
          { id: 'a5', team: 'away', number: '6', role: 'PÍV', isGK: false, isFlyingGK: false, x: 26.8, y: 9.8 },
          { id: 'ball', team: 'ball', number: '', role: 'BALÓN', x: 33.4, y: 5.0 },
        ],
        drawings: [
          { id: 'd9', type: 'pass', color: '#FACC15', width: 3, x1: 33.4, y1: 5.0, x2: 34.9, y2: 11.7 },
          { id: 'd10', type: 'shot', color: '#FB7185', width: 3, x1: 35.4, y1: 12.0, x2: 39.7, y2: 10.6 },
        ],
      },
    ],
  },
  {
    id: 'play-5v4-pj',
    title: '5v4 · Portero-Jugador (Sobrecarga)',
    viewMode: 'half',
    notes: 'ATAQUE EN SUPERIORIDAD 5v4:\n1. Posicionamiento en 1-2-2 manteniendo máxima amplitud pegados a líneas de banda.\n2. Circulación rápida de banda a banda para mover la caja defensiva rival.\n3. Pase diagonal al segundo palo cuando el ala defensivo salta al poseedor.',
    frames: [
      {
        id: 'pj1',
        name: 'Fase 1: Circulación',
        tokens: [
          { id: 'h1', team: 'home', number: '5', role: 'PJ', isGK: false, isFlyingGK: true, x: 23.5, y: 10.0 },
          { id: 'h2', team: 'home', number: '4', role: 'ALA', isGK: false, isFlyingGK: false, x: 28.4, y: 2.2 },
          { id: 'h3', team: 'home', number: '7', role: 'ALA', isGK: false, isFlyingGK: false, x: 28.4, y: 17.8 },
          { id: 'h4', team: 'home', number: '10', role: 'PÍV', isGK: false, isFlyingGK: false, x: 36.2, y: 4.8 },
          { id: 'h5', team: 'home', number: '9', role: 'PÍV', isGK: false, isFlyingGK: false, x: 36.2, y: 15.2 },
          { id: 'a1', team: 'away', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 38.2, y: 10.0 },
          { id: 'a2', team: 'away', number: '5', role: 'CIE', isGK: false, isFlyingGK: false, x: 34.0, y: 7.4 },
          { id: 'a3', team: 'away', number: '8', role: 'CIE', isGK: false, isFlyingGK: false, x: 34.0, y: 12.6 },
          { id: 'a4', team: 'away', number: '11', role: 'ALA', isGK: false, isFlyingGK: false, x: 29.2, y: 7.2 },
          { id: 'a5', team: 'away', number: '6', role: 'ALA', isGK: false, isFlyingGK: false, x: 29.2, y: 12.8 },
          { id: 'ball', team: 'ball', number: '', role: 'BALÓN', x: 24.5, y: 9.8 },
        ],
        drawings: [
          { id: 'pjd1', type: 'pass', color: '#FACC15', width: 3, x1: 24.5, y1: 9.8, x2: 28.1, y2: 3.1 },
          { id: 'pjd2', type: 'zone', color: '#38BDF8', width: 2, x1: 31.0, y1: 6.2, x2: 35.4, y2: 13.8 },
          { id: 'pjd3', type: 'text', color: '#38BDF8', width: 3, x1: 33.2, y1: 15.0, text: 'CAJA 2-2 RIVAL' },
        ],
      },
      {
        id: 'pj2',
        name: 'Fase 2: Pase Interior',
        tokens: [
          { id: 'h1', team: 'home', number: '5', role: 'PJ', isGK: false, isFlyingGK: true, x: 24.0, y: 7.6 },
          { id: 'h2', team: 'home', number: '4', role: 'ALA', isGK: false, isFlyingGK: false, x: 29.2, y: 2.3 },
          { id: 'h3', team: 'home', number: '7', role: 'ALA', isGK: false, isFlyingGK: false, x: 29.5, y: 17.5 },
          { id: 'h4', team: 'home', number: '10', role: 'PÍV', isGK: false, isFlyingGK: false, x: 36.8, y: 5.0 },
          { id: 'h5', team: 'home', number: '9', role: 'PÍV', isGK: false, isFlyingGK: false, x: 36.2, y: 13.6 },
          { id: 'a1', team: 'away', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 38.2, y: 9.0 },
          { id: 'a2', team: 'away', number: '5', role: 'CIE', isGK: false, isFlyingGK: false, x: 34.4, y: 6.4 },
          { id: 'a3', team: 'away', number: '8', role: 'CIE', isGK: false, isFlyingGK: false, x: 34.2, y: 11.4 },
          { id: 'a4', team: 'away', number: '11', role: 'ALA', isGK: false, isFlyingGK: false, x: 29.8, y: 4.5 },
          { id: 'a5', team: 'away', number: '6', role: 'ALA', isGK: false, isFlyingGK: false, x: 29.8, y: 10.6 },
          { id: 'ball', team: 'ball', number: '', role: 'BALÓN', x: 29.6, y: 3.1 },
        ],
        drawings: [
          { id: 'pjd4', type: 'pass', color: '#FACC15', width: 3, x1: 29.6, y1: 3.1, x2: 35.6, y2: 13.0 },
          { id: 'pjd5', type: 'shot', color: '#FB7185', width: 3, x1: 36.6, y1: 13.3, x2: 39.7, y2: 10.8 },
          { id: 'pjd6', type: 'text', color: '#FACC15', width: 3, x1: 32.8, y1: 9.2, text: 'DIAGONAL' },
        ],
      },
    ],
  },
  {
    id: 'play-abp-corner',
    title: 'ABP · Córner con Bloqueo',
    viewMode: 'half',
    notes: 'ACCIÓN A BALÓN PARADO (SAQUE DE ESQUINA):\n1. El pívot (#9) realiza bloqueo ciego sobre el marcador del ala (#10).\n2. El #10 aprovecha la pantalla para entrar libre al punto de penalti (6m).\n3. El #4 asegura vigilancia defensiva en zona de rechace.',
    frames: [
      {
        id: 'c1',
        name: 'Fase 1: Bloqueo',
        tokens: [
          { id: 'h1', team: 'home', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 18.0, y: 10.0 },
          { id: 'h2', team: 'home', number: '4', role: 'CIE', isGK: false, isFlyingGK: false, x: 25.0, y: 10.0 },
          { id: 'h3', team: 'home', number: '7', role: 'ALA', isGK: false, isFlyingGK: false, x: 39.6, y: 0.4 },
          { id: 'h4', team: 'home', number: '10', role: 'ALA', isGK: false, isFlyingGK: false, x: 31.2, y: 15.2 },
          { id: 'h5', team: 'home', number: '9', role: 'PÍV', isGK: false, isFlyingGK: false, x: 34.4, y: 9.8 },
          { id: 'a1', team: 'away', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 38.6, y: 9.1 },
          { id: 'a2', team: 'away', number: '5', role: 'CIE', isGK: false, isFlyingGK: false, x: 35.8, y: 7.4 },
          { id: 'a3', team: 'away', number: '8', role: 'ALA', isGK: false, isFlyingGK: false, x: 33.4, y: 13.8 },
          { id: 'a4', team: 'away', number: '11', role: 'ALA', isGK: false, isFlyingGK: false, x: 34.8, y: 3.4 },
          { id: 'a5', team: 'away', number: '6', role: 'PÍV', isGK: false, isFlyingGK: false, x: 28.8, y: 9.6 },
          { id: 'ball', team: 'ball', number: '', role: 'BALÓN', x: 39.8, y: 0.2 },
        ],
        drawings: [
          { id: 'cd1', type: 'screen', color: '#FB923C', width: 3, x1: 34.4, y1: 9.8, x2: 33.8, y2: 12.8 },
          { id: 'cd2', type: 'run', color: '#F8FAFC', width: 3, x1: 31.2, y1: 15.2, x2: 33.6, y2: 8.8 },
          { id: 'cd3', type: 'pass', color: '#FACC15', width: 3, x1: 39.5, y1: 0.6, x2: 34.0, y2: 8.4 },
          { id: 'cd4', type: 'text', color: '#FB923C', width: 3, x1: 36.2, y1: 12.2, text: 'BLOQUEO' },
        ],
      },
      {
        id: 'c2',
        name: 'Fase 2: Remate 6m',
        tokens: [
          { id: 'h1', team: 'home', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 18.0, y: 10.0 },
          { id: 'h2', team: 'home', number: '4', role: 'CIE', isGK: false, isFlyingGK: false, x: 25.4, y: 10.0 },
          { id: 'h3', team: 'home', number: '7', role: 'ALA', isGK: false, isFlyingGK: false, x: 38.8, y: 1.5 },
          { id: 'h4', team: 'home', number: '10', role: 'ALA', isGK: false, isFlyingGK: false, x: 33.6, y: 8.6 },
          { id: 'h5', team: 'home', number: '9', role: 'PÍV', isGK: false, isFlyingGK: false, x: 34.6, y: 12.6 },
          { id: 'a1', team: 'away', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 38.4, y: 9.4 },
          { id: 'a2', team: 'away', number: '5', role: 'CIE', isGK: false, isFlyingGK: false, x: 35.8, y: 9.6 },
          { id: 'a3', team: 'away', number: '8', role: 'ALA', isGK: false, isFlyingGK: false, x: 33.4, y: 13.4 },
          { id: 'a4', team: 'away', number: '11', role: 'ALA', isGK: false, isFlyingGK: false, x: 34.6, y: 4.5 },
          { id: 'a5', team: 'away', number: '6', role: 'PÍV', isGK: false, isFlyingGK: false, x: 29.0, y: 9.4 },
          { id: 'ball', team: 'ball', number: '', role: 'BALÓN', x: 34.2, y: 8.4 },
        ],
        drawings: [
          { id: 'cd5', type: 'shot', color: '#FB7185', width: 3, x1: 34.4, y1: 8.5, x2: 39.7, y2: 10.4 },
        ],
      },
    ],
  },
  {
    id: 'play-rotacion-40',
    title: '4-0 · Rotación y Corte a Espalda',
    viewMode: 'full',
    notes: 'ROTACIÓN DINÁMICA 4-0:\n1. Los 4 jugadores en línea atraen la presión alta rival.\n2. Pase horizontal entre cierres y corte explosivo a la espalda de la defensa.\n3. Reemplazo sincronizado para mantener equilibrio defensivo ante pérdida.',
    frames: [
      {
        id: 'r1',
        name: 'Fase 1: Salida 4-0',
        tokens: [
          { id: 'h1', team: 'home', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 2.5, y: 10.0 },
          { id: 'h2', team: 'home', number: '4', role: 'CIE', isGK: false, isFlyingGK: false, x: 13.0, y: 7.4 },
          { id: 'h3', team: 'home', number: '7', role: 'ALA', isGK: false, isFlyingGK: false, x: 14.5, y: 2.4 },
          { id: 'h4', team: 'home', number: '10', role: 'CIE', isGK: false, isFlyingGK: false, x: 13.0, y: 12.6 },
          { id: 'h5', team: 'home', number: '9', role: 'ALA', isGK: false, isFlyingGK: false, x: 14.5, y: 17.6 },
          { id: 'a1', team: 'away', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 37.8, y: 10.0 },
          { id: 'a2', team: 'away', number: '5', role: 'CIE', isGK: false, isFlyingGK: false, x: 20.5, y: 7.6 },
          { id: 'a3', team: 'away', number: '8', role: 'ALA', isGK: false, isFlyingGK: false, x: 21.5, y: 3.4 },
          { id: 'a4', team: 'away', number: '11', role: 'CIE', isGK: false, isFlyingGK: false, x: 20.5, y: 12.6 },
          { id: 'a5', team: 'away', number: '6', role: 'ALA', isGK: false, isFlyingGK: false, x: 21.5, y: 16.6 },
          { id: 'ball', team: 'ball', number: '', role: 'BALÓN', x: 14.0, y: 7.5 },
        ],
        drawings: [
          { id: 'rd1', type: 'pass', color: '#FACC15', width: 3, x1: 14.0, y1: 7.5, x2: 13.5, y2: 12.0 },
          { id: 'rd2', type: 'run', color: '#F8FAFC', width: 3, x1: 13.2, y1: 6.8, x2: 26.8, y2: 6.2 },
          { id: 'rd3', type: 'run', color: '#38BDF8', width: 3, x1: 14.5, y1: 2.4, x2: 13.4, y2: 7.4 },
          { id: 'rd4', type: 'zone', color: '#4ADE80', width: 2, x1: 24.5, y1: 4.0, x2: 31.0, y2: 10.2 },
          { id: 'rd5', type: 'text', color: '#4ADE80', width: 3, x1: 27.8, y1: 3.2, text: 'ESPACIO A ESPALDA' },
        ],
      },
      {
        id: 'r2',
        name: 'Fase 2: Ruptura',
        tokens: [
          { id: 'h1', team: 'home', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 3.5, y: 10.0 },
          { id: 'h2', team: 'home', number: '4', role: 'CIE', isGK: false, isFlyingGK: false, x: 27.0, y: 6.2 },
          { id: 'h3', team: 'home', number: '7', role: 'ALA', isGK: false, isFlyingGK: false, x: 13.6, y: 7.4 },
          { id: 'h4', team: 'home', number: '10', role: 'CIE', isGK: false, isFlyingGK: false, x: 15.6, y: 12.8 },
          { id: 'h5', team: 'home', number: '9', role: 'ALA', isGK: false, isFlyingGK: false, x: 22.5, y: 17.2 },
          { id: 'a1', team: 'away', number: '1', role: 'POR', isGK: true, isFlyingGK: false, x: 37.8, y: 9.4 },
          { id: 'a2', team: 'away', number: '5', role: 'CIE', isGK: false, isFlyingGK: false, x: 25.0, y: 7.6 },
          { id: 'a3', team: 'away', number: '8', role: 'ALA', isGK: false, isFlyingGK: false, x: 20.5, y: 6.8 },
          { id: 'a4', team: 'away', number: '11', role: 'CIE', isGK: false, isFlyingGK: false, x: 21.8, y: 12.2 },
          { id: 'a5', team: 'away', number: '6', role: 'ALA', isGK: false, isFlyingGK: false, x: 25.5, y: 15.8 },
          { id: 'ball', team: 'ball', number: '', role: 'BALÓN', x: 16.5, y: 12.4 },
        ],
        drawings: [
          { id: 'rd6', type: 'pass', color: '#FACC15', width: 3, x1: 16.5, y1: 12.4, x2: 26.5, y2: 6.6 },
          { id: 'rd7', type: 'dribble', color: '#38BDF8', width: 3, x1: 27.6, y1: 6.4, x2: 32.8, y2: 8.6 },
        ],
      },
    ],
  },
];
