// server.js
// Bhagwati Enterprise — public website + internal CRM
//
// Deliberately built with ZERO external dependencies (only Node's built-in
// http, fs, path, url, crypto modules). That means:
//   - No "npm install" step needed, ever.
//   - Just run: node server.js
//   - Easy to read, easy to edit, easy to deploy anywhere Node runs.
//
// See README.md for how to run, edit, and deploy this.

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const store = require('./lib/store');
const auth = require('./lib/auth');

const PORT = process.env.PORT || 3000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

// ---------- helpers ----------

function sendJSON(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 5_000_000) {
        reject(new Error('Body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch (e) {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function getAuthUser(req) {
  const header = req.headers['authorization'] || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = auth.verify(token);
  return payload; // null if invalid/missing/expired
}

function requireAuth(req, res) {
  const user = getAuthUser(req);
  if (!user) {
    sendJSON(res, 401, { error: 'Unauthorized. Please log in again.' });
    return null;
  }
  return user;
}

function serveStatic(req, res, rootDir, urlPath) {
  // Prevent path traversal.
  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(rootDir, safePath);

  if (safePath.endsWith('/') || safePath === '') {
    filePath = path.join(filePath, 'index.html');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // SPA-ish fallback for CRM/public folders isn't needed since these
      // are plain multi-page sites, so just 404.
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found: ' + urlPath);
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
}

// ---------- API route handlers ----------

const api = {
  async 'POST /api/login'(req, res) {
    const { email, password } = await readBody(req);
    const db = store.readDB();
    const user = db.users.find((u) => u.email.toLowerCase() === String(email || '').toLowerCase());
    if (!user || !auth.verifyPassword(password || '', user.passwordHash)) {
      return sendJSON(res, 401, { error: 'Invalid email or password. / गलत ईमेल या पासवर्ड।' });
    }
    const token = auth.sign({ sub: user.id, email: user.email, name: user.name });
    sendJSON(res, 200, { token, name: user.name, email: user.email });
  },

  async 'GET /api/customers'(req, res) {
    if (!requireAuth(req, res)) return;
    sendJSON(res, 200, store.listCustomers());
  },

  async 'POST /api/customers'(req, res) {
    const user = requireAuth(req, res);
    if (!user) return;
    const input = await readBody(req);
    if (!input.name) return sendJSON(res, 400, { error: 'Customer name is required.' });
    const customer = store.upsertCustomer(input);
    sendJSON(res, 200, customer);
  },

  async 'GET /api/transactions'(req, res) {
    if (!requireAuth(req, res)) return;
    sendJSON(res, 200, store.listTransactions());
  },

  async 'POST /api/transactions'(req, res) {
    const user = requireAuth(req, res);
    if (!user) return;
    const input = await readBody(req);
    if (!input.customerId || !input.product) {
      return sendJSON(res, 400, { error: 'Customer and product are required.' });
    }
    input.enteredBy = input.enteredBy || user.name || user.email;
    const txn = store.addTransaction(input);
    sendJSON(res, 200, txn);
  },

  async 'GET /api/collections'(req, res) {
    if (!requireAuth(req, res)) return;
    sendJSON(res, 200, store.collectionsTracker());
  },

  async 'GET /api/customer-analysis'(req, res) {
    if (!requireAuth(req, res)) return;
    sendJSON(res, 200, store.customerAnalysis());
  },

  async 'GET /api/product-summary'(req, res) {
    if (!requireAuth(req, res)) return;
    sendJSON(res, 200, store.productSummary());
  },

  async 'GET /api/monthly-trends'(req, res) {
    if (!requireAuth(req, res)) return;
    sendJSON(res, 200, store.monthlyTrends());
  },

  async 'GET /api/dashboard'(req, res) {
    if (!requireAuth(req, res)) return;
    sendJSON(res, 200, store.dashboard());
  },

  // Public — website lead capture (no auth). Creates/updates a Customer
  // Master record tagged with its source.
  async 'POST /api/leads'(req, res) {
    const input = await readBody(req);
    if (!input.name || !input.phone) {
      return sendJSON(res, 400, { error: 'Name and phone are required.' });
    }
    const source = input.institutional ? 'Website — Institutional' : 'Website — General';
    const customer = store.upsertCustomer({
      name: input.name,
      type: input.customerType || 'Individual/Farmer',
      products: input.productInterest ? [input.productInterest] : [],
      phone: input.phone,
      location: input.location || '',
      notes: [input.approxVolume ? `Approx monthly volume: ${input.approxVolume}` : '', input.message || '']
        .filter(Boolean)
        .join(' | '),
      source,
    });
    sendJSON(res, 200, { ok: true, customer });
  },
};

// ---------- server ----------

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
  const routeKey = `${req.method} ${parsedUrl.pathname}`;

  if (parsedUrl.pathname.startsWith('/api/')) {
    const handler = api[routeKey];
    if (!handler) return sendJSON(res, 404, { error: 'Unknown API route: ' + routeKey });
    try {
      await handler(req, res);
    } catch (e) {
      console.error(e);
      sendJSON(res, 500, { error: e.message || 'Server error' });
    }
    return;
  }

  if (parsedUrl.pathname.startsWith('/crm')) {
    const sub = parsedUrl.pathname.replace(/^\/crm/, '') || '/';
    return serveStatic(req, res, path.join(__dirname, 'crm'), sub);
  }

  return serveStatic(req, res, path.join(__dirname, 'public'), parsedUrl.pathname);
});

server.listen(PORT, () => {
  console.log(`Bhagwati Enterprise server running:`);
  console.log(`  Website:  http://localhost:${PORT}/`);
  console.log(`  CRM:      http://localhost:${PORT}/crm/login.html`);
});
