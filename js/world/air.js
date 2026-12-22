// The air of the lane: what the light passes through before it lands.
// - posts across the tracks that are never drawn, only shadowed, so a low sun lays long bars over the lane
//   (and, through the same shadow map, stripes the volumetric shafts). A high sun passes over them.
// - dust that only shows where the sun reaches it, read from that shadow map.
// Everything moves in the vertex shader; nothing is allocated or updated per vertex on the CPU.
import { T } from './kit.js';

const POSTS_Z = 4.45, POST_H = 3.3, GAP = 2.35, WIDE = 0.34;

function posts(scene) {
  const bars = []; // [x, y, width, height]
  for (let x = -22; x <= 22; x += GAP) bars.push([x, POST_H / 2, WIDE, POST_H], [x + 0.62, POST_H / 2, 0.07, POST_H]);
  bars.push([0, 2.55, 46, 0.16]); // a girder tying them together
  const m = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), bars.length);
  const put = new T.Object3D();
  bars.forEach(([x, y, w, h], i) => {
    put.position.set(x, y, POSTS_Z); put.scale.set(w, h, 0.05); put.updateMatrix();
    m.setMatrixAt(i, put.matrix);
  });
  m.name = 'sun-posts';
  m.castShadow = true;
  m.frustumCulled = false;
  scene.add(m);
}

const COUNT = 700;

function dust(scene, sun) {
  const home = new Float32Array(COUNT * 3), seed = new Float32Array(COUNT);
  let s = 77;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < COUNT; i++) {
    home.set([-11 + rnd() * 22, 0.15 + rnd() * 2.7, -0.45 + rnd() * 3.7], i * 3);
    seed[i] = rnd() * 100;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(home, 3));
  geo.setAttribute('seed', new T.BufferAttribute(seed, 1));
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uPx: { value: 800 }, uShadow: { value: null }, uMatrix: { value: new T.Matrix4() },
      uColor: { value: new T.Color() }, uStrength: { value: 0 },
    },
    vertexShader: /* glsl */`
      #include <packing>
      attribute float seed;
      uniform float uTime, uPx;
      uniform sampler2D uShadow;
      uniform mat4 uMatrix;
      varying float vLit;
      void main() {
        vec3 p = position + vec3(sin(uTime * 0.19 + seed) * 0.35, sin(uTime * 0.27 + seed * 1.7) * 0.18, cos(uTime * 0.16 + seed * 2.3) * 0.25);
        vec4 sc = uMatrix * vec4(p, 1.0);
        vec3 c = sc.xyz / sc.w;
        float lit = step(c.z - 0.002, unpackRGBAToDepth(textureLod(uShadow, c.xy, 0.0)));
        // under the canopy and in the open: motes in shadow stay as a faint trace
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float size = (0.007 + 0.008 * fract(seed * 7.31)) * uPx / max(-mv.z, 0.1);
        // slow, soft shimmer as a mote turns in the light
        vLit = (0.04 + 0.96 * lit) * (0.75 + 0.25 * sin(uTime * 0.7 + seed * 5.0))
             * smoothstep(0.35, 1.1, -mv.z) * min(size, 1.0);
        gl_PointSize = clamp(size, 1.0, 7.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      uniform float uStrength;
      varying float vLit;
      void main() {
        float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(uColor * uStrength * vLit * a, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const points = new T.Points(geo, material);
  points.name = 'sun-dust';
  points.frustumCulled = false;
  points.visible = false;
  scene.add(points);
  return (t, height) => {
    const map = sun.shadow.map, u = material.uniforms;
    // the sun is all but gone after dark, and there is nothing for the dust to catch
    const strength = map ? Math.min(1, Math.max(0, sun.intensity - 1.2) / 2) : 0;
    points.visible = strength > 0.01;
    if (!points.visible) return;
    u.uShadow.value = map.texture;
    u.uMatrix.value.copy(sun.shadow.matrix);
    u.uColor.value.copy(sun.color);
    u.uStrength.value = strength * 1.8;
    u.uTime.value = t;
    u.uPx.value = height;
  };
}

/** Returns update(seconds, drawingBufferHeight). */
export function buildAir(scene, sun) {
  posts(scene);
  return { update: dust(scene, sun) };
}
