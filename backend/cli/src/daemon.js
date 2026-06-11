const { spawn } = require('child_process');
const http = require('http');
const WebSocket = require('ws');
const chokidar = require('chokidar');
const { startTunnelClient } = require('./tunnel-client');

function startDaemon({ targetScript, port, relay, watchDir }) {
  const relayBaseUrl = relay.replace(/^https?:\/\//, '');
  const relayIsHttps = relay.startsWith('https');
  const relayHttpUrl = `${relay}/api/tunnel/register`;

  console.log(`[Daemon] Registering tunnel with Relay Server at ${relayHttpUrl}...`);

  // 1. Register tunnel with Cloud Relay
  const protocol = relayIsHttps ? require('https') : require('http');
  const regReq = protocol.request(
    relayHttpUrl,
    { method: 'POST', headers: { 'Content-Type': 'application/json' } },
    (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const config = JSON.parse(body);
          console.log(`[Daemon] Tunnel created! Pair ID: ${config.tunnelId}`);
          console.log(`[Daemon] Tunnel proxy address: http://localhost:8081/tunnels/${config.tunnelId}`);
          
          const fs = require('fs');
          fs.writeFileSync('tunnel-id.txt', config.tunnelId);
          
          initSession(config, targetScript, port, relay, watchDir);
        } catch (e) {
          console.error('[Daemon] Failed parsing registration response:', e, body);
          process.exit(1);
        }
      });
    }
  );

  regReq.on('error', (err) => {
    console.error(`[Daemon] Failed connecting to Relay server at ${relay}:`, err.message);
    console.log('Is the Tether Relay Server running? Start it using: npm run start inside the server folder.');
    process.exit(1);
  });
  regReq.end();
}

