const { spawn } = require('child_process');
const path = require('path');

const rootDir = __dirname;
const backendDir = path.join(rootDir, 'backend');
const frontendDir = path.join(rootDir, 'frontend');

const backendPort = process.env.BACKEND_PORT || '5000';
const webPort = process.env.PORT || '3000';

console.log(`[Launcher] Starting backend API on 127.0.0.1:${backendPort}...`);
const apiProc = spawn(process.execPath, ['dist/server.js'], {
  cwd: backendDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    BACKEND_PORT: backendPort,
    PORT: backendPort,
  },
});

const nextBin = path.join(frontendDir, 'node_modules', 'next', 'dist', 'bin', 'next');
console.log(`[Launcher] Starting Next.js web server on 0.0.0.0:${webPort}...`);
const webProc = spawn(process.execPath, [nextBin, 'start', '-p', webPort, '-H', '0.0.0.0'], {
  cwd: frontendDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    BACKEND_PORT: backendPort,
    PORT: webPort,
  },
});

function shutdown(signal) {
  console.log(`[Launcher] Received ${signal}, stopping servers...`);
  apiProc.kill(signal);
  webProc.kill(signal);
  setTimeout(() => process.exit(0), 2000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

apiProc.on('exit', (code) => {
  console.error(`[Launcher] Backend exited with code ${code}`);
  webProc.kill('SIGTERM');
  process.exit(code ?? 1);
});

webProc.on('exit', (code) => {
  console.error(`[Launcher] Frontend exited with code ${code}`);
  apiProc.kill('SIGTERM');
  process.exit(code ?? 1);
});
