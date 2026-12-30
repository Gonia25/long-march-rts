/**
 * WebGL2 menu diorama runtime: cinematic camera, fog, particles, textured terrain.
 * Caps DPR, pauses when hidden, stays within the iPad draw-call budget.
 */

import * as THREE from "three";
import { nextThemeEra } from "../../theme/eras";
import type { ThemeEraId } from "../../theme/types";
import { buildEraScene, type EraScene } from "./scenes";
import { DRAW_CALL_BUDGET, ERA_LOOK, MAX_DPR, disposeObject } from "./shared";
import { glowSprite, grassTexture, rockTexture, shaftSprite } from "./textures";

export interface DioramaHandle {
  canvas: HTMLCanvasElement;
  setEra(era: ThemeEraId): void;
  start(): void;
  stop(): void;
}

const WATER_VERT = `
uniform float uTime;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vUv = uv;
  vec3 p = position;
  float wave = sin(p.x * 0.55 + uTime * 1.35) * 0.09
    + sin(p.y * 1.15 - uTime * 1.05) * 0.055
    + sin((p.x + p.y) * 1.7 + uTime * 2.1) * 0.028;
  float dx = cos(p.x * 0.55 + uTime * 1.35) * 0.05 + cos((p.x + p.y) * 1.7 + uTime * 2.1) * 0.04;
  float dy = cos(p.y * 1.15 - uTime * 1.05) * 0.06 + cos((p.x + p.y) * 1.7 + uTime * 2.1) * 0.04;
  p.z += wave;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normalize(vec3(-dx, -dy, 1.0)));
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const WATER_FRAG = `
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform vec3 uCam;
uniform vec3 uHorizon;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  float rx = sin(vWorld.x * 2.8 + uTime * 1.6) * 0.16 + sin(vWorld.z * 3.7 - uTime * 1.2) * 0.1;
  float rz = cos(vWorld.z * 3.1 + uTime * 1.35) * 0.14 + sin(vWorld.x * 4.4 + uTime) * 0.08;
  vec3 n = normalize(vNormalW + vec3(rx, 0.0, rz));
  vec3 view = normalize(uCam - vWorld);
  vec3 sunDir = normalize(uSunDir);
  float fres = pow(1.0 - max(dot(view, n), 0.0), 2.8);
  float wave = sin(vWorld.x * 1.5 + uTime * 1.2) * 0.5 + sin(vWorld.z * 2.2 - uTime) * 0.5;
  float ripple = sin(vWorld.x * 5.4 - uTime * 2.4) * sin(vWorld.z * 4.6 + uTime * 1.8);
  float spec = pow(max(dot(reflect(-sunDir, n), view), 0.0), 36.0);
  float shore = abs(vUv.y - 0.5);
  float foam = smoothstep(0.32, 0.49, shore);
  float edge = smoothstep(0.5, 0.36, shore);
  vec3 deep = uColor * 0.62;
  vec3 lit = uColor * 1.55 + vec3(0.04, 0.1, 0.08);
  vec3 col = mix(deep, lit, wave * 0.5 + 0.5);
  col += ripple * 0.05;
  col = mix(col, mix(uColor, uHorizon, 0.35), fres * 0.38);
  col += spec * uSun * 0.95;
  col += foam * vec3(0.82, 0.9, 0.94) * 0.42;
  gl_FragColor = vec4(col, 0.94 * edge);
}
`;

const SKY_VERT = `
varying vec3 vPos;
void main() {
  vPos = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAG = `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform float uNight;
uniform float uTime;
varying vec3 vPos;
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += noise(p) * a;
    p = p * 2.07 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return s;
}
void main() {
  vec3 dir = normalize(vPos);
  float h = clamp(dir.y * 2.15 + 0.02, 0.0, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(h, 0.78));
  vec3 sunDir = normalize(uSunDir);
  float sun = pow(max(dot(dir, sunDir), 0.0), 340.0);
  float glow = pow(max(dot(dir, sunDir), 0.0), 6.5);
  col += uSunColor * (sun * 2.4 + glow * 0.42);
  float horizonBand = pow(1.0 - abs(dir.y), 2.6);
  col = mix(col, uHorizon, horizonBand * 0.35);
  vec2 cuv = vec2(atan(dir.z, dir.x), dir.y) * vec2(2.4, 3.2);
  float clouds = fbm(cuv + vec2(uTime * 0.015, 0.0));
  float band = smoothstep(-0.02, 0.18, dir.y) * (1.0 - smoothstep(0.38, 0.72, dir.y));
  float mask = smoothstep(0.46, 0.7, clouds) * band;
  vec3 cloudCol = mix(uHorizon * 1.05, vec3(0.96, 0.94, 0.9), 0.45 + uNight * 0.1);
  col = mix(col, cloudCol, mask * (0.62 - uNight * 0.18));
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createDioramaRuntime(canvas: HTMLCanvasElement, initial: ThemeEraId): DioramaHandle | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: navigator.webdriver !== true,
      alpha: false,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: false,
      precision: "mediump",
    });
  } catch {
    return null;
  }
  const gl = renderer.getContext();
  if (!(gl instanceof WebGL2RenderingContext)) {
    renderer.dispose();
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
  renderer.shadowMap.enabled = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 180);
  camera.position.set(14, 7.6, 20);

  const hemi = new THREE.HemisphereLight(0xffd0a0, 0x3a2818, 1.15);
  const fill = new THREE.DirectionalLight(0xc8d8ff, 0.28);
  fill.position.set(-10, 7, 12);
  scene.add(fill);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffc878, 1.7);
  sun.position.set(12, 16, 8);
  scene.add(sun);

  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color(0x3a2418) },
      uHorizon: { value: new THREE.Color(0xe09048) },
      uSunColor: { value: new THREE.Color(0xffe0a0) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.55, -0.7) },
      uNight: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(90, 20, 14), skyMat));

  const groundGeo = new THREE.PlaneGeometry(72, 52, 72, 48);
  groundGeo.rotateX(-Math.PI / 2);
  const pos = groundGeo.attributes.position;
  if (pos !== undefined) {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const river = Math.abs(z - 3.6);
      const hill = Math.sin(x * 0.11) * 0.28 + Math.cos(z * 0.15) * 0.22 + Math.sin((x + z) * 0.07) * 0.16;
      const ridge = z < -8 ? (-8 - z) * 0.14 : 0;
      const village = Math.hypot(x - 3.4, z + 1.4);
      const clearing = village < 8.5 ? (1 - village / 8.5) * 0.08 : 0;
      pos.setY(i, river < 2.15 ? -0.28 : hill + ridge - clearing);
    }
    groundGeo.computeVertexNormals();
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      const y = pos.getY(i);
      const river = Math.abs(z - 3.6);
      const x = pos.getX(i);
      const shore = river < 3.1 ? 1 - river / 3.1 : 0;
      const village = Math.hypot(x - 3.4, z + 1.4);
      const dirt = village < 7.2 ? (1 - village / 7.2) * 0.34 : 0;
      const lift = Math.max(0, y) * 0.18;
      colors[i * 3] = 0.78 + shore * 0.22 + lift + dirt * 0.28;
      colors[i * 3 + 1] = 0.86 + shore * 0.1 + lift * 0.6 - dirt * 0.12;
      colors[i * 3 + 2] = 0.7 + shore * 0.08 - dirt * 0.16;
    }
    groundGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: grassTexture(0x5a6a32, 3),
    roughness: 0.94,
    metalness: 0.02,
    vertexColors: true,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  scene.add(ground);

  const waterMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0x2a6a78) },
      uSun: { value: new THREE.Color(0xffe0a0) },
      uCam: { value: new THREE.Vector3() },
      uSunDir: { value: new THREE.Vector3(0.42, 0.38, -0.82) },
      uHorizon: { value: new THREE.Color(0xe09048) },
    },
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    fog: false,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(72, 5.6, 48, 10), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0.01, 3.6);
  scene.add(water);

  const mMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: rockTexture(6), vertexColors: true, roughness: 0.92, metalness: 0.04 });
  const mMatFar = new THREE.MeshStandardMaterial({ color: 0xe8eef4, map: rockTexture(9), vertexColors: true, roughness: 0.94, metalness: 0.02 });
  const mMatFoot = new THREE.MeshStandardMaterial({ color: 0xffffff, map: rockTexture(4), vertexColors: true, roughness: 0.9, metalness: 0.03 });
  const mountains = new THREE.Group();
  mountains.add(makeMountainRange(mMatFar, -50, 4, 16.8, 26, 0x9aabbc, 0.04));
  mountains.add(makeMountainRange(mMat, -34, 12, 11.6, 20, 0x6e7a72, 0.18));
  mountains.add(makeMountainRange(mMatFoot, -25, 21, 3.4, 13, 0x5e7044, 0.78));
  scene.add(mountains);

  const shafts = new THREE.Group();
  const shaftMat = new THREE.MeshBasicMaterial({
    color: 0xffe0a0,
    map: shaftSprite(),
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  for (const [sx, sz, rz] of [
    [9.2, -3.4, 0.38],
    [12.4, -5.2, 0.26],
  ] as const) {
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 20), shaftMat);
    shaft.position.set(sx, 8.2, sz);
    shaft.rotation.set(0.12, 0.42, rz);
    shafts.add(shaft);
  }
  scene.add(shafts);

  const starCount = 220;
  const starPos = new Float32Array(starCount * 3);
  const brightPos = new Float32Array(28 * 3);
  for (let i = 0; i < starCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const y = 10 + Math.random() * 34;
    const r = 46 + Math.random() * 18;
    starPos[i * 3] = Math.cos(a) * r;
    starPos[i * 3 + 1] = y;
    starPos[i * 3 + 2] = Math.sin(a) * r - 8;
  }
  for (let i = 0; i < 28; i++) {
    const a = Math.random() * Math.PI * 2;
    const y = 14 + Math.random() * 28;
    const r = 48 + Math.random() * 14;
    brightPos[i * 3] = Math.cos(a) * r;
    brightPos[i * 3 + 1] = y;
    brightPos[i * 3 + 2] = Math.sin(a) * r - 8;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const brightGeo = new THREE.BufferGeometry();
  brightGeo.setAttribute("position", new THREE.BufferAttribute(brightPos, 3));
  const starMap = glowSprite("rgba(244, 240, 224, 0.95)");
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({
      map: starMap,
      color: 0xf7f2e4,
      size: 2.8,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      alphaTest: 0.08,
      fog: false,
      toneMapped: false,
    }),
  );
  const brightStars = new THREE.Points(
    brightGeo,
    new THREE.PointsMaterial({
      map: starMap,
      color: 0xfff6dc,
      size: 4.6,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      alphaTest: 0.08,
      fog: false,
      toneMapped: false,
    }),
  );
  stars.frustumCulled = false;
  brightStars.frustumCulled = false;
  scene.add(stars);
  scene.add(brightStars);

  const particleCount = 70;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 28;
    pPos[i * 3 + 1] = 0.4 + Math.random() * 5.5;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 16;
  }
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  const particles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({
      map: glowSprite("rgba(255, 230, 180, 0.95)"),
      color: 0xffe6b0,
      size: 0.07,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      alphaTest: 0.05,
    }),
  );
  scene.add(particles);

  let era = initial;
  let current: EraScene = buildEraScene(era);
  scene.add(current.group);
  let fade = 1;
  let fadeDir = 0;
  let pending: ThemeEraId | null = null;
  canvas.style.opacity = "1";

  const applyLook = (id: ThemeEraId): void => {
    const look = ERA_LOOK[id];
    scene.fog = new THREE.FogExp2(look.fog, look.fogDensity);
    scene.background = new THREE.Color(look.skyTop);
    skyMat.uniforms.uTop?.value.setHex(look.skyTop);
    skyMat.uniforms.uHorizon?.value.setHex(look.skyHorizon);
    skyMat.uniforms.uSunColor?.value.setHex(look.sun);
    skyMat.uniforms.uNight!.value = look.night ? 1 : 0;
    skyMat.uniforms.uSunDir?.value.set(look.night ? 0.28 : 0.42, look.night ? 0.55 : 0.38, -0.82);
    groundMat.map = grassTexture(look.ground, look.night ? 7 : 3);
    groundMat.color.setHex(0xffffff);
    groundMat.needsUpdate = true;
    waterMat.uniforms.uColor?.value.setHex(look.water);
    waterMat.uniforms.uSun?.value.setHex(look.sun);
    waterMat.uniforms.uHorizon?.value.setHex(look.skyHorizon);
    waterMat.uniforms.uSunDir?.value.set(look.night ? 0.28 : 0.42, look.night ? 0.55 : 0.38, -0.82);
    skyMat.uniforms.uTime!.value = 0;
    renderer.toneMappingExposure = look.night ? (id === "future" ? 1.46 : id === "modern" ? 1.36 : 1.32) : 1.38;
    hemi.intensity = look.night ? 1.02 : 1.28;
    canvas.dataset.era = id;
    hemi.color.setHex(look.hemiSky);
    hemi.groundColor.setHex(look.hemiGround);
    sun.color.setHex(look.sun);
    sun.intensity = look.sunIntensity;
    mMat.color.setHex(look.night ? 0xa8b4c2 : 0xffffff);
    mMatFar.color.setHex(look.night ? 0x8a96a6 : 0xe8eef4);
    mMatFoot.color.setHex(look.night ? 0x8a9880 : 0xe8f0d4);
    stars.visible = look.night;
    brightStars.visible = look.night;
    (particles.material as THREE.PointsMaterial).color.setHex(look.night ? 0xa0d8ff : 0xffe6b0);
    shaftMat.color.setHex(look.sun);
    shaftMat.opacity = look.night ? 0.12 : 0.2;
  };
  applyLook(era);

  let running = false;
  let raf = 0;
  let t0 = 0;
  let cycleAt = 0;
  let hidden = false;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

  const resize = (): void => {
    const parent = canvas.parentElement;
    const w = Math.max(parent?.clientWidth || canvas.clientWidth || 2, 2);
    const h = Math.max(parent?.clientHeight || canvas.clientHeight || 2, 2);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  };

  const beginTransition = (next: ThemeEraId): void => {
    if (next === era && pending === null) return;
    pending = next;
    fadeDir = -1;
  };

  const swapIfNeeded = (): void => {
    if (pending === null) return;
    scene.remove(current.group);
    disposeObject(current.group);
    current = buildEraScene(pending);
    scene.add(current.group);
    era = pending;
    pending = null;
    applyLook(era);
    canvas.dispatchEvent(new CustomEvent("lm-era", { detail: era }));
  };

  const drawFrame = (now: number): void => {
    if (t0 === 0) {
      t0 = now;
      cycleAt = now;
    }
    const time = (now - t0) / 1000;
    if (!reduced && now - cycleAt > 60000 && pending === null && fadeDir === 0) {
      beginTransition(nextThemeEra(era));
      cycleAt = now;
    }
    if (fadeDir === -1) {
      fade = Math.max(0, fade - 0.09);
      canvas.style.opacity = fade.toFixed(3);
      if (fade <= 0) {
        swapIfNeeded();
        fadeDir = 1;
      }
    } else if (fadeDir === 1) {
      fade = Math.min(1, fade + 0.09);
      canvas.style.opacity = fade.toFixed(3);
      if (fade >= 1) fadeDir = 0;
    }

    const orbit = reduced ? 0.36 : 0.34 + time * 0.0046;
    camera.position.set(Math.sin(orbit) * 18.8 + 1.35, 7.15 + Math.sin(time * 0.11) * 0.1, Math.cos(orbit) * 20.4);
    camera.lookAt(3.15, 2.15, -0.85);
    waterMat.uniforms.uTime!.value = time;
    skyMat.uniforms.uTime!.value = time;
    waterMat.uniforms.uCam?.value.copy(camera.position);
    current.tick(time);
    particles.rotation.y = time * 0.015;
    shafts.rotation.y = Math.sin(time * 0.08) * 0.04;
    const attr = pGeo.getAttribute("position");
    if (attr instanceof THREE.BufferAttribute) {
      for (let i = 0; i < particleCount; i++) {
        const y = attr.getY(i) + 0.006 + (i % 5) * 0.0008;
        attr.setY(i, y > 3.6 ? 0.3 : y);
      }
      attr.needsUpdate = true;
    }

    renderer.render(scene, camera);
    const calls = renderer.info.render.calls;
    canvas.dataset.drawCalls = String(calls);
    canvas.dataset.renderer = "webgl2";
    canvas.dataset.painted = "true";
    canvas.dataset.budget = calls > DRAW_CALL_BUDGET ? "over" : "ok";
  };

  const loop = (now: number): void => {
    if (!running) return;
    if (!hidden && document.visibilityState !== "hidden") {
      resize();
      drawFrame(now);
    }
    raf = requestAnimationFrame(loop);
  };

  const onVis = (): void => {
    hidden = document.visibilityState === "hidden";
  };

  let observer: IntersectionObserver | null = null;
  let resizeObs: ResizeObserver | null = null;

  return {
    canvas,
    setEra(next) {
      if (next === era) return;
      beginTransition(next);
      cycleAt = performance.now();
      if (reduced) {
        swapIfNeeded();
        fade = 1;
        fadeDir = 0;
        canvas.style.opacity = "1";
        drawFrame(performance.now());
      }
    },
    start() {
      if (running) return;
      running = true;
      resize();
      const kick = (): void => {
        if (!running) return;
        drawFrame(performance.now());
        if (!reduced) raf = requestAnimationFrame(loop);
      };
      kick();
      window.addEventListener("resize", resize);
      document.addEventListener("visibilitychange", onVis);
      if (typeof IntersectionObserver !== "undefined") {
        observer = new IntersectionObserver((entries) => {
          hidden = entries.every((e) => !e.isIntersecting);
        });
        observer.observe(canvas);
      }
      if (typeof ResizeObserver !== "undefined") {
        resizeObs = new ResizeObserver(() => {
          resize();
          if (running) drawFrame(performance.now());
        });
        if (canvas.parentElement !== null) resizeObs.observe(canvas.parentElement);
      }
    },
    stop() {
      running = false;
      if (raf !== 0) cancelAnimationFrame(raf);
      raf = 0;
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
      observer?.disconnect();
      resizeObs?.disconnect();
      observer = null;
      resizeObs = null;
      scene.remove(current.group);
      disposeObject(current.group);
      renderer.dispose();
    },
  };
}

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(x0, y0);
  const n10 = hash2(x0 + 1, y0);
  const n01 = hash2(x0, y0 + 1);
  const n11 = hash2(x0 + 1, y0 + 1);
  return n00 + (n10 - n00) * sx + (n01 - n00) * sy + (n00 - n10 - n01 + n11) * sx * sy;
}

function fbm2(x: number, y: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

function ridged(x: number, y: number): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < 3; i++) {
    const n = 1 - Math.abs(valueNoise(x * freq, y * freq) * 2 - 1);
    sum += n * n * amp;
    norm += amp;
    amp *= 0.48;
    freq *= 2.05;
  }
  return sum / norm;
}

function makeMountainRange(
  mat: THREE.Material,
  z: number,
  seed: number,
  height: number,
  depth: number,
  tint: number,
  grassMix: number,
): THREE.Mesh {
  const cols = 196;
  const rows = 40;
  const width = 130;
  const geo = new THREE.PlaneGeometry(width, depth, cols, rows);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  if (pos === undefined) return new THREE.Mesh(geo, mat);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const localZ = pos.getZ(i);
    const ridge = ridged(x * 0.062 + seed, seed * 0.31 + localZ * 0.02);
    const jag = ridged(x * 0.13 + seed * 1.4, localZ * 0.05 + seed);
    const mass = fbm2(x * 0.018 + seed, localZ * 0.04 + seed, 3);
    const detail = fbm2(x * 0.08, localZ * 0.09 + seed, 3);
    const envelope = Math.pow(Math.max(0, 1 - Math.abs(localZ) / (depth * 0.5)), 0.92);
    const crest = Math.pow(Math.max(0, 1 - Math.abs(localZ) / (depth * 0.42)), 1.6);
    const peakA = Math.exp(-Math.pow((x + 24 - seed) / 6.5, 2));
    const peakB = Math.exp(-Math.pow((x - 2 - seed * 0.4) / 5.2, 2));
    const peakC = Math.exp(-Math.pow((x - 30 + seed * 0.2) / 7.4, 2));
    const peakD = Math.exp(-Math.pow((x + 8 + seed * 0.3) / 4.4, 2));
    const peak = Math.min(1, ridge * 0.62 + jag * 0.28 + Math.max(peakA, peakB, peakC, peakD) * 0.55);
    const y = (0.02 + Math.pow(peak, 1.45) * 1.08) * (0.42 + mass * 0.4) * height * envelope * (0.55 + crest * 0.55) + detail * height * 0.07 * envelope - 0.22;
    pos.setY(i, y);
  }
  geo.computeVertexNormals();
  const normals = geo.attributes.normal;
  if (normals !== undefined && normals.getY(Math.floor(normals.count / 2)) < 0) {
    for (let i = 0; i < normals.count; i++) {
      normals.setXYZ(i, -normals.getX(i), -normals.getY(i), -normals.getZ(i));
    }
    normals.needsUpdate = true;
  }
  const colors = new Float32Array(pos.count * 3);
  const base = new THREE.Color(tint);
  const grass = new THREE.Color(0x5d7040);
  const rock = new THREE.Color(0x8a8680);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / Math.max(0.001, height)));
    const ny = normals === undefined ? 1 : Math.max(0, normals.getY(i));
    const steep = 1 - ny;
    const snow = t > 0.7 ? (t - 0.7) / 0.3 : 0;
    const shade = 0.5 + t * 0.28 + ny * 0.32;
    const col = base.clone().lerp(grass, grassMix * (1 - steep) * (1 - t * 0.7));
    col.lerp(rock, 0.25 + steep * 0.6);
    colors[i * 3] = Math.min(1, col.r * shade + snow * 0.42);
    colors[i * 3 + 1] = Math.min(1, col.g * shade + snow * 0.42);
    colors[i * 3 + 2] = Math.min(1, col.b * shade + snow * 0.4);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.z = z;
  mesh.receiveShadow = true;
  return mesh;
}
