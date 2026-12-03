const { readFileSync } = require('fs');
const { join } = require('path');

const { version } = require('../package.json');

function read(path) {
  return readFileSync(join(__dirname, '..', path), 'utf8');
}

// The app writes the package's version on screen, while the phone's settings
// show the native one. A release that bumps only one of them would lie.
describe('the native builds', () => {
  it('give Android the version of the package', () => {
    const name = /versionName "([^"]+)"/.exec(read('android/app/build.gradle'));
    expect(name && name[1]).toBe(version);
  });

  it('give iOS the version of the package', () => {
    const versions = Array.from(
      read('ios/NehaCaptcha.xcodeproj/project.pbxproj').matchAll(
        /MARKETING_VERSION = ([^;]+);/g,
      ),
      match => match[1],
    );
    expect(versions.length).toBeGreaterThan(0);
    expect(Array.from(new Set(versions))).toEqual([version]);
  });
});
