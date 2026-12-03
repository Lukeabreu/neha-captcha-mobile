import { ClientCommand } from './types';

/** The desktop refuses a longer `text` command. */
export const MAX_LIVE_TEXT = 64;

export type LiveKey = 'backspace' | 'enter';

/** Drops what the desktop refuses to type: control characters. */
export function typeable(text: string): string {
  return Array.from(text)
    .filter(character => {
      const code = character.codePointAt(0) ?? 0;
      return code >= 0x20 && code !== 0x7f;
    })
    .join('');
}

export function liveKeyCommand(frameId: number, key: LiveKey): ClientCommand {
  return { type: 'key', frame_id: frameId, key };
}

/**
 * The key presses that turn `previous` into `next` on the PC: backspaces for
 * what was removed after the common start, then the new text.
 *
 * Counted in code points, since the keyboard may replace several characters at
 * once (autocorrect, smart punctuation, an accent added to a letter).
 */
export function liveTypingCommands(
  frameId: number,
  previous: string,
  next: string,
): ClientCommand[] {
  const before = Array.from(previous);
  const after = Array.from(next);
  let same = 0;
  while (
    same < before.length &&
    same < after.length &&
    before[same] === after[same]
  ) {
    same += 1;
  }
  const commands: ClientCommand[] = [];
  for (let removed = before.length - same; removed > 0; removed -= 1) {
    commands.push(liveKeyCommand(frameId, 'backspace'));
  }
  for (let start = same; start < after.length; start += MAX_LIVE_TEXT) {
    commands.push({
      type: 'text',
      frame_id: frameId,
      text: after.slice(start, start + MAX_LIVE_TEXT).join(''),
    });
  }
  return commands;
}
