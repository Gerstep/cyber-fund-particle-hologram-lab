import "./styles.css";
import * as THREE from "three";
import {
  createIcons,
  Gauge,
  PanelRightClose,
  Shuffle,
  SlidersHorizontal,
} from "lucide";

createIcons({
  icons: {
    Gauge,
    PanelRightClose,
    Shuffle,
    SlidersHorizontal,
  },
});

const isCoarsePointer = matchMedia("(pointer: coarse)").matches;
const prefersReducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const palettes = {
  spectrum: {
    name: "Electric spectrum",
    stops: ["#ff1b43", "#ff2f86", "#8a5cff", "#3a77ff", "#93eaff"],
    core: "#ff1b43",
  },
  glacial: {
    name: "Glacial bloom",
    stops: ["#ffffff", "#d9ffff", "#91d8ff", "#4a7cff", "#172c66"],
    core: "#f6ffff",
  },
  ember: {
    name: "Signal ember",
    stops: ["#fff0b3", "#ffcf33", "#ff4b35", "#ff2f86", "#5b3bff"],
    core: "#ff1b2d",
  },
  mono: {
    name: "Mono ice",
    stops: ["#ffffff", "#cfd8ff", "#7ea0ff", "#3555b8", "#101a3d"],
    core: "#ffffff",
  },
};

const interactionModes = {
  ambient: 0,
  wake: 1,
  vortex: 2,
  magnet: 3,
  repel: 4,
  scan: 5,
};

const sceneMeta = {
  aperture: {
    name: "Aperture field",
    label: 'FIG.01 • MOTION • "APERTURE"',
    detail: "Toroidal brand mark with dense magenta core, violet falloff, and blue outer dust.",
  },
  human: {
    name: "Human motion",
    label: 'FIG.02 • MOTION • "HUMAN"',
    detail: "Recognizable body silhouette assembled from ellipsoid surfaces and motion trails.",
  },
  flower: {
    name: "Flower hologram",
    label: 'FIG.03 • MOTION • "FLOWER"',
    detail: "Petal geometry rendered as cyan-white particles with central high-energy pollen.",
  },
  mesh: {
    name: "Agent mesh",
    label: 'FIG.04 • SYSTEM • "AGENTS"',
    detail: "Abstract system topology: nodes, arcs, and braided orbital paths in one point draw.",
  },
  vault: {
    name: "Vault object",
    label: 'FIG.05 • OBJECT • "VAULT"',
    detail: "Faceted cube lattice with spectral edges, built for product and infrastructure scenes.",
  },
  wave: {
    name: "Signal wave",
    label: 'FIG.06 • ABSTRACT • "ACCELERATION"',
    detail: "Ribbon-like spectral field for hero backgrounds and transition states.",
  },
};

const ui = {
  canvas: document.querySelector("#hologram-canvas"),
  presets: [...document.querySelectorAll(".preset")],
  rail: document.querySelector(".control-rail"),
  showControls: document.querySelector("#show-controls"),
  collapseControls: document.querySelector("#collapse-controls"),
  palette: document.querySelector("#palette"),
  interactionMode: document.querySelector("#interaction-mode"),
  interactionStrength: document.querySelector("#interaction-strength"),
  particles: document.querySelector("#particles"),
  motion: document.querySelector("#motion"),
  depth: document.querySelector("#depth"),
  scale: document.querySelector("#scale"),
  glow: document.querySelector("#glow"),
  autoQuality: document.querySelector("#auto-quality"),
  guideFrame: document.querySelector("#guide-frame"),
  guide: document.querySelector("#guide"),
  randomize: document.querySelector("#randomize"),
  benchmark: document.querySelector("#benchmark"),
  particleOutput: document.querySelector("#particle-output"),
  interactionOutput: document.querySelector("#interaction-output"),
  motionOutput: document.querySelector("#motion-output"),
  depthOutput: document.querySelector("#depth-output"),
  scaleOutput: document.querySelector("#scale-output"),
  glowOutput: document.querySelector("#glow-output"),
  fpsLabel: document.querySelector("#fps-label"),
  qualityLabel: document.querySelector("#quality-label"),
  figureLabel: document.querySelector("#figure-label"),
  programName: document.querySelector("#program-name"),
  programDetail: document.querySelector("#program-detail"),
  readoutPoints: document.querySelector("#readout-points"),
  readoutProfile: document.querySelector("#readout-profile"),
};

