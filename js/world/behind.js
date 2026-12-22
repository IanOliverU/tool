// What you see when you turn your back on the machine: Mount Fuji over two ranges of foothills, straight
// across the lane. It is painted into the sky shader, so it sits behind every building, takes the colours
// of the hour from the sky's own uniforms, and costs no geometry. city.js keeps the view to it low.
import { T } from './kit.js';

// per season: how far down the flank the snow reaches (share of the height), and the colour on the near hills
const SEASONS = {
  spring: { line: 0.57, hill: '#8a5a78' },
  summer: { line: 0.82, hill: '#33563f' },
  autumn: { line: 0.70, hill: '#85482c' },
  winter: { line: 0.40, hill: '#9aa6c0' },
};

const PARS = /* glsl */`
uniform float uSnowLine, uOvercast;
uniform vec3 uHill;
varying vec3 vDir;`;

// runs inside the sky's main(), after the clouds: d, h, col, horizon and noise() are the sky's
const PAINT = /* glsl */`
// rain: a low grey deck over the whole sky (rain.js drives uOvercast)
if (uOvercast > 0.001) {
  vec2 p = d.xz / (max(h, 0.0) + 0.22);
  float deck = fbm(p * 1.4 + vec2(uTime * 0.014, uTime * 0.005));
  vec3 grey = mix(uCloudShade, uCloudLit, 0.15 + 0.7 * smoothstep(0.3, 0.72, deck));
  grey = mix(horizon, grey, smoothstep(0.0, 0.22, h));
  col = mix(col, grey, uOvercast * smoothstep(-0.03, 0.01, h));
  cloudA = mix(cloudA, 1.0, uOvercast);
}
float fuji = 0.0;
{
  const float TOP = 0.268;                       // height of the summit, about 15.5 degrees up
  float x = atan(d.x, d.z);                      // 0 straight behind the viewer
  float ax = abs(x);
  float sunSide = atan(uSun.x, uSun.z) < 0.0 ? -1.0 : 1.0;
  float aa = 0.0016;
  float bright = dot(uCloudLit, vec3(0.3, 0.55, 0.15)); // falls with the hour

  // the cone: concave flanks, a little wider on one side, a broken crater rim
  float t = clamp((ax - 0.05) / (x < 0.0 ? 0.80 : 0.70), 0.0, 1.0);
  float ridge = TOP * pow(1.0 - t, 1.65);
  ridge += (noise(vec2(x * 90.0, 2.0)) - 0.5) * 0.011 * step(ax, 0.075)
         - 0.006 * (1.0 - smoothstep(0.0, 0.022, abs(x - 0.008)));
  ridge += (noise(vec2(x * 38.0, 7.0)) - 0.5) * 0.006 * smoothstep(0.06, 0.2, ax);
  fuji = (1.0 - smoothstep(ridge - aa, ridge + aa, h)) * step(-0.02, h);
  if (fuji > 0.0) {
    float down = clamp((TOP - h) / TOP, 0.0, 1.0);   // 0 at the summit
    float fan = x / (0.05 + down * 0.55);             // runs down the slopes from the summit
    float gully = noise(vec2(fan * 9.0, 1.3)) * 0.65 + noise(vec2(fan * 23.0, 4.7)) * 0.35;
    float lit = smoothstep(-0.12, 0.16, x * sunSide / (0.1 + down * 0.3) * 0.2 + (gully - 0.5) * 0.45);
    vec3 rock = mix(uCloudShade, uTop, 0.55) * mix(0.5, 0.92, lit) + uHazeSun * 0.07 * lit;
    rock *= 0.92 + 0.16 * gully;
    // snow: long fingers down the gullies
    float line = TOP * uSnowLine + (noise(vec2(fan * 7.0, 9.0)) - 0.5) * 0.028 - pow(gully, 3.0) * 0.07;
    float snow = smoothstep(line - 0.003, line + 0.003, h);
    // summer keeps only a few streaks in the gullies
    snow *= 1.0 - smoothstep(0.75, 0.86, uSnowLine) * (1.0 - smoothstep(0.42, 0.6, gully));
    vec3 white = mix(uCloudShade * 1.05 + uCloudLit * 0.25, uCloudLit * 1.12 + vec3(0.2) * bright, lit);
    vec3 face = mix(rock, white, snow);
    face += uHazeSun * 0.3 * lit * smoothstep(0.01, 0.0, ridge - h); // light along the sunward edge
    // after dark the moon still finds the snow and one shoulder
    float dark = 1.0 - smoothstep(0.03, 0.16, bright);
    face += vec3(0.045, 0.065, 0.13) * dark * (snow * (0.5 + 0.5 * lit) + smoothstep(0.006, 0.0, ridge - h));
    face = mix(face, col, 0.08 + 0.62 * smoothstep(0.17, 0.02, h));  // the foot dissolves into the air
    col = mix(col, face, fuji * (1.0 - 0.68 * uOvercast));   // through rain it is only just there
  }
  // a long thin cloud lying across the shoulders
  float band = (1.0 - smoothstep(0.006, 0.022, abs(h - 0.108 - (noise(vec2(x * 5.0, 3.0)) - 0.5) * 0.02)))
             * smoothstep(0.34, 0.68, noise(vec2(x * 7.0 + uTime * 0.008, h * 60.0)))
             * (1.0 - smoothstep(0.55, 0.95, ax));
  col = mix(col, mix(horizon, uCloudLit, 0.55), band * 0.7);
  // foothills: a far, pale range and a nearer one that takes the season
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    float top = 0.086 - fi * 0.026
      + (noise(vec2(x * (6.0 + fi * 5.0), fi * 11.0)) - 0.5) * 0.04
      + (noise(vec2(x * (26.0 + fi * 14.0), fi * 5.0)) - 0.5) * 0.009
      - 0.022 * (1.0 - smoothstep(0.0, 0.45, ax));                   // parting in front of the mountain
    float m = (1.0 - smoothstep(top - aa, top + aa, h)) * step(-0.03, h);
    vec3 hillLight = uHill * (0.1 + bright * 0.95);
    vec3 tone = mix(mix(uCloudShade, uTop, 0.4) * (0.82 - fi * 0.14), hillLight, 0.18 + fi * 0.42);
    tone = mix(tone, horizon, 0.42 - fi * 0.18 + 0.3 * smoothstep(0.05, 0.0, h));
    col = mix(col, tone, m * (1.0 - 0.3 * uOvercast));
    fuji = max(fuji, m);
  }
}
`;

/** Paints the mountain into `sky`. update(season, dt) eases the snow line and hill colour between seasons. */
export function buildBehind(sky) {
  const material = sky.material;
  const uSnowLine = { value: -1 }, uHill = { value: new T.Color() }, want = new T.Color();
  Object.assign(material.uniforms, { uSnowLine, uHill, uOvercast: { value: 0 } });
  material.fragmentShader = material.fragmentShader
    .replace('varying vec3 vDir;', PARS)
    .replace('// far off, two ranks', `${PAINT}\n        // far off, two ranks`)
    .replace('disc * (1.0 - cloudA * 0.8)', 'disc * (1.0 - fuji) * (1.0 - uOvercast) * (1.0 - cloudA * 0.8)');
  material.needsUpdate = true;
  return {
    update(season, dt) {
      const s = SEASONS[season] || SEASONS.winter;
      const k = uSnowLine.value < 0 ? 1 : Math.min(1, dt * 3);
      uSnowLine.value = k === 1 ? s.line : uSnowLine.value + (s.line - uSnowLine.value) * k;
      uHill.value.lerp(want.set(s.hill), k);
    },
  };
}
