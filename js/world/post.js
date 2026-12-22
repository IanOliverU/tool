// Cinematic post pipeline for the street.
//
//   scene -> HDR target (MSAA + depth)
//   half res: ambient occlusion + volumetric sun light (from the sun's own shadow map) + screen rays
//   depth-aware blur
//   composite: occlusion, height haze, light shafts
//   bloom: progressive downsample / upsample
//   final: lens fringe, ACES, sRGB, warm grade, vignette, grain
//
// If anything the pipeline needs is missing or fails, it renders the scene plainly instead.
import * as T from '../../vendor/three.js';
import { LAYOUT } from './kit.js';

const BLOOM_LEVELS = 6;

const VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const COMMON = /* glsl */`
varying vec2 vUv;
uniform mat4 uProj, uProjInv, uCamWorld;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 viewAt(vec2 uv, float depth) {
  vec4 p = uProjInv * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

/* Half resolution. r = ambient occlusion, g = view depth, b = sun in-scatter, a = screen-space rays. */
const GATHER = /* glsl */`
#include <packing>
${COMMON}
uniform sampler2D tDepth, tShadow;
uniform vec2 uDepthSize, uSize;
uniform mat4 uShadowMatrix;
uniform float uHasShadow, uRayFade;
uniform vec2 uSunUv;
uniform vec3 uSunDir;
uniform vec4 uRoof; // roof height, roof z0, roof z1, lane half length

#define AO_SAMPLES 14
#define AO_RADIUS 0.75
#define STEPS 22
#define MARCH_FAR 22.0
#define RAY_SAMPLES 18

// explicit level 0: these are sampled inside loops with early exits
float depthAt(vec2 uv) { return textureLod(tDepth, uv, 0.0).x; }
vec3 posAt(vec2 uv) { return viewAt(uv, depthAt(uv)); }

float ambient(vec2 uv, vec3 p, float noise) {
  vec2 t = 1.0 / uDepthSize;
  // take the neighbour on the same surface, so normals stay clean at silhouettes
  vec3 l = p - posAt(uv - vec2(t.x, 0.0)), r = posAt(uv + vec2(t.x, 0.0)) - p;
  vec3 d = p - posAt(uv - vec2(0.0, t.y)), u = posAt(uv + vec2(0.0, t.y)) - p;
  vec3 dx = abs(l.z) < abs(r.z) ? l : r;
  vec3 dy = abs(d.z) < abs(u.z) ? d : u;
  vec3 n = cross(dx, dy);
  float area = length(n);
  if (area <= 0.0) return 1.0;
  n /= area;

  float radiusPx = clamp(AO_RADIUS * uProj[1][1] * 0.5 * uSize.y / -p.z, 3.0, uSize.y * 0.14);
  float sum = 0.0;
  for (int i = 0; i < AO_SAMPLES; i++) {
    float k = (float(i) + noise) / float(AO_SAMPLES);
    float a = float(i) * 2.39996323 + noise * 6.2831853;
    vec2 o = vec2(cos(a), sin(a)) * (1.5 + k * k * radiusPx) / uSize;
    vec3 v = posAt(uv + o) - p;
    float len = length(v) + 1e-4;
    // anything much nearer than the radius is a foreground object, not an occluder
    float range = clamp(1.0 - (len * len) / (AO_RADIUS * AO_RADIUS), 0.0, 1.0);
    sum += max(dot(n, v) / len - 0.06 - 0.0015 * -p.z / len, 0.0) * range;
  }
  float ao = clamp(1.0 - sum * 2.7 / float(AO_SAMPLES), 0.0, 1.0);
  return mix(pow(ao, 1.5), 1.0, smoothstep(22.0, 40.0, -p.z));
}

/* Is this point in the sun? The shadow map answers near the viewer, the canopy shape farther out. */
float sunlit(vec3 w) {
  float reach = max(uRoof.x - w.y, 0.0) / max(uSunDir.y, 0.05);
  float hitZ = w.z + uSunDir.z * reach;
  float roofed = (w.y < uRoof.x && hitZ > uRoof.y && hitZ < uRoof.z && abs(w.x) < uRoof.w) ? 0.12 : 1.0;
  if (uHasShadow < 0.5) return roofed;
  vec4 s = uShadowMatrix * vec4(w, 1.0);
  vec3 c = s.xyz / s.w;
  vec2 edge = min(c.xy, 1.0 - c.xy);
  float inside = smoothstep(0.0, 0.06, min(edge.x, edge.y)) * step(c.z, 1.0);
  if (inside <= 0.0) return roofed;
  float open = step(c.z - 0.002, unpackRGBAToDepth(textureLod(tShadow, c.xy, 0.0)));
  return mix(roofed, open, inside);
}