const state = {
  scene: "aperture",
  palette: "spectrum",
  seed: 8,
  count: isCoarsePointer ? 12000 : 18000,
  interactionMode: "wake",
  interactionStrength: 0.62,
  motion: prefersReducedMotion ? 0.12 : 0.48,
  depth: 0.54,
  scale: isCoarsePointer ? 0.56 : 0.64,
  glow: 0.62,
  autoQuality: true,
  profile: isCoarsePointer ? "mobile" : "desktop",
};

ui.particles.max = isCoarsePointer ? "18000" : "28000";
ui.particles.value = String(state.count);
ui.interactionMode.value = state.interactionMode;
ui.interactionStrength.value = String(Math.round(state.interactionStrength * 100));
ui.motion.value = String(Math.round(state.motion * 100));
ui.scale.value = String(Math.round(state.scale * 100));

class RNG {
  constructor(seed) {
    this.seed = seed >>> 0;
  }

  next() {
    this.seed = (1664525 * this.seed + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  range(min, max) {
    return min + (max - min) * this.next();
  }

  sign() {
    return this.next() > 0.5 ? 1 : -1;
  }
}

class HologramEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.startTime = performance.now();
    this.lastFrame = this.startTime;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
    this.camera.position.set(0, 0, 8.4);
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.pointer = new THREE.Vector2(0, 0);
    this.pointerTarget = new THREE.Vector2(0, 0);
    this.pointerVelocity = new THREE.Vector2(0, 0);
    this.pointerVelocityTarget = new THREE.Vector2(0, 0);
    this.pointerActive = 0;
    this.pointerActiveTarget = 0;
    this.rotation = new THREE.Vector2(-0.08, 0.08);
    this.rotationTarget = new THREE.Vector2(-0.08, 0.08);
    this.frameTimes = [];
    this.benchmark = null;
    this.qualityStep = 1;
    this.lastAdapt = 0;
    this.lastFpsUpdate = 0;
    this.morphStart = performance.now();
    this.morphDuration = 1500;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x020308, 0);

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 1 },
        uMotion: { value: state.motion },
        uDepth: { value: state.depth },
        uPointScale: { value: state.scale },
        uGlow: { value: state.glow },
        uPointer: { value: this.pointer },
        uPointerVelocity: { value: this.pointerVelocity },
        uPointerActive: { value: this.pointerActive },
        uInteractionMode: { value: interactionModes[state.interactionMode] },
        uInteractionStrength: { value: state.interactionStrength },
        uPixelRatio: { value: 1 },
      },
      vertexShader: `
        attribute vec3 targetPosition;
        attribute vec3 colorValue;
        attribute vec3 particleSeed;
        attribute float particleSize;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uTime;
        uniform float uMorph;
        uniform float uMotion;
        uniform float uDepth;
        uniform float uPointScale;
        uniform vec2 uPointer;
        uniform vec2 uPointerVelocity;
        uniform float uPointerActive;
        uniform float uInteractionMode;
        uniform float uInteractionStrength;
        uniform float uPixelRatio;

        mat2 rotate2d(float angle) {
          float s = sin(angle);
          float c = cos(angle);
          return mat2(c, -s, s, c);
        }

        void main() {
          vec3 p = mix(position, targetPosition, smoothstep(0.0, 1.0, uMorph));
          float t = uTime * (0.16 + uMotion * 0.56);
          float radial = length(p.xy);
          float wave = sin(t + particleSeed.x * 6.28318 + radial * 1.7);
          float shimmer = cos(t * 1.7 + particleSeed.y * 9.0 + p.y * 1.2);
          float twist = (0.11 + uMotion * 0.34) * sin(t * 0.8 + radial * 0.72);

          p.xz = rotate2d(twist * (0.4 + particleSeed.z)) * p.xz;
          p.xy += vec2(
            sin(t * 1.13 + particleSeed.x * 18.0),
            cos(t * 0.93 + particleSeed.y * 18.0)
          ) * 0.014 * uMotion;
          p.z += (wave * 0.12 + shimmer * 0.05) * uDepth * uMotion;

          vec2 fieldPoint = p.xy / 4.5;
          vec2 toPointer = uPointer - fieldPoint;
          float pointerDistance = length(toPointer);
          float pointerFalloff = smoothstep(0.68, 0.0, pointerDistance) * uPointerActive * uInteractionStrength;
          vec2 pointerDir = normalize(toPointer + vec2(0.0001));
          vec2 tangentDir = vec2(-pointerDir.y, pointerDir.x);
          float pointerSpeed = clamp(length(uPointerVelocity) * 8.0, 0.0, 1.0);
          vec2 velocityDir = normalize(uPointerVelocity + tangentDir * 0.02 + vec2(0.0001));
          float localRipple = sin(pointerDistance * 34.0 - uTime * 5.8 + particleSeed.x * 6.28318);
          float pointerSignal = 0.0;

          if (uInteractionMode > 0.5 && uInteractionMode < 1.5) {
            vec2 wakeDir = normalize(velocityDir * 0.82 + tangentDir * 0.18);
            p.xy += wakeDir * pointerFalloff * (0.06 + pointerSpeed * 0.14) * uMotion;
            p.xy += tangentDir * pointerFalloff * localRipple * 0.028 * uMotion;
            p.z += localRipple * pointerFalloff * 0.08 * uDepth;
            pointerSignal = pointerFalloff * (0.16 + pointerSpeed * 0.22);
          } else if (uInteractionMode < 2.5) {
            p.xy += tangentDir * pointerFalloff * (0.18 + pointerSpeed * 0.16) * uMotion;
            p.xy += pointerDir * pointerFalloff * localRipple * 0.022 * uMotion;
            p.z += sin(pointerDistance * 22.0 + uTime * 2.5) * pointerFalloff * 0.11 * uDepth;
            pointerSignal = pointerFalloff * 0.24;
          } else if (uInteractionMode < 3.5) {
            p.xy += pointerDir * pointerFalloff * 0.135 * uMotion;
            p.xy += tangentDir * pointerFalloff * pointerSpeed * 0.035 * uMotion;
            p.z -= pointerFalloff * 0.06 * uDepth;
            pointerSignal = pointerFalloff * 0.2;
          } else if (uInteractionMode < 4.5) {
            p.xy -= pointerDir * pointerFalloff * 0.14 * uMotion;
            p.z += localRipple * pointerFalloff * 0.055 * uDepth;
            pointerSignal = pointerFalloff * 0.22;
          } else if (uInteractionMode < 5.5) {
            float scanLine = smoothstep(0.07, 0.0, abs(fieldPoint.y - uPointer.y));
            float scan = scanLine * uPointerActive * uInteractionStrength;
            float scanRipple = sin((fieldPoint.x - uPointer.x) * 24.0 + uTime * 5.0 + particleSeed.y * 4.0);
            p.xy += vec2(scanRipple * 0.036, scanRipple * 0.014) * scan * uMotion;
            p.z += scanRipple * scan * 0.16 * uDepth;
            pointerSignal = scan * 0.24;
          }

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          float perspective = 4.8 / max(1.0, -mvPosition.z);
          float pulse = 0.72 + 0.28 * sin(t * 2.0 + particleSeed.x * 7.0);
          gl_PointSize = max(1.0, particleSize * uPointScale * pulse * perspective * uPixelRatio);
          gl_Position = projectionMatrix * mvPosition;

          vColor = colorValue;
          vAlpha = 0.38 + 0.42 * smoothstep(5.6, 0.0, radial) + pointerSignal;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uGlow;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float core = smoothstep(0.22, 0.0, d);
          float halo = smoothstep(0.5, 0.05, d);
          float alpha = (core * 0.9 + halo * 0.34 * uGlow) * vAlpha;
          vec3 color = vColor * (0.76 + core * 0.72 + uGlow * 0.18);
          gl_FragColor = vec4(color, alpha);
        }
      `,
    });

    this.geometry = null;
    this.points = null;
    this.resize();
    this.bindPointer();
  }

  bindPointer() {
    const setPointer = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
      const dx = x - this.pointerTarget.x;
      const dy = y - this.pointerTarget.y;
      this.pointerTarget.set(x, y);
      this.pointerVelocityTarget.set(dx, dy).multiplyScalar(3.6);
      this.pointerActiveTarget = 1;
      if (event.buttons === 1 || event.pointerType === "touch") {
        this.rotationTarget.x = THREE.MathUtils.clamp(this.rotationTarget.x + event.movementY * 0.002, -0.65, 0.65);
        this.rotationTarget.y = THREE.MathUtils.clamp(this.rotationTarget.y + event.movementX * 0.002, -0.9, 0.9);
      }
    };

    this.canvas.addEventListener("pointermove", setPointer, { passive: true });
    this.canvas.addEventListener("pointerdown", (event) => {
      this.canvas.setPointerCapture(event.pointerId);
      setPointer(event);
    });
    this.canvas.addEventListener("pointerleave", () => {
      this.pointerTarget.set(0, 0);
      this.pointerVelocityTarget.set(0, 0);
      this.pointerActiveTarget = 0;
    });
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const baseDpr = Math.min(window.devicePixelRatio || 1, isCoarsePointer ? 1.45 : 1.85);
    const adjustedDpr = Math.max(0.82, baseDpr - (this.qualityStep - 1) * 0.22);
    this.renderer.setPixelRatio(adjustedDpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.fov = width < 760 ? 50 : 42;
    this.camera.position.z = width < 760 ? 9.8 : 8.4;
    this.camera.updateProjectionMatrix();
    this.material.uniforms.uPixelRatio.value = adjustedDpr;
  }

  setScene(sceneKey, options = {}) {
    const previous = this.geometry?.attributes?.targetPosition?.array;
    const generated = generateScene(sceneKey, state.count, state.seed, palettes[state.palette], state.depth);
    const positions = new Float32Array(generated.positions.length);
    if (previous && previous.length === positions.length) {
      positions.set(previous);
    } else {
      positions.set(generateScene(state.scene, state.count, state.seed + 17, palettes[state.palette], state.depth).positions);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("targetPosition", new THREE.BufferAttribute(generated.positions, 3));
    geometry.setAttribute("colorValue", new THREE.BufferAttribute(generated.colors, 3));
    geometry.setAttribute("particleSeed", new THREE.BufferAttribute(generated.seeds, 3));
    geometry.setAttribute("particleSize", new THREE.BufferAttribute(generated.sizes, 1));
    geometry.computeBoundingSphere();

    if (this.points) {
      this.group.remove(this.points);
      this.geometry.dispose();
    }

    this.geometry = geometry;
    this.points = new THREE.Points(geometry, this.material);
    this.group.add(this.points);
    this.morphStart = performance.now();
    this.morphDuration = options.fast ? 720 : 1500;
    this.material.uniforms.uMorph.value = 0;
  }

  updateUniforms() {
    this.material.uniforms.uMotion.value = state.motion;
    this.material.uniforms.uDepth.value = state.depth;
    this.material.uniforms.uPointScale.value = state.scale;
    this.material.uniforms.uGlow.value = state.glow;
    this.material.uniforms.uInteractionMode.value = interactionModes[state.interactionMode];
    this.material.uniforms.uInteractionStrength.value = state.interactionStrength;
  }

  adaptQuality(now) {
    if (!state.autoQuality || now - this.lastAdapt < 2600 || this.frameTimes.length < 80) return;
    this.lastAdapt = now;
    const recent = this.frameTimes.slice(-80);
    const avg = average(recent);
    const fps = 1000 / avg;
    if (fps < 42 && this.qualityStep < 4) {
      this.qualityStep += 1;
      state.profile = this.qualityStep > 2 ? "adaptive" : state.profile;
      this.resize();
      ui.qualityLabel.textContent = "AUTO-" + this.qualityStep;
    } else if (fps > 57 && this.qualityStep > 1) {
      this.qualityStep -= 1;
      this.resize();
      ui.qualityLabel.textContent = this.qualityStep === 1 ? "AUTO" : "AUTO-" + this.qualityStep;
    }
  }

  animate = () => {
    requestAnimationFrame(this.animate);
    const now = performance.now();
    const delta = Math.min(50, now - this.lastFrame);
    const elapsed = (now - this.startTime) / 1000;
    this.lastFrame = now;

    this.frameTimes.push(delta);
    if (this.frameTimes.length > 180) this.frameTimes.shift();
    if (now - this.lastFpsUpdate > 360 && this.frameTimes.length > 8) {
      this.lastFpsUpdate = now;
      const fps = Math.round(1000 / average(this.frameTimes.slice(-50)));
      ui.fpsLabel.textContent = fps + " FPS";
    }

    if (this.benchmark) {
      this.benchmark.samples.push(delta);
      if (now > this.benchmark.endsAt) finishBenchmark(this.benchmark.samples);
    }

    this.adaptQuality(now);
    this.material.uniforms.uTime.value = elapsed;
    this.material.uniforms.uMorph.value = Math.min(1, (now - this.morphStart) / this.morphDuration);
    this.pointer.lerp(this.pointerTarget, 0.08);
    this.pointerVelocity.lerp(this.pointerVelocityTarget, 0.16);
    this.pointerVelocityTarget.multiplyScalar(0.86);
    this.pointerActive += (this.pointerActiveTarget - this.pointerActive) * 0.08;
    this.material.uniforms.uPointerActive.value = this.pointerActive;
    this.rotation.lerp(this.rotationTarget, 0.055);
    this.group.rotation.x = this.rotation.x + Math.sin(elapsed * 0.18) * 0.035;
    this.group.rotation.y = this.rotation.y + Math.sin(elapsed * 0.22) * 0.055;
    this.group.rotation.z = Math.sin(elapsed * 0.13) * 0.025;
    this.renderer.render(this.scene, this.camera);
  };
}

