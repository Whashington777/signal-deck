# Signal Deck · Core 1.0

![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-r187-000000?style=flat-square&logo=threedotjs&logoColor=white)
![WebGL](https://img.shields.io/badge/Shaders-GLSL%20%2F%20WebGL-990000?style=flat-square)
![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=black)

Real-time generative **3D HUD** built with **Electron** and **Three.js** (`ES modules`, zero bundler). Displays **10 interactive WebGL scenes** visualizing a multi-stage neural pipeline — driven by custom GLSL shaders, float-texture path runners, data-dense HUD panels, and live camera/mouse physics.

## Highlights

- **10 real-time 3D scenes** — each scene represents a stage of a distillation/pruning/training workflow with animated geometry, callouts, and telemetry overlays.
- **Shader-driven motion (`src/gfx.js`)** — pulsing line networks, particle clouds, and "comet" runners streaming along curves via floating-point data textures. All heavy animation runs on the GPU.
- **Interactive mouse lens & click shockwave** — moving the cursor bends and illuminates nearby nodes and edges; clicking triggers a radial wave across the scene.
- **Built-in director & post-processing (`src/app.js`)** — auto-cycling scene choreography, orbit camera recovery after inactivity, inversion, and glitch toggles.
- **Headless screenshot mode** — environment variables let you render frames directly without opening an interactive window.
- **Zero-build workflow** — plain ES modules loaded directly in Electron; `npm install` is only needed for `three`.

## Scenes

| # | Scene | Description |
| --- | --- | --- |
| 01 | `CORE 1.0` | Opening connectome with live impulses fanning out into five pipeline artifacts |
| 02 | `LOSS LANDSCAPE` | Data streams weaving into 8 pipeline gates over a flowing loss surface |
| 03 | `TEACHER · TOP-32` | Sequence stream converging through a top-32 logits funnel |
| 04 | `KD STREAM` | Packed token torus highlighting accepted corpora and filtered entries |
| 05 | `KL FIELD` | Flowing teacher–student divergence ribbon with mid-scene inversion |
| 06 | `KNOWLEDGE` | Knowledge nebula and graph overlay with sample syntax-highlighted output |
| 07 | `PRUNE · CUT 6` | Layer tree with downward signal flow and pulsing pruned branches |
| 08 | `SAFETENSORS / CITY` | Sharded tensor skyline rising from the ground with a scanning beam |
| 09 | `HEAL · LoRA + KD` | Counter-rotating training ring with radar, spectrum, and neon arcs |
| 10 | `DISTILL → CORE 1.0` | 24 input channels converging into a single compact student core |

## Controls

### Mouse

| Action | Effect |
| --- | --- |
| Move | Gravity lens: pulls & highlights nearby nodes/edges, subtle camera parallax |
| Click | Emits a shockwave ripple across the active 3D scene |
| Drag | Orbit camera around the scene |
| Scroll | Zoom in / out |

Scene auto-cycling pauses while you interact and smoothly returns to the default camera angle after ~6 seconds of idle time.

### Keyboard

| Key | Action |
| --- | --- |
| `←` / `→` / `Space` | Previous / next scene |
| `1` – `0` | Jump directly to a scene |
| `P` | Pause / resume |
| `R` | Rapid showcase cut mode |
| `H` | Toggle HUD panels |
| `L` | Toggle callout labels |
| `I` | Invert colors |
| `G` | Trigger glitch pass |
| `F` / `F11` | Toggle fullscreen |
| `Ctrl+Q` | Quit |

## Project Structure

```text
signal-deck/
├── main.js              # Electron main process & window config
├── index.html           # Shell markup
├── package.json
└── src/
    ├── app.js           # Renderer loop, post-processing, director & input rig
    ├── gfx.js           # Shader primitives (lines, clouds, texture runners, lens)
    ├── hud.js           # Data panels, meters, charts & log renderer
    ├── labels.js        # 3D-to-2D projected callout annotations
    ├── pipeline.js      # Simulated training constants & log generators
    ├── util.js          # Math, PRNG & helper utilities
    ├── style.css        # Overlay typography & layout
    └── scenes/          # 10 standalone scene modules (brain, city, converge, ...)
```

## Getting Started

```bash
npm install
npm start       # windowed mode
npm run full    # launch directly in fullscreen
```

> Uses system `electron` (e.g. Arch Linux) or a globally installed Electron binary; `package.json` installs `three`.

## Headless Screenshot Capture

```bash
DECK_SHOTS=/tmp/deck DECK_SIZE=1920x1080 electron .                       # all scenes
DECK_SHOTS=/tmp/deck DECK_ONLY=0 DECK_AT=2000,2600 electron .             # specific timestamps
DECK_SHOTS=/tmp/deck DECK_ONLY=0 DECK_MOUSE=0,0.3 DECK_CLICK=1 electron . # with cursor & shockwave
```
