const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const { v4: uuidv4 } = require('crypto'); // We can use simple crypto or custom UUID generator if uuid is not installed

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ noServer: true });

const PORT = process.env.PORT || 8081;

// Session pairings: { [tunnelId]: { daemonSocket, mobileSockets: [], pendingRequests: {} } }
const sessions = {};

// Parse JSON and text bodies for raw forwarding
app.use(express.raw({ type: '*/*', limit: '10mb' }));

// Health Check
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', activeTunnels: Object.keys(sessions).length });
});

// Create Tunnel Session Endpoint (called by CLI daemon)
app.post('/api/tunnel/register', (req, res) => {
  const tunnelId = Math.random().toString(36).substring(2, 8); // e.g., 'y9a8df'
  sessions[tunnelId] = {
    daemonSocket: null,
    mobileSockets: [],
    pendingRequests: new Map(),
    createdAt: Date.now()
  };
  res.json({ tunnelId, wsUrl: `ws://localhost:${PORT}` });
});

// HTTP Localtunnel Proxy Endpoint
// Routes any request for /tunnels/:tunnelId/* to the paired workstation CLI daemon
app.all('/tunnels/:tunnelId*', (req, res) => {
  const { tunnelId } = req.params;
  const subPath = req.params[0] || '/';
  const session = sessions[tunnelId];

  if (!session || !session.daemonSocket || session.daemonSocket.readyState !== WebSocket.OPEN) {
    return res.status(502).send('Bad Gateway: Tether CLI daemon not connected for tunnel ' + tunnelId);
  }

  const reqId = Math.random().toString(36).substring(2, 15);
  
  // Package the HTTP request details
  const payload = {
    type: 'tunnel-req',
    reqId,
    method: req.method,
    path: subPath + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''),
    headers: req.headers,
    body: req.body ? req.body.toString('base64') : null
  };

  // Setup response promise timeout (10 seconds)
  const timeoutId = setTimeout(() => {
    if (session.pendingRequests.has(reqId)) {
      session.pendingRequests.delete(reqId);
      res.status(504).send('Gateway Timeout: Workstation CLI did not respond in time.');
    }
  }, 10000);

  // Store response handler
  session.pendingRequests.set(reqId, {
    res,
    timeoutId
  });

  // Send request details to the CLI daemon
  session.daemonSocket.send(JSON.stringify(payload));
});

// WebSocket Server Handshake Handling
server.on('upgrade', (request, socket, head) => {
  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit('connection', ws, request);
  });
});

wss.on('connection', (ws, request) => {
  const urlParams = new URLSearchParams(request.url.split('?')[1]);
  const tunnelId = urlParams.get('tunnelId');
  const clientType = urlParams.get('clientType'); // 'daemon' or 'mobile'

  if (!tunnelId || !sessions[tunnelId]) {
    ws.close(4001, 'Invalid Session ID');
    return;
  }

  const session = sessions[tunnelId];

  if (clientType === 'daemon') {
    if (session.daemonSocket) {
      // Close previous connection if new daemon connects
      session.daemonSocket.close(4002, 'Superseded by new daemon');
    }
    session.daemonSocket = ws;
    console.log(`[Relay] Workstation CLI paired for tunnel: ${tunnelId}`);
    
    // Notify connected mobile clients that workstation is online
    session.mobileSockets.forEach(mobileWs => {
      if (mobileWs.readyState === WebSocket.OPEN) {
        mobileWs.send(JSON.stringify({ type: 'status', status: 'online' }));
      }
    });

    ws.on('message', (message) => {
      try {
        const payload = JSON.parse(message);
        
        if (payload.type === 'tunnel-res') {
          // Handshake response from CLI daemon proxying the request
          const { reqId, status, headers, body } = payload;
          const pending = session.pendingRequests.get(reqId);
          if (pending) {
            clearTimeout(pending.timeoutId);
            session.pendingRequests.delete(reqId);
            
            // Reconstruct headers and send response
            if (headers) {
              Object.entries(headers).forEach(([k, v]) => {
                const lowerKey = k.toLowerCase();
                if (lowerKey !== 'transfer-encoding' && lowerKey !== 'connection') {
                  pending.res.setHeader(k, v);
                }
              });
            }
            pending.res.status(status);
            if (body) {
              pending.res.send(Buffer.from(body, 'base64'));
            } else {
              pending.res.end();
            }
          }
        } else {
          // Forward terminal logs, reloads, and V8 messages to mobile clients
          session.mobileSockets.forEach(mobileWs => {
            if (mobileWs.readyState === WebSocket.OPEN) {
              mobileWs.send(message.toString());
            }
          });
        }
      } catch (err) {
        console.error('[Relay] Error handling message from daemon:', err);
      }
    });

    ws.on('close', () => {
      console.log(`[Relay] Workstation CLI disconnected from tunnel: ${tunnelId}`);
      if (session.daemonSocket === ws) {
        session.daemonSocket = null;
        // Notify mobiles
        session.mobileSockets.forEach(mobileWs => {
          if (mobileWs.readyState === WebSocket.OPEN) {
            mobileWs.send(JSON.stringify({ type: 'status', status: 'offline' }));
          }
        });
      }
    });

  } else if (clientType === 'mobile') {
    session.mobileSockets.push(ws);
    console.log(`[Relay] Mobile client connected to tunnel: ${tunnelId}`);

    // Send current status of workstation immediately
    const isOnline = session.daemonSocket !== null;
    ws.send(JSON.stringify({ type: 'status', status: isOnline ? 'online' : 'offline' }));

    ws.on('message', (message) => {
      // Forward mobile debugging controls and edits directly to the daemon socket
      if (session.daemonSocket && session.daemonSocket.readyState === WebSocket.OPEN) {
        session.daemonSocket.send(message.toString());
      } else {
        ws.send(JSON.stringify({ type: 'error', message: 'Workstation daemon is not connected' }));
      }
    });

    ws.on('close', () => {
      console.log(`[Relay] Mobile client disconnected from tunnel: ${tunnelId}`);
      session.mobileSockets = session.mobileSockets.filter(s => s !== ws);
    });
  }
});

// Start Server
server.listen(PORT, () => {
  console.log(`[Tether Relay Server] Listening on port ${PORT}`);
  console.log(`Proxy endpoint: http://localhost:${PORT}/tunnels/:tunnelId`);
});