function generateScene(sceneKey, count, seed, palette, depth) {
  const rng = new RNG(seed + hash(sceneKey));
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);
  const sizes = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    let point;
    switch (sceneKey) {
      case "human":
        point = humanPoint(rng, i, count);
        break;
      case "flower":
        point = flowerPoint(rng, i, count);
        break;
      case "mesh":
        point = meshPoint(rng, i, count);
        break;
      case "vault":
        point = vaultPoint(rng, i, count);
        break;
      case "wave":
        point = wavePoint(rng, i, count);
        break;
      default:
        point = aperturePoint(rng, i, count);
        break;
    }

    const index = i * 3;
    positions[index] = point.x;
    positions[index + 1] = point.y;
    positions[index + 2] = point.z * (0.55 + depth * 0.9);

    const color = colorAt(palette, point.colorMix, point.hot);
    colors[index] = color.r;
    colors[index + 1] = color.g;
    colors[index + 2] = color.b;

    seeds[index] = rng.next();
    seeds[index + 1] = rng.next();
    seeds[index + 2] = rng.next();
    sizes[i] = point.size;
  }

  return { positions, colors, seeds, sizes };
}

function aperturePoint(rng, i, count) {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const q = i / count;
  const ringBias = Math.pow(rng.next(), 0.62);
  const radius = 0.72 + ringBias * 3.25;
  const angle = i * golden + radius * 1.2 + rng.range(-0.025, 0.025);
  const spiral = Math.sin(angle * 9 + radius * 3.2) * 0.12;
  const gap = 0.22 * Math.sin(angle * 4 + radius * 2.7);
  const x = Math.cos(angle + spiral) * (radius + gap) * 1.05;
  const y = Math.sin(angle + spiral) * (radius + gap) * 0.92;
  const z = Math.sin(angle * 3.0) * 0.18 + rng.range(-0.42, 0.42) * ringBias;
  const edgeDust = rng.next() > 0.91;
  return {
    x: edgeDust ? x + rng.range(-0.75, 0.75) : x,
    y: edgeDust ? y + rng.range(-0.75, 0.75) : y,
    z,
    colorMix: THREE.MathUtils.clamp((radius - 0.72) / 3.25, 0, 1),
    hot: 1 - q * 0.4,
    size: rng.range(12, 22) * (1.16 - ringBias * 0.34),
  };
}

