import { useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  GestureResponderHandlers,
  LayoutChangeEvent,
  PanResponder,
} from 'react-native';

import { normalizePoint } from '../protocol/commands';
import { GestureTracker, TouchSample } from '../protocol/gesture';
import { TouchPoint } from '../protocol/pointer';
import { ClientCommand } from '../protocol/types';

interface Options {
  canInteract: boolean;
  /** The frame on screen; a finished gesture is sent for the one shown at release. */
  frameId: number | null;
  send: (command: ClientCommand) => void;
}

interface CaptchaGestures {
  panHandlers: GestureResponderHandlers;
  onLayout: (event: LayoutChangeEvent) => void;
  /** True while a finger is on the image; the surrounding scroll view must hold still. */
  touching: boolean;
  /** Where the picture was last touched, to draw the pointer before the PC reports its own. */
  touch: TouchPoint | null;
}

function eventTime(event: GestureResponderEvent): number {
  const { timestamp } = event.nativeEvent;
  return Number.isFinite(timestamp) ? timestamp : Date.now();
}

export function useCaptchaGestures(options: Options): CaptchaGestures {
  // A new frame arrives several times a second. The responder is created once
  // and reads the latest values here, so a frame never interrupts a gesture.
  const latest = useRef(options);
  latest.current = options;

  const tracker = useRef(new GestureTracker()).current;
  const size = useRef({ width: 0, height: 0 });
  const origin = useRef({ x: 0, y: 0 });
  const [touching, setTouching] = useState(false);
  const [touch, setTouch] = useState<TouchPoint | null>(null);

  const panResponder = useMemo(() => {
    // Move events report the page position reliably on both platforms; the
    // image's own corner is taken from the first touch.
    const sample = (event: GestureResponderEvent): TouchSample => ({
      x: event.nativeEvent.pageX - origin.current.x,
      y: event.nativeEvent.pageY - origin.current.y,
      timeMs: eventTime(event),
    });
    const show = ({ x, y }: TouchSample) => {
      const { width, height } = size.current;
      setTouch({ ...normalizePoint(x, y, width, height), atMs: Date.now() });
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.canInteract,
      onMoveShouldSetPanResponder: () => latest.current.canInteract,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: event => {
        const { pageX, pageY, locationX, locationY } = event.nativeEvent;
        origin.current = { x: pageX - locationX, y: pageY - locationY };
        const first = sample(event);
        tracker.begin(first, size.current);
        show(first);
        setTouching(true);
      },
      onPanResponderMove: event => {
        const next = sample(event);
        tracker.move(next, size.current);
        show(next);
      },
      onPanResponderRelease: () => {
        const { canInteract, frameId, send } = latest.current;
        const command = tracker.end(canInteract ? frameId : null);
        setTouching(false);
        // Counted from the release, so a long drag still outlasts the PC's stale reports.
        setTouch(last =>
          last && command ? { ...last, atMs: Date.now() } : null,
        );
        if (command) {
          send(command);
        }
      },
      onPanResponderTerminate: () => {
        tracker.cancel();
        setTouching(false);
        setTouch(null);
      },
    });
  }, [tracker]);

  return {
    panHandlers: panResponder.panHandlers,
    onLayout: event => {
      size.current = {
        width: event.nativeEvent.layout.width,
        height: event.nativeEvent.layout.height,
      };
    },
    touching,
    touch,
  };
}
