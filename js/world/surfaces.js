// Wear and weather for the lane's materials: grain, blotches, drips, rust, chipped edges and damp.
// One shader patch for every kind of surface, placed in world space, so it needs no new geometry, no
// draw calls and never repeats along the lane. The kinds differ only by uniforms, so they share a
// program. It is chained under the season skin: snow and petals still lie on top of the grime.
import { T, random } from './kit.js';

/* ---------- one small tiling noise texture: RG = slope of the grain, B = grain, A = blotches ---------- */
function noiseTexture() {
  const N = 256, r = random(2718);
  const layer = (cells) => {
    const v = Float32Array.from({ length: cells * cells }, r);
    const out = new Float32Array(N * N), step = N / cells;
    for (let y = 0; y < N; y++) {
      const gy = y / step, j = Math.floor(gy), fy = gy - j, sy = fy * fy * (3 - 2 * fy);
      const a = (j % cells) * cells, b = ((j + 1) % cells) * cells;
      for (let x = 0; x < N; x++) {
        const gx = x / step, i = Math.floor(gx), fx = gx - i, sx = fx * fx * (3 - 2 * fx);
        const i0 = i % cells, i1 = (i + 1) % cells;
        const top = v[a + i0] + (v[a + i1] - v[a + i0]) * sx;
        out[y * N + x] = top + (v[b + i0] + (v[b + i1] - v[b + i0]) * sx - top) * sy;
      }
    }
    return out;
  };
  const sum = (parts) => {
    const out = new Float32Array(N * N);
    for (const [cells, w] of parts) { const l = layer(cells); for (let i = 0; i < out.length; i++) out[i] += l[i] * w; }
    return out;
  };
  const grain = sum([[128, 0.45], [64, 0.3], [24, 0.25]]);
  for (let i = 0; i < 1400; i++) { // little pits
    const at = (r() * N * N) | 0;
    for (const o of [0, 1, N, N + 1]) grain[(at + o) % (N * N)] -= 0.22;
  }
  const blotch = sum([[4, 0.5], [9, 0.28], [21, 0.15], [52, 0.07]]);
  const data = new Uint8Array(N * N * 4);
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      data[i * 4] = byte(0.5 + (grain[y * N + ((x + 1) % N)] - grain[y * N + ((x + N - 1) % N)]) * 1.4);
      data[i * 4 + 1] = byte(0.5 + (grain[((y + 1) % N) * N + x] - grain[((y + N - 1) % N) * N + x]) * 1.4);
      data[i * 4 + 2] = byte(0.5 + (grain[i] - 0.5) * 1.5);
      data[i * 4 + 3] = byte(0.5 + (blotch[i] - 0.5) * 1.7);
    }
  }
  const t = new T.DataTexture(data, N, N, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const black = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
black.needsUpdate = true;
const NOISE = { value: null };
const LANE = { value: black };
/** The painted map of the whole lane floor (see surfaces-ground.js). */
export const setLaneMap = (map) => { LANE.value = map; };

/* ---------- the kinds of surface ---------- */
// grain: speckle. blotch: cloudy tone. streak: drips down walls. base: dirt rising from the ground.
// rust: rust blooms. rough: variation in shine. bump: relief of the grain. lane: reads the floor map.
// edge: paint or varnish worn off along the edges of boxes. scale: size of the grain (repeats per metre).
const KINDS = {
  paving: { grain: 0.55, blotch: 0.34, rough: 0.2, bump: 0.75, lane: 1, scale: 1.7 },
  tactile: { grain: 0.5, blotch: 0.45, rough: 0.25, bump: 0.4, lane: 1, scale: 2.2 },
  ironwork: { grain: 0.4, blotch: 0.3, rust: 0.5, rough: 0.25, bump: 0.35, lane: 0.8, scale: 2.4 },
  concrete: { grain: 0.55, blotch: 0.4, streak: 0.4, base: 0.55, rough: 0.12, bump: 0.6, scale: 1.5 },
  stone: { grain: 0.6, blotch: 0.55, streak: 0.3, base: 0.5, rough: 0.1, bump: 0.85, scale: 1.3 },
  steel: { grain: 0.22, blotch: 0.26, streak: 0.3, base: 0.3, rust: 0.55, rough: 0.3, bump: 0.12, edge: 0.55, scale: 2.2 },
  paint: { grain: 0.18, blotch: 0.24, streak: 0.42, base: 0.55, rust: 0.48, rough: 0.28, bump: 0.14, edge: 0.8, scale: 2 },
  galv: { grain: 0.25, blotch: 0.34, streak: 0.25, base: 0.4, rust: 0.28, rough: 0.34, bump: 0.08, scale: 1.4 },
  roof: { grain: 0.3, blotch: 0.45, rust: 0.7, rough: 0.25, bump: 0.2, scale: 0.9 },
  wood: { grain: 0.24, blotch: 0.34, streak: 0.22, base: 0.45, rough: 0.3, bump: 0.22, edge: 0.45, scale: 1.3 },
  plaster: { grain: 0.3, blotch: 0.42, streak: 0.55, base: 0.6, rough: 0.06, bump: 0.45, scale: 1.1 },
  tile: { grain: 0.14, blotch: 0.36, streak: 0.4, base: 0.6, rough: 0.4, bump: 0.05, scale: 1.6 },
  goods: { grain: 0.2, blotch: 0.16, rough: 0.2, bump: 0.1, scale: 2.6 },
  enamel: { grain: 0.1, blotch: 0.14, rough: 0.3, bump: 0.04, scale: 2 },
  exterior: { grain: 0.34, blotch: 0.42, streak: 0.7, rough: 0.12, bump: 0.35, scale: 0.9 },
};

const VERT_DECL = 'varying vec3 vSfW;\nvarying vec2 vSfUv;\n';
const VERT_BODY = `#include <worldpos_vertex>
{
  vec4 sf = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    sf = instanceMatrix * sf;
  #endif
  vSfW = (modelMatrix * sf).xyz;
  vSfUv = uv;
}`;
const FRAG_DECL = `varying vec3 vSfW;
varying vec2 vSfUv;
uniform sampler2D uSfNoise, uSfLane;
uniform vec4 uSfA, uSfB, uSfC;
`;
// colour and shine, before the season skin lays snow over them
const FRAG_COLOUR = `#include <metalnessmap_fragment>
vec3 sfSlope = vec3(0.0);
float sfShade = 1.0;
{
  vec3 n = abs(cross(dFdx(vSfW), dFdy(vSfW)));
  bool flatY = n.y >= n.x && n.y >= n.z;
  bool sideX = !flatY && n.x >= n.z;
  vec2 q = flatY ? vSfW.xz : (sideX ? vSfW.zy : vSfW.xy);
  vec4 fine = texture2D(uSfNoise, q * uSfC.y * 0.62);
  float cloud = texture2D(uSfNoise, q * 0.21 + vec2(0.37, 0.11)).a;
  float patchy = texture2D(uSfNoise, q * 0.83 + vec2(0.13, 0.71)).a;
  vec3 c = diffuseColor.rgb;
  c *= 1.0 + (fine.b - 0.5) * uSfA.x * 0.8;
  c *= 1.0 + (cloud + patchy - 1.0) * uSfA.y * 0.62;
  c = mix(c, c * vec3(1.05, 0.98, 0.9), smoothstep(0.55, 0.8, cloud) * uSfA.y);
  roughnessFactor = clamp(roughnessFactor + (patchy - 0.5) * uSfB.y * 1.3 + (0.5 - fine.b) * uSfB.y * 0.4, 0.04, 1.0);
  // only on the lane and its shops, not on the town below
  float here = step(-0.2, vSfW.y) * step(abs(vSfW.x), 22.0) * step(-2.6, vSfW.z) * step(vSfW.z, 4.0);
  float upright = flatY ? 0.0 : 1.0;
  if (uSfA.z > 0.0) {
    float drip = texture2D(uSfNoise, vec2(q.x * 2.3, q.y * 0.16)).a;
    float run = smoothstep(0.56, 0.82, drip + (patchy - 0.5) * 0.35) * upright;
    c *= 1.0 - run * uSfA.z * 0.42;
  }
  float foot = (1.0 - smoothstep(0.02, 0.5, vSfW.y + (patchy - 0.5) * 0.4)) * here;
  c *= mix(vec3(1.0), vec3(0.52, 0.46, 0.4), foot * upright * uSfA.w);
  if (uSfB.x > 0.0) {
    float bloom = patchy * 0.75 + fine.b * 0.35 + foot * 0.22 + (cloud - 0.5) * 0.3;
    float rust = smoothstep(0.73, 0.86, bloom) * uSfB.x;
    float halo = smoothstep(0.62, 0.8, bloom) * uSfB.x;
    c = mix(c, c * vec3(1.15, 0.8, 0.55), halo * 0.55);
    c = mix(c, mix(vec3(0.16, 0.055, 0.016), vec3(0.32, 0.13, 0.035), fine.b), rust);
    roughnessFactor = mix(roughnessFactor, 0.9, rust);
    metalnessFactor *= 1.0 - rust * 0.85;
  }
  if (uSfC.x > 0.0) {
    // distance to the edge of the face, in metres, from how fast the uv runs across the world
    vec2 d = min(vSfUv, 1.0 - vSfUv);
    vec2 px = max(fwidth(vSfUv), vec2(1e-5));
    vec2 m = d * (length(fwidth(vSfW)) / px);
    float edge = min(m.x, m.y);
    float chip = (1.0 - smoothstep(0.002, 0.004 + 0.016 * smoothstep(0.45, 0.75, patchy), edge)) * step(0.46, fine.b + (patchy - 0.5)) * uSfC.x;
    c = mix(c, c * 1.5 + vec3(0.09, 0.065, 0.045), chip);
    roughnessFactor = mix(roughnessFactor, 0.45, chip);
  }
  if (uSfB.w > 0.0 && flatY && vSfW.y < 0.06 && vSfW.y > -0.02) {
    vec2 at = vec2((vSfW.x + 20.0) / 40.0, (vSfW.z + 0.7) / 4.2);
    if (at.x >= 0.0 && at.x <= 1.0 && at.y >= 0.0 && at.y <= 1.0) {
      vec3 lane = texture2D(uSfLane, vec2(at.x, 1.0 - at.y)).rgb * uSfB.w;
      float dirt = clamp(lane.r * (0.55 + patchy * 0.9), 0.0, 1.0);
      c *= mix(vec3(1.0), vec3(0.36, 0.3, 0.25), dirt);
      float moss = smoothstep(0.34, 0.62, lane.b * (patchy * 1.3 + fine.b * 0.5));
      c = mix(c, mix(vec3(0.028, 0.045, 0.012), vec3(0.085, 0.105, 0.028), fine.b), moss * 0.85);
      float damp = smoothstep(0.2, 0.6, lane.g + (patchy - 0.5) * 0.45) * step(0.02, lane.g);
      c *= 1.0 - damp * 0.42;
      roughnessFactor = mix(roughnessFactor, 0.13, damp * 0.92);
      sfSlope.z = damp; // standing water is level
    }
  }
  diffuseColor.rgb = c;
  // the same wear on whatever the surface gives off itself (the warm fill inside the shops)
  sfShade = (1.0 + (cloud + patchy - 1.0) * uSfA.y * 0.6) * (1.0 - foot * upright * uSfA.w * 0.4);
  // relief of the grain, in world axes
  vec2 s = (fine.rg - 0.5) * uSfB.z * (1.0 - sfSlope.z);
  sfSlope = flatY ? vec3(s.x, 0.0, s.y) : (sideX ? vec3(0.0, s.y, s.x) : vec3(s.x, s.y, 0.0));
}`;
const FRAG_LIGHT = `#include <emissivemap_fragment>
totalEmissiveRadiance *= sfShade;
normal = normalize(normal - (viewMatrix * vec4(sfSlope, 0.0)).xyz);`;

function patch(shader) {
  Object.assign(shader.uniforms, this.userData.surface);
  shader.vertexShader = VERT_DECL + shader.vertexShader.replace('#include <worldpos_vertex>', VERT_BODY);
  shader.fragmentShader = FRAG_DECL + shader.fragmentShader
    .replace('#include <metalnessmap_fragment>', FRAG_COLOUR)
    .replace('#include <emissivemap_fragment>', FRAG_LIGHT);
}

/** Gives a material the wear of its kind. Returns the material. */
export function weather(material, kind) {
  if (!material?.isMeshStandardMaterial || material.transparent || material.userData.surface) return material;
  const k = KINDS[kind];
  NOISE.value ||= noiseTexture();
  const v = (...a) => ({ value: new T.Vector4(...a) });
  // userData is copied by clone() through JSON, which the uniforms would not survive
  Object.defineProperty(material.userData, 'surface', {
    enumerable: false,
    value: {
      uSfNoise: NOISE, uSfLane: LANE,
      uSfA: v(k.grain || 0, k.blotch || 0, k.streak || 0, k.base || 0),
      uSfB: v(k.rust || 0, k.rough || 0, k.bump || 0, k.lane || 0),
      uSfC: v(k.edge || 0, k.scale || 1, 0, 0),
    },
  });
  material.onBeforeCompile = patch;
  material.customProgramCacheKey = () => 'surface';
  return material;
}
