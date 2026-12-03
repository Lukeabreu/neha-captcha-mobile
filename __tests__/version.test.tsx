import React from 'react';
import renderer, { act, ReactTestRenderer } from 'react-test-renderer';

import { version } from '../package.json';
import { VersionNote } from '../src/components/VersionNote';
import { APP_VERSION } from '../src/version';

describe('the version shown in the app', () => {
  it('is the version of the package', () => {
    expect(APP_VERSION).toBe(version);
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('is written on the screen', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = renderer.create(<VersionNote />);
    });
    const note = tree.root.findByProps({ testID: 'app-version' });
    expect(note.props.accessibilityLabel).toBe(
      `Neha Captcha version ${APP_VERSION}`,
    );
    expect(JSON.stringify(tree.toJSON())).toContain(APP_VERSION);
  });
});
