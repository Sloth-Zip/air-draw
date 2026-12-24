# Air Draw

Draw on screen by moving your finger in front of your webcam.

**[Try it live](https://sloth-zip.github.io/air-draw/)**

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
