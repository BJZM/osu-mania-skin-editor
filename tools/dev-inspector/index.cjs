const fs = require('node:fs');
const path = require('node:path');
const { resolveElementSource } = require('./source-map.cjs');

const CLIENT_PATH = '/__dev_inspector/client.js';
const RESOLVE_PATH = '/__dev_inspector/resolve';
const INJECT_TAG = `<script src="${CLIENT_PATH}" defer></script>`;
const MAX_BODY_BYTES = 64 * 1024;

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    request.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(err);
      }
    });
    request.on('error', reject);
  });
}

function attachDevInspector(server, root) {
  const clientFile = path.join(__dirname, 'inspector-client.js');
  const indexFile = path.join(root, 'index.html');
  const originalListeners = server.listeners('request').slice();
  server.removeAllListeners('request');

  server.on('request', async (request, response) => {
    let url;
    try {
      url = new URL(request.url || '/', 'http://127.0.0.1');
    } catch {
      response.writeHead(400);
      response.end('Bad Request');
      return;
    }

    if (url.pathname === CLIENT_PATH) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD' });
        response.end('Method Not Allowed');
        return;
      }
      try {
        const body = fs.readFileSync(clientFile);
        response.writeHead(200, {
          'Cache-Control': 'no-cache',
          'Content-Type': 'text/javascript; charset=utf-8',
          'Content-Length': body.length
        });
        response.end(request.method === 'HEAD' ? undefined : body);
      } catch {
        response.writeHead(404);
        response.end('Not Found');
      }
      return;
    }

    if (url.pathname === RESOLVE_PATH) {
      if (request.method !== 'POST') {
        response.writeHead(405, { Allow: 'POST' });
        response.end('Method Not Allowed');
        return;
      }
      try {
        const info = await readJsonBody(request);
        const result = resolveElementSource(root, info);
        const payload = Buffer.from(JSON.stringify(result), 'utf8');
        response.writeHead(200, {
          'Cache-Control': 'no-cache',
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': payload.length
        });
        response.end(payload);
      } catch (err) {
        const status = err && err.message === 'Payload too large' ? 413 : 400;
        response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: err ? err.message : 'Bad Request' }));
      }
      return;
    }

    if ((request.method === 'GET' || request.method === 'HEAD')
      && (url.pathname === '/' || url.pathname === '/index.html')) {
      try {
        const html = fs.readFileSync(indexFile, 'utf8');
        const injected = html.includes('</body>')
          ? html.replace('</body>', `${INJECT_TAG}\n</body>`)
          : `${html}\n${INJECT_TAG}\n`;
        const body = Buffer.from(injected, 'utf8');
        response.writeHead(200, {
          'Cache-Control': 'no-cache',
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': body.length
        });
        response.end(request.method === 'HEAD' ? undefined : body);
        return;
      } catch {
        // fall through to original static server handler
      }
    }

    for (const listener of originalListeners) {
      listener.call(server, request, response);
    }
  });
}

module.exports = {
  attachDevInspector
};
