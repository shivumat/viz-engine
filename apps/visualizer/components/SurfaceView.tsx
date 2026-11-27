"use client";

/**
 * The value surface (D47 phase 5) drawn in WebGL: each DP cell is a column as tall as its value,
 * so the shape of the answer is visible at a glance. The meaning (heights, roles, beams, the rule)
 * comes from viz-react's `valueSurface`; this file only draws it.
 *
 * - three.js loads on first use, so only pages with a table pay for it.
 * - Numbers are HTML, projected onto the columns, so they stay crisp and selectable-free.
 * - Frames are a pure function of the surface passed in: nothing animates here on its own, the
 *   player's time does (D37), and a frame is drawn only when the surface changes.
 * - Without WebGL, or until three.js arrives, the 2D table (`fallback`) is shown instead.
 */
import type { Surface } from "@shivumat/viz-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type * as Three from "three";

type ThreeModule = typeof Three;

interface Rig {
  three: ThreeModule;
  renderer: Three.WebGLRenderer;
  scene: Three.Scene;
  camera: Three.PerspectiveCamera;
  columns: Three.InstancedMesh;
  beams: Three.Group;
  floor: Three.Mesh;
  key: string;
  /** Token colours, resolved once (they are CSS, and reading them every frame is costly). */
  tone?: Record<"empty" | "filled" | "source" | "change" | "kept", string>;
}

interface Label {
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

/** Token colours resolved through a canvas, so any CSS colour syntax (oklch included) works. */
function readColour(el: Element, name: string, fallback: string): string {
  const value = getComputedStyle(el).getPropertyValue(name).trim() || fallback;
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return fallback;
  ctx.fillStyle = fallback;
  ctx.fillStyle = value;
  ctx.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${r}, ${g}, ${b})`;
}

function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** World position of the top centre of cell (row, col) at height h (0..1). */
function top(s: Surface, row: number, col: number, h: number): [number, number, number] {
  return [col - (s.cols - 1) / 2, h * peak(s), row - (s.rows - 1) / 2];
}

export function SurfaceView({
  surface,
  description,
  fallback,
}: {
  surface: Surface;
  /** What the surface shows, in words, for screen readers. */
  description: string;
  fallback: ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rigRef = useRef<Rig | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [labels, setLabels] = useState<Label[]>([]);

  useEffect(() => {
    if (!webglAvailable()) {
      setStatus("failed");
      return;
    }
    let cancelled = false;
    import("three")
      .then((three) => {
        const canvas = canvasRef.current;
        if (cancelled || !canvas) return;
        const renderer = new three.WebGLRenderer({ canvas, antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
        const scene = new three.Scene();
        scene.add(new three.HemisphereLight(0xffffff, 0x404040, 1.6));
        const sun = new three.DirectionalLight(0xffffff, 1.6);
        sun.position.set(-4, 9, 6);
        scene.add(sun);
        const camera = new three.PerspectiveCamera(32, 1, 0.1, 400);
        const box = new three.BoxGeometry(1 - GAP, 1, 1 - GAP);
        box.translate(0, 0.5, 0); // stand on the floor
        const columns = new three.InstancedMesh(
          box,
          new three.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 }),
          1,
        );
        const floor = new three.Mesh(
          new three.PlaneGeometry(1, 1),
          new three.MeshBasicMaterial({ transparent: true, opacity: 0.35 }),
        );
        floor.rotation.x = -Math.PI / 2;
        const beams = new three.Group();
        scene.add(floor, beams);
        rigRef.current = { three, renderer, scene, camera, columns, beams, floor, key: "" };
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("failed");
      });
    return () => {
      cancelled = true;
      rigRef.current?.renderer.dispose();
      rigRef.current = null;
    };
  }, []);

  // Draw a frame whenever the surface (or the box it lives in) changes.
  useLayoutEffect(() => {
    const rig = rigRef.current;
    const wrap = wrapRef.current;
    if (status !== "ready" || !rig || !wrap) return;
    const draw = () => setLabels(drawFrame(rig, wrap, surface));
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [status, surface]);

  if (status === "failed") return <>{fallback}</>;
  return (
    <div className="vz-surface" ref={wrapRef} data-status={status}>
      {status === "loading" ? <div className="vz-surface-wait">{fallback}</div> : null}
      <canvas ref={canvasRef} className="vz-surface-canvas" aria-hidden="true" />
      <div className="vz-surface-labels" aria-hidden="true">
        {labels.map((l) => (
          <span
            key={l.key}
            className="vz-surface-label"
            data-kind={l.kind}
            style={{
              transform: `translate(${l.x}px, ${l.y}px) translate(-50%, -100%)`,
              opacity: l.opacity,
            }}
          >
            {l.text}
          </span>
        ))}
      </div>
      <p className="vr-sr-only">{description}</p>
    </div>
  );
}

function drawFrame(rig: Rig, wrap: HTMLDivElement, s: Surface): Label[] {
  const { three, renderer, scene, camera } = rig;
  const width = wrap.clientWidth;
  const height = wrap.clientHeight;
  if (width === 0 || height === 0) return [];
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

  const tone = (rig.tone ??= {
    empty: readColour(wrap, "--tk-line", "#333"),
    filled: readColour(wrap, "--tk-muted", "#889"),
    source: readColour(wrap, "--tk-warning", "#d8a23a"),
    change: readColour(wrap, "--tk-accent", "#2cc3ff"),
    kept: readColour(wrap, "--tk-critical", "#e5534b"),
  });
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
  const fit = Math.max(1, 1.5 / camera.aspect); // narrow screens step back
  camera.position.set(-span * 0.25, (peak(s) + span * 1.05) * fit, (s.rows / 2 + span * 0.9) * fit);
  camera.lookAt(0, peak(s) * 0.25, 0.4);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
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
  for (const h of s.headers) {
    const p = h.axis === "col" ? top(s, -0.9, h.at, 0) : top(s, h.at, -1.1, 0);
    out.push({ key: `h-${h.axis}-${h.at}`, ...place(p), text: h.label, kind: "header" });
  }
  if (s.formula && s.formula.opacity > 0) {
    const at = byId.get(s.formula.at);
    if (at)
      out.push({
        key: "formula",
        ...place(top(s, at.row, at.col, at.height + 0.22)),
        text: s.formula.text,
        kind: "formula",
        opacity: s.formula.opacity,
      });
  }
  return out;
}