function humanPoint(rng) {
  const pick = rng.next();
  let point;
  if (pick < 0.28) {
    point = ellipsoidSurface(rng, { x: 0.15, y: 0.02, z: 0 }, { x: 0.78, y: 1.34, z: 0.36 });
    point.x += point.y * -0.16;
  } else if (pick < 0.38) {
    point = ellipsoidSurface(rng, { x: -0.02, y: 1.55, z: 0.04 }, { x: 0.42, y: 0.47, z: 0.32 });
  } else if (pick < 0.55) {
    point = capsulePoint(rng, { x: -0.26, y: 0.7, z: 0 }, { x: -1.9, y: -0.52, z: -0.08 }, 0.16);
  } else if (pick < 0.68) {
    point = capsulePoint(rng, { x: 0.45, y: 0.48, z: 0.02 }, { x: 1.35, y: -1.05, z: 0.18 }, 0.15);
  } else if (pick < 0.84) {
    point = capsulePoint(rng, { x: -0.18, y: -1.05, z: 0 }, { x: -0.62, y: -2.25, z: 0.04 }, 0.18);
  } else {
    point = capsulePoint(rng, { x: 0.45, y: -1.02, z: 0.04 }, { x: 1.28, y: -2.05, z: -0.02 }, 0.18);
  }
  const dust = rng.next() > 0.86;
  return {
    x: (point.x + (dust ? rng.range(-0.75, 0.75) : 0)) * 1.16,
    y: point.y * 1.05 + 0.2 + (dust ? rng.range(-0.45, 0.45) : 0),
    z: point.z + rng.range(-0.18, 0.18),
    colorMix: THREE.MathUtils.clamp(1 - (point.y + 2.3) / 4.3, 0, 1),
    hot: pick < 0.4 ? 0.8 : 0.35,
    size: rng.range(9, 17) * (dust ? 0.72 : 1),
  };
}

