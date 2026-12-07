import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: './tests/browser',
    timeout: 45_000,
    expect: { timeout: 10_000 },
    workers: 1,
    reporter: 'list',
    use: {
        browserName: 'chromium',
        baseURL: 'http://127.0.0.1:4173',
        viewport: { width: 1280, height: 900 },
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    webServer: {
        command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort --base /radio-lab/preview/',
        url: 'http://127.0.0.1:4173/radio-lab/preview/others/vtol/',
        reuseExistingServer: false,
        timeout: 30_000,
    },
});
