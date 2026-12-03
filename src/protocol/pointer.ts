/** A position on the captcha picture, as fractions of its width and height. */
export interface PicturePoint {
  x: number;
  y: number;
}

/** Where this phone last touched the picture. */
export interface TouchPoint extends PicturePoint {
  atMs: number;
}

/**
 * How long a touch stands in for the PC's pointer. The PC reports its pointer
 * with each picture, so the first ones after a tap still show the old place.
 */
export const TOUCH_SHOWN_MS = 1500;

/** Tolerant on purpose: an older desktop sends no pointer at all. */
export function parsePointer(value: unknown): PicturePoint | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const { x, y } = value as Record<string, unknown>;
  const valid = (n: unknown): n is number =>
    typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1;
  return valid(x) && valid(y) ? { x, y } : null;
}

/** The pointer to draw: the finger while it is fresh, then what the PC reports. */
export function shownPointer(
  touch: TouchPoint | null,
  touching: boolean,
  reported: PicturePoint | null,
  nowMs: number,
): PicturePoint | null {
  if (touch !== null && (touching || nowMs - touch.atMs < TOUCH_SHOWN_MS)) {
    return { x: touch.x, y: touch.y };
  }
  return reported;
}