float volume(vec3 viewPos, float depth, float noise) {
  vec3 ro = uCamWorld[3].xyz;
  vec3 ray = (uCamWorld * vec4(viewPos, 1.0)).xyz - ro;
  float len = length(ray);
  vec3 dir = ray / len;
  float far = depth >= 1.0 ? MARCH_FAR : min(len, MARCH_FAR);
  float stepLen = far / float(STEPS);
  float sum = 0.0, through = 1.0;
  for (int i = 0; i < STEPS; i++) {
    vec3 w = ro + dir * (float(i) + noise) * stepLen;
    float density = exp(-max(w.y, 0.0) * 0.32);
    density *= 1.0 - smoothstep(6.0, 10.0, w.y);
    sum += sunlit(w) * density * through * stepLen;
    through *= exp(-0.045 * stepLen);
  }
  return sum * smoothstep(0.3, 3.0, far);
}

/* Classic radial shafts, only while the sun is somewhere in front of the lens. */
float screenRays(vec2 uv, float noise) {
  if (uRayFade <= 0.001) return 0.0;
  vec2 delta = uSunUv - uv;
  float dist = length(delta);
  delta *= min(1.0, 0.9 / max(dist, 1e-4)) / float(RAY_SAMPLES);
  vec2 p = uv + delta * noise;
  float sum = 0.0, weight = 1.0, total = 0.0;
  for (int i = 0; i < RAY_SAMPLES; i++) {
    float inside = step(0.0, p.x) * step(p.x, 1.0) * step(0.0, p.y) * step(p.y, 1.0);
    sum += weight * inside * step(1.0, depthAt(p));
    total += weight * inside;
    weight *= 0.92;
    p += delta;
  }
  return uRayFade * sum / max(total, 1.0) * exp(-dist * 1.2);
}

void main() {
  float depth = depthAt(vUv);
  vec3 p = viewAt(vUv, depth);
  float noise = ign(gl_FragCoord.xy);
  float ao = depth >= 1.0 ? 1.0 : ambient(vUv, p, noise);
  float z = depth >= 1.0 ? 200.0 : -p.z;
  gl_FragColor = vec4(ao, z, volume(p, depth, fract(noise + 0.5)), screenRays(vUv, noise));
}`;

const BLUR = /* glsl */`
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uStep;
void main() {
  vec4 c = texture2D(tSrc, vUv);
  vec3 sum = c.rba;
  float total = 1.0;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec4 s = texture2D(tSrc, vUv + uStep * float(i));
    float w = exp(-float(i * i) / 8.0) * exp(-abs(s.g - c.g) / (0.03 * c.g + 0.02));
    sum += s.rba * w;
    total += w;
  }
  sum /= total;
  gl_FragColor = vec4(sum.x, c.g, sum.y, sum.z);
}`;

const COMPOSITE = /* glsl */`
${COMMON}
uniform sampler2D tColor, tDepth, tGather;
uniform vec2 uSize;
uniform vec3 uSunDir;
uniform float uFx, uAo, uHaze, uShafts;
// time of day tints (js/daytime.js)
uniform vec3 uHazeCool, uHazeWarm, uSunCol;
uniform float uAir;

/* Upsample the half-res buffer without bleeding across depth edges. */
vec3 gathered(float z) {
  vec2 at = vUv * uSize - 0.5;
  vec2 base = floor(at), f = at - base;
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
    vec4 s = texture2D(tGather, (base + vec2(x, y) + 0.5) / uSize);
    float w = (x == 0 ? 1.0 - f.x : f.x) * (y == 0 ? 1.0 - f.y : f.y);
    w = (w + 0.001) / (0.001 + abs(s.g - z) / (0.05 * z + 0.05));
    sum += s.rba * w;
    total += w;
  }
  return sum / total;
}

