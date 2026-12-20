# Signal Deck · Core 1.0

![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=flat-square&logo=electron&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-r187-000000?style=flat-square&logo=threedotjs&logoColor=white)
![WebGL](https://img.shields.io/badge/Shaders-GLSL%20%2F%20WebGL-990000?style=flat-square)
![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=black)

| ![KD Stream Scene](assets/scene-stream.webp) | ![Training Ring Scene](assets/scene-ring.webp) |
| :---: | :---: |
| *Scene 04 · Token Stream Torus* | *Scene 09 · Counter-Rotating Training Ring* |

Real-time generative **3D HUD** built with **Electron** and **Three.js** (plain ES modules, zero bundler). Displays **10 interactive WebGL scenes** visualizing a multi-stage neural pipeline using custom GLSL shaders, floating-point path textures, a multi-pass post-processing chain, and data-dense telemetry overlays.

## How It Works (Graphics & Architecture)

### 1. Multi-Pass Post-Processing Pipeline (`src/app.js`)
Uses Three.js `EffectComposer` with:
- `RenderPass` → `UnrealBloomPass` → custom **`FinalShader`** `ShaderPass` → `OutputPass`.
- `FinalShader` exposes uniforms for film grain (`uGrain`), vignette (`uVig`), chromatic aberration (`uAb`), color inversion (`uInvert`), entry flash (`uFlash`), fade (`uFade`), and a 28-band horizontal glitch pass (`uGlitch`) hashed against `floor(uTime * 24.0)`.

### 2. GPU-Driven Curves, Clouds & Comet Runners (`src/gfx.js`)
All continuous motion runs in vertex/fragment shaders instead of updating vertex buffers on the CPU every frame:
- `cubic()`, `quad()`, and `bundle()` generate randomized Bézier strand bundles once at scene creation.
- `makeRunners()` packs curve control/path positions into a **float data texture** (`uPath`) and samples them on the GPU via `texelFetch` to animate glowing pulses streaming along thousands of strands simultaneously.
- `Cloud` / `makePoints()` handle large shader-animated particle systems with per-point shape and seed attributes.

### 3. Shared Interactive Mouse Lens & Shockwave
- Moving the cursor updates shared shader uniforms so nodes and strands bend/illuminate toward the pointer while the camera applies subtle parallax.
- Clicking emits a radial shockwave expanding across the active scene.
- Auto-cycling waits during interaction and smoothly eases the orbit camera back to its default angle after ~6 seconds of idle time.

### 4. Zero-Build Electron Shell & Headless Capture
- Loads ES modules directly in Electron (`npm install` only fetches `three` — no Vite/Webpack step).
- Supports deterministic offscreen capture via environment variables (`DECK_SHOTS`, `DECK_SIZE`, `DECK_ONLY`, `DECK_AT`, `DECK_MOUSE`, `DECK_CLICK`).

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
    ├── app.js           # EffectComposer, FinalShader, director & input rig
    ├── gfx.js           # GPU lines, particle clouds, texelFetch runners & lens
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
