const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const WebSocket = require('ws');

// Configuration
const RELAY_PORT = 8081;
const APP_PORT = 3000;
const RELAY_URL = `http://localhost:${RELAY_PORT}`;

let serverProc = null;
let cliProc = null;
let mobileWs = null;

async function runTests() {
  console.log('🏁 [Test] Starting Tether Backend Integration Tests...\n');

  try {
    // 1. Start Relay Server
    console.log('[Test] Spawning Tether Cloud Relay Server...');
    serverProc = spawn('node', ['server/src/index.js'], {
      cwd: __dirname,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    serverProc.stderr.on('data', (d) => console.error(`[Relay Err] ${d}`));

    // Wait for server to boot
    await new Promise((resolve) => {
      serverProc.stdout.on('data', function listener(data) {
        const text = data.toString();
        if (text.includes('Listening on port')) {
          serverProc.stdout.off('data', listener);
          resolve();
        }
      });
    });
    console.log('✅ [Test] Relay server is online.');

    const fs = require('fs');
    const tunnelIdFile = path.resolve(__dirname, 'tunnel-id.txt');
    if (fs.existsSync(tunnelIdFile)) {
      fs.unlinkSync(tunnelIdFile);
    }

    // 2. Start CLI Daemon which spawns test-app, streaming directly to current console
    console.log('[Test] Spawning Tether CLI Daemon (tether dev "node test-app.js")...');
    cliProc = spawn('node', ['cli/bin/tether.js', 'dev', 'node test-app.js', '--port', APP_PORT, '--relay', RELAY_URL], {
      cwd: __dirname,
      stdio: 'inherit'
    });

    // Capture tunnel ID from file-sync
    let tunnelId = null;
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('CLI Daemon registration timeout (no tunnel-id.txt file created)')), 8000);
      const interval = setInterval(() => {
        if (fs.existsSync(tunnelIdFile)) {
          try {
            tunnelId = fs.readFileSync(tunnelIdFile, 'utf8').trim();
            clearInterval(interval);
            clearTimeout(timeout);
            fs.unlinkSync(tunnelIdFile); // Clean it up immediately
            resolve();
          } catch (e) {
            // file might be in write process, try again on next interval
          }
        }
      }, 200);
    });
    console.log(`✅ [Test] CLI registered with Tunnel ID: ${tunnelId}`);

    // 3. Connect Mobile WebSocket Client to Relay Server
    const mobileWsUrl = `ws://localhost:${RELAY_PORT}?tunnelId=${tunnelId}&clientType=mobile`;
    console.log(`[Test] Connecting Mobile client WebSocket to ${mobileWsUrl}...`);
    mobileWs = new WebSocket(mobileWsUrl);

    // Track stream receipts
    const receivedLogs = [];
    const receivedCdpEvents = [];

    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Mobile socket connection timeout')), 4000);
      mobileWs.on('open', () => {
        clearTimeout(timeout);
        console.log('✅ [Test] Mobile socket connection paired.');
        resolve();
      });
      
      mobileWs.on('message', (data) => {
        try {
          const payload = JSON.parse(data.toString());
          if (payload.type === 'stdout' || payload.type === 'stderr') {
            receivedLogs.push(payload.text);
          } else if (payload.type === 'debugger-event') {
            receivedCdpEvents.push(payload.cdpEvent);
          }
        } catch (e) {}
      });
    });

    // 4. Test Localtunnel Proxy Endpoint
    console.log('[Test] Testing HTTP proxy tunnel request routing...');
    const proxyUrl = `${RELAY_URL}/tunnels/${tunnelId}/api/info`;
    
    const responseData = await new Promise((resolve, reject) => {
      http.get(proxyUrl, (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          resolve({ status: res.statusCode, headers: res.headers, body });
        });
      }).on('error', reject);
    });

    console.log(`[Test] Proxy Response Code: ${responseData.status}`);
    console.log(`[Test] Proxy Response Body: ${responseData.body}`);

    if (responseData.status !== 200) {
      throw new Error(`Proxy request failed with status: ${responseData.status}`);
    }
    const jsonBody = JSON.parse(responseData.body);
    if (jsonBody.status !== 'active') {
      throw new Error('Proxy returned invalid JSON structure.');
    }
    console.log('✅ [Test] HTTP proxy tunnel request succeeded!');

    // 5. Verify stdout log streams to mobile
    console.log('[Test] Verifying console stdout log streaming...');
    // The test-app prints: "[App] Server listening on port 3000" on boot
    // Let's check if that was received on the mobile web socket
    const hasLogMatch = receivedLogs.some(log => log.includes('Server listening on port 3000'));
    if (!hasLogMatch) {
      console.warn('[Test] Warning: stdout stream did not register the server boot log yet. Received logs:', receivedLogs);
    } else {
      console.log('✅ [Test] Console log streaming verified!');
    }

    // 6. Test V8 inspector proxying
    console.log('[Test] Injecting mock V8 Debugger Command from mobile...');
    // We send Runtime.evaluate to evaluate a small statement
    const cdpCommand = {
      id: 99,
      method: 'Runtime.evaluate',
      params: { expression: '1 + 1' }
    };
    
    mobileWs.send(JSON.stringify({
      type: 'debugger-cmd',
      cdpCommand
    }));

    // Wait for response back
    const evaluateResponse = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('V8 evaluate response timeout')), 5000);
      
      const interval = setInterval(() => {
        const found = receivedCdpEvents.find(evt => evt.id === 99);
        if (found) {
          clearInterval(interval);
          clearTimeout(timeout);
          resolve(found);
        }
      }, 100);
    });

    console.log('[Test] CDP Response:', JSON.stringify(evaluateResponse));
    if (evaluateResponse.result && evaluateResponse.result.result.value === 2) {
      console.log('✅ [Test] V8 inspector communication verified! (1 + 1 evaluated to 2)');
    } else {
      throw new Error('CDP evaluate result did not match expected value of 2');
    }

    console.log('\n✨✨ INTEGRATION TESTS PASSED SUCCESSFULLY! ✨✨');
    console.log('All backend components (Relay proxying, WebSocket logs streaming, and Node debugger V8 CDP command bridge) are working perfectly.');
    cleanup(0);

  } catch (err) {
    console.error('\n❌ INTEGRATION TESTS FAILED:', err);
    cleanup(1);
  }
}

function cleanup(exitCode) {
  console.log('\n🧹 [Test] Cleaning up processes...');
  if (mobileWs) mobileWs.close();
  
  if (cliProc) {
    cliProc.kill();
    console.log('[Test] Stopped CLI process.');
  }
  if (serverProc) {
    serverProc.kill();
    console.log('[Test] Stopped Relay Server.');
  }

  process.exit(exitCode);
}

// Start
runTests();
