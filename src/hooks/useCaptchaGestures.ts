import { useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  GestureResponderHandlers,
  LayoutChangeEvent,
  PanResponder,
} from 'react-native';

import { GestureTracker, TouchSample } from '../protocol/gesture';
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

  const panResponder = useMemo(() => {
    // Move events report the page position reliably on both platforms; the
    // image's own corner is taken from the first touch.
    const sample = (event: GestureResponderEvent): TouchSample => ({
      x: event.nativeEvent.pageX - origin.current.x,
      y: event.nativeEvent.pageY - origin.current.y,
      timeMs: eventTime(event),
    });

    return PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.canInteract,
      onMoveShouldSetPanResponder: () => latest.current.canInteract,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: event => {
        const { pageX, pageY, locationX, locationY } = event.nativeEvent;
        origin.current = { x: pageX - locationX, y: pageY - locationY };
        tracker.begin(sample(event), size.current);
        setTouching(true);
      },
      onPanResponderMove: event => {
        tracker.move(sample(event), size.current);
      },
      onPanResponderRelease: () => {
        const { canInteract, frameId, send } = latest.current;
        const command = tracker.end(canInteract ? frameId : null);
        setTouching(false);
        if (command) {
          send(command);
        }
      },
      onPanResponderTerminate: () => {
        tracker.cancel();
        setTouching(false);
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
  };
}
