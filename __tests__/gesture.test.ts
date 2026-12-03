import { MAX_DRAG_POINTS } from '../src/protocol/commands';
import {
  GestureTracker,
  MAX_GESTURE_MS,
  TAP_MAX_DISTANCE_PX,
} from '../src/protocol/gesture';

const SIZE = { width: 200, height: 100 };

function at(x: number, y: number, timeMs: number) {
  return { x, y, timeMs };
}

describe('GestureTracker', () => {
  it('turns a touch that barely moves into a click where it began', () => {
    const tracker = new GestureTracker();
    tracker.begin(at(50, 25, 1000), SIZE);
    tracker.move(at(53, 27, 1040), SIZE);

    expect(tracker.end(31)).toEqual({
      type: 'click',
      frame_id: 31,
      x: 0.25,
      y: 0.25,
    });
  });

  it('keeps a slow touch with many samples a click while it stays in place', () => {
    const tracker = new GestureTracker();
    tracker.begin(at(50, 25, 0), SIZE);
    for (let step = 1; step <= 40; step += 1) {
      tracker.move(at(50, 25, step * 16), SIZE);
    }

    expect(tracker.end(1)?.type).toBe('click');
  });

  it('turns a fast swipe with few samples into a drag', () => {
    const tracker = new GestureTracker();
    tracker.begin(at(0, 50, 5000), SIZE);
    tracker.move(at(100, 50, 5030), SIZE);
    tracker.move(at(200, 50, 5060), SIZE);

    expect(tracker.end(7)).toEqual({
      type: 'drag',
      frame_id: 7,
      points: [
        { x: 0, y: 0.5, t: 0 },
        { x: 0.5, y: 0.5, t: 30 },
        { x: 1, y: 0.5, t: 60 },
      ],
    });
  });

  it('counts the distance travelled, so a loop back to the start is a drag', () => {
    const tracker = new GestureTracker();
    tracker.begin(at(100, 50, 0), SIZE);
    tracker.move(at(100 + TAP_MAX_DISTANCE_PX, 50, 20), SIZE);
    tracker.move(at(100, 50, 40), SIZE);

    expect(tracker.end(1)?.type).toBe('drag');
  });

  it('names the frame shown at release, not the one at the first touch', () => {
    const tracker = new GestureTracker();
    tracker.begin(at(0, 0, 0), SIZE);
    tracker.move(at(200, 100, 900), SIZE);

    expect(tracker.end(44)).toMatchObject({ frame_id: 44 });
  });

  it('sends nothing when the captcha is gone by the time the finger lifts', () => {
    const tracker = new GestureTracker();
    tracker.begin(at(0, 0, 0), SIZE);
    tracker.move(at(200, 100, 900), SIZE);

    expect(tracker.end(null)).toBeNull();
    expect(tracker.active).toBe(false);
  });

  it('keeps the whole path and both ends of a drag longer than the point limit', () => {
    const tracker = new GestureTracker();
    tracker.begin(at(0, 50, 0), SIZE);
    for (let step = 1; step <= 500; step += 1) {
      tracker.move(at((step / 500) * 200, 50, step * 8), SIZE);
    }
    const command = tracker.end(1);

    if (command?.type !== 'drag') {
      throw new Error('expected a drag');
    }
    const { points } = command;
    expect(points.length).toBeLessThanOrEqual(MAX_DRAG_POINTS);
    expect(points[0]).toEqual({ x: 0, y: 0.5, t: 0 });
    expect(points[points.length - 1]).toEqual({ x: 1, y: 0.5, t: 4000 });
    const largestGap = Math.max(
      ...points.slice(1).map((point, index) => point.x - points[index].x),
    );
    expect(largestGap).toBeLessThan(0.1);
  });

  it('never sends a time that runs backwards or past the desktop limit', () => {
    const tracker = new GestureTracker();
    tracker.begin(at(0, 0, 1000), SIZE);
    tracker.move(at(100, 0, 1500), SIZE);
    tracker.move(at(150, 0, 1200), SIZE);
    tracker.move(at(200, 0, 1000 + MAX_GESTURE_MS + 5000), SIZE);
    const command = tracker.end(1);

    if (command?.type !== 'drag') {
      throw new Error('expected a drag');
    }
    expect(command.points.map(point => point.t)).toEqual([
      0,
      500,
      500,
      MAX_GESTURE_MS,
    ]);
  });

  it('clamps a finger that leaves the picture to its edge', () => {
    const tracker = new GestureTracker();
    tracker.begin(at(100, 50, 0), SIZE);
    tracker.move(at(260, -30, 50), SIZE);
    const command = tracker.end(1);

    if (command?.type !== 'drag') {
      throw new Error('expected a drag');
    }
    expect(command.points[1]).toEqual({ x: 1, y: 0, t: 50 });
  });

  it('forgets a cancelled touch', () => {
    const tracker = new GestureTracker();
    tracker.begin(at(0, 0, 0), SIZE);
    tracker.move(at(200, 100, 100), SIZE);
    tracker.cancel();

    expect(tracker.end(1)).toBeNull();
  });
});
