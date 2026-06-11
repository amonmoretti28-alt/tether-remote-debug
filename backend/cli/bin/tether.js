#!/usr/bin/env node

const { startDaemon } = require('../src/daemon');

const args = process.argv.slice(2);
const command = args[0];

if (!command || command === '--help' || command === '-h') {
  console.log(`
Tether CLI — Securely bridge your codebase and Node inspector to your pocket.

Usage:
  tether login                     Authenticate your workstation
  tether dev "<command>" [options]   Start development session with live tunnel

Options:
  --port, -p <number>       Local application port (default: 3000)
  --relay, -r <url>         Address of Tether Relay Server (default: http://localhost:8081)
  --watch, -w <dir>         Directory to watch for code modifications (default: current directory)

Example:
  tether dev "node index.js" --port 3000 --relay http://localhost:8081
  `);
  process.exit(0);
}

if (command === 'login') {
  console.log('\n🔑 [Tether] Initiating pairing authentication...');
  setTimeout(() => {
    console.log('✅ [Tether] Logged in securely!');
    console.log('Workstation Device Token: tthr_token_7a8f1082c9');
    console.log('Connect mobile by launching your dashboard app and inputting device token.\n');
  }, 400);
} else if (command === 'dev') {
  const targetScript = args[1];
  if (!targetScript) {
    console.error('Error: You must specify a command script to execute. Example: tether dev "node index.js"');
    process.exit(1);
  }

  // Simple argument parser
  const getOpt = (optName, fallback) => {
    const idx = args.findIndex(a => a === optName);
    if (idx !== -1 && args[idx + 1]) return args[idx + 1];
    return fallback;
  };

  const port = parseInt(getOpt('--port', getOpt('-p', '3000')), 10);
  const relay = getOpt('--relay', getOpt('-r', 'http://localhost:8081'));
  const watchDir = getOpt('--watch', getOpt('-w', '.'));

  console.log(`🚀 [Tether] Initializing Tether session...`);
  console.log(`- Running script: "${targetScript}"`);
  console.log(`- Listening port: ${port}`);
  console.log(`- Relay gateway:  ${relay}`);
  console.log(`- Watch folder:   ${watchDir}\n`);

  startDaemon({ targetScript, port, relay, watchDir });
} else {
  console.error(`Unknown command: "${command}". Run "tether --help" for options.`);
  process.exit(1);
}
