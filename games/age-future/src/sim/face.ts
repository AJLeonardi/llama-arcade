// Where the face is in the photo. The kid puts three dots on it (two eyes and the mouth), and everything
// else is measured in "face units": (0,0) is between the eyes, the eyes are at x = -0.5 and 0.5, and the
// mouth is at y = 1.1. So the chin is always near y = 1.75, whatever the size or tilt of the face.

export interface Point { x: number; y: number }
export interface Dots { left: Point; right: Point; mouth: Point } // photo pixels; left = left in the picture

export const PHOTO_W = 720;
export const PHOTO_H = 960;
export const MOUTH_Y = 1.1;

/** Where the dots start: the same place as the face outline on the camera screen. */
export const START_DOTS: Dots = {
  left: { x: 273, y: 410 },
  right: { x: 447, y: 410 },
  mouth: { x: 360, y: 601 },
};

/** Columns of a 2D transform, as canvas `transform()` takes them: face units -> photo pixels. */
export interface FaceFrame { a: number; b: number; c: number; d: number; e: number; f: number }

export function faceFrame(dots: Dots): FaceFrame {
  // Dots put on the wrong way round still work.
  const [l, r] = dots.left.x <= dots.right.x ? [dots.left, dots.right] : [dots.right, dots.left];
  const e = (l.x + r.x) / 2, f = (l.y + r.y) / 2;
  const dx = r.x - l.x, dy = r.y - l.y;
  const dist = Math.max(30, Math.hypot(dx, dy));
  const ux = Math.hypot(dx, dy) < 1 ? 1 : dx / Math.hypot(dx, dy), uy = Math.hypot(dx, dy) < 1 ? 0 : dy / Math.hypot(dx, dy);
  // How far the mouth is below the eyes, kept to something a face could be.
  const down = (dots.mouth.x - e) * -uy + (dots.mouth.y - f) * ux;
  const sy = Math.max(dist * 0.7, Math.min(dist * 1.6, down / MOUTH_Y));
  return { a: ux * dist, b: uy * dist, c: -uy * sy, d: ux * sy, e, f };
}

export function toPhoto(m: FaceFrame, x: number, y: number): Point {
  return { x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f };
}

/** Photo pixels -> face units. */
export function invert(m: FaceFrame): FaceFrame {
  const det = m.a * m.d - m.b * m.c;
  return {
    a: m.d / det, b: -m.b / det, c: -m.c / det, d: m.a / det,
    e: (m.c * m.f - m.d * m.e) / det, f: (m.b * m.e - m.a * m.f) / det,
  };
}
