import {
  buildClickCommand,
  buildDragCommand,
  MAX_DRAG_POINTS,
  normalizePoint,
} from './commands';
import { ClientCommand, NormalizedPoint } from './types';

/** A touch that travels less than this, in screen points, is a tap. */
export const TAP_MAX_DISTANCE_PX = 12;
/** The desktop rejects a point time beyond one minute. */
export const MAX_GESTURE_MS = 60_000;

export interface TouchSample {
  /** Position inside the captcha image, in screen points. */
  x: number;
  y: number;
  timeMs: number;
}

export interface ViewSize {
  width: number;
  height: number;
}

/**
 * Follows one touch on the captcha image and turns it into a click or a drag.
 * Each drag point carries `t`, milliseconds since the touch began, so the
 * desktop can replay the movement at the pace it was made.
 */
export class GestureTracker {
  private points: NormalizedPoint[] = [];
  /** The newest sample, kept apart so the release point is always sent. */
  private latest: NormalizedPoint | null = null;
  /** Every `stride`-th sample is kept; it doubles each time the path is thinned. */
  private stride = 1;
  private samples = 0;
  private distance = 0;
  private last = { x: 0, y: 0 };
  private startedAtMs = 0;
  private lastT = 0;

  get active(): boolean {
    return this.points.length > 0;
  }

  begin(sample: TouchSample, size: ViewSize): void {
    this.startedAtMs = sample.timeMs;
    this.lastT = 0;
    this.distance = 0;
    this.last = { x: sample.x, y: sample.y };
    this.stride = 1;
    this.samples = 0;
    this.latest = null;
    this.points = [this.point(sample, size)];
  }

  move(sample: TouchSample, size: ViewSize): void {
    if (!this.active) {
      return;
    }
    this.distance += Math.hypot(sample.x - this.last.x, sample.y - this.last.y);
    this.last = { x: sample.x, y: sample.y };
    this.latest = this.point(sample, size);
    this.samples += 1;
    if (this.samples % this.stride !== 0) {
      return;
    }
    this.points.push(this.latest);
    // One slot stays free for the release point. Dropping every other point
    // and halving the sampling rate keeps the path evenly spaced end to end.
    if (this.points.length >= MAX_DRAG_POINTS) {
      this.points = this.points.filter((_, index) => index % 2 === 0);
      this.stride *= 2;
    }
  }

  /** The command for the finished touch, or null when there is nothing to send. */
  end(frameId: number | null): ClientCommand | null {
    const points = this.points;
    if (this.latest && points[points.length - 1] !== this.latest) {
      points.push(this.latest);
    }
    const distance = this.distance;
    this.cancel();
    if (points.length === 0 || frameId === null) {
      return null;
    }
    if (distance < TAP_MAX_DISTANCE_PX || points.length < 2) {
      return buildClickCommand(frameId, points[0].x, points[0].y);
    }
    return buildDragCommand(frameId, points);
  }

  cancel(): void {
    this.points = [];
    this.latest = null;
    this.distance = 0;
  }

  private point(sample: TouchSample, size: ViewSize): NormalizedPoint {
    const elapsed = Math.round(sample.timeMs - this.startedAtMs);
    // Times never run backwards, whatever clock the touch events came from.
    this.lastT = Number.isFinite(elapsed)
      ? Math.min(MAX_GESTURE_MS, Math.max(this.lastT, elapsed))
      : this.lastT;
    return {
      ...normalizePoint(sample.x, sample.y, size.width, size.height),
      t: this.lastT,
    };
  }
}
