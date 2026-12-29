# codeinw_mod — estructura modular

## Layout

```
codeinw_mod/
├── app.py                 # Entry point (completo, listo para correr)
├── core/
│   ├── state.py           # Todo el estado global / flags
│   ├── storage.py         # known_tokens, hardban JSON, backups HTML
│   ├── tokens.py          # validate token + nitro days
│   └── ui_bridge.py       # ui_log, toasts, tasks UI
├── workers/
│   ├── session.py         # (placeholder / session helpers)
│   ├── caga_palos.py      # Worker Caga Palos
│   ├── hardban.py         # Worker HardBan loop
│   ├── voice.py           # Elevator, pingpong, farm VC, stalker poll
│   ├── dms.py             # clear_dm_channel + backups
│   └── spotify.py         # Spotify local SMTC / window title
└── web/
    ├── index.html
    ├── css/ base.css, dock.css
    ├── js/  core.js, loader.js
    └── tabs/  *.html + *.js por pestaña
```

## Cómo usar

- **Correr ahora:** `python app.py` (usa el código completo original).
- **Pegar en una IA:** manda solo el módulo que necesitas (ej. `workers/hardban.py` + `core/state.py`).
- **Refactor gradual:** ve moviendo métodos de `Api` en `app.py` a workers y deja que importen de `core.state`.

## Notas

Los módulos en `core/` y `workers/` ya tienen la lógica extraída y lista.
`app.py` se dejó completo para que no se rompa nada al migrar.
El HTML se modulariza en `web/` (siguiente paso).
