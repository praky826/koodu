/**
 * check.sh picks a free port and a temporary KOODU_DATA and passes them in. This file
 * only reads them: it is loaded once per worker, so it must not choose anything.
 */
import { defineConfig, devices } from '@playwright/test'

const port = process.env.KOODU_PORT
const origin = process.env.KOODU_ORIGIN
if (!port || !origin || !process.env.KOODU_DATA || process.env.KOODU_TEST !== '1')
  throw new Error('Run browser tests through ./check.sh, which sets KOODU_PORT, _ORIGIN, _DATA, _TEST')

export default defineConfig({
  testDir: '.',
  outputDir: '../../test-results',
  timeout: 60000,
  expect: { timeout: 10000 },
  workers: 1, // one server, one clock
  fullyParallel: false,
  retries: 0,
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 390, height: 844 },
    baseURL: origin,
    permissions: ['camera', 'microphone'],
    launchOptions: {
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'uv run python -m koodu.serve',
    cwd: '../..',
    url: `${origin}/api/health`,
    reuseExistingServer: false, // a run must never test another worktree's app
    timeout: 60000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
})
