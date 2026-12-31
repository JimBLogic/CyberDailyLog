import { defineConfig } from '@playwright/test';
import base from './playwright.config.mjs';

// Intentionally excludes the published origin; only an isolated compiled fixture.
export default defineConfig({
  ...base,
  testMatch: '**/module-recovery.spec.mjs',
  testIgnore: [],
  timeout: 90000,
  outputDir: 'test-results/module-recovery',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/module-recovery' }],
    ['json', { outputFile: 'test-results/module-recovery/results.json' }]],
  use: { ...base.use, baseURL: 'http://127.0.0.1:4173', reducedMotion: 'reduce', serviceWorkers: 'block', ...(process.env.CDL_QA_CHROMIUM_PATH ? {launchOptions:{executablePath:process.env.CDL_QA_CHROMIUM_PATH}} : {}) },
  projects: [320, 1440].flatMap(width => ['light', 'dark'].map(colorScheme => ({
    name: `module-recovery-${width}-${colorScheme}`,
    use: { colorScheme, viewport: { width, height: width === 320 ? 844 : 900 },
      isMobile: width === 320, hasTouch: width === 320 },
  }))),
});
