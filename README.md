# Pizarra Táctica de Fútbol Sala (40×20m)

Aplicación web de pizarra táctica profesional diseñada desde la doble perspectiva de **Arquitectura Web moderna (HTML5 Canvas + ES Modules)** y **Entrenamiento Nacional de Fútbol Sala (normativa FIFA / RFEF)**.

## Especificación Reglamentaria de Pista (40m × 20m)

Toda la geometría de la pista y las posiciones de jugadores, balón y trazos tácticos se almacenan en **metros reales** (`x ∈ [0, 40]`, `y ∈ [0, 20]`), desacoplando la táctica de la resolución de pantalla:

| Elemento Reglamentario | Medida Oficial | Implementación |
| :--- | :---: | :--- |
| Dimensiones de pista | `40.0 m × 20.0 m` | Escala exacta 1:1 con zona de seguridad perimetral |
| Anchura de líneas | `8 cm` (`0.08 m`) | Proporcional con mínimo legible en pantallas HiDPI |
| Porterías | `3.0 m × 1.0 m` | Postes bicolor y malla de red |
| Área de penalti | Radio `6.0 m` + recta `3.0 m` | Cuartos de círculo centrados en cada poste |
| Primer punto de penalti | `6.0 m` | Centrado respecto a línea de meta |
| Doble penalti | `10.0 m` + marca portero `5.0 m` | Incluye marcas reglamentarias de referencia |
| Círculo central | Radio `3.0 m` | Línea media a `20.0 m` |
| Córners y referencias | Radio `0.25 m` + marcas `5.0 m` | Marcas exteriores en bandas y fondos |
| Zonas de sustituciones | `5.0 m` a `5.0 m` de línea media | Marcas perpendiculares de `80 cm` y mesa |

## Simbología Táctica Oficial (RFEF / FIFA Futsal)

| Atajo | Herramienta | Símbolo | Uso táctico |
| :---: | :--- | :---: | :--- |
| `V` | Mover / Seleccionar | Cursor | Arrastrar jugadores, balón y conos (doble clic edita dorsal y rol) |
| `D` | Desplazamiento sin balón | `─────►` | Desmarques, paralelas, diagonales, cortes, puertas atrás |
| `P` | Pase | `- - - -►` | Pases tensos, interiores, cambios de orientación, 2º palo |
| `C` | Conducción | `〰〰〰►` | Conducción y fijación con balón |
| `S` | Disparo a portería | `═════►` | Finalizaciones y remates |
| `B` | Bloqueo / Pantalla | `─────┤` | Bloqueo directo, indirecto o ciego (ABP) |
| `F` | Trayectoria curva | Curva + flecha | Rotaciones continuas (rueda, ocho, bloqueo y continuación) |
| `Z` | Zona táctica | Área sombreada | Espacios libres, triángulos defensivos, zonas de presión |
| `T` | Etiqueta táctica | Insignia | Consignas rápidas sobre la pista |
| `E` | Borrador | Clic / arrastre | Elimina trazos individuales sin mover fichas |
| `R` | Rotar pista | `↕ Vert` / `↔ Horiz` | Alterna entre orientación vertical (20×40m, ideal móvil) y horizontal (40×20m) |
| `Espacio` | Reproducir / Pausar | Animación 60fps | Reproduce la secuencia multi-fase de la jugada |

## Arquitectura del Proyecto

```text
pizarra-tactica-futsal/
├── index.html                   # Shell semántico HTML5 y controles del estudio táctico
├── package.json                 # Scripts de desarrollo y tests nativos
├── styles/
│   ├── tokens.css               # Sistema de diseño (paleta, tipografía, radios, layout)
│   └── main.css                 # Interfaz fluida responsive (desktop, tablet, táctil)
├── src/
│   ├── main.js                  # Orquestación UI, atajos de teclado y modales
│   ├── config/
│   │   ├── courtSpec.js         # Constantes FIFA 40x20m, superficies y herramientas
│   │   └── formations.js        # Sistemas (3-1, 4-0, 2-2, 5v4, ABP) y jugadas maestras
│   ├── core/
│   │   ├── coordinateSystem.js  # Transformación metros <-> píxeles (DPR + vista 40x20 / 20x20)
│   │   ├── store.js             # Estado reactivo, Undo/Redo, fases y persistencia localStorage
│   │   └── animator.js          # Motor de interpolación 60fps (easeInOutCubic) entre fases
│   ├── canvas/
│   │   ├── courtRenderer.js     # Renderizado procedural de pista 40x20m y zonas tácticas
│   │   ├── drawingRenderer.js   # Motor de simbología táctica y hit-testing de borrado
│   │   ├── tokenRenderer.js     # Fichas de jugadores, portero, PJ (peto), balón y conos
│   │   └── boardController.js   # Pointer Events (ratón, táctil, stylus) y preview en vivo
│   └── utils/
│       └── io.js                # Exportación PNG 1920x1080 e importación/exportación JSON
└── tests/
    └── core.test.js             # Pruebas unitarias con node:test
```

## Ejecución y Pruebas

Proyecto 100% estándar sin dependencias externas ni pasos de compilación:

```bash
# 1. Ejecutar pruebas unitarias
npm test

# 2. Levantar servidor local de desarrollo
npm run dev
# Abrir http://localhost:8080 en el navegador
```

## Aplicación Web Progresiva (PWA) y Uso Offline

La pizarra está configurada como **PWA instalable** diseñada para trabajar en pabellones sin cobertura ni Wi-Fi:

- **Instalable** en Android, iOS/iPadOS (*Añadir a pantalla de inicio*), ChromeOS y escritorio mediante [manifest.webmanifest](./manifest.webmanifest) e iconos propios (`192×192`, `512×512`, `maskable` y `apple-touch-icon`).
- **Offline-first** mediante [sw.js](./sw.js): precachea el *App Shell* completo con rutas relativas (`./`) y sirve actualizaciones en segundo plano (*Stale-While-Revalidate*).
- **Botón nativo «Instalar»** integrado en la barra superior cuando el navegador detecta disponibilidad (`beforeinstallprompt`).

## Publicación en GitHub Pages

El proyecto incluye [.nojekyll](./.nojekyll) y el flujo automático [.github/workflows/deploy-pages.yml](./.github/workflows/deploy-pages.yml):

1. En cada `push` a `main`, GitHub Actions ejecuta `npm test` (pruebas tácticas + validación PWA).
2. Si las pruebas pasan, empaqueta el sitio estático y lo publica automáticamente mediante `actions/deploy-pages`.

## Flujo de Trabajo Git

El repositorio está inicializado en la rama `main` siguiendo **Conventional Commits** (`chore:`, `feat(core):`, `feat(canvas):`, `feat(ui):`, `feat(pwa):`, `ci:`, `test:`, `docs:`).
