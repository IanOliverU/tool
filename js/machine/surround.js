// Dressing around the machine on the street: things that stand beside it, lie in front of it or hang on the wall behind it.
// Keep clear of the camera path: the camera looks along -z at the front face from about z = 2.7, and Pon stands at x 0.92.
// Everything here is built from primitives and canvas textures. Positions are in the machine's own space:
// x runs left to right across the front, y is height from the ground, z comes out of the front face (ctx.F).
import * as T from '../../vendor/three.js';

export function buildSurround(ctx) {
  const { F, SCREEN, WINDOW, TRAY, enamel, dark, chrome, std, mesh, box, plane, cyl, rounded, slab, label, text, paint, tex, fit, tag, onUpdate, scene, JP, MONO } = ctx;
  // (empty for now)
}
