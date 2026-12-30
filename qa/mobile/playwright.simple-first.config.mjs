import { defineConfig } from '@playwright/test';
import base from './playwright.config.mjs';

// Explicit opt-in; the existing scheduled/manual mobile suite is unchanged.
export default defineConfig({
  ...base,
  testMatch: '**/simple-first.spec.mjs',
  testIgnore: [],
  timeout: 120000,
  outputDir: 'test-results/simple-first',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/simple-first' }],
    ['json', { outputFile: 'test-results/simple-first/results.json' }]],
  use: { ...base.use, reducedMotion: 'reduce' },
  projects: [360, 390, 768, 1440].flatMap(width => ['light', 'dark'].map(colorScheme => ({
    name: `simple-first-${width}-${colorScheme}`,
    use: { colorScheme, viewport: { width, height: width <= 390 ? 844 : width === 768 ? 1024 : 900 },
      isMobile: width <= 768, hasTouch: width <= 768 }
  })))
});
