import { gesture } from "./gestures.js";

const LIBRARY = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const CLEAR_HOLD = 1000; // milliseconds an open hand must be held
const GRACE = 3;           // frames a misread finger is forgiven before the line ends
const BOARD = 960;         // width of the drawing canvas, whatever the camera sends

const $ = (id) => document.getElementById(id);
const video = $("video");
const art = $("art").getContext("2d");
const cursor = $("cursor").getContext("2d");

let colour = "#64d2ff";
let size = 8;
let last = null;       // previous (smoothed) fingertip position while drawing
let current = null;    // the stroke being drawn
let openSince = null;  // when the open hand was first seen
let missed = 0;        // frames since the drawing finger was last seen
let loading = null;    // the hand tracking model, loaded once
let lastFrame = -1;
const strokes = [];

const say = (text, state) => {
  const el = $("status");
  if (el.textContent !== text) el.textContent = text;
  if (state) $("pill").dataset.state = state;
};
const sync = () => { $("undo").disabled = strokes.length === 0; };
const wipe = () => art.clearRect(0, 0, art.canvas.width, art.canvas.height);

function style(s) {
  art.strokeStyle = art.fillStyle = art.shadowColor = s.colour;
  art.shadowBlur = s.width * 1.6;
  art.lineWidth = s.width;
  art.lineCap = art.lineJoin = "round";
}

function paintStroke(s) {
  art.save();
  style(s);
  const [first, ...rest] = s.points;
  art.beginPath();
  if (!rest.length) {
    art.arc(first.x, first.y, s.width / 2, 0, Math.PI * 2);
    art.fill();
  } else {
    art.moveTo(first.x, first.y);
    let prev = first;
    for (const p of rest) {
      art.quadraticCurveTo(prev.x, prev.y, (prev.x + p.x) / 2, (prev.y + p.y) / 2);
      prev = p;
    }
    art.lineTo(prev.x, prev.y);
    art.stroke();
  }
  art.restore();
}

function clear() {
  strokes.length = 0;
  current = last = null;
  wipe();
  sync();
}

function undo() {
  strokes.pop();
  current = last = null;
  wipe();
  strokes.forEach(paintStroke);
  sync();
}

function drawCursor(point, mode, progress = 0) {
  cursor.lineWidth = 3;
  cursor.beginPath();
  if (mode === "draw") {
    cursor.fillStyle = colour;
    cursor.arc(point.x, point.y, size / 2 + 3, 0, Math.PI * 2);
    cursor.fill();
    return;
  }
  cursor.strokeStyle = mode === "move" ? "#ffffff" : "rgba(255,255,255,0.45)";
  cursor.arc(point.x, point.y, 14, 0, Math.PI * 2);
  cursor.stroke();
  if (progress > 0) {
    cursor.strokeStyle = "#30d158";
    cursor.lineWidth = 5;
    cursor.beginPath();
    cursor.arc(point.x, point.y, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    cursor.stroke();
  }
}

// Add the newest piece of a line, curved so it has no sharp corners.
function extend(stroke) {
  const p = stroke.points, n = p.length;
  const a = p[n - 3] ?? p[n - 2], b = p[n - 2], c = p[n - 1];
  art.save();
  style(stroke);
  art.beginPath();
  art.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
  art.quadraticCurveTo(b.x, b.y, (b.x + c.x) / 2, (b.y + c.y) / 2);
  art.stroke();
  art.restore();
}

// Steady when the finger is slow, quick to follow when it moves fast.
function smooth(from, to) {
  const k = Math.min(0.85, 0.25 + Math.hypot(to.x - from.x, to.y - from.y) / 90);
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
}

function handle(hand, now) {
  cursor.clearRect(0, 0, cursor.canvas.width, cursor.canvas.height);
  const mode = hand ? gesture(hand) : "idle";
  if (mode !== "clear") openSince = null;
  if (mode !== "draw" && current) {
    // One bad frame should not break the line. Two fingers or an open hand end it at once.
    if (mode === "idle" && ++missed <= GRACE) return;
    last = current = null;
  }
  if (!hand) return say("Show your hand to the camera.", "idle");

  const raw = { x: hand[8].x * art.canvas.width, y: hand[8].y * art.canvas.height };

  if (mode === "draw") {
    missed = 0;
    const point = last ? smooth(last, raw) : raw;
    if (!current) {
      current = { colour, width: size, points: [point] };
      strokes.push(current);
      sync();
    } else {
      current.points.push(point);
      extend(current);
    }
    last = point;
    drawCursor(point, "draw");
    say("Drawing", "active");
  } else if (mode === "clear") {
    openSince ??= now;
    const progress = Math.min(1, (now - openSince) / CLEAR_HOLD);
    if (progress >= 1) clear();
    drawCursor(raw, "clear", progress);
    say("Hold to clear", "active");
  } else {
    drawCursor(raw, mode);
    say(mode === "move" ? "Moving" : "Raise one finger to draw.", "active");
  }
}

// Download the hand tracking model once. Use the graphics chip, or the processor if that fails.
function loadTracker() {
  loading ??= (async () => {
    const { FilesetResolver, HandLandmarker } = await import(`${LIBRARY}/vision_bundle.mjs`);
    const files = await FilesetResolver.forVisionTasks(`${LIBRARY}/wasm`);
    const make = (delegate) => HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate },
      runningMode: "VIDEO",
      numHands: 1,
    });
    return make("GPU").catch(() => make("CPU"));
  })();
  loading.catch(() => { loading = null; }); // a failed download can be tried again
  return loading;
}