void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  // a single NaN would be smeared across the frame by bloom (tested on the bits, which compilers keep)
  if (any(greaterThan(floatBitsToUint(c) & 0x7fffffffu, uvec3(0x7f800000u)))) c = vec3(0.0);
  c = clamp(c, 0.0, 64.0);

  float depth = texture2D(tDepth, vUv).x;
  bool sky = depth >= 1.0;
  vec3 p = viewAt(vUv, depth);
  vec3 ro = uCamWorld[3].xyz;
  vec3 ray = (uCamWorld * vec4(p, 1.0)).xyz - ro;
  float len = length(ray);
  vec3 dir = ray / len;
  float toSun = dot(dir, uSunDir);

  vec3 g = uFx > 0.5 ? gathered(sky ? 200.0 : -p.z) : vec3(1.0, 0.0, 0.0);
  // lamps and signs give off light, so occlusion leaves them alone
  c *= mix(1.0, g.x, uAo * (1.0 - smoothstep(0.7, 1.8, luma(c))));

  // height haze: nothing on the near stalls, building up down the lane and over the city
  float far = max(min(len, 70.0) - 3.5, 0.0);
  float k = 0.16 * dir.y;
  float fall = exp(-max(ro.y, 0.0) * 0.16);
  float amount = abs(k) > 1e-4 ? (1.0 - exp(-k * far)) / k : far;
  float haze = 1.0 - exp(-max(uHaze * fall * amount, 0.0));
  haze = min(haze, 0.72);
  if (sky) haze *= 0.5 * (1.0 - smoothstep(0.0, 0.35, dir.y));
  float warm = pow(clamp(toSun * 0.5 + 0.5, 0.0, 1.0), 2.0);
  vec3 hazeColor = mix(uHazeCool, uHazeWarm, warm);
  c = mix(c, hazeColor, haze);
  // aerial perspective: the far end of the lane and the city behind it wash into the light
  if (!sky) c = mix(c, hazeColor * 1.1, uAir * smoothstep(7.0, 45.0, len));

  // forward scattering, with a floor so shafts still read when the sun is behind the viewer
  float gg = 0.55;
  float hg = (1.0 - gg * gg) / pow(1.0 + gg * gg - 2.0 * gg * toSun, 1.5);
  float phase = 0.4 + 0.3 * hg;
  vec3 sunColor = uSunCol;
  c += sunColor * uShafts * (g.y * phase * 0.022 + g.z * 0.35);

  gl_FragColor = vec4(c, 1.0);
}`;

const DOWN = /* glsl */`
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uFirst, uExposure;
vec3 at(float x, float y) { return texture2D(tSrc, vUv + uTexel * vec2(x, y)).rgb; }
// weighting bright groups less stops single hot pixels from flickering into big blobs
vec3 quadAvg(vec3 a, vec3 b, vec3 c, vec3 d, float w, inout float total) {
  vec3 m = (a + b + c + d) * 0.25;
  if (uFirst > 0.5) w /= 1.0 + max(m.r, max(m.g, m.b)) * uExposure * 0.25;
  total += w;
  return m * w;
}
void main() {
  vec3 a = at(-2.0, 2.0), b = at(0.0, 2.0), c = at(2.0, 2.0);
  vec3 d = at(-2.0, 0.0), e = at(0.0, 0.0), f = at(2.0, 0.0);
  vec3 g = at(-2.0, -2.0), h = at(0.0, -2.0), i = at(2.0, -2.0);
  vec3 j = at(-1.0, 1.0), k = at(1.0, 1.0), l = at(-1.0, -1.0), m = at(1.0, -1.0);
  float total = 0.0;
  vec3 sum = quadAvg(j, k, l, m, 0.5, total);
  sum += quadAvg(a, b, d, e, 0.125, total);
  sum += quadAvg(b, c, e, f, 0.125, total);
  sum += quadAvg(d, e, g, h, 0.125, total);
  sum += quadAvg(e, f, h, i, 0.125, total);
  sum /= total;
  if (uFirst > 0.5) {
    float br = max(sum.r, max(sum.g, sum.b)) * uExposure;
    float knee = 0.35;
    float soft = clamp(br - 1.0 + knee, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee);
    sum *= max(soft, br - 1.0) / max(br, 1e-4);
  }
  gl_FragColor = vec4(sum, 1.0);
}`;

const UP = /* glsl */`
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
void main() {
  vec3 sum = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    float w = (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0) / 16.0;
    sum += texture2D(tSrc, vUv + uTexel * vec2(x, y)).rgb * w;
  }
  gl_FragColor = vec4(sum * 0.85, 1.0);
}`;

const FINAL = /* glsl */`
#include <tonemapping_pars_fragment>
varying vec2 vUv;
uniform sampler2D tColor, tBloom;
uniform vec2 uRes;
uniform float uTime, uBloom;
// the hour's and season's grade (js/daytime.js)
uniform vec3 uGain, uLift;
uniform float uSat, uCon;

vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec2 d = vUv - 0.5;
  float r2 = dot(d, d) * 2.0; // 0 at the centre, 1 in the corners
  // fringe only toward the edges
  vec2 shift = d * smoothstep(0.3, 1.0, r2) * 0.0035;
  vec3 c = texture2D(tColor, vUv).rgb;
  c.r = texture2D(tColor, vUv - shift).r;
  c.b = texture2D(tColor, vUv + shift).b;
  c += texture2D(tBloom, vUv).rgb * uBloom;

  c = toSRGB(clamp(ACESFilmicToneMapping(c), 0.0, 1.0));

  // grade: shadows lifted toward teal-brown, highlights toward gold
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float shadow = 1.0 - smoothstep(0.0, 0.5, l);
  float high = smoothstep(0.45, 1.0, l);
  c += vec3(0.020, 0.028, 0.027) * shadow * (1.0 - c);
  c *= mix(vec3(1.0), vec3(0.975, 1.005, 1.01), shadow);
  c *= mix(vec3(1.0), vec3(1.045, 1.005, 0.93), high);
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.06);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.12);
  c = c * uGain + uLift * (1.0 - c);
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uSat);
  c = clamp(c, 0.0, 1.0);
  c = mix(c, c * c * (3.0 - 2.0 * c), uCon);

  c *= 1.0 - 0.3 * smoothstep(0.2, 1.15, r2);

  // triangular grain, which also dithers away banding in the sky
  vec2 p = gl_FragCoord.xy + fract(uTime * vec2(13.13, 17.71)) * 311.0;
  float n1 = fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  float n2 = fract(sin(dot(p, vec2(39.3461, 11.135))) * 24634.6345);
  c += (n1 + n2 - 1.0) * mix(0.022, 0.007, l);

  gl_FragColor = vec4(c, 1.0);
}`;

export function createPost(renderer, scene, camera) {
  const originalToneMapping = renderer.toneMapping;
  const previousShaderError = renderer.debug.onShaderError;
  let quality = 'high';
  let broken = false, inPost = false, verified = false, disposed = false;

  const fail = (why) => {
    if (broken) return;
    broken = true;
    console.warn('post: falling back to a plain render', why || '');
    renderer.toneMapping = originalToneMapping === T.NoToneMapping ? T.ACESFilmicToneMapping : originalToneMapping;
    renderer.setRenderTarget(null);
  };

  const gl = renderer.getContext();
  const canFloat = renderer.capabilities.isWebGL2 &&
    (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));

  /* ---------- full-screen triangle ---------- */
  const triangle = new T.BufferGeometry();
  triangle.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new T.Mesh(triangle);
  quad.frustumCulled = false;
  const quadCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const materials = [];
  const material = (fragmentShader, uniforms, extra) => {
    const m = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
    materials.push(m);
    return m;
  };
  const u = (value) => ({ value });

  // the camera uniforms are shared by every pass that rebuilds positions
  const view = { uProj: u(new T.Matrix4()), uProjInv: u(new T.Matrix4()), uCamWorld: u(new T.Matrix4()) };
  const sunDir = u(LAYOUT.sun.clone().normalize());

  const noShadow = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  noShadow.needsUpdate = true;

  const gather = material(GATHER, {
    ...view, uSunDir: sunDir,
    tDepth: u(null), tShadow: u(noShadow), uShadowMatrix: u(new T.Matrix4()), uHasShadow: u(0),
    uDepthSize: u(new T.Vector2()), uSize: u(new T.Vector2()),
    uSunUv: u(new T.Vector2()), uRayFade: u(0),
    uRoof: u(new T.Vector4(LAYOUT.roofY, LAYOUT.roofZ0, LAYOUT.roofZ1, LAYOUT.x1)),
  });
  const blur = material(BLUR, { tSrc: u(null), uStep: u(new T.Vector2()) });
  const composite = material(COMPOSITE, {
    ...view, uSunDir: sunDir,
    tColor: u(null), tDepth: u(null), tGather: u(null), uSize: u(new T.Vector2()),
    uFx: u(1), uAo: u(1), uHaze: u(0.011), uShafts: u(1), uAir: u(0),
    uHazeCool: u(new T.Vector3(0.22, 0.17, 0.2)), uHazeWarm: u(new T.Vector3(0.95, 0.52, 0.24)), uSunCol: u(new T.Vector3(1.0, 0.6, 0.28)),
  });
  const down = material(DOWN, { tSrc: u(null), uTexel: u(new T.Vector2()), uFirst: u(0), uExposure: u(1) });
  const up = material(UP, { tSrc: u(null), uTexel: u(new T.Vector2()) }, { blending: T.AdditiveBlending, transparent: true });
  const final = material(FINAL, {
    tColor: u(null), tBloom: u(null), uRes: u(new T.Vector2()), uTime: u(0), uBloom: u(0.2),
    toneMappingExposure: u(1),
    uGain: u(new T.Vector3(1, 1, 1)), uLift: u(new T.Vector3()), uSat: u(1), uCon: u(0),
  });

  /* ---------- targets ---------- */
  const target = (o = {}) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, ...o });
  const sceneTarget = target({ depthBuffer: true, samples: Math.min(4, renderer.capabilities.maxSamples || 0) });
  sceneTarget.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
  const halfA = target(), halfB = target();
  const hdr = target();
  const bloom = Array.from({ length: BLOOM_LEVELS }, () => target());
  const targets = [sceneTarget, halfA, halfB, hdr, ...bloom];

  const size = new T.Vector2();
  let width = 0, height = 0;
  function allocate(w, h) {
    width = w; height = h;
    const hw = Math.max(1, Math.ceil(w / 2)), hh = Math.max(1, Math.ceil(h / 2));
    sceneTarget.setSize(w, h);
    hdr.setSize(w, h);
    halfA.setSize(hw, hh);
    halfB.setSize(hw, hh);
    let bw = hw, bh = hh;
    for (const t of bloom) {
      t.setSize(bw, bh);
      bw = Math.max(1, Math.round(bw / 2));
      bh = Math.max(1, Math.round(bh / 2));
    }
    gather.uniforms.uDepthSize.value.set(w, h);
    gather.uniforms.uSize.value.set(hw, hh);
    composite.uniforms.uSize.value.set(hw, hh);
    final.uniforms.uRes.value.set(w, h);
    verified = false;
  }

  function pass(m, dest) {
    quad.material = m;
    renderer.setRenderTarget(dest);
    // once after each (re)allocation, make sure the GPU actually accepts every target
    if (!verified && dest && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error('incomplete framebuffer');
    }
    inPost = true;
    renderer.render(quad, quadCamera);
    inPost = false;
  }

  /* ---------- the sun's shadow map, borrowed for the volumetric light ---------- */
  let sunLight = null, searched = 0;
  function useShadow() {
    if ((!sunLight || !sunLight.parent) && searched-- <= 0) {
      searched = 120;
      sunLight = null;
      scene.traverse((o) => { if (!sunLight && o.isDirectionalLight && o.castShadow) sunLight = o; });
    }
    // VSM stores moments rather than packed depth, so it is not readable here
    const map = renderer.shadowMap.enabled && renderer.shadowMap.type !== T.VSMShadowMap && sunLight?.shadow.map;
    gather.uniforms.uHasShadow.value = map ? 1 : 0;
    gather.uniforms.tShadow.value = map ? map.texture : noShadow;
    if (map) gather.uniforms.uShadowMatrix.value.copy(sunLight.shadow.matrix);
  }

  const forward = new T.Vector3(), sunPoint = new T.Vector4();
  function aimRays() {
    camera.getWorldDirection(forward);
    const facing = forward.dot(sunDir.value);
    // a direction (w = 0) projected to the screen; fades out well before it could flip behind us
    sunPoint.set(sunDir.value.x, sunDir.value.y, sunDir.value.z, 0)
      .applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
    let fade = T.MathUtils.smoothstep(facing, 0.2, 0.7);
    if (sunPoint.w > 1e-3) {
      const x = sunPoint.x / sunPoint.w, y = sunPoint.y / sunPoint.w;
      gather.uniforms.uSunUv.value.set(x * 0.5 + 0.5, y * 0.5 + 0.5);
      fade *= 1 - T.MathUtils.smoothstep(Math.hypot(x, y), 1.4, 3.5);
    } else fade = 0;
    gather.uniforms.uRayFade.value = fade;
  }

  function pipeline(seconds) {
    renderer.getDrawingBufferSize(size);
    if (size.x !== width || size.y !== height) allocate(size.x, size.y);
    const exposure = renderer.toneMappingExposure;

    renderer.setRenderTarget(sceneTarget);
    if (!verified && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error('incomplete scene framebuffer');
    }
    renderer.clear();
    renderer.render(scene, camera);

    view.uProj.value.copy(camera.projectionMatrix);
    view.uProjInv.value.copy(camera.projectionMatrixInverse);
    view.uCamWorld.value.copy(camera.matrixWorld);

    const high = quality === 'high';
    if (high) {
      useShadow();
      aimRays();
      gather.uniforms.tDepth.value = sceneTarget.depthTexture;
      pass(gather, halfA);
      blur.uniforms.tSrc.value = halfA.texture;
      blur.uniforms.uStep.value.set(1 / halfA.width, 0);
      pass(blur, halfB);
      blur.uniforms.tSrc.value = halfB.texture;
      blur.uniforms.uStep.value.set(0, 1 / halfA.height);
      pass(blur, halfA);
    }

    composite.uniforms.tColor.value = sceneTarget.texture;
    composite.uniforms.tDepth.value = sceneTarget.depthTexture;
    composite.uniforms.tGather.value = halfA.texture;
    composite.uniforms.uFx.value = high ? 1 : 0;
    pass(composite, hdr);

    down.uniforms.uExposure.value = exposure / 0.8;
    let source = hdr;
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      down.uniforms.tSrc.value = source.texture;
      down.uniforms.uTexel.value.set(1 / source.width, 1 / source.height);
      down.uniforms.uFirst.value = i === 0 ? 1 : 0;
      pass(down, bloom[i]);
      source = bloom[i];
    }
    for (let i = BLOOM_LEVELS - 2; i >= 0; i--) {
      up.uniforms.tSrc.value = bloom[i + 1].texture;
      up.uniforms.uTexel.value.set(1 / bloom[i + 1].width, 1 / bloom[i + 1].height);
      pass(up, bloom[i]);
    }

    final.uniforms.tColor.value = hdr.texture;
    final.uniforms.tBloom.value = bloom[0].texture;
    final.uniforms.uTime.value = seconds % 100;
    final.uniforms.toneMappingExposure.value = exposure;
    pass(final, null);
    verified = true;
  }

  if (!canFloat) fail('no float render targets');
  else {
    renderer.toneMapping = T.NoToneMapping;
    renderer.debug.onShaderError = (context, program, vs, fs) => {
      console.error('post: shader failed', context.getProgramInfoLog(program), context.getShaderInfoLog(vs), context.getShaderInfoLog(fs));
      if (inPost) broken = 'shader';
    };
  }

  return {
    /** Live tuning knobs, each { value }. */
    params: { ao: composite.uniforms.uAo, haze: composite.uniforms.uHaze, shafts: composite.uniforms.uShafts, bloom: final.uniforms.uBloom,
      sunDir, hazeCool: composite.uniforms.uHazeCool, hazeWarm: composite.uniforms.uHazeWarm, sunCol: composite.uniforms.uSunCol,
      air: composite.uniforms.uAir, gain: final.uniforms.uGain, lift: final.uniforms.uLift, sat: final.uniforms.uSat, con: final.uniforms.uCon },
    render(seconds = 0) {
      if (disposed) return;
      if (!broken) {
        const autoClear = renderer.autoClear;
        try {
          renderer.autoClear = true;
          pipeline(seconds);
        } catch (e) {
          fail(e);
        } finally {
          inPost = false;
          renderer.autoClear = autoClear;
          renderer.setRenderTarget(null);
        }
        if (broken === 'shader') { broken = false; fail('shader error'); }
        if (!broken) return;
      }
      renderer.render(scene, camera);
    },
    setSize(w, h, pixelRatio = renderer.getPixelRatio()) {
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(w, h, false);
      if (broken) return;
      renderer.getDrawingBufferSize(size);
      allocate(size.x, size.y);
    },
    /** 'low' skips ambient occlusion and light shafts. */
    setQuality(q) { quality = q === 'low' ? 'low' : 'high'; },
    dispose() {
      disposed = true;
      for (const t of targets) { t.depthTexture?.dispose(); t.dispose(); }
      for (const m of materials) m.dispose();
      triangle.dispose();
      noShadow.dispose();
      renderer.debug.onShaderError = previousShaderError;
      renderer.toneMapping = originalToneMapping;
    },
  };
}
