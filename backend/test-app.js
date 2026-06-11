const fs = require('fs');
fs.writeFileSync('test-app-run.log', 'App started at ' + new Date().toISOString() + '\n');

const http = require('http');

const PORT = 3000;

const server = http.createServer((req, res) => {
  console.log(`[App] Received request: ${req.method} ${req.url}`);
  
  if (req.url === '/api/info') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'active', appName: 'Mock developer app', timestamp: Date.now() }));
  } else {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<h1>Hello from local developer application via Tether Tunnel!</h1>');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[App] Server listening on port ${PORT}`);
});
