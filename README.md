# Bhagwati Enterprise — Website + Customer Intelligence CRM

A public website + an internal, login-gated CRM for tracking customers,
sales, and collections. Built with **zero external dependencies** — just
Node.js's built-in modules — so there's nothing to install, nothing to
break, and nothing to configure before you can run it.

```
bhagwati-enterprise/
├── server.js          ← the entire backend (one file)
├── package.json
├── data/
│   └── db.json         ← your database — a plain JSON file
├── lib/
│   ├── store.js         ← all the business logic (totals, collections, etc.)
│   └── auth.js           ← login / password / token logic
├── public/               ← the public website (bhagwatienterprise.com)
│   ├── index.html, products.html, institutional.html, contact.html, about.html
│   ├── css/style.css
│   └── js/main.js
└── crm/                  ← the internal CRM (login required)
    ├── login.html, dashboard.html, customers.html, transactions.html, collections.html
    ├── css/crm.css
    └── js/crm.js
```

---

## 1. How to run it (on your own computer)

**Requirements:** [Node.js](https://nodejs.org) version 18 or newer. That's it —
no database to install, no `npm install` needed.

1. Unzip the project folder.
2. Open a terminal / command prompt in that folder.
3. Run:
   ```
   node server.js
   ```
4. You'll see:
   ```
   Bhagwati Enterprise server running:
     Website:  http://localhost:3000/
     CRM:      http://localhost:3000/crm/login.html
   ```
5. Open `http://localhost:3000/` in your browser for the public site, or
   `http://localhost:3000/crm/login.html` for the CRM.

**CRM login (change this password after your first login — see below):**
- Email: `Sujalkedia0@gmail.com`
- Password: `SujalMithi30`

To stop the server, press `Ctrl+C` in the terminal.

---

## 2. How to make edits

Nothing here needs a "build step" — edit a file, save it, refresh your
browser. That's it.

**To change website text/images:** open the relevant file in `public/`
(e.g. `public/index.html`) in any text editor (Notepad, VS Code, etc.) and
edit the text directly. Images currently point to free stock photos from
Unsplash — swap the `src="..."` URLs for your own photos once you have them
(you can just point them at a URL, or put image files in `public/images/`
and reference them as `/images/yourfile.jpg`).

**To change CRM behavior or add fields:** the calculation logic (totals,
balance due, collections urgency, etc.) all lives in `lib/store.js` — it's
commented and organized by feature. The pages that call it live in `crm/`.

**To change the color scheme:** edit the `:root { ... }` block at the top
of `public/css/style.css` (website) or `crm/css/crm.css` (CRM) — those are
the brand colors used everywhere.

**To add/rename a user who can log in, or reset a password:** easiest way
is to ask an AI coding assistant (Claude Code, or paste this project into
Claude.ai) to "add a new CRM user with email X and password Y" — it will
generate the correct password hash and add it to `data/db.json` for you.
Or run this in a terminal from the project folder:
```
node -e "const c=require('crypto');const s=c.randomBytes(16).toString('hex');console.log(s+':'+c.scryptSync('YOUR_NEW_PASSWORD',s,64).toString('hex'))"
```
Copy the output into a new entry in the `users` array in `data/db.json`.

---

## 3. Your data

All customer, transaction, and login data lives in **`data/db.json`** — a
plain text file you can open and read yourself. This makes backup trivial:
**just copy that one file somewhere safe regularly** (email it to yourself,
save it to Google Drive, etc.). There's no separate database server to
back up.

As your daily transaction volume grows, JSON-file storage will eventually
become a bottleneck (rule of thumb: fine up to a few thousand transactions,
after which a real database like PostgreSQL is worth moving to — the
`lib/store.js` file is written so that swap is a contained piece of work,
not a rewrite of the whole app).

---

## 4. How to deploy it (make it live on the internet)

You need a place to run a long-lived Node.js process. Good simple options:

### Option A: Render.com (free tier available, easiest)
1. Push this folder to a GitHub repository (create a free GitHub account
   if needed, create a new repo, upload these files).
2. Go to [render.com](https://render.com) → New → Web Service → connect
   your GitHub repo.
3. Build command: (leave blank — nothing to build)
4. Start command: `node server.js`
5. Add an environment variable `JWT_SECRET` set to any long random string
   (this signs CRM login sessions — see security note below).
6. Deploy. Render gives you a URL like `bhagwati-enterprise.onrender.com`.

### Option B: Railway.app
Same idea as Render — connect your GitHub repo, set start command to
`node server.js`, add the `JWT_SECRET` environment variable, deploy.

### Option C: A cheap VPS (DigitalOcean, AWS Lightsail, etc.)
1. Install Node.js on the server.
2. Copy this folder to the server (e.g. via `scp` or `git clone`).
3. Run `node server.js` — but for it to survive terminal disconnects and
   restart automatically, use a process manager:
   ```
   npm install -g pm2
   pm2 start server.js --name bhagwati
   pm2 startup
   pm2 save
   ```
4. Put a domain name in front of it with a reverse proxy (nginx) and free
   SSL via [Let's Encrypt / Certbot](https://certbot.eff.org/).

### Buying a domain
Once deployed, buy a domain (e.g. `bhagwatienterprise.com` — GoDaddy, Namecheap,
or Google Domains all work) and point its DNS at your hosting provider's
instructions (Render/Railway show you exactly what DNS record to add).

---

## 5. Important security notes before going live publicly

1. **Change `JWT_SECRET`.** In `lib/auth.js` there's a fallback secret
   used only for local testing. Once you deploy, set a real one via the
   `JWT_SECRET` environment variable on your host — never leave the
   default in place for a public site.
2. **Change the seeded CRM password** after your first login (see section
   2 above) — the one in this handoff (`SujalMithi30`) was set during our
   conversation and should be treated as already-known.
3. **HTTPS.** Render/Railway give you HTTPS automatically. If you self-host
   on a VPS, set up Let's Encrypt so the CRM login isn't sent in plain text.
4. **Back up `data/db.json` regularly** — see section 3.

---

## 6. What's built vs. what's stubbed (MVP scope)

Per your stated priorities, this first build includes:
- ✅ Customer Master + Transaction Log with auto-calculated totals, balance
  due, and expected payment date
- ✅ Collections Tracker with RED / ORANGE / YELLOW / OK urgency logic
- ✅ Dashboard with live stats + "needs attention today" widget
- ✅ Public website: Home, Products, Institutional Buyers (with quote
  form), Contact (with lead form), About
- ✅ Website lead capture creates/updates Customer Master records, tagged
  by source
- ✅ Login-gated CRM, English + Hindi labels throughout

Backend logic for these exists in `lib/store.js` but no page is built yet
(happy to add pages for these next — they're the smaller remaining piece):
- ⏳ Customer Analysis view (visits, value rank, upsell flag, dormancy)
- ⏳ Product Summary view
- ⏳ Monthly Trends view

Not yet included (mentioned in your brief as future/manual for now):
- Email notifications on new leads (you chose to skip this for now)
- BIS/FSSAI certificate display, government tender features

---

Questions or want changes? Paste this project (or specific files) back
into a Claude conversation and describe what you'd like adjusted — the
code is intentionally kept simple and commented so that's straightforward.
