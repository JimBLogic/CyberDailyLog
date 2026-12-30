import { defineConfig } from '@playwright/test';
import base from './playwright.config.mjs';

const local = process.env.CDL_QA_LOCAL === '1';
// A local fixture is opt-in and uses the managed preview's known loopback URL.
const baseURL = local ? 'http://127.0.0.1:4173' : base.use.baseURL;

// Explicit opt-in; the existing scheduled/manual mobile suite is unchanged.
export default defineConfig({
  ...base,
  testMatch: '**/simple-first.spec.mjs',
  testIgnore: [],
  timeout: 120000,
  outputDir: 'test-results/simple-first',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/simple-first' }],
    ['json', { outputFile: 'test-results/simple-first/results.json' }]],
  use: { ...base.use, baseURL, reducedMotion: 'reduce', serviceWorkers: 'block' },
  projects: [360, 390, 768, 1440].flatMap(width => ['light', 'dark'].map(colorScheme => ({
    name: `simple-first-${width}-${colorScheme}`,
    use: { colorScheme, viewport: { width, height: width <= 390 ? 844 : width === 768 ? 1024 : 900 },
      isMobile: width <= 768, hasTouch: width <= 768 }
  })))
});
