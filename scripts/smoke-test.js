const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const electronPath = require('electron');
const appRoot = path.resolve(__dirname, '..');
const smokeUserDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lightning-smoke-'));

const child = spawn(
  electronPath,
  [appRoot, '--smoke-test', `--user-data-dir=${smokeUserDataDir}`],
  {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env }
  }
);

let stdout = '';
let stderr = '';
let timedOut = false;

const cleanup = () => {
  try {
    fs.rmSync(smokeUserDataDir, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors on Windows file locks
  }
};

const timer = setTimeout(() => {
  timedOut = true;
  child.kill('SIGKILL');
}, 15000);

child.stdout.on('data', (chunk) => {
  stdout += chunk.toString();
});

child.stderr.on('data', (chunk) => {
  stderr += chunk.toString();
});

child.on('exit', (code) => {
  clearTimeout(timer);
  cleanup();
  if (timedOut) {
    console.error('Smoke test timed out after 15s.');
    console.error('stderr:', stderr);
    process.exit(1);
  }
  if (code !== 0 || !stdout.includes('SMOKE_TEST_OK')) {
    console.error(`Smoke test failed (exit=${code}).`);
    console.error('stdout:', stdout);
    console.error('stderr:', stderr);
    process.exit(1);
  }
  console.log('Smoke test passed: Electron booted, loaded renderer, and completed IPC handshake.');
  process.exit(0);
});
