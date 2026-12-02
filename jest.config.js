module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['./jest.setup.js'],
  moduleNameMapper: {
    '^react-native-keychain$': '<rootDir>/__mocks__/react-native-keychain.ts',
    '^@notifee/react-native$': '<rootDir>/__mocks__/notifee.ts',
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-native-async-storage)/)',
  ],
};
