import { shownPointer, TOUCH_SHOWN_MS } from '../src/protocol/pointer';

const touch = { x: 0.2, y: 0.3, atMs: 1_000 };
const reported = { x: 0.8, y: 0.9 };

describe('shownPointer', () => {
  it('follows the finger while it is on the picture', () => {
    expect(shownPointer(touch, true, reported, 60_000)).toEqual({
      x: 0.2,
      y: 0.3,
    });
  });

  it('keeps the tapped place until the PC has had time to report its own', () => {
    expect(
      shownPointer(touch, false, reported, 1_000 + TOUCH_SHOWN_MS - 1),
    ).toEqual({ x: 0.2, y: 0.3 });
    expect(shownPointer(touch, false, reported, 1_000 + TOUCH_SHOWN_MS)).toBe(
      reported,
    );
  });

  it('shows what the PC reports when the picture was not touched', () => {
    expect(shownPointer(null, false, reported, 0)).toBe(reported);
  });

  it('shows nothing once the PC pointer is not over the captcha', () => {
    expect(shownPointer(touch, false, null, 60_000)).toBeNull();
    expect(shownPointer(null, false, null, 0)).toBeNull();
  });
});
