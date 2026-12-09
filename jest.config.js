/**
 * Jest runs only the pure-TS modules (parser, data) in a node environment.
 * UI/native code is exercised in the app, not here.
 */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src/lib'],
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      { tsconfig: { jsx: 'react-jsx', module: 'commonjs', types: ['jest', 'node'] } },
    ],
  },
};
