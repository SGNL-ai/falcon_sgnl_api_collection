/**
 * cdp-sso.js - Falcon SGNL SSO login via Chrome DevTools Protocol
 *
 * Drives the Playwright-installed Chromium binary directly using CDP.
 * No external dependencies - uses only Node.js built-ins.
 *
 * Usage (from Bruno pre-request script in Developer Mode):
 *   const cdpSso = require(path.resolve(__dirname, '..', 'scripts', 'cdp-sso'));
 *   const token = await cdpSso.getIdToken('my-client-name');
 */

const http = require('http');
const https = require('https');
const crypto = require('crypto');
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const SESSION_DIR = path.join(os.homedir(), '.sgnl-sso-session');
const TIMEOUT_MS = 300000;

// ─── Find Chromium ───────────────────────────────────────────────────────────

function findChromium() {
  // 1. Check Playwright's browser cache (installed by `playwright install chromium`)
  const cacheDir = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  if (fs.existsSync(cacheDir)) {
    try {
      // Newer Playwright uses "Google Chrome for Testing"; older uses "Chromium"
      const result = execSync(
        `find "${cacheDir}" -type f -perm +111 -path "*/MacOS/*" ` +
        `-not -path "*/Helper*" -not -path "*headless*" 2>/dev/null | head -1`,
        { encoding: 'utf-8' }
      ).trim();
      if (result) return result;
    } catch {}
  }

  // 2. Fallback: Google Chrome installed on the system
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (fs.existsSync(chrome)) return chrome;

  throw new Error(
    'No Chromium or Chrome found.\n' +
    'Install Playwright Chromium: pip3 install playwright && playwright install chromium\n' +
    'Or install Google Chrome from https://www.google.com/chrome/'
  );
}

// ─── Get SSO Redirect URL ────────────────────────────────────────────────────

function getRedirectUrl(clientName) {
  return new Promise((resolve, reject) => {
    const url = `https://${clientName}.sgnlapis.cloud/auth/v2/clients/${clientName}/signInWithSSO?callbackUrlId=Console`;
    const parsed = new URL(url);

    https.get({
      hostname: parsed.hostname,
      path: parsed.pathname + parsed.search,
    }, (res) => {
      res.resume();
      if (res.statusCode === 302 && res.headers.location) {
        resolve(res.headers.location);
      } else {
        reject(new Error('signInWithSSO did not redirect (HTTP ' + res.statusCode + ')'));
      }
    }).on('error', reject);
  });
}

// ─── Minimal WebSocket Client ────────────────────────────────────────────────

class SimpleWebSocket {
  constructor(socket) {
    this._socket = socket;
    this._buffer = Buffer.alloc(0);
    this._onMessage = null;
    this._msgBuffer = null;

    socket.on('data', (chunk) => {
      this._buffer = Buffer.concat([this._buffer, chunk]);
      this._drain();
    });
  }

  static connect(wsUrl) {
    return new Promise((resolve, reject) => {
      const url = new URL(wsUrl);
      const key = crypto.randomBytes(16).toString('base64');

      const req = http.get({
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + (url.search || ''),
        headers: {
          'Connection': 'Upgrade',
          'Upgrade': 'websocket',
          'Sec-WebSocket-Version': '13',
          'Sec-WebSocket-Key': key,
        },
      });

      req.on('upgrade', (_res, socket) => resolve(new SimpleWebSocket(socket)));
      req.on('error', reject);
      req.setTimeout(10000, () => reject(new Error('WebSocket connection timeout')));
    });
  }

  send(text) {
    const payload = Buffer.from(text, 'utf-8');
    const mask = crypto.randomBytes(4);
    const masked = Buffer.alloc(payload.length);
    for (let i = 0; i < payload.length; i++) {
      masked[i] = payload[i] ^ mask[i % 4];
    }

    let header;
    if (payload.length < 126) {
      header = Buffer.alloc(6);
      header[0] = 0x81;
      header[1] = 0x80 | payload.length;
      mask.copy(header, 2);
    } else if (payload.length < 65536) {
      header = Buffer.alloc(8);
      header[0] = 0x81;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(payload.length, 2);
      mask.copy(header, 4);
    } else {
      header = Buffer.alloc(14);
      header[0] = 0x81;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(payload.length), 2);
      mask.copy(header, 10);
    }

    this._socket.write(Buffer.concat([header, masked]));
  }

  close() {
    try { this._socket.end(); } catch {}
  }

  _drain() {
    while (this._buffer.length >= 2) {
      const b0 = this._buffer[0];
      const b1 = this._buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const hasMask = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this._buffer.length < 4) return;
        payloadLen = this._buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this._buffer.length < 10) return;
        payloadLen = Number(this._buffer.readBigUInt64BE(2));
        offset = 10;
      }

      let maskOffset = offset;
      if (hasMask) offset += 4;
      if (this._buffer.length < offset + payloadLen) return;

      let payload = Buffer.from(this._buffer.slice(offset, offset + payloadLen));

      if (hasMask) {
        const maskKey = this._buffer.slice(maskOffset, maskOffset + 4);
        for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i % 4];
      }

      this._buffer = this._buffer.slice(offset + payloadLen);

      // Handle continuation frames
      if (opcode === 0x00) {
        // Continuation
        if (this._msgBuffer) this._msgBuffer = Buffer.concat([this._msgBuffer, payload]);
        if (fin && this._msgBuffer && this._onMessage) {
          this._onMessage(this._msgBuffer.toString('utf-8'));
          this._msgBuffer = null;
        }
      } else if (opcode === 0x01) {
        // Text frame
        if (fin) {
          if (this._onMessage) this._onMessage(payload.toString('utf-8'));
        } else {
          this._msgBuffer = payload;
        }
      }
      // Ignore ping/pong/close for CDP
    }
  }
}

