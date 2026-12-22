# Credits

Kitbag's own code and art, including Koko, the machine and the street, are released under the [MIT License](LICENSE). All shop names and brands in the scene are invented.

The parts below belong to their authors and keep their own licences. The MIT License does not cover them.

| What | Used for | Licence |
|---|---|---|
| [@imgly/background-removal](https://github.com/imgly/background-removal-js) 1.5.8, bundled in `vendor/imgly` | BG Remover | **AGPL-3.0** |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime), inside that bundle | running the model | MIT |
| [three.js](https://github.com/mrdoob/three.js) r170, `vendor/three.js` | the 3D scene | MIT |
| [ffmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm) wrappers, `vendor/ffmpeg` and `vendor/util` | audio and video conversion | MIT |
| [@ffmpeg/core](https://github.com/ffmpegwasm/ffmpeg.wasm) 0.12.10, downloaded from unpkg on first use | FFmpeg itself | GPL-2.0-or-later |
| [Draco](https://github.com/google/draco), `vendor/draco` | the earlier indoor scene | Apache-2.0 |
| [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) | rendered the recorded Japanese voice lines | Apache-2.0 |
| [Geist Mono](https://github.com/vercel/geist-font) and [Noto Sans JP](https://fonts.google.com/noto/specimen/Noto+Sans+JP), from Google Fonts | type | SIL OFL 1.1 |

The background-removal model files are downloaded from staticimgly.com on first use, under IMG.LY's terms.

## A note on AGPL

Because the app ships with `@imgly/background-removal`, anyone who hosts it must meet the AGPL-3.0 terms for that part, which include offering users the source of the combined work. To use Kitbag under MIT terms only, remove the BG Remover or replace the library, or buy a commercial licence from IMG.LY.
