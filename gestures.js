// MediaPipe gives 21 points per hand. Point 0 is the wrist.
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// A finger is up when its tip is farther from the wrist than its middle joint.
const isUp = (hand, tip, joint) => distance(hand[tip], hand[0]) > distance(hand[joint], hand[0]) * 1.1;

export function gesture(hand) {
  const [index, middle, ring, little] = [[8, 6], [12, 10], [16, 14], [20, 18]]
    .map(([tip, joint]) => isUp(hand, tip, joint));
  if (index && middle && ring && little) return "clear";
  if (index && middle && !ring && !little) return "move";
  if (index && !middle && !ring && !little) return "draw";
  return "idle";
}
