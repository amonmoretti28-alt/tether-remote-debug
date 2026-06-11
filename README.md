# Tether 🚀

> Code on your metal. Debug in your pocket.

Tether establishes a secure, peer-to-peer cloud tunnel to your workstation. Synchronize local repositories, run command lines, inspect stack traces, and patch bugs directly from your phone — from anywhere on Earth.

---

## 🛠 Installation

To install the Tether developer CLI daemon globally on your workstation:

```bash
# Global installation from local workspace
npm install -g ./backend/cli
```

*Note for Windows users:* If PowerShell script execution restrictions prevent running global commands directly, call the CMD command wrapper:
```bash
tether.cmd --help
```

---

## 💻 Usage Guide

### 1. Start the Tether Cloud Relay Server
If running your own self-hosted relay gateway:
```bash
# Start relay server (default port 8081)
node backend/server/src/index.js
```

### 2. Log in / Authenticate Workstation
Prepare pairing credentials for your mobile client:
```bash
tether login
```

### 3. Expose & Debug Local Application
Start a local developer session with automated port forwarding and V8 inspection bridging:
```bash
# Expose port 3000 and run your node application
tether dev "node backend/test-app.js" --port 3000 --relay http://localhost:8081
```

Once executed:
- A secure P2P tunnel Pair ID (e.g. `l33cx2`) is registered.
- Public requests hitting the gateway endpoint `http://localhost:8081/tunnels/<Pair ID>/*` are proxied down to your local codebase.
- The Node debugger on port `9229` connects to the V8 inspector bridge, streaming call stacks, execution steps, and variable highlights to the mobile WebSocket interface.

---

## 🧪 Running Integration Tests

To verify all core systems (Relay server proxy, WebSocket terminal logs stream, and Node inspector CDP evaluations):

```bash
# Run automated test suite
npm run test --prefix backend
```
