import { gesture } from "./gestures.js";

const LIBRARY = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const CLEAR_HOLD = 1000; // milliseconds an open hand must be held

const $ = (id) => document.getElementById(id);
const video = $("video");
const art = $("art").getContext("2d");
const cursor = $("cursor").getContext("2d");

let colour = "#22d3ee";
let last = null;       // previous fingertip position while drawing
let openSince = null;  // when the open hand was first seen
let lastFrame = -1;

const say = (text) => { if ($("status").textContent !== text) $("status").textContent = text; };
const clear = () => art.clearRect(0, 0, art.canvas.width, art.canvas.height);

function handle(hand, now) {
  cursor.clearRect(0, 0, cursor.canvas.width, cursor.canvas.height);
  const mode = hand ? gesture(hand) : "idle";
  if (mode !== "clear") openSince = null;
  if (mode !== "draw") last = null;
  if (!hand) return say("Show your hand to the camera.");

  const point = { x: hand[8].x * art.canvas.width, y: hand[8].y * art.canvas.height };
  cursor.strokeStyle = colour;
  cursor.lineWidth = 3;
  cursor.beginPath();
  cursor.arc(point.x, point.y, 10, 0, Math.PI * 2);
  cursor.stroke();

  if (mode === "draw") {
    if (last) {
      art.strokeStyle = art.shadowColor = colour;
      art.shadowBlur = 12;
      art.lineWidth = 6;
      art.lineCap = "round";
      art.beginPath();
      art.moveTo(last.x, last.y);
      art.lineTo(point.x, point.y);
      art.stroke();
    }
    last = point;
    say("Drawing");
  } else if (mode === "clear") {
    openSince ??= now;
    if (now - openSince >= CLEAR_HOLD) clear();
    say("Hold to clear");
  } else {
    say(mode === "move" ? "Moving" : "Raise one finger to draw.");
  }
}

async function start() {
  $("start").disabled = true;
  try {
    say("Loading the hand tracking model…");
    const { FilesetResolver, HandLandmarker } = await import(`${LIBRARY}/vision_bundle.mjs`);
    const files = await FilesetResolver.forVisionTasks(`${LIBRARY}/wasm`);
    const tracker = await HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL },
      runningMode: "VIDEO",
      numHands: 1,
    });

    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    await video.play();
    for (const c of [art.canvas, cursor.canvas]) {
      c.width = video.videoWidth;
      c.height = video.videoHeight;
    }
    $("stage").style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;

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
    say(`Could not start: ${error.message}. Check the camera permission and your internet, then reload.`);
    $("start").disabled = false;
  }
}

for (const button of document.querySelectorAll(".colour")) {
  button.setAttribute("aria-pressed", String(button.dataset.colour === colour));
  button.onclick = () => {
    colour = button.dataset.colour;
    document.querySelectorAll(".colour").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
  };
}

$("start").onclick = start;
$("clear").onclick = clear;

// The screen is mirrored, so mirror the saved picture too.
$("save").onclick = () => {
  const out = document.createElement("canvas");
  out.width = art.canvas.width;
  out.height = art.canvas.height;
  const ctx = out.getContext("2d");
  ctx.fillStyle = "#070a14";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.translate(out.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(art.canvas, 0, 0);
  const link = document.createElement("a");
  link.download = "air-draw.png";
  link.href = out.toDataURL();
  link.click();
};
