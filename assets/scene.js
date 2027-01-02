import * as THREE from "three";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

const stage = document.querySelector("[data-stage]");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function roundedPolygon(points, radius) {
  const shape = new THREE.Shape();
  const count = points.length;
  for (let i = 0; i < count; i++) {
    const prev = points[(i + count - 1) % count];
    const current = points[i];
    const next = points[(i + 1) % count];
    const toPrev = new THREE.Vector2(prev[0] - current[0], prev[1] - current[1]);
    const toNext = new THREE.Vector2(next[0] - current[0], next[1] - current[1]);
    const r = Math.min(radius, toPrev.length() / 2, toNext.length() / 2);
    const start = new THREE.Vector2(current[0], current[1]).addScaledVector(toPrev.normalize(), r);
    const end = new THREE.Vector2(current[0], current[1]).addScaledVector(toNext.normalize(), r);
    if (i === 0) shape.moveTo(start.x, start.y);
    else shape.lineTo(start.x, start.y);
    shape.quadraticCurveTo(current[0], current[1], end.x, end.y);
  }
  shape.closePath();
  return shape;
}

function buildEmblem() {
  const skew = 0.12;
  const outline = [
    [0, 0], [0.62, 0], [0.62, 1.25], [1.75, 1.25], [1.95, 1.85],
    [0.62, 1.85], [0.62, 2.55], [2.45, 2.55], [2.7, 3.2], [0, 3.2],
  ].map(([x, y]) => [x + y * skew, y]);

  const geometry = new THREE.ExtrudeGeometry(roundedPolygon(outline, 0.16), {
    depth: 0.5,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.08,
    bevelSegments: 8,
    curveSegments: 20,
  });
  geometry.computeBoundingBox();
  const center = new THREE.Vector3();
  geometry.boundingBox.getCenter(center);
  geometry.translate(-center.x, -center.y, -center.z);

  const material = new THREE.MeshPhysicalMaterial({
    color: 0x0a9c86,
    metalness: 0.35,
    roughness: 0.22,
    clearcoat: 0.8,
    clearcoatRoughness: 0.1,
    envMapIntensity: 0.55,
  });
  return new THREE.Mesh(geometry, material);
}

function init() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute("aria-hidden", "true");
  renderer.domElement.className = "stage-canvas";

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0, 11);

  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(4, 5, 6);
  const rim = new THREE.DirectionalLight(0x5fe9d0, 2.2);
  rim.position.set(-6, 1, -4);
  scene.add(key, rim);

  const emblem = buildEmblem();
  const pivot = new THREE.Group();
  pivot.add(emblem);
  scene.add(pivot);

  const pointer = { x: 0, y: 0 };
  const eased = { x: 0, y: 0, scroll: 0 };
  let visible = true;
  let frame = 0;

  function resize() {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position.z = width / height < 0.9 ? 14 : 11;
    camera.updateProjectionMatrix();
  }

  function render(time) {
    const t = time / 1000;
    const scrollTarget = Math.min(window.scrollY / Math.max(window.innerHeight, 1), 1.5);
    eased.x += (pointer.x - eased.x) * 0.06;
    eased.y += (pointer.y - eased.y) * 0.06;
    eased.scroll += (scrollTarget - eased.scroll) * 0.06;

    const idle = reducedMotion ? 0 : Math.sin(t * 0.5) * 0.35;
    pivot.rotation.y = -0.35 + idle + eased.x * 0.55 + eased.scroll * 0.9;
    pivot.rotation.x = 0.08 - eased.y * 0.3 + eased.scroll * 0.15;
    pivot.position.y = reducedMotion ? 0 : Math.sin(t * 0.8) * 0.08;
    renderer.render(scene, camera);
  }

  function loop(time) {
    render(time);
    frame = visible ? requestAnimationFrame(loop) : 0;
  }

  function start() {
    if (!frame && visible && !reducedMotion) frame = requestAnimationFrame(loop);
  }

  window.addEventListener("pointermove", (event) => {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
    if (reducedMotion) render(performance.now());
  }, { passive: true });

  if (reducedMotion) window.addEventListener("scroll", () => render(performance.now()), { passive: true });

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
  }).observe(stage);

  new ResizeObserver(() => {
    resize();
    if (reducedMotion) render(performance.now());
  }).observe(stage);

  stage.appendChild(renderer.domElement);
  stage.classList.add("is-live");
  resize();
  render(performance.now());
  start();
}

if (stage) {
  try {
    init();
  } catch (error) {
    console.warn("3D scene unavailable, showing static artwork.", error);
  }
}
