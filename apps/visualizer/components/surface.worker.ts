/**
 * Renders the value surface off the main thread (D48: WebGL calls are synchronous, and in
 * software rendering they blocked the page for over a second). The page transfers its canvas
 * here as an OffscreenCanvas and sends frames; the worker draws each one and sends back where the
 * numbers go. Only the latest frame matters, so frames that arrive while one is drawing replace
 * each other.
 */
import {
  createRig,
  drawFrame,
  resolveTones,
  type FromWorker,
  type Rig,
  type Tones,
  type ToWorker,
} from "./surface-draw";

let rig: Rig | undefined;
let pending: Extract<ToWorker, { type: "frame" }> | undefined;
let drawing = false;
// Colours are resolved here, once, so the page never does canvas work for them.
let tones: { raw: string; resolved: Tones } | undefined;
const tonesFor = (raw: Tones) => {
  const key = JSON.stringify(raw);
  if (tones?.raw !== key)
    tones = {
      raw: key,
      resolved: resolveTones(
        raw,
        new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true }),
      ),
    };
  return tones.resolved;
};

const post = (message: FromWorker) => {
  (self as unknown as Worker).postMessage(message);
};

function drain() {
  if (drawing || !rig || !pending) return;
  drawing = true;
  const frame = pending;
  pending = undefined;
  try {
    const labels = drawFrame(rig, frame.width, frame.height, frame.surface, tonesFor(frame.tones));
    post({ type: "labels", seq: frame.seq, labels });
  } finally {
    drawing = false;
  }
  if (pending) drain();
}

self.onmessage = (event: MessageEvent<ToWorker>) => {
  const message = event.data;
  if (message.type === "init") {
    import("./surface-three")
      .then((three) => {
        // No WebGL in this worker (or this browser): say so, and the page shows the 2D table.
        rig = createRig(three, message.canvas, message.pixelRatio);
        post({ type: "ready" });
        drain();
      })
      .catch((e: unknown) => {
        post({ type: "failed", reason: e instanceof Error ? e.message : String(e) });
      });
    return;
  }
  pending = message;
  drain();
};
