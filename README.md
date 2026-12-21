# Kitbag

An all-around, privacy-first toolkit that runs **entirely in your browser** — nothing is uploaded.

| Tool | What it does |
|---|---|
| **BG Remover** | Removes image backgrounds with an on-device AI model (`@imgly/background-removal`, ISNet via onnxruntime-web, WebGPU/WASM). Transparent PNG/WEBP or a solid colour. |
| **Image** | PNG · JPG · JPEG · WEBP · AVIF · BMP · ICO (input also GIF/SVG). Quality, resize, transparency fill. |
| **MP3** | Any audio → MP3 with sample rate (Hz), bitrate and channel control. |
| **FLAC** | FLAC (or any audio) → MP3 · WAV · OGG · M4A · AIFF, with sample-rate control. |
| **Video** | MP4 · MOV · MKV · WEBM · AVI · GIF, or extract MP3 audio. Resolution + quality. |

The home page is a golden-hour lane beside a Japanese station, rendered in WebGL with Three.js. You stand at a vending machine with a touchscreen: pick a tool, add your files (preview and rename them), and the window plays a show for that kind of file while it is processed (a photo sheet, a cassette, a record, or a film reel). You pick a category first (Image, Music, Video, File), then the tool. Pon the raccoon looks after the machine and talks in your computer's Japanese voice with English subtitles. The other sounds are synthesised in the browser. Your file is the coin. The matching object drops into the tray; take it to download. Drag or use the arrow keys to look left and right. Without WebGL it falls back to a flat page.

## How the street is made

Everything is built in code from primitives and canvas textures; there are no model files or downloaded art. All shop names and brands are invented.

| File | What it builds |
|---|---|
| `js/street.js` | the Kitbag machine, its screen, camera, coin and tray, lighting |
| `js/vend.js` | what the machine's screen shows |
| `js/show.js` | the window animations and the objects in the tray |
| `js/machine-deco.js` | the cut-out of Pon beside the machine |
| `js/mascot.js` | Pon: the drawing, what he says, the voice |
| `js/sounds.js` | coin, working noises, the drop, the timer |
| `js/world/kit.js` | shared materials, textures, layout and `bake()`, which merges static meshes |
| `js/world/architecture.js` | paving, canopy, signs, railing, gates |
| `js/world/stalls.js` | the open shops |
| `js/world/city.js` | sunset sky, city, trees, trains, poles and wires |
| `js/world/props.js` | neighbouring vending machines, bicycles, benches, cats |
| `js/world/post.js` | ambient occlusion, light shafts, haze, bloom and colour grade |

`assets/shop.glb`, `js/room.js` and `tools/` belong to the earlier indoor shop and are no longer loaded (that version is on the `backup/kitbag-shop` branch).

## Run it

No build step. Serve the folder with any static server:

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

It also deploys as-is to GitHub Pages / Netlify / Vercel (static).

## Notes

- `vendor/ffmpeg`, `vendor/util` — ffmpeg.wasm 0.12 JS wrappers. The ~30 MB wasm core is fetched on first use from unpkg and cached by the browser (override with `window.KITBAG_FFMPEG_CORE` before loading `js/main.js`).
- `vendor/imgly/index.js` — `@imgly/background-removal` 1.5.8 bundled with esbuild. Model files download from staticimgly.com on first use.
- ffmpeg.wasm runs single-threaded so no special COOP/COEP headers are needed; long videos are slow.
- Fonts (Geist Mono) load from Google Fonts with a system-monospace fallback.
