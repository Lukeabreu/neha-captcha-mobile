import { ClientCommand, NormalizedPoint } from './types';

export const MAX_DRAG_POINTS = 64;
export const MIN_DRAG_POINTS = 2;
export const MAX_ANSWER_CHARS = 128;

export class CommandValidationError extends Error {
  constructor(detail: string) {
    super(detail);
    this.name = 'CommandValidationError';
  }
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  if (value < 0) {
    return 0;
  }
  if (value > 1) {
    return 1;
  }
  return value;
}

/** Convert a touch location inside a laid-out view to normalized [0,1]. */
export function normalizePoint(
  locationX: number,
  locationY: number,
  viewWidth: number,
  viewHeight: number,
): NormalizedPoint {
  if (viewWidth <= 0 || viewHeight <= 0) {
    return { x: 0, y: 0 };
  }
  return {
    x: clamp01(locationX / viewWidth),
    y: clamp01(locationY / viewHeight),
  };
}

/**
 * Append a drag sample, keeping the path within the protocol maximum.
 * Once the cap is hit the path is downsampled (every other point) so the
 * newest samples — including the release point — are preserved.
 */
export function appendDragPoint(
  points: NormalizedPoint[],
  point: NormalizedPoint,
): NormalizedPoint[] {
  const next = [...points, point];
  if (next.length <= MAX_DRAG_POINTS) {
    return next;
  }
  const thinned = next.filter((_, index) => index % 2 === 0);
  return thinned.slice(-MAX_DRAG_POINTS);
}

export function buildAnswerCommand(
  frameId: number,
  rawAnswer: string,
): ClientCommand {
  const answer = rawAnswer.trim();
  if (answer.length === 0 || answer.length > MAX_ANSWER_CHARS) {
    throw new CommandValidationError(
      `answer must be 1-${MAX_ANSWER_CHARS} characters`,
    );
  }
  if (answer.includes('\u0000') || /[\r\n]/.test(answer)) {
    throw new CommandValidationError('answer contains forbidden characters');
  }
  return { type: 'answer', frame_id: frameId, answer };
}

export function buildClickCommand(
  frameId: number,
  x: number,
  y: number,
): ClientCommand {
  return { type: 'click', frame_id: frameId, x: clamp01(x), y: clamp01(y) };
}

export function buildDragCommand(
  frameId: number,
  points: NormalizedPoint[],
): ClientCommand {
  if (points.length < MIN_DRAG_POINTS) {
    throw new CommandValidationError('drag needs at least 2 points');
  }
  if (points.length > MAX_DRAG_POINTS) {
    throw new CommandValidationError(
      `drag supports at most ${MAX_DRAG_POINTS} points`,
    );
  }
  return {
    type: 'drag',
    frame_id: frameId,
    points: points.map(p => ({ x: clamp01(p.x), y: clamp01(p.y) })),
  };
}