// ─── CDP Session ─────────────────────────────────────────────────────────────

class CDPSession {
  constructor(ws) {
    this._ws = ws;
    this._id = 0;
    this._callbacks = new Map();
    this._listeners = new Map();

    ws._onMessage = (text) => {
      let msg;
      try { msg = JSON.parse(text); } catch { return; }

      if (msg.id !== undefined && this._callbacks.has(msg.id)) {
        const { resolve, reject } = this._callbacks.get(msg.id);
        this._callbacks.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result || {});
      } else if (msg.method) {
        const fns = this._listeners.get(msg.method);
        if (fns) fns.forEach(fn => fn(msg.params || {}));
      }
    };
  }

  send(method, params) {
    return new Promise((resolve, reject) => {
      const id = ++this._id;
      this._callbacks.set(id, { resolve, reject });
      this._ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
  }

  on(event, fn) {
    if (!this._listeners.has(event)) this._listeners.set(event, []);
    this._listeners.get(event).push(fn);
  }

  close() { this._ws.close(); }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => {
        try { resolve(JSON.parse(body)); }
        catch { reject(new Error('Invalid JSON from ' + url)); }
      });
    }).on('error', reject);
  });
}

// ─── Main Flow ───────────────────────────────────────────────────────────────

async function getIdToken(clientName) {
  const chromiumPath = findChromium();
  const idpUrl = await getRedirectUrl(clientName);
  const debugPort = 9222 + Math.floor(Math.random() * 700);

  // Remove stale lock files
  const lockFile = path.join(SESSION_DIR, 'SingletonLock');
  try { fs.unlinkSync(lockFile); } catch {}

  // Launch Chromium
  const chrome = spawn(chromiumPath, [
    '--remote-debugging-port=' + debugPort,
    '--user-data-dir=' + SESSION_DIR,
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ], { stdio: 'ignore', detached: false });

  let cdp = null;
  let captured = null;

  try {
    // Wait for Chrome to start
    let pages = null;
    for (let i = 0; i < 30; i++) {
      await sleep(500);
      try {
        pages = await httpGetJson('http://127.0.0.1:' + debugPort + '/json/list');
        if (pages && pages.length > 0) break;
      } catch {}
    }

    if (!pages || pages.length === 0) {
      throw new Error('Chromium did not start. Check if port ' + debugPort + ' is available.');
    }

    // Find the actual content page (skip Chrome internal UI targets)
    const contentPage = pages.find(p => p.type === 'page') || pages[0];
    const pageWsUrl = contentPage.webSocketDebuggerUrl;
    const ws = await SimpleWebSocket.connect(pageWsUrl);
    cdp = new CDPSession(ws);

    // Enable network interception
    await cdp.send('Network.enable');
    await cdp.send('Page.enable');

    // Clear SGNL cookies (keep IdP cookies for session reuse)
    const { cookies } = await cdp.send('Network.getAllCookies');
    for (const cookie of cookies) {
      if (cookie.domain.includes('sgnl.cloud') || cookie.domain.includes('sgnlapis.cloud')) {
        await cdp.send('Network.deleteCookies', {
          name: cookie.name,
          domain: cookie.domain,
          path: cookie.path,
        });
      }
    }

    // Track completed requests so we can read response bodies
    const finishedRequests = new Set();
    const pendingJsonRequests = new Map();

    cdp.on('Network.responseReceived', (params) => {
      if (captured) return;
      const ct = (params.response.headers['content-type'] || params.response.headers['Content-Type'] || '');
      if (ct.includes('json')) {
        pendingJsonRequests.set(params.requestId, params);
      }
    });

    cdp.on('Network.loadingFinished', async (params) => {
      if (captured) return;
      const reqInfo = pendingJsonRequests.get(params.requestId);
      if (!reqInfo) return;
      pendingJsonRequests.delete(params.requestId);

      try {
        const { body } = await cdp.send('Network.getResponseBody', { requestId: params.requestId });
        const data = JSON.parse(body);
        if (data && typeof data === 'object' && data.idToken) {
          captured = data.idToken;
        }
      } catch {}
    });

    // Navigate to SSO URL
    await cdp.send('Page.navigate', { url: idpUrl });

    // Wait for token capture or timeout
    const deadline = Date.now() + TIMEOUT_MS;
    while (!captured && Date.now() < deadline) {
      await sleep(500);
    }

    // Give a final moment for the response to arrive
    if (!captured) {
      await sleep(3000);
    }

  } finally {
    if (cdp) cdp.close();
    try { chrome.kill(); } catch {}
  }

  if (!captured) {
    throw new Error(
      'SSO completed but idToken was not found in any API response.'
    );
  }

  return captured;
}

module.exports = { getIdToken };

// CLI runner: node cdp-sso.js <clientName>
if (require.main === module) {
  const client = process.argv[2] || process.env.SGNL_CLIENT;
  if (!client) {
    console.error('Usage: node cdp-sso.js <clientName>');
    process.exit(1);
  }
  getIdToken(client)
    .then(token => { process.stdout.write(token); process.exit(0); })
    .catch(err => { console.error('Error: ' + err.message); process.exit(1); });
}