function flowerPoint(rng) {
  const petalCount = 12;
  const centerPick = rng.next();
  if (centerPick < 0.16) {
    const r = Math.sqrt(rng.next()) * 0.6;
    const a = rng.range(0, Math.PI * 2);
    return {
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      z: rng.range(0.1, 0.72),
      colorMix: rng.range(0, 0.18),
      hot: 1,
      size: rng.range(12, 24),
    };
  }

  const petal = Math.floor(rng.next() * petalCount);
  const base = (petal / petalCount) * Math.PI * 2;
  const t = Math.pow(rng.next(), 0.56);
  const width = Math.sin(t * Math.PI) * rng.range(-0.42, 0.42);
  const angle = base + width + rng.range(-0.025, 0.025);
  const r = 0.54 + t * rng.range(2.0, 3.25);
  const cup = Math.sin(t * Math.PI) * 0.72 - t * 0.34;
  const ripple = Math.sin(width * 14 + t * 8) * 0.08;
  const x = Math.cos(angle) * r * 1.13;
  const y = Math.sin(angle) * r * 0.98;
  return {
    x,
    y,
    z: cup + ripple + rng.range(-0.08, 0.08),
    colorMix: THREE.MathUtils.clamp(0.15 + t * 0.72 + Math.abs(width) * 0.28, 0, 1),
    hot: 0.64 - t * 0.38,
    size: rng.range(7, 15) * (1.1 - t * 0.2),
  };
}

