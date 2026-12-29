# Air Draw

![banner](banner.svg)

![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black) ![HTML](https://img.shields.io/badge/HTML-E34F26?style=for-the-badge&logo=html5&logoColor=white) ![CSS](https://img.shields.io/badge/CSS-663399?style=for-the-badge&logo=css&logoColor=white)

Draw on screen by moving your finger in front of your webcam.

**[Try it live](https://sloth-zip.github.io/air-draw/)**

[![Preview of Air Draw](https://sloth-zip.github.io/previews/air-draw.jpg)](https://sloth-zip.github.io/air-draw/)

## Features
- One finger draws, two fingers move, an open hand clears
- Smooth lines that stay together through a brief misread
- Six colours, three brush sizes, undo and save
- Hand tracking runs in your browser, on the graphics chip when it can

## Gestures
| Gesture | Action |
|---|---|
| One finger | Draw |
| Two fingers | Move without drawing |
| Open hand for one second | Clear |

## How it works
Google's [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker) finds 21 points on your hand.
`gestures.js` checks which fingers are raised, and `app.js` draws where your index finger is.

## Run it
It needs a camera, an internet connection and a web server:
```
python -m http.server
```
Then open `http://localhost:8000`.

## Built with
HTML, CSS, JavaScript and MediaPipe.

## Themes

Midnight or deep emerald, from the dots at the top of the page. Tap empty space for a splash.