function initSession(tunnelConfig, targetScript, port, relay, watchDir) {
  const { tunnelId, wsUrl } = tunnelConfig;
  
  // Connect WebSocket to cloud relay
  const relayWsUrl = `${wsUrl}?tunnelId=${tunnelId}&clientType=daemon`;
  console.log(`[Daemon] Connecting connection socket to ${relayWsUrl}...`);
  const relayWs = new WebSocket(relayWsUrl);

  let childProc = null;
  let inspectorWs = null;
  let fileWatcher = null;
  let tunnelClient = null;

  relayWs.on('open', () => {
    console.log('[Daemon] WebSocket tunnel linked. Starting developer target application...');
    console.log('[Daemon] Current working directory (CWD):', process.cwd());
    
    // Start local tunnel proxy tunnel-client
    tunnelClient = startTunnelClient(tunnelId, port, wsUrl);

    // Spawn child application with inspector enabled
    // Split script parameters in case of args (e.g. "node index.js")
    const parts = targetScript.split(/\s+/);
    const cmd = parts[0];
    const cmdArgs = parts.slice(1);

    // Force Node inspector flag to watch execution states
    if (cmd === 'node' && !cmdArgs.includes('--inspect')) {
      cmdArgs.unshift('--inspect=9229');
    }

    childProc = spawn(cmd, cmdArgs, {
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      cwd: process.cwd()
    });

    console.log(`[Daemon] Spawned child process PID: ${childProc.pid} with command "${cmd}" and args`, cmdArgs);

    childProc.on('error', (err) => {
      console.error('[Daemon] Failed to start child process:', err);
      sendToRelay({ type: 'stdout', text: `\n[Failed to start child process: ${err.message}]\n` });
    });

    // Stream logs to console
    childProc.stdout.on('data', (data) => {
      const text = data.toString();
      process.stdout.write(text);
      sendToRelay({ type: 'stdout', text });
    });

    childProc.stderr.on('data', (data) => {
      const text = data.toString();
      process.stderr.write(text);
      sendToRelay({ type: 'stderr', text });

      // Look for inspector starting details
      if (text.includes('Debugger listening on')) {
        console.log('[Daemon] Debugger detected! Connecting V8 inspector socket...');
        connectInspector();
      }
    });

    childProc.on('exit', (code) => {
      console.log(`[Daemon] Target application process exited with code ${code}`);
      sendToRelay({ type: 'stdout', text: `\n[Process Exited with code ${code}]\n` });
    });

    // Watch files for hot patch notifications
    fileWatcher = chokidar.watch(watchDir, { ignoreInitial: true });
    fileWatcher.on('change', (filePath) => {
      console.log(`[Daemon] File changed: ${filePath}`);
      sendToRelay({ type: 'file-change', path: filePath });
    });
  });

  relayWs.on('message', (message) => {
    try {
      const payload = JSON.parse(message);
      
      // If we receive a command command from mobile (e.g. debugger command)
      if (payload.type === 'debugger-cmd') {
        if (inspectorWs && inspectorWs.readyState === WebSocket.OPEN) {
          inspectorWs.send(JSON.stringify(payload.cdpCommand));
        } else {
          console.warn('[Daemon] V8 Debugger socket is not connected yet.');
        }
      } else if (payload.type === 'tunnel-req') {
        if (tunnelClient) {
          tunnelClient.handleRequest(payload, relayWs);
        }
      } else if (payload.type === 'restart-app') {
        console.log('[Daemon] Restarting target application...');
        restartChild();
      }
    } catch (err) {
      console.error('[Daemon] Error processing message from relay:', err);
    }
  });

  relayWs.on('close', () => {
    console.log('[Daemon] WebSocket tunnel disconnected. Cleaning up processes...');
    cleanup();
  });

  function sendToRelay(obj) {
    if (relayWs.readyState === WebSocket.OPEN) {
      relayWs.send(JSON.stringify(obj));
    }
  }

  // Connect to Chrome DevTools Protocol / Node V8 Debugger
  function connectInspector(retries = 0) {
    http.get('http://127.0.0.1:9229/json/list', (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const list = JSON.parse(body);
          if (list && list.length > 0) {
            const devtoolsUrl = list[0].webSocketDebuggerUrl;
            console.log(`[Daemon] V8 debugger found: ${devtoolsUrl}`);
            
            inspectorWs = new WebSocket(devtoolsUrl);

            inspectorWs.on('open', () => {
              console.log('[Daemon] Connected to local Node V8 debugger instance.');
              
              // Enable Runtime and Debugger domains in CDP
              inspectorWs.send(JSON.stringify({ id: 1, method: 'Runtime.enable' }));
              inspectorWs.send(JSON.stringify({ id: 2, method: 'Debugger.enable' }));
            });

            inspectorWs.on('message', (msg) => {
              // Forward Chrome DevTools Protocol events (breakpoints, variables) back to cloud relay
              const cdpEvent = JSON.parse(msg);
              sendToRelay({
                type: 'debugger-event',
                cdpEvent
              });
            });

            inspectorWs.on('close', () => {
              console.log('[Daemon] V8 debugger disconnected.');
              inspectorWs = null;
            });
          } else {
            retryConnection();
          }
        } catch (e) {
          retryConnection();
        }
      });
    }).on('error', () => {
      retryConnection();
    });

    function retryConnection() {
      if (retries < 10) {
        setTimeout(() => connectInspector(retries + 1), 300);
      } else {
        console.error('[Daemon] Failed to reach V8 debugger on 127.0.0.1:9229');
      }
    }
  }

  function restartChild() {
    if (childProc) {
      childProc.kill();
    }
    if (inspectorWs) {
      inspectorWs.close();
    }
    // Re-trigger target process
    setTimeout(() => {
      // Spawn is handled in the connection reset logic above or simple relaunch
      console.log('[Daemon] Spawning process clone...');
      const parts = targetScript.split(/\s+/);
      const cmd = parts[0];
      const cmdArgs = parts.slice(1);
      if (cmd === 'node' && !cmdArgs.includes('--inspect')) {
        cmdArgs.unshift('--inspect=9229');
      }
      childProc = spawn(cmd, cmdArgs, {
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
        cwd: process.cwd()
      });
      
      childProc.on('error', (err) => {
        console.error('[Daemon] Failed to start process clone:', err);
        sendToRelay({ type: 'stdout', text: `\n[Failed to start process clone: ${err.message}]\n` });
      });
      // Attach streams as before
      childProc.stdout.on('data', (data) => {
        sendToRelay({ type: 'stdout', text: data.toString() });
      });
      childProc.stderr.on('data', (data) => {
        const text = data.toString();
        sendToRelay({ type: 'stderr', text });
        if (text.includes('Debugger listening on')) {
          connectInspector();
        }
      });
    }, 400);
  }

  function cleanup() {
    if (childProc) childProc.kill();
    if (inspectorWs) inspectorWs.close();
    if (fileWatcher) fileWatcher.close();
    if (tunnelClient) tunnelClient.close();
  }
}

module.exports = { startDaemon };
