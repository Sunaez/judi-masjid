/* eslint-disable @typescript-eslint/no-require-imports */
const nextJest = require('next/jest')
// Calendar fixtures describe the mosque's local time, regardless of the test host.
process.env.TZ = 'Europe/London'
// Firebase Auth refuses to start without a key. Tests never reach Firebase, so they don't need a real one.
process.env.NEXT_PUBLIC_FIREBASE_API_KEY ??= 'test-api-key'
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ??= 'demo-judi-masjid'

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files in your test environment
  dir: './',
})

// Add any custom config to be passed to Jest
const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testEnvironment: 'jest-environment-jsdom',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  collectCoverageFrom: [
    'src/**/*.{js,jsx,ts,tsx}',
    '!src/**/*.d.ts',
    '!src/**/*.stories.{js,jsx,ts,tsx}',
    '!src/**/__tests__/**',
  ],
}

// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
module.exports = createJestConfig(customJestConfig)
