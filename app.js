import { gesture } from "./gestures.js";

const LIBRARY = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const CLEAR_HOLD = 1000; // milliseconds an open hand must be held
const SMOOTHING = 0.45;  // lower is smoother but lags more

const $ = (id) => document.getElementById(id);
const video = $("video");
const art = $("art").getContext("2d");
const cursor = $("cursor").getContext("2d");

let colour = "#64d2ff";
let size = 8;
let last = null;       // previous (smoothed) fingertip position while drawing
let current = null;    // the stroke being drawn
let openSince = null;  // when the open hand was first seen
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
    for (const p of rest) art.lineTo(p.x, p.y);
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

function handle(hand, now) {
  cursor.clearRect(0, 0, cursor.canvas.width, cursor.canvas.height);
  const mode = hand ? gesture(hand) : "idle";
  if (mode !== "clear") openSince = null;
  if (mode !== "draw") last = current = null;
  if (!hand) return say("Show your hand to the camera.", "idle");

  const raw = { x: hand[8].x * art.canvas.width, y: hand[8].y * art.canvas.height };

  if (mode === "draw") {
    const point = last
      ? { x: last.x + (raw.x - last.x) * SMOOTHING, y: last.y + (raw.y - last.y) * SMOOTHING }
      : raw;
    if (!current) {
      current = { colour, width: size, points: [point] };
      strokes.push(current);
      sync();
    } else {
      current.points.push(point);
      art.save();
      style(current);
      art.beginPath();
      art.moveTo(last.x, last.y);
      art.lineTo(point.x, point.y);
      art.stroke();
      art.restore();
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

async function start() {
  $("start").disabled = true;
  $("start").textContent = "Starting…";
  try {
    say("Loading the hand tracking model…", "idle");
    const { FilesetResolver, HandLandmarker } = await import(`${LIBRARY}/vision_bundle.mjs`);
    const files = await FilesetResolver.forVisionTasks(`${LIBRARY}/wasm`);
    const tracker = await HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL },
      runningMode: "VIDEO",
      numHands: 1,
    });

    video.srcObject = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 720 } },
    });
    await video.play();
    for (const c of [art.canvas, cursor.canvas]) {
      c.width = video.videoWidth;
      c.height = video.videoHeight;
    }
    $("stage").style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
    $("intro").hidden = true;
    $("start").textContent = "Camera on";

    const loop = () => {
      if (video.currentTime !== lastFrame) {
        lastFrame = video.currentTime;
        const now = performance.now();
        handle(tracker.detectForVideo(video, now).landmarks[0], now);
      }
      requestAnimationFrame(loop);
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
