/**
 * Drawing the value surface with three.js, with no DOM: the same code runs on the main thread or
 * in a Web Worker on an OffscreenCanvas (surface.worker.ts). A frame is a pure function of the
 * surface, the size and the token colours; it renders, then returns where each number goes so
 * the page can place them as HTML.
 */
import { pageSurface, type Surface } from "@shivumat/viz-react";
import type * as Three from "three";
import type * as SurfaceThree from "./surface-three";

export type ThreeModule = typeof SurfaceThree;
export type ToneName = "empty" | "filled" | "source" | "change" | "kept";
export type Tones = Record<ToneName, string>;

const FALLBACK: Tones = {
  empty: "#333",
  filled: "#889",
  source: "#d8a23a",
  change: "#2cc3ff",
  kept: "#e5534b",
};

/**
 * Token colours as three.js can read them. The page sends the raw CSS values (oklch included);
 * a 2D canvas, which may be an OffscreenCanvas in the worker, turns each into rgb() once.
 */
export function resolveTones(
  raw: Partial<Tones>,
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null,
): Tones {
  const out = { ...FALLBACK };
  if (!ctx) return out;
  for (const name of Object.keys(FALLBACK) as ToneName[]) {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = FALLBACK[name];
    ctx.fillStyle = raw[name] || FALLBACK[name];
    ctx.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
    out[name] = `rgb(${r}, ${g}, ${b})`;
  }
  return out;
}

export interface Rig {
  three: ThreeModule;
  renderer: Three.WebGLRenderer;
  scene: Three.Scene;
  camera: Three.PerspectiveCamera;
  columns: Three.InstancedMesh;
  beams: Three.Group;
  floor: Three.Mesh;
  key: string;
}

export interface Label {
  key: string;
  x: number;
  y: number;
  text: string;
  kind: string;
  opacity?: number;
}

/** Room for the tallest column, in cell widths. */
const peak = (s: Surface) => Math.max(2.2, 0.42 * Math.max(s.rows, s.cols));
const GAP = 0.18;

/** World position of the top centre of cell (row, col) at height h (0..1). */
function top(s: Surface, row: number, col: number, h: number): [number, number, number] {
  return [col - (s.cols - 1) / 2, h * peak(s), row - (s.rows - 1) / 2];
}

export function createRig(
  three: ThreeModule,
  canvas: HTMLCanvasElement | OffscreenCanvas,
  pixelRatio: number,
): Rig {
  // preserveDrawingBuffer keeps the last frame readable, so tests can check real pixels.
  const renderer = new three.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(2, pixelRatio));
  const scene = new three.Scene();
  scene.add(new three.HemisphereLight(0xffffff, 0x404040, 1.6));
  const sun = new three.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-4, 9, 6);
  scene.add(sun);
  const camera = new three.PerspectiveCamera(32, 1, 0.1, 400);
  const box = new three.BoxGeometry(1 - GAP, 1, 1 - GAP);
  box.translate(0, 0.5, 0); // stand on the floor
  // Lambert, not a physically based material: the columns are flat colours, and its shader
  // compiles far faster (WebGL runs in software in headless browsers and on weak GPUs).
  const columns = new three.InstancedMesh(box, new three.MeshLambertMaterial(), 1);
  const floor = new three.Mesh(
    new three.PlaneGeometry(1, 1),
    new three.MeshBasicMaterial({ transparent: true, opacity: 0.35 }),
  );
  floor.rotation.x = -Math.PI / 2;
  const beams = new three.Group();
  scene.add(floor, beams);
  return { three, renderer, scene, camera, columns, beams, floor, key: "" };
}

