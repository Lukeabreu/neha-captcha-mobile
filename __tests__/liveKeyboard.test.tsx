import React from 'react';
import { TextInput } from 'react-native';
import renderer, { act, ReactTestRenderer } from 'react-test-renderer';

import { LiveKeyboard } from '../src/components/LiveKeyboard';
import { ClientCommand } from '../src/protocol/types';

function setup(props: Partial<React.ComponentProps<typeof LiveKeyboard>> = {}) {
  const sent: ClientCommand[] = [];
  const element = (extra: typeof props = {}) => (
    <LiveKeyboard
      enabled
      frameId={4}
      sessionId={1}
      send={command => sent.push(command)}
      {...props}
      {...extra}
    />
  );
  let tree!: ReactTestRenderer;
  act(() => {
    tree = renderer.create(element());
  });
  const input = () => tree.root.findByType(TextInput);
  return {
    sent,
    input,
    type: (value: string) => act(() => input().props.onChangeText(value)),
    key: (key: string) =>
      act(() => input().props.onKeyPress({ nativeEvent: { key } })),
    press: (label: string) =>
      act(() =>
        tree.root
          .find(
            node =>
              node.props.accessibilityLabel === label &&
              typeof node.props.onPress === 'function',
          )
          .props.onPress(),
      ),
    update: (extra: typeof props) => act(() => tree.update(element(extra))),
  };
}

const backspace = { type: 'key', frame_id: 4, key: 'backspace' };

afterEach(() => {
  jest.restoreAllMocks();
});

describe('LiveKeyboard', () => {
  it('sends each key to the PC as it is typed and echoes it', () => {
    const h = setup();
    h.type('a');
    h.type('ab');
    h.type('a');
    expect(h.sent).toEqual([
      { type: 'text', frame_id: 4, text: 'a' },
      { type: 'text', frame_id: 4, text: 'b' },
      backspace,
    ]);
    expect(h.input().props.value).toBe('a');
  });

  it('clicks the answer field on the PC when the keyboard opens', () => {
    const h = setup();
    act(() => h.input().props.onFocus());
    expect(h.sent).toEqual([{ type: 'focus_input', frame_id: 4 }]);
  });

  it('uses the frame that is on screen when the key is pressed', () => {
    const h = setup();
    h.update({ frameId: 9 });
    h.type('x');
    expect(h.sent).toEqual([{ type: 'text', frame_id: 9, text: 'x' }]);
  });

  it('presses Enter on the PC from the keyboard and from the button', () => {
    const h = setup();
    h.type('ab');
    act(() => h.input().props.onSubmitEditing());
    h.press('Enter on the PC');
    expect(h.sent.slice(1)).toEqual([
      { type: 'key', frame_id: 4, key: 'enter' },
      { type: 'key', frame_id: 4, key: 'enter' },
    ]);
    expect(h.input().props.value).toBe('');
  });

  it('deletes on the PC past what was typed on the phone', () => {
    const h = setup();
    h.key('Backspace');
    h.press('Backspace on the PC');
    expect(h.sent).toEqual([backspace, backspace]);
  });

  it('counts a delete once when its key event follows the text change', () => {
    const h = setup();
    h.type('a');
    h.key('Backspace');
    h.type('');
    h.key('Backspace');
    expect(h.sent).toEqual([{ type: 'text', frame_id: 4, text: 'a' }, backspace]);
  });

  it('the Backspace button removes the last echoed character too', () => {
    const h = setup();
    h.type('ab');
    h.press('Backspace on the PC');
    expect(h.input().props.value).toBe('a');
    h.type('ac');
    expect(h.sent.slice(1)).toEqual([
      backspace,
      { type: 'text', frame_id: 4, text: 'c' },
    ]);
  });

  it('presses Esc and Tab on the PC without touching what was typed', () => {
    const h = setup();
    h.type('ab');
    h.press('Esc on the PC');
    h.press('Tab on the PC');
    expect(h.sent.slice(1)).toEqual([
      { type: 'key', frame_id: 4, key: 'esc' },
      { type: 'key', frame_id: 4, key: 'tab' },
    ]);
    expect(h.input().props.value).toBe('ab');
  });

  it('starts empty for a new captcha without deleting anything on the PC', () => {
    const h = setup();
    h.type('abc');
    h.update({ sessionId: 2 });
    expect(h.input().props.value).toBe('');
    expect(h.sent).toHaveLength(1);
  });

  it('sends nothing while typing is not possible', () => {
    const h = setup({ enabled: false });
    h.type('a');
    h.key('Backspace');
    act(() => h.input().props.onFocus());
    act(() => h.input().props.onSubmitEditing());
    expect(h.sent).toEqual([]);
    expect(h.input().props.editable).toBe(false);
  });

  it('never sends control characters', () => {
    const h = setup();
    h.type('a\n');
    expect(h.sent).toEqual([{ type: 'text', frame_id: 4, text: 'a' }]);
  });
});
