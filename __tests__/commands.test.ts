import {
  appendDragPoint,
  buildAnswerCommand,
  buildClickCommand,
  buildDragCommand,
  CommandValidationError,
  MAX_DRAG_POINTS,
  normalizePoint,
} from '../src/protocol/commands';

describe('buildAnswerCommand', () => {
  it('trims and sends a valid answer', () => {
    expect(buildAnswerCommand(31, '  abc ')).toEqual({
      type: 'answer',
      frame_id: 31,
      answer: 'abc',
    });
  });

  it('rejects empty, overlong and control-character answers', () => {
    expect(() => buildAnswerCommand(1, '   ')).toThrow(CommandValidationError);
    expect(() => buildAnswerCommand(1, 'a'.repeat(129))).toThrow(
      CommandValidationError,
    );
    expect(() => buildAnswerCommand(1, 'ab\ncd')).toThrow(
      CommandValidationError,
    );
    expect(() => buildAnswerCommand(1, 'ab\rcd')).toThrow(
      CommandValidationError,
    );
    expect(() => buildAnswerCommand(1, 'ab\u0000cd')).toThrow(
      CommandValidationError,
    );
    expect(buildAnswerCommand(1, 'ab cd')).toEqual({
      type: 'answer',
      frame_id: 1,
      answer: 'ab cd',
    });
    expect(buildAnswerCommand(1, 'a'.repeat(128)).type).toBe('answer');
  });
});

describe('buildClickCommand and normalizePoint', () => {
  it('normalizes touch location to [0,1]', () => {
    expect(normalizePoint(50, 25, 100, 100)).toEqual({ x: 0.5, y: 0.25 });
  });

  it('clamps out-of-bounds touches', () => {
    expect(normalizePoint(-10, 250, 100, 100)).toEqual({ x: 0, y: 1 });
    expect(normalizePoint(120, -5, 100, 100)).toEqual({ x: 1, y: 0 });
  });

  it('handles a zero-size layout defensively', () => {
    expect(normalizePoint(10, 10, 0, 0)).toEqual({ x: 0, y: 0 });
  });

  it('clamps click coordinates', () => {
    expect(buildClickCommand(7, 1.5, -0.5)).toEqual({
      type: 'click',
      frame_id: 7,
      x: 1,
      y: 0,
    });
  });
});

describe('buildDragCommand', () => {
  it('rejects drags with fewer than 2 points', () => {
    expect(() => buildDragCommand(1, [{ x: 0, y: 0 }])).toThrow(
      CommandValidationError,
    );
    expect(() => buildDragCommand(1, [])).toThrow(CommandValidationError);
  });

  it('rejects drags beyond the protocol maximum', () => {
    const points = Array.from({ length: MAX_DRAG_POINTS + 1 }, () => ({
      x: 0.5,
      y: 0.5,
    }));
    expect(() => buildDragCommand(1, points)).toThrow(CommandValidationError);
  });

  it('sends normalized clamped points', () => {
    expect(
      buildDragCommand(9, [
        { x: 0.1, y: 0.2 },
        { x: 1.4, y: -0.2 },
      ]),
    ).toEqual({
      type: 'drag',
      frame_id: 9,
      points: [
        { x: 0.1, y: 0.2 },
        { x: 1, y: 0 },
      ],
    });
  });
});

describe('appendDragPoint', () => {
  it('keeps the path within the protocol maximum and keeps recent points', () => {
    let points = [{ x: 0, y: 0 }];
    for (let i = 1; i <= 500; i += 1) {
      points = appendDragPoint(points, { x: i / 500, y: i / 500 });
      expect(points.length).toBeLessThanOrEqual(MAX_DRAG_POINTS);
    }
    const last = points[points.length - 1];
    expect(last).toEqual({ x: 1, y: 1 });
    expect(points.length).toBeGreaterThanOrEqual(2);
  });
});
