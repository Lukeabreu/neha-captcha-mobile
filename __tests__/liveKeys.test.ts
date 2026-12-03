import {
  liveTypingCommands,
  MAX_LIVE_TEXT,
  typeable,
} from '../src/protocol/liveKeys';

const backspace = { type: 'key', frame_id: 7, key: 'backspace' };
const text = (value: string) => ({ type: 'text', frame_id: 7, text: value });

describe('liveTypingCommands', () => {
  it('sends only what was added', () => {
    expect(liveTypingCommands(7, '', 'a')).toEqual([text('a')]);
    expect(liveTypingCommands(7, 'ab', 'abc')).toEqual([text('c')]);
    expect(liveTypingCommands(7, 'ab', 'ab')).toEqual([]);
  });

  it('sends one backspace for each character removed', () => {
    expect(liveTypingCommands(7, 'abc', 'ab')).toEqual([backspace]);
    expect(liveTypingCommands(7, 'abc', '')).toEqual([
      backspace,
      backspace,
      backspace,
    ]);
  });

  it('retypes from the first difference when the keyboard replaces text', () => {
    expect(liveTypingCommands(7, 'teh', 'the ')).toEqual([
      backspace,
      backspace,
      text('he '),
    ]);
    expect(liveTypingCommands(7, 'a', 'á')).toEqual([backspace, text('á')]);
  });

  it('counts a character outside the basic plane once', () => {
    expect(liveTypingCommands(7, 'a😀', 'a')).toEqual([backspace]);
  });

  it('splits a paste into pieces the desktop accepts', () => {
    const pasted = 'x'.repeat(MAX_LIVE_TEXT * 2 + 3);
    const commands = liveTypingCommands(7, '', pasted);
    expect(commands.map(c => (c.type === 'text' ? c.text.length : 0))).toEqual(
      [MAX_LIVE_TEXT, MAX_LIVE_TEXT, 3],
    );
  });
});

describe('typeable', () => {
  it('drops control characters and keeps spaces and accents', () => {
    expect(typeable('a\tb\nc\u0000d\u007f é')).toBe('abcd é');
  });
});
