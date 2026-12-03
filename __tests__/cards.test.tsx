import React from 'react';
import { Alert, Linking, Share, Text } from 'react-native';
import renderer, { act, ReactTestRenderer } from 'react-test-renderer';

import { MacroCard } from '../src/components/MacroCard';
import { PointerMarker } from '../src/components/PointerMarker';
import { RemoteAlertsCard } from '../src/components/RemoteAlertsCard';
import { ResultNote } from '../src/components/ResultNote';

const TOPIC = 'neha-0123456789abcdef0123456789abcdef';

function render(element: React.ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = renderer.create(element);
  });
  return tree;
}

function text(tree: ReactTestRenderer): string {
  return JSON.stringify(tree.toJSON());
}

function press(tree: ReactTestRenderer, label: string): void {
  const button = tree.root.find(
    node =>
      node.props.accessibilityLabel === label &&
      typeof node.props.onPress === 'function',
  );
  act(() => {
    button.props.onPress();
  });
}

function isDisabled(tree: ReactTestRenderer, label: string): boolean {
  return tree.root.find(
    node =>
      node.props.accessibilityLabel === label &&
      typeof node.props.onPress === 'function',
  ).props.disabled;
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('MacroCard', () => {
  it('is absent when the PC has no macro key', () => {
    const tree = render(
      <MacroCard macro="none" connected onToggle={() => undefined} />,
    );
    expect(tree.toJSON()).toBeNull();
  });

  it('offers the opposite of what the PC last did and sends one toggle', () => {
    const onToggle = jest.fn();
    const running = render(
      <MacroCard macro="running" connected onToggle={onToggle} />,
    );
    press(running, 'Pause Macro');
    expect(onToggle).toHaveBeenCalledTimes(1);

    const paused = render(
      <MacroCard macro="paused" connected onToggle={onToggle} />,
    );
    expect(text(paused)).toContain('Resume Macro');
  });

  it('cannot be pressed while the PC is unreachable', () => {
    const tree = render(
      <MacroCard macro="running" connected={false} onToggle={() => undefined} />,
    );
    expect(isDisabled(tree, 'Pause Macro')).toBe(true);
  });
});

describe('RemoteAlertsCard', () => {
  const handlers = () => ({
    onTurnOn: jest.fn(),
    onTurnOff: jest.fn(),
    onTest: jest.fn(),
  });

  it('points at the PC setting while remote alerts are off there', () => {
    const tree = render(
      <RemoteAlertsCard
        pcName="Office PC"
        pushServer={null}
        topic={null}
        connected
        {...handlers()}
      />,
    );
    expect(text(tree)).toContain('Remote alerts are off on Office PC');
    expect(text(tree)).not.toContain('Turn On');
  });

  it('asks the PC for a topic when turned on', () => {
    const h = handlers();
    const tree = render(
      <RemoteAlertsCard
        pcName="Office PC"
        pushServer="https://ntfy.sh"
        topic={null}
        connected
        {...h}
      />,
    );
    press(tree, 'Turn On');
    expect(h.onTurnOn).toHaveBeenCalledTimes(1);
  });

  it('shows the topic and opens the ntfy app on it', () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const tree = render(
      <RemoteAlertsCard
        pcName="Office PC"
        pushServer="https://ntfy.sh"
        topic={TOPIC}
        connected
        {...handlers()}
      />,
    );
    expect(text(tree)).toContain(TOPIC);
    press(tree, 'Subscribe in ntfy');
    expect(openURL).toHaveBeenCalledWith(`ntfy://ntfy.sh/${TOPIC}`);
  });

  it('explains the manual steps when the ntfy link cannot be opened', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no handler'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const tree = render(
      <RemoteAlertsCard
        pcName="Office PC"
        pushServer="https://ntfy.example.org"
        topic={TOPIC}
        connected
        {...handlers()}
      />,
    );
    press(tree, 'Subscribe in ntfy');
    await act(async () => {
      await Promise.resolve();
    });
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][1]).toContain('ntfy.example.org');
  });

  it('shares the topic, requests a test and turns off only after confirming', () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const h = handlers();
    const tree = render(
      <RemoteAlertsCard
        pcName="Office PC"
        pushServer="https://ntfy.sh"
        topic={TOPIC}
        connected
        {...h}
      />,
    );
    press(tree, 'Share Topic');
    expect(share).toHaveBeenCalledWith({ message: TOPIC });

    press(tree, 'Send Test');
    expect(h.onTest).toHaveBeenCalledTimes(1);

    press(tree, 'Turn Off');
    expect(h.onTurnOff).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[alert.mock.calls.length - 1][2] ?? [];
    buttons.find(button => button.text === 'Turn Off')?.onPress?.();
    expect(h.onTurnOff).toHaveBeenCalledTimes(1);
  });

  it('cannot test or turn off while the PC is unreachable', () => {
    const tree = render(
      <RemoteAlertsCard
        pcName="Office PC"
        pushServer="https://ntfy.sh"
        topic={TOPIC}
        connected={false}
        {...handlers()}
      />,
    );
    expect(isDisabled(tree, 'Send Test')).toBe(true);
    expect(isDisabled(tree, 'Turn Off')).toBe(true);
  });
});

describe('PointerMarker', () => {
  it('sits at the reported place and never takes a touch', () => {
    const tree = render(<PointerMarker point={{ x: 0.25, y: 0.5 }} />);
    const marker = tree.root.findByProps({ testID: 'pointer-marker' });
    expect(marker.props.pointerEvents).toBe('none');
    expect(marker.props.style).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ left: '25%', top: '50%' }),
      ]),
    );
  });

  it('is absent when there is no pointer to show', () => {
    expect(render(<PointerMarker point={null} />).toJSON()).toBeNull();
  });
});

describe('ResultNote', () => {
  it('keeps a success quiet and makes a refusal stand out', () => {
    const sent = render(<ResultNote status="sent" />);
    expect(text(sent)).toContain('Sent to PC.');
    expect(text(sent)).not.toContain('"fontWeight":"600"');

    const refused = render(<ResultNote status="needs_admin" />);
    expect(text(refused)).toContain('as administrator');
    expect(text(refused)).toContain('"fontWeight":"600"');
    expect(refused.root.findByType(Text).props.accessibilityLiveRegion).toBe(
      'assertive',
    );
  });

  it('has words for every status the PC can answer', () => {
    const statuses = [
      'stale',
      'stream_off',
      'focus_mode',
      'macro_off',
      'push_off',
      'push_failed',
      'needs_admin',
      'no_window',
      'not_focused',
      'invalid',
    ] as const;
    const texts = statuses.map(status =>
      text(render(<ResultNote status={status} />)),
    );
    expect(new Set(texts).size).toBe(statuses.length);
    expect(texts.every(t => !t.includes('reported an error'))).toBe(true);
  });
});
