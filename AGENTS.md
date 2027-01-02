# codeinw — Instrucciones para el agente

Tool de Discord de **@fintadcholo**. Cliente de escritorio (pywebview + HTML/CSS/JS modular).
Nombre del proyecto: `codeinw` / `codeinw_mod`.

---

## Qué es

Self-bot / panel de Discord con:

- Login por token + cuentas guardadas
- Dashboard, Presence, Voice, Caga Palos, HardBan, DMs, Servers/Execute, Inspector, Stalker, Analytics, Tasks, Settings
- **Patcher** de Discord (voice module) integrado
- **Spotify** (OAuth PKCE + fallback Windows media) con portada, barra de progreso y visualizer de frecuencias
- Partículas (lluvia / tenues / red) reactivas al mouse
- Personalización OLED que se guarda

Arquitectura modular:

```
codeinw_mod/
  app.py
  core/          state, storage, ui_bridge, tokens
  workers/       session, caga_palos, hardban, voice, dms, spotify, patcher, visualizer
  web/
    index.html
    css/         base.css, dock.css, shell.css, premium.css
    js/          core.js, nav.js, loader.js
    tabs/        dashboard, presence, voice, cagapalos, hardban, dms, servers,
                 inspector, stalker, analytics, tasks, settings, patcher
```

---

## Diseño (obligatorio)

**True Black OLED + glass monocromático + minimalista premium.**
Cero tonos azulados. Nada de `#0F172A`, `#111827`, `#1E293B`, `#17171e`, zinc (`#18181b`, `#09090b`, `#141418`, `#0d0d10`).

### Paleta

| Uso | Color |
|-----|--------|
| Fondo principal | `#000000` |
| Tarjetas | `#030303` / `#000000` |
| Superficies secundarias | `#080808` |
| Botones | `#0C0C0C` |
| Bordes | `#252525` |
| Bordes iluminados | `#505050` |
| Texto secundario | `#999999` |
| Texto principal | `#F5F5F5` |

### Reglas visuales

- Transparencia solo en el **fondo** de las tarjetas (`--card-alpha`), nunca `opacity` en toda la tarjeta (texto y botones siempre sólidos).
- Slider de transparencia 0–150%. 100% = fondo de tarjeta transparente. Sin `backdrop-filter: blur()` que tape el fondo.
- Iluminación de borde superior (inset) y soft glow blanco, no azul.
- Hover suave, microanimaciones al presionar.
- Scrollbar negra minimalista.
- Titlebar personalizada e integrada (pywebview drag region). Botones de ventana (`— ▢ ✕`) siempre clickeables.
- Logo `codeinw` con glow en las letras, no en un rectángulo.
- Partículas visibles, reactivas al mouse, **sin robar clicks**.

### Layout

- **Upbar** arriba con 5 secciones: Home, Voice, Tools, Social, System.
- Al click, la **rail izquierda** abre con transición y muestra las subsecciones de esa área.
- Derecha: contenido principal.
- También existe modo clásico (sidebar). Debe poder cambiarse y **recordarse**.
- Botón de configuración (gear) al mismo nivel que el selector de cuentas, estilo patcher.
- Rail compacta, premium, no vacía.

### Secciones de la upbar

| Sección | Tabs |
|---------|------|
| Home | dashboard, analytics, tasks |
| Voice | patcher, voice, presence |
| Tools | cagapalos, hardban, servers |
| Social | dms, stalker, inspector |
| System | settings |

---

## Partículas

- Modos: **lluvia**, **tenues (dust)**, **red (constellation)**, apagado.
- Default: lluvia.
- Velocidad y brillo ajustables. Lluvia a ~0.5x.
- El mouse las empuja / interactúa (como el patcher individual).
- Densidad ajustable.
- Deben verse (encima o a través de tarjetas transparentes) pero **nunca tapar clicks** de upbar, titlebar, botones +/− ni window controls.
- Si el canvas queda encima de la UI, los botones superiores dejan de funcionar. Canvas detrás del chrome, o `pointer-events: none` + stacking correcto (`.app` por encima del canvas).
- Preferencia (modo, velocidad, brillo, on/off) se guarda y vuelve al siguiente login, también en la pantalla de login.

