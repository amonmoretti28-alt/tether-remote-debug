const { spawn } = require('child_process');
const http = require('http');

console.log('Testing standalone spawn...');

const child = spawn('node', ['--inspect=9229', 'test-app.js'], {
  shell: false,
  stdio: ['ignore', 'pipe', 'pipe']
});

console.log('Spawned child process PID:', child.pid);

child.stdout.on('data', (d) => {
  console.log(`[STDOUT] ${d.toString().trim()}`);
});

child.stderr.on('data', (d) => {
  console.log(`[STDERR] ${d.toString().trim()}`);
  if (d.toString().includes('Debugger listening on')) {
    console.log('Debugger is online. Querying debugger targets...');
    setTimeout(queryInspector, 500);
  }
});

child.on('error', (err) => {
  console.error('Spawn error:', err);
});

child.on('exit', (code) => {
  console.log('Exited with code:', code);
});

function queryInspector() {
  http.get('http://127.0.0.1:9229/json/list', (res) => {
    let body = '';
    res.on('data', chunk => body += chunk);
    res.on('end', () => {
      console.log('Inspector response:', body);
      console.log('Diagnostics completed. Exiting...');
      child.kill();
      process.exit(0);
    });
  }).on('error', (err) => {
    console.error('Inspector request failed:', err.message);
    child.kill();
    process.exit(1);
  });
}

// Timeout backup
setTimeout(() => {
  console.log('Diagnostics timeout reached (5s). Force killing...');
  child.kill();
  process.exit(1);
}, 5000);