function meshPoint(rng, i, count) {
  const lane = Math.floor(rng.next() * 9);
  const t = (i % Math.ceil(count / 9)) / Math.ceil(count / 9);
  const phase = (lane / 9) * Math.PI * 2;
  const orbital = rng.next() > 0.38;
  const radius = orbital ? 1.2 + lane * 0.23 + Math.sin(t * Math.PI * 4 + phase) * 0.2 : rng.range(0.4, 3.3);
  const angle = t * Math.PI * 2 * (1.2 + lane * 0.16) + phase;
  const x = Math.cos(angle) * radius + Math.sin(t * Math.PI * 6 + phase) * 0.22;
  const y = Math.sin(angle * 0.92) * radius * 0.72 + Math.cos(t * Math.PI * 3) * 0.36;
  const z = Math.sin(angle * 1.35 + phase) * (0.35 + lane * 0.05);
  return {
    x,
    y,
    z,
    colorMix: THREE.MathUtils.clamp((lane / 8) * 0.84 + t * 0.16, 0, 1),
    hot: orbital ? 0.7 : 0.25,
    size: rng.range(7, orbital ? 18 : 13),
  };
}

function vaultPoint(rng) {
  const face = Math.floor(rng.next() * 6);
  const u = rng.range(-1, 1);
  const v = rng.range(-1, 1);
  const edgeSnap = rng.next() < 0.34;
  const snappedU = edgeSnap ? Math.round(u * 8) / 8 : u;
  const snappedV = edgeSnap ? Math.round(v * 8) / 8 : v;
  const s = 1.55;
  const p = { x: 0, y: 0, z: 0 };
  if (face === 0) Object.assign(p, { x: s, y: snappedU * s, z: snappedV * s });
  if (face === 1) Object.assign(p, { x: -s, y: snappedU * s, z: snappedV * s });
  if (face === 2) Object.assign(p, { x: snappedU * s, y: s, z: snappedV * s });
  if (face === 3) Object.assign(p, { x: snappedU * s, y: -s, z: snappedV * s });
  if (face === 4) Object.assign(p, { x: snappedU * s, y: snappedV * s, z: s });
  if (face === 5) Object.assign(p, { x: snappedU * s, y: snappedV * s, z: -s });
  const bevel = Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z));
  const twist = (p.y + p.x) * 0.2;
  return {
    x: p.x * Math.cos(twist) - p.z * Math.sin(twist),
    y: p.y,
    z: p.x * Math.sin(twist) + p.z * Math.cos(twist),
    colorMix: THREE.MathUtils.clamp((p.y / s + 1) * 0.5, 0, 1),
    hot: edgeSnap || bevel > 1.48 ? 0.82 : 0.28,
    size: rng.range(8, edgeSnap ? 18 : 12),
  };
}

