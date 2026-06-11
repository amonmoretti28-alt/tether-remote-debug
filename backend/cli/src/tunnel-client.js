const http = require('http');

class TunnelClient {
  constructor(localPort) {
    this.localPort = localPort;
  }

  handleRequest(payload, ws) {
    const { reqId, method, path, headers, body } = payload;
    
    // Rewrite host header to point to local server
    headers.host = `localhost:${this.localPort}`;

    const options = {
      hostname: '127.0.0.1',
      port: this.localPort,
      path: path,
      method: method,
      headers: headers
    };

    const localReq = http.request(options, (localRes) => {
      const chunks = [];
      localRes.on('data', chunk => chunks.push(chunk));
      
      localRes.on('end', () => {
        const fullBody = Buffer.concat(chunks);
        const base64Body = fullBody.toString('base64');

        const responsePayload = {
          type: 'tunnel-res',
          reqId,
          status: localRes.statusCode,
          headers: localRes.headers,
          body: base64Body
        };

        if (ws.readyState === ws.OPEN) {
          ws.send(JSON.stringify(responsePayload));
        }
      });
    });

    localReq.on('error', (err) => {
      console.error(`[Tunnel] Local request failed (Is server running on port ${this.localPort}?):`, err.message);
      
      const errorPayload = {
        type: 'tunnel-res',
        reqId,
        status: 502,
        headers: { 'Content-Type': 'text/plain' },
        body: Buffer.from(`Tether Tunnel Error: Failed to connect to local application port ${this.localPort}. Details: ${err.message}`).toString('base64')
      };

      if (ws.readyState === ws.OPEN) {
        ws.send(JSON.stringify(errorPayload));
      }
    });

    if (body) {
      localReq.write(Buffer.from(body, 'base64'));
    }
    localReq.end();
  }

  close() {
    // No-op for now, but ready if connection pools need clearing
  }
}

function startTunnelClient(tunnelId, localPort) {
  return new TunnelClient(localPort);
}

module.exports = { startTunnelClient };
