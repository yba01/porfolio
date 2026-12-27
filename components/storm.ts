import * as THREE from "three";

/** Height of the visible plane at z = 0, in world units. */
const VIEW = 10;
const LANES = 7;
const STEP = 1.02;
const PAPER = { w: 0.74, h: 0.98 };
const TOP = 4.15;
const LANE_GAP = 1.2;
const COLORS = ["#ffffff", "#ffd23f", "#ffffff", "#7f9bff", "#ffffff", "#ff9fce", "#ffffff"];

const fract = (v: number) => v - Math.floor(v);
const hash = (i: number, k: number) => fract(Math.sin(i * 127.1 + k * 311.7) * 43758.5453);

function paperTexture() {
  const c = document.createElement("canvas");
  c.width = 192;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, 192, 256);
  g.fillStyle = "#1a211c";
  g.fillRect(22, 26, 70, 13);
  g.globalAlpha = 0.32;
  [148, 130, 148, 96, 0, 148, 138, 60].forEach((w, i) => g.fillRect(22, 66 + i * 20, w, 6));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Sheets drift left to right. Left of the gate they tumble; once past it they snap into sorted lanes. */
export function createStorm(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  camera.position.z = VIEW / 2 / Math.tan((16 * Math.PI) / 180);

  scene.add(new THREE.HemisphereLight("#ffffff", "#d9cfc9", 2.1));
  const sun = new THREE.DirectionalLight("#ffffff", 1.9);
  sun.position.set(-5, 9, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.002;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 9, bottom: -9, near: 1, far: 30 });
  scene.add(sun);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.ShadowMaterial({ opacity: 0.2 }));
  wall.position.z = -0.35;
  wall.receiveShadow = true;
  scene.add(wall);

  // The curl is baked in depth, so scaling an instance's z to zero irons the sheet flat.
  const geometry = new THREE.PlaneGeometry(PAPER.w, PAPER.h, 10, 6);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y] = [p.getX(i) / PAPER.w, p.getY(i) / PAPER.h];
    p.setZ(i, 0.75 * x * x + 0.35 * x * y);
  }
  geometry.computeVertexNormals();
  const texture = paperTexture();
  const material = new THREE.MeshStandardMaterial({ map: texture, side: THREE.DoubleSide, roughness: 0.9 });

  let width = VIEW;
  let slots = 0;
  let mesh: THREE.InstancedMesh | null = null;
  let order = new Float32Array(0);
  let push = new Float32Array(0);
  let lastX = new Float32Array(0);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const white = new THREE.Color("#ffffff");
  const lane = COLORS.map((c) => new THREE.Color(c));

  function resize(w: number, h: number) {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    width = VIEW * camera.aspect;
    const needed = Math.ceil((width + 5) / STEP);
    if (needed === slots) return;
    slots = needed;
    if (mesh) {
      scene.remove(mesh);
      mesh.dispose();
    }
    const count = slots * LANES;
    mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    order = new Float32Array(count);
    push = new Float32Array(count * 2);
    lastX = new Float32Array(count).fill(-Infinity);
    scene.add(mesh);
  }

  /** `gate` is 0..1 across the width. `pointer` is in the same space, or null. `snap` skips easing. */
  function render(time: number, dt: number, gate: number, pointer: { x: number; y: number } | null, snap: boolean) {
    if (!mesh) return;
    const span = slots * STEP;
    const gateX = (gate - 0.5) * width;
    const px = pointer ? (pointer.x - 0.5) * width : 0;
    const py = pointer ? (0.5 - pointer.y) * VIEW : 0;

    for (let i = 0; i < order.length; i++) {
      const row = i % LANES;
      const slot = Math.floor(i / LANES);
      const drift = slot * STEP + time * 0.42 + (row % 2) * STEP * 0.5;
      const x = (((drift % span) + span) % span) - span / 2;
      if (x < lastX[i]) order[i] = 0;
      lastX[i] = x;

      const target = x > gateX ? 1 : 0;
      order[i] = snap ? target : order[i] + (target - order[i]) * (1 - Math.exp(-dt * 6.5));
      const s = order[i] * order[i] * (3 - 2 * order[i]);
      const c = 1 - s;

      const [a, b, d] = [hash(i, 1), hash(i, 2), hash(i, 3)];
      const depth = 0.4 + b * b * 7.5;
      const reach = 1 - depth / 24;
      const cx = x + Math.sin(time * 0.5 + a * 20) * 1.1;
      const cy = ((a - 0.5) * 11.5 + Math.sin(time * (0.35 + d * 0.4) + b * 30) * 0.9) * reach;

      if (pointer && c > 0.3) {
        const [dx, dy] = [cx - px, cy - py];
        const dist = Math.hypot(dx, dy) + 0.01;
        if (dist < 2.4) {
          push[i * 2] += (dx / dist) * (2.4 - dist) * dt * 7;
          push[i * 2 + 1] += (dy / dist) * (2.4 - dist) * dt * 7;
        }
      }
      const calm = Math.exp(-dt * 1.6);
      push[i * 2] *= calm;
      push[i * 2 + 1] *= calm;

      dummy.position.set(
        cx * c + x * s + push[i * 2] * c,
        cy * c + (TOP - row * LANE_GAP) * s + push[i * 2 + 1] * c,
        depth * c + Math.sin(s * Math.PI) * 1.2,
      );
      const spin = time * (0.25 + d * 0.5);
      dummy.rotation.set(
        Math.sin(spin + a * 9) * 1.0 * c,
        Math.cos(spin * 0.8 + b * 9) * 1.1 * c,
        ((d - 0.5) * 5 + Math.sin(spin * 0.6) * 0.5) * c,
      );
      dummy.scale.set(1, 1, Math.max(0.001, c));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.copy(white).lerp(lane[row], s));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    renderer.render(scene, camera);
  }

  function dispose() {
    mesh?.dispose();
    geometry.dispose();
    material.dispose();
    texture.dispose();
    renderer.dispose();
  }
  return { resize, render, dispose };
}