function wavePoint(rng, i, count) {
  const t = i / count;
  const lane = rng.range(-1, 1);
  const x = (t - 0.5) * 6.4;
  const wave = Math.sin(t * Math.PI * 5.2 + lane * 1.4);
  const y = wave * 0.76 + lane * 1.05;
  const z = Math.cos(t * Math.PI * 4.0 + lane) * 0.8 + lane * 0.24;
  const burst = rng.next() > 0.9;
  return {
    x: x + (burst ? rng.range(-0.18, 0.18) : 0),
    y: y + (burst ? rng.range(-0.55, 0.55) : 0),
    z,
    colorMix: THREE.MathUtils.clamp(t * 0.86 + (lane + 1) * 0.07, 0, 1),
    hot: 0.4 + Math.abs(wave) * 0.4,
    size: rng.range(8, burst ? 20 : 15),
  };
}

function ellipsoidSurface(rng, center, radius) {
  const theta = rng.range(0, Math.PI * 2);
  const z = rng.range(-1, 1);
  const shell = Math.sqrt(Math.max(0, 1 - z * z));
  return {
    x: center.x + Math.cos(theta) * shell * radius.x,
    y: center.y + z * radius.y,
    z: center.z + Math.sin(theta) * shell * radius.z,
  };
}

function capsulePoint(rng, a, b, radius) {
  const t = rng.next();
  const angle = rng.range(0, Math.PI * 2);
  const localRadius = radius * (0.38 + rng.next() * 0.72);
  return {
    x: THREE.MathUtils.lerp(a.x, b.x, t) + Math.cos(angle) * localRadius,
    y: THREE.MathUtils.lerp(a.y, b.y, t) + Math.sin(angle) * localRadius,
    z: THREE.MathUtils.lerp(a.z, b.z, t) + rng.range(-radius, radius),
  };
}

function colorAt(palette, mix, hot) {
  const stops = palette.stops.map((hex) => new THREE.Color(hex));
  const scaled = THREE.MathUtils.clamp(mix, 0, 1) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(scaled));
  const local = scaled - i;
  const color = stops[i].clone().lerp(stops[i + 1], local);
  const core = new THREE.Color(palette.core);
  color.lerp(core, THREE.MathUtils.clamp(hot * 0.28, 0, 0.34));
  return color;
}

function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function hash(value) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-US").format(value);
}

function updateReadout() {
  const meta = sceneMeta[state.scene];
  ui.figureLabel.textContent = meta.label;
  ui.programName.textContent = meta.name;
  ui.programDetail.textContent = meta.detail;
  ui.readoutPoints.textContent = formatNumber(state.count);
  ui.readoutProfile.textContent = state.profile;
  ui.particleOutput.textContent = Math.round(state.count / 1000) + "K";
  ui.interactionOutput.textContent = Math.round(state.interactionStrength * 100);
  ui.motionOutput.textContent = Math.round(state.motion * 100);
  ui.depthOutput.textContent = Math.round(state.depth * 100);
  ui.scaleOutput.textContent = Math.round(state.scale * 100);
  ui.glowOutput.textContent = Math.round(state.glow * 100);
}