---

## Spotify y visualizer

- OAuth PKCE. Client ID conocido: `6b566a2181484e4a8c2d581e7bd4b5c4`. Redirect `http://127.0.0.1:8765/callback`.
- Portada del álbum debe actualizarse al cambiar de canción (usar `trackId` / `albumId`, cache, no dejar portada vieja ni vacía permanente).
- Barra de progreso: interpolar localmente entre polls (`progress_ms` + timestamp + duration + playing). No saltos.
- **Visualizer de frecuencias** solo cuando hay reproducción activa de Spotify con audio real. No demo, no siempre encendido.
- Modos del visualizer (ink / waves / etc.), velocidad y reacción se recuerdan.
- No abrir DevTools al iniciar.
- Ventana de Spotify: sin texto “reproduciendo” ni “spotify pc ventana”. Con barra, portada y controles limpios.

---

## Funciones que no se pueden romper

- Login con token manual y con cuentas guardadas (click + login, o doble click).
- Patcher: marcar patcheado / no patcheado, cerrar Discord al dar cerrar, hash verify.
- Caga Palos: avatares reales, mute/deaf/kick/nick/chat, link a HardBan.
- HardBan: avatares como en Caga Palos, botones +/− para agregar/quitar IDs, LIVE indicator.
- Voice, presence, DMs (cola + ETA), servers/execute, inspector, stalker, analytics, tasks.
- Guardado de ajustes en `%APPDATA%/codeinw/ui_prefs.json`; tokens de Discord y OAuth de Spotify cifrados con DPAPI de Windows en el perfil del usuario.
- Tokens siempre ocultos / blur de email y teléfono.

---

## Preferencias que deben persistir

- Layout (upbar / clásico)
- Modo de partículas, velocidad, brillo, densidad, on/off
- Transparencia de tarjetas
- Tema / acento / radio / sidebar / log
- Modo y ajustes del visualizer (waves, speed, react)
- Cuentas / tokens (ya manejado por storage)

Al iniciar con token conocido: solo log de bienvenida + usuario. No “se guarda”, no “codeinw (@fintadcholo) UI lista”.

---

## Bugs conocidos a vigilar

1. **Botones superiores no responden** → canvas de partículas (`#bgCanvas`) con z-index por encima de `.app`. Solución: canvas detrás del chrome o `pointer-events: none` + `.app` / `.upbar` / `.titlebar` por encima.
2. **Tarjeta @fintadcholo / splash azul marino** → restos de `#0b0b0e`, `#08080a`, `#17171e`, zinc. Forzar `#000000` en `#splashPicker`, `.handle-chip`, `.token-card`.
3. **Partículas no se guardan** → escribir a disco (`save_preferences`) además de localStorage.
4. **Visualizer siempre on o no reacciona** → solo cuando Spotify está `playing` con audio real.
5. **Portada de Spotify no cambia** → detectar cambio por `trackId`/`albumId`, cache, no sobrescribir con respuesta atrasada.
6. **HardBan sin avatar** → mismo patrón de avatar que Caga Palos.

---

## Estilo de trabajo

- No quitar funciones. Solo comprimir / mejorar.
- Menos texto en UI. Clean y premium.
- OLED true black por defecto; personalización sigue funcionando.
- No abrir DevTools al arrancar.
- Respuestas al usuario: cortas, en español, sin saturar.

---

## Cómo correr

```bash
cd codeinw_mod
python app.py
```

Requiere pywebview, discord.py y dependencias del proyecto. Spotify opcional (OAuth).

---

## Prioridad actual

1. Upbar y botones de ventana siempre clickeables.
2. Todo true black, incluido splash y chip `@fintadcholo`.
3. Partículas visibles, interactivas y persistentes.
4. Spotify (portada + barra) y visualizer solo con audio real.
5. Seguir puliendo interfaz hacia versión final sin romper nada.