async function start() {
  $("start").disabled = true;
  $("start").textContent = "Starting…";
  try {
    say("Starting the camera and hand tracking…", "idle");
    // Both at once, so the wait is only as long as the slower one.
    const [tracker, stream] = await Promise.all([
      loadTracker(),
      video.srcObject ?? navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      }).then((s) => (video.srcObject = s)),
    ]);
    await video.play();
    for (const c of [art.canvas, cursor.canvas]) {
      c.width = BOARD;
      c.height = Math.round((BOARD * video.videoHeight) / video.videoWidth);
    }
    $("stage").style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
    $("intro").hidden = true;
    $("start").textContent = "Camera on";

    // Run once for each new camera picture, not once for each screen refresh.
    const next = "requestVideoFrameCallback" in video
      ? (f) => video.requestVideoFrameCallback(f)
      : (f) => requestAnimationFrame(f);
    const loop = () => {
      if (video.currentTime !== lastFrame) {
        lastFrame = video.currentTime;
        const now = performance.now();
        handle(tracker.detectForVideo(video, now).landmarks[0], now);
      }
      next(loop);
    };
    loop();
  } catch (error) {
    console.error(error);
    say(`Could not start: ${error.message}. Check the camera permission and your internet, then try again.`, "off");
    $("start").disabled = false;
    $("start").textContent = "Try again";
  }
}

function choose(selector, attr, apply) {
  const buttons = document.querySelectorAll(selector);
  buttons.forEach((button) => {
    button.onclick = () => {
      apply(button.dataset[attr]);
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
    };
  });
  return buttons;
}

choose(".colour", "colour", (value) => { colour = value; }).forEach((b) => {
  b.style.setProperty("--c", b.dataset.colour);
  b.setAttribute("aria-pressed", String(b.dataset.colour === colour));
});
choose(".size", "size", (value) => { size = Number(value); }).forEach((b) => {
  b.setAttribute("aria-pressed", String(Number(b.dataset.size) === size));
});

$("start").onclick = start;
// Begin downloading as soon as someone is about to press Start.
for (const event of ["pointerenter", "focus", "touchstart"]) {
  $("start").addEventListener(event, () => loadTracker().catch(() => {}), { once: true, passive: true });
}
$("clear").onclick = clear;
$("undo").onclick = undo;
$("view").onclick = () => {
  const shown = $("view").getAttribute("aria-pressed") !== "true";
  $("view").setAttribute("aria-pressed", String(shown));
  $("stage").classList.toggle("bare", !shown);
};

// The screen is mirrored, so mirror the saved picture too.
$("save").onclick = () => {
  const out = document.createElement("canvas");
  out.width = art.canvas.width || 960;
  out.height = art.canvas.height || 720;
  const ctx = out.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.translate(out.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(art.canvas, 0, 0);
  const link = document.createElement("a");
  link.download = "air-draw.png";
  link.href = out.toDataURL();
  link.click();
};

sync();