function setScene(sceneKey) {
  state.scene = sceneKey;
  ui.presets.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.scene === sceneKey);
  });
  engine.setScene(sceneKey);
  updateReadout();
}

function rebuildFast() {
  engine.setScene(state.scene, { fast: true });
  updateReadout();
}

function startBenchmark() {
  ui.benchmark.disabled = true;
  ui.benchmark.querySelector("span").textContent = "Testing...";
  engine.benchmark = {
    samples: [],
    endsAt: performance.now() + 5200,
  };
}

function finishBenchmark(samples) {
  engine.benchmark = null;
  ui.benchmark.disabled = false;
  const avg = average(samples.slice(20));
  const fps = Math.round(1000 / avg);
  const slowFrames = samples.filter((sample) => sample > 24).length;
  const result = `${fps} FPS • ${slowFrames} slow`;
  ui.benchmark.querySelector("span").textContent = result;
  ui.qualityLabel.textContent = fps < 45 ? "REDUCE" : "PASS";
  setTimeout(() => {
    ui.benchmark.querySelector("span").textContent = "Run test";
    ui.qualityLabel.textContent = state.autoQuality ? "AUTO" : "MANUAL";
  }, 3600);
}

const engine = new HologramEngine(ui.canvas);

ui.presets.forEach((button) => {
  button.addEventListener("click", () => setScene(button.dataset.scene));
});

ui.palette.addEventListener("change", () => {
  state.palette = ui.palette.value;
  rebuildFast();
});

ui.interactionMode.addEventListener("change", () => {
  state.interactionMode = ui.interactionMode.value;
  engine.updateUniforms();
});

ui.interactionStrength.addEventListener("input", () => {
  state.interactionStrength = Number(ui.interactionStrength.value) / 100;
  engine.updateUniforms();
  updateReadout();
});

ui.particles.addEventListener("input", () => {
  state.count = Number(ui.particles.value);
  updateReadout();
});

ui.particles.addEventListener("change", rebuildFast);

ui.motion.addEventListener("input", () => {
  state.motion = Number(ui.motion.value) / 100;
  engine.updateUniforms();
  updateReadout();
});

ui.depth.addEventListener("input", () => {
  state.depth = Number(ui.depth.value) / 100;
  engine.updateUniforms();
  updateReadout();
});

ui.depth.addEventListener("change", rebuildFast);

ui.scale.addEventListener("input", () => {
  state.scale = Number(ui.scale.value) / 100;
  engine.updateUniforms();
  updateReadout();
});

ui.glow.addEventListener("input", () => {
  state.glow = Number(ui.glow.value) / 100;
  engine.updateUniforms();
  updateReadout();
});

ui.autoQuality.addEventListener("change", () => {
  state.autoQuality = ui.autoQuality.checked;
  ui.qualityLabel.textContent = state.autoQuality ? "AUTO" : "MANUAL";
});

ui.guideFrame.addEventListener("change", () => {
  ui.guide.classList.toggle("is-hidden", !ui.guideFrame.checked);
});

ui.randomize.addEventListener("click", () => {
  state.seed += 101 + Math.round(Math.random() * 999);
  rebuildFast();
});

ui.benchmark.addEventListener("click", startBenchmark);

ui.collapseControls.addEventListener("click", () => {
  ui.rail.classList.add("is-hidden");
  ui.showControls.classList.add("is-visible");
});

ui.showControls.addEventListener("click", () => {
  ui.rail.classList.remove("is-hidden");
  ui.showControls.classList.remove("is-visible");
});

if (window.innerWidth < 760 || isCoarsePointer) {
  ui.rail.classList.add("is-hidden");
  ui.showControls.classList.add("is-visible");
}

window.addEventListener("resize", () => engine.resize());

engine.setScene(state.scene, { fast: true });
engine.updateUniforms();
updateReadout();
engine.animate();
