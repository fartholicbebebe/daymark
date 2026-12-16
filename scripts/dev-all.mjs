import { spawn } from 'node:child_process';
import { loadEnvFile } from '../shared/env.mjs';

loadEnvFile();

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

// Enable native Node 24/26 HTTP(S)_PROXY support for fetch() automatically
const childEnv = {
  ...process.env,
  NODE_USE_ENV_PROXY: '1',
};

const procs = [
  spawn('node', ['server/index.mjs'], { stdio: 'inherit', shell: false, env: childEnv }),
  spawn(npmCmd, ['run', 'dev'], { stdio: 'inherit', shell: isWin, env: childEnv }),
];

if (process.env.TELEGRAM_BOT_TOKEN) {
  console.log('  [Daymark] Обнаружен TELEGRAM_BOT_TOKEN — запускаем Telegram-бота…');
  procs.push(spawn('node', ['bot/index.mjs'], { stdio: 'inherit', shell: false, env: childEnv }));
}

function shutdown() {
  for (const p of procs) {
    try {
      p.kill();
    } catch {}
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
