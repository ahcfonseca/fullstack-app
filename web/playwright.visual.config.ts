import { defineConfig } from '@playwright/test';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

export default defineConfig({
    testDir: './tests/visual',
    outputDir: './test-results/visual',
    fullyParallel: false,
    workers: 1,
    retries: 0,
    timeout: 45_000,
    updateSnapshots: 'none',
    reporter: 'list',
    expect: {
        toHaveScreenshot: {
            animations: 'disabled',
            caret: 'hide',
            scale: 'css',
        },
    },
    use: {
        baseURL: 'http://127.0.0.1:3200',
        browserName: 'chromium',
        channel: 'chromium',
        colorScheme: 'light',
        reducedMotion: 'reduce',
        locale: 'en-US',
        timezoneId: 'UTC',
        deviceScaleFactor: 1,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    projects: [
        { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
        { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    ],
    webServer: {
        name: 'Visual frontend',
        command: `${npm} run build && ${npm} run start -- --hostname 127.0.0.1 --port 3200`,
        cwd: __dirname,
        url: 'http://127.0.0.1:3200/design-system',
        env: { NODE_ENV: 'production', VISUAL_TEST: '1' },
        reuseExistingServer: false,
        timeout: 180_000,
    },
});
