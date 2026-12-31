import { defineConfig } from '@playwright/test';
import base from './playwright.config.mjs';

// This matrix is deliberately isolated from the published Site and its data.
export default defineConfig({
  ...base,
  testMatch: '**/locale-navigation.spec.mjs',
  testIgnore: [],
  timeout: 90000,
  outputDir: 'test-results/locale-navigation',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/locale-navigation' }],
    ['json', { outputFile: 'test-results/locale-navigation/results.json' }]],
  use: { ...base.use, baseURL: 'http://127.0.0.1:4173', reducedMotion: 'reduce', serviceWorkers: 'block', ...(process.env.CDL_QA_CHROMIUM_PATH ? {launchOptions:{executablePath:process.env.CDL_QA_CHROMIUM_PATH}} : {}) },
  projects: [320, 360, 768, 1440].flatMap(width => ['light', 'dark'].map(colorScheme => ({
    name: `locale-navigation-${width}-${colorScheme}`,
    use: { colorScheme, viewport: { width, height: width <= 360 ? 844 : width === 768 ? 1024 : 900 },
      isMobile: width <= 768, hasTouch: width <= 768 }
  }))),
});
