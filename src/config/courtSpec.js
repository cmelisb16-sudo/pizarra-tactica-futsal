/**
 * Especificación reglamentaria FIFA / RFEF de una pista de Fútbol Sala (40m x 20m).
 * Todas las dimensiones están expresadas en metros reales para desacoplar
 * la geometría táctica de la resolución del dispositivo.
 */
export const COURT_SPEC = Object.freeze({
  length: 40,               // Longitud reglamentaria (eje X: 0..40m)
  width: 20,                // Anchura reglamentaria (eje Y: 0..20m)
  marginX: 2.2,             // Zona de seguridad tras líneas de fondo (m)
  marginY: 1.9,             // Zona de seguridad y banquillos en bandas (m)
  lineWidth: 0.08,          // Ancho oficial de las líneas (8 cm)
  goalWidth: 3.0,           // Anchura interior entre postes (3 m)
  goalDepth: 1.0,           // Profundidad visual de la portería (1 m)
  penaltyRadius: 6.0,       // Radio de los cuartos de círculo del área (6 m)
  penaltySpotDist: 6.0,     // Punto de penalti (6 m)
  secondPenaltyDist: 10.0,  // Doble penalti (10 m)
  gkMarkDist: 5.0,          // Marca de 5 m del portero para doble penalti
  centerCircleRadius: 3.0,  // Radio del círculo central (3 m)
  cornerRadius: 0.25,       // Cuadrante de saque de esquina (25 cm)
  cornerRefDist: 5.0,       // Marca de 5 m desde el córner (saque de esquina)
  subZoneStart: 5.0,        // Inicio zona de sustituciones desde línea media (5 m)
  subZoneLength: 5.0,       // Longitud de cada zona de sustituciones (5 m)
  subTickLength: 0.8,       // Longitud de las marcas de sustitución (80 cm: 40 int / 40 ext)
  spotRadius: 0.14,         // Radio visual para puntos reglamentarios
  playerRadius: 0.82,       // Radio de la ficha de jugador en metros
  ballRadius: 0.44,         // Radio visual del balón de fútbol sala en metros
  coneRadius: 0.46,         // Radio visual de los conos de entrenamiento
});

/**
 * Superficies reglamentarias de pabellón disponibles.
 */
export const COURT_SURFACES = Object.freeze({
  blue: {
    id: 'blue',
    label: 'Azul Pabellón',
    surround: '#12263A',
    surroundAccent: '#17324D',
    pitchA: '#1B5E9E',
    pitchB: '#18548E',
    areaFill: 'rgba(13, 45, 79, 0.22)',
    line: '#F8FAFC',
    lineShadow: 'rgba(6, 20, 38, 0.35)',
    zoneOverlay: 'rgba(248, 250, 252, 0.16)',
    zoneText: 'rgba(248, 250, 252, 0.38)',
    benchBg: 'rgba(15, 23, 42, 0.55)',
  },
  parquet: {
    id: 'parquet',
    label: 'Parqué Clásico',
    surround: '#26323D',
    surroundAccent: '#2E3C49',
    pitchA: '#C79256',
    pitchB: '#BC8649',
    areaFill: 'rgba(154, 49, 44, 0.28)',
    line: '#FFFDF7',
    lineShadow: 'rgba(62, 34, 10, 0.3)',
    zoneOverlay: 'rgba(42, 24, 8, 0.18)',
    zoneText: 'rgba(42, 24, 8, 0.48)',
    benchBg: 'rgba(30, 41, 59, 0.6)',
  },
  green: {
    id: 'green',
    label: 'Verde Pista',
    surround: '#162825',
    surroundAccent: '#1B332F',
    pitchA: '#1E7A56',
    pitchB: '#1A6E4D',
    areaFill: 'rgba(11, 56, 39, 0.22)',
    line: '#F8FAFC',
    lineShadow: 'rgba(4, 28, 19, 0.35)',
    zoneOverlay: 'rgba(248, 250, 252, 0.16)',
    zoneText: 'rgba(248, 250, 252, 0.38)',
    benchBg: 'rgba(15, 23, 42, 0.55)',
  },
});

/**
 * Paleta de tintas tácticas de alto contraste sobre cualquier superficie.
 */
export const TACTICAL_COLORS = Object.freeze([
  { id: 'chalk', label: 'Blanco tiza', value: '#F8FAFC' },
  { id: 'amber', label: 'Amarillo táctico', value: '#FACC15' },
  { id: 'cyan', label: 'Cian apoyo', value: '#38BDF8' },
  { id: 'coral', label: 'Rojo ataque', value: '#FB7185' },
  { id: 'lime', label: 'Verde cobertura', value: '#4ADE80' },
  { id: 'orange', label: 'Naranja bloqueo', value: '#FB923C' },
]);

/**
 * Herramientas con simbología táctica oficial de entrenadores RFEF / FIFA Futsal.
 */
export const DRAWING_TOOLS = Object.freeze([
  { id: 'select', label: 'Mover / Seleccionar', shortcut: 'V', category: 'core', hint: 'Arrastra fichas y balón. Doble clic en un jugador para editar dorsal o rol.' },
  { id: 'run', label: 'Desplazamiento sin balón', shortcut: 'D', category: 'draw', hint: 'Línea continua con flecha: desmarque, corte, paralela o diagonal.' },
  { id: 'pass', label: 'Pase', shortcut: 'P', category: 'draw', hint: 'Línea discontinua con flecha: pase tenso, interior o al segundo palo.' },
  { id: 'dribble', label: 'Conducción', shortcut: 'C', category: 'draw', hint: 'Línea ondulada con flecha: conducción o fijación con balón.' },
  { id: 'shot', label: 'Disparo a portería', shortcut: 'S', category: 'draw', hint: 'Doble línea paralela con flecha: finalización / remate.' },
  { id: 'screen', label: 'Bloqueo / Pantalla', shortcut: 'B', category: 'draw', hint: 'Línea con tope perpendicular (T): bloqueo directo o indirecto.' },
  { id: 'freehand', label: 'Trayectoria curva', shortcut: 'F', category: 'draw', hint: 'Trazo libre suavizado con flecha para rotaciones (rueda, ocho).' },
  { id: 'zone', label: 'Zona táctica', shortcut: 'Z', category: 'draw', hint: 'Área sombreada para resaltar espacios libres o zonas de presión.' },
  { id: 'text', label: 'Etiqueta táctica', shortcut: 'T', category: 'draw', hint: 'Haz clic en la pista para añadir una consigna breve.' },
  { id: 'eraser', label: 'Borrar trazo', shortcut: 'E', category: 'core', hint: 'Haz clic sobre cualquier línea, zona o texto para eliminarlo.' },
]);

/**
 * Zonas funcionales de la pista 40x20m para análisis espacial.
 */
export const TACTICAL_ZONES = Object.freeze({
  longitudinal: [
    { x0: 0, x1: 12, label: 'ZONA DE INICIACIÓN (0–12m)' },
    { x0: 12, x1: 28, label: 'ZONA DE CREACIÓN (12–28m)' },
    { x0: 28, x1: 40, label: 'ZONA DE FINALIZACIÓN (28–40m)' },
  ],
  lanes: [
    { y0: 0, y1: 5.5, label: 'BANDA IZQ.' },
    { y0: 5.5, y1: 14.5, label: 'CARRIL CENTRAL' },
    { y0: 14.5, y1: 20, label: 'BANDA DER.' },
  ],
});
