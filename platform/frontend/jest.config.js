// FlameFlick — Jest config (next/jest handles TSX/CSS transforms using the Next SWC compiler)
const nextJest = require('next/jest');

const createJestConfig = nextJest({ dir: './' });

module.exports = createJestConfig({
    testEnvironment: 'jsdom',
    setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
    moduleNameMapper: { '^@/(.*)$': '<rootDir>/$1' },
    testPathIgnorePatterns: ['<rootDir>/node_modules/', '<rootDir>/.next/'],
});