export function drawFrame(
  rig: Rig,
  width: number,
  height: number,
  full: Surface,
  tone: Tones,
): Label[] {
  const { three, renderer, scene, camera } = rig;
  if (width === 0 || height === 0) return [];
  // A phone shows ten columns at a time (Big-O's twenty don't fit), turning the page as n grows.
  const s = width < 600 ? pageSurface(full, 10) : full;
  renderer.setSize(width, height, false);

  // Geometry that depends only on the table's shape is rebuilt when the shape changes.
  const key = `${s.rows}x${s.cols}`;
  if (rig.key !== key) {
    scene.remove(rig.columns);
    rig.columns.dispose();
    rig.columns = new three.InstancedMesh(
      rig.columns.geometry,
      rig.columns.material,
      s.columns.length,
    );
    scene.add(rig.columns);
    rig.floor.scale.set(s.cols + 0.4, s.rows + 0.4, 1);
    rig.key = key;
  }
  (rig.floor.material as Three.MeshBasicMaterial).color.set(tone.empty);

  const m = new three.Matrix4();
  const c = new three.Color();
  s.columns.forEach((col, i) => {
    const [x, , z] = top(s, col.row, col.col, 0);
    const h = Math.max(0.03, col.height * peak(s));
    m.makeScale(1, h, 1).setPosition(x, 0, z);
    rig.columns.setMatrixAt(i, m);
    rig.columns.setColorAt(i, c.set(tone[col.tone]));
  });
  rig.columns.instanceMatrix.needsUpdate = true;
  if (rig.columns.instanceColor) rig.columns.instanceColor.needsUpdate = true;

  // Beams: an arc from each source's top to the target's top, drawn as far as it has travelled.
  for (const child of [...rig.beams.children]) {
    rig.beams.remove(child);
    (child as Three.Line).geometry.dispose();
  }
  const byId = new Map(s.columns.map((col) => [col.id, col]));
  for (const b of s.beams) {
    const from = byId.get(b.from);
    const to = byId.get(b.to);
    if (!from || !to) continue;
    const a = new three.Vector3(...top(s, from.row, from.col, from.height));
    const z = new three.Vector3(...top(s, to.row, to.col, Math.max(to.height, from.height)));
    const mid = a.clone().lerp(z, 0.5);
    mid.y += 0.6 + a.distanceTo(z) * 0.25;
    const curve = new three.QuadraticBezierCurve3(a, mid, z);
    const pts = curve.getPoints(24).slice(0, Math.max(2, Math.round(25 * b.along)));
    const line = new three.Line(
      new three.BufferGeometry().setFromPoints(pts),
      new three.LineBasicMaterial({ color: tone.source, transparent: true, opacity: b.opacity }),
    );
    rig.beams.add(line);
  }

  // Camera: oblique, from the front-left, far enough to fit the whole field.
  const span = Math.max(s.cols, s.rows * 1.3, 4) + 1.5;
  camera.aspect = width / height;
  // Narrow screens look down more, so rows spread out vertically.
  const above = camera.aspect < 1.3 ? 1.6 : 1;
  camera.position.set(-span * 0.25, peak(s) + span * 1.05 * above, s.rows / 2 + span * 0.9);
  camera.lookAt(0, peak(s) * 0.25, 0.4);
  camera.clearViewOffset();
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  // Frame the field: project its box (full height, plus room for the row and column names) and
  // zoom into that window. It depends only on the table's shape, so it never moves mid-run.
  // Row names need more room on a narrow stage, where the field is drawn smaller.
  const [x0, , z0] = top(s, -0.6, width < 600 ? -3.6 : -2.2, 0);
  const [x1, , z1] = top(s, s.rows + 0.4, s.cols - 0.4, 0);
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const x of [x0, x1])
    for (const z of [z0, z1])
      for (const y of [0, peak(s) + 0.4]) {
        const v = new three.Vector3(x, y, z).project(camera);
        minX = Math.min(minX, v.x);
        maxX = Math.max(maxX, v.x);
        minY = Math.min(minY, v.y);
        maxY = Math.max(maxY, v.y);
      }
  const k = Math.min(1.9 / (maxX - minX), 1.8 / (maxY - minY));
  const cx = (((minX + maxX) / 2 + 1) / 2) * width;
  const cy = ((1 - (minY + maxY) / 2) / 2) * height;
  camera.setViewOffset(
    width,
    height,
    cx - width / k / 2,
    cy - height / k / 2,
    width / k,
    height / k,
  );
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);

  const place = (p: [number, number, number]) => {
    const v = new three.Vector3(...p).project(camera);
    return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height };
  };
  const out: Label[] = [];
  // Numbers only where the step looks (its target and sources), so the field stays readable;
  // a small table, or a step that touches nothing, shows every number. The Table view has all.
  const busy = s.columns.some((col) => col.tone !== "filled" && col.tone !== "empty");
  const small = s.columns.filter((col) => col.label).length <= 16;
  for (const col of s.columns) {
    if (!col.label) continue;
    if (busy && !small && (col.tone === "filled" || col.tone === "empty")) continue;
    out.push({
      key: col.id,
      ...place(top(s, col.row, col.col, col.height)),
      text: col.label,
      kind: col.tone,
    });
  }
  // On a narrow stage a long axis keeps every fifth number, so they never overlap.
  const sparse = s.cols > 10 && width < 600;
  for (const h of s.headers) {
    if (sparse && h.axis === "col" && h.at !== 0 && (h.at + 1) % 5 !== 0) continue;
    // Column names along the front edge (never hidden behind a tall column); row names to the
    // left, right-aligned so a long one ("O(n log n)") never runs into the cells.
    const p = h.axis === "col" ? top(s, s.rows - 0.1, h.at, 0) : top(s, h.at, -0.75, 0);
    out.push({
      key: `h-${h.axis}-${h.at}`,
      ...place(p),
      text: h.label,
      kind: h.axis === "col" ? "header" : "row-header",
    });
  }
  if (s.formula && s.formula.opacity > 0) {
    const at = byId.get(s.formula.at);
    if (at)
      out.push({
        key: "formula",
        ...((p) => ({ x: Math.min(Math.max(p.x, width * 0.32), width * 0.68), y: p.y }))(
          place(top(s, at.row, at.col, at.height + 0.1)),
        ),
        text: s.formula.text,
        kind: "formula",
        opacity: s.formula.opacity,
      });
  }
  return out;
}

/** Messages to the worker, and back. */
export type ToWorker =
  | { type: "init"; canvas: OffscreenCanvas; pixelRatio: number }
  | { type: "frame"; seq: number; width: number; height: number; surface: Surface; tones: Tones };
export type FromWorker =
  | { type: "ready" }
  | { type: "failed"; reason: string }
  | { type: "labels"; seq: number; labels: Label[] };
