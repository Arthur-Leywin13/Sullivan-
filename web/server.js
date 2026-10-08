// 📂 web/server.js — Site de gestion de Sullivan :
//   1) Connexion d'un numéro par QR **ou** par code (les deux fonctionnent, au choix)
//   2) Tableau de bord caché (5 clics sur le logo + code) : numéros connectés,
//      déconnexion, préfixe des commandes, liste des commandes disponibles.
//
// ⚠️ Sécurité : volontairement simple (un seul mot de passe partagé, cookie en mémoire).
// Si le site est exposé publiquement (ex: Railway), le code du dashboard protège l'accès,
// mais mets quand même une valeur forte dans settings.js → DASHBOARD_PASSCODE.

const express = require("express");
const QRCode = require("qrcode");
const crypto = require("crypto");
const { loadSettings } = require("../settings");
const runtimeConfig = require("../runtime-config");

const validTokens = new Set();   // tokens de dashboard valides (mémoire, perdus au redémarrage)
const pendingSessions = new Map(); // sessionId -> { qr, code, status, number }

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k) out[k] = decodeURIComponent(v.join("="));
  }
  return out;
}

function requireAuth(req, res, next) {
  const cookies = parseCookies(req);
  if (cookies.sullivan_token && validTokens.has(cookies.sullivan_token)) return next();
  res.redirect("/");
}

// Décide quel id/dossier utiliser pour une nouvelle session : "main" si aucune session
// n'existe encore (continuité avec le dossier auth_info historique), sinon un nouvel id.
function nextSessionTarget() {
  const existing = global.sessions?.listSessions() || [];
  const hasMain = existing.some(s => s.id === "main");
  if (!hasMain) return { id: "main", authDir: "auth_info" };
  return { id: "session-" + Date.now(), authDir: undefined };
}

// ---------- Mise en page commune (thème sombre) ----------
function layout(title, body, { wide = false } = {}) {
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} — Sullivan</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet">
<style>
  :root {
    --bg: #07070b; --panel: #121218; --panel-2: #181822; --border: #26263a;
    --accent: #9d6bff; --accent-2: #6b4de6; --text: #ececf4; --muted: #8a8aa0;
    --good: #4ade80; --warn: #fbbf24; --bad: #f87171;
  }
  * { box-sizing: border-box; }
  body {
    margin:0; min-height:100vh; background:
      radial-gradient(circle at 15% 0%, #1a1030 0%, transparent 45%),
      radial-gradient(circle at 85% 100%, #140e28 0%, transparent 45%),
      var(--bg);
    color: var(--text); font-family: 'Inter', system-ui, sans-serif;
    display:flex; flex-direction:column; align-items:center; padding: 48px 16px;
  }
  h1, h2, .brand { font-family: 'Space Grotesk', 'Inter', sans-serif; }
  .brand { font-size: 28px; font-weight:700; letter-spacing: 1px;
    background: linear-gradient(135deg, #c9a9ff, #9d6bff 60%, #6b4de6);
    -webkit-background-clip: text; background-clip: text; color: transparent; }
  .card {
    background: linear-gradient(180deg, var(--panel), var(--panel-2));
    border: 1px solid var(--border); border-radius: 18px; padding: 32px;
    max-width: ${wide ? "760" : "420"}px; width:100%; text-align:center;
    box-shadow: 0 20px 60px rgba(0,0,0,.45);
  }
  .logo {
    width:110px; height:110px; border-radius:50%; margin:0 auto 20px;
    background: linear-gradient(145deg, #c9a9ff, #6b4de6);
    display:flex; align-items:center; justify-content:center;
    font-family:'Space Grotesk',sans-serif; font-weight:700; font-size:40px; color:#0a0714;
    cursor:pointer; user-select:none; box-shadow: 0 0 40px rgba(157,107,255,.45);
    transition: transform .15s;
  }
  .logo:active { transform: scale(.94); }
  p { color: var(--muted); line-height:1.5; }
  input, select, button {
    font-family:inherit; font-size:15px; padding:12px 14px; border-radius:10px;
    border:1px solid var(--border); margin-top:10px; width:100%;
    background: #0d0d14; color: var(--text);
  }
  input:focus, select:focus { outline:none; border-color: var(--accent); }
  button {
    background: linear-gradient(135deg, var(--accent), var(--accent-2)); color:#fff;
    border:none; cursor:pointer; font-weight:600; letter-spacing:.3px;
    transition: filter .15s, transform .1s;
  }
  button:hover { filter: brightness(1.08); }
  button:active { transform: scale(.98); }
  button.ghost { background:none; border:1px solid var(--border); color: var(--text); }
  button.danger { background: linear-gradient(135deg, #f87171, #b91c1c); }
  .tabs { display:flex; gap:8px; margin-top:18px; }
  .tabs button { background:#0d0d14; border:1px solid var(--border); color:var(--muted); flex:1; }
  .tabs button.active { background: linear-gradient(135deg, var(--accent), var(--accent-2)); color:#fff; border-color:transparent; }
  table { width:100%; border-collapse: collapse; margin-top:18px; font-size:14px; }
  td, th { padding:10px 8px; border-bottom:1px solid var(--border); text-align:left; }
  th { color: var(--muted); font-weight:600; font-size:12px; text-transform:uppercase; letter-spacing:.5px; }
  .pill { display:inline-block; padding:3px 10px; border-radius:999px; font-size:12px; font-weight:600; }
  .pill.connected { background:rgba(74,222,128,.15); color: var(--good); }
  .pill.connecting, .pill.reconnecting { background:rgba(251,191,36,.15); color: var(--warn); }
  .pill.logged_out { background:rgba(248,113,113,.15); color: var(--bad); }
  .chip-grid { display:flex; flex-wrap:wrap; gap:8px; margin-top:16px; justify-content:center; }
  .chip { background:#0d0d14; border:1px solid var(--border); border-radius:8px;
    padding:6px 12px; font-size:13px; color:#c9b8ff; font-family:monospace; }
  a.back { color: var(--accent); text-decoration:none; font-size:14px; display:inline-block; margin-top:18px; }
  .row { display:flex; gap:10px; }
  .row > * { flex:1; }
  .status-line { margin-top:16px; font-size:14px; color: var(--muted); }
  .code-display {
    font-family:'Space Grotesk',monospace; font-size:32px; letter-spacing:6px;
    color:#fff; background:#0d0d14; border:1px solid var(--accent); border-radius:12px;
    padding:18px; margin-top:16px;
  }
  .section-title { margin-top:28px; margin-bottom:0; font-size:13px; text-transform:uppercase;
    letter-spacing:1px; color:var(--muted); text-align:left; }
</style></head>
<body>${body}</body></html>`;
}

function startWebServer(port) {
  const app = express();
  app.use(express.urlencoded({ extended: true }));
  app.use(express.json());

  // 🔸 Accueil : logo (5 clics) → code d'accès
  app.get("/", (req, res) => {
    res.send(layout("Accueil", `
      <div class="card">
        <div class="logo" id="logo">S</div>
        <div class="brand">SULLIVAN</div>
        <p id="hint">Bot WhatsApp multi-fonctions</p>
        <form id="pwForm" method="POST" action="/auth" style="display:none">
          <input type="password" name="passcode" placeholder="Code d'accès" autofocus>
          <button type="submit">Entrer</button>
        </form>
      </div>
      <script>
        let clicks = 0;
        document.getElementById('logo').addEventListener('click', () => {
          clicks++;
          if (clicks >= 5) {
            document.getElementById('pwForm').style.display = 'block';
            document.getElementById('hint').textContent = "Entre le code d'accès";
          }
        });
      </script>
    `));
  });

  app.post("/auth", (req, res) => {
    const settings = loadSettings();
    const passcode = settings.DASHBOARD_PASSCODE || "Sullivan08";
    if (req.body.passcode !== passcode) {
      return res.send(layout("Accueil", `
        <div class="card">
          <p style="color:var(--bad)">❌ Code incorrect.</p>
          <a class="back" href="/">← Retour</a>
        </div>
      `));
    }
    const token = crypto.randomBytes(24).toString("hex");
    validTokens.add(token);
    res.setHeader("Set-Cookie", `sullivan_token=${token}; HttpOnly; Path=/; SameSite=Lax`);
    res.redirect("/dashboard");
  });

  // 🔸 Dashboard
  app.get("/dashboard", requireAuth, (req, res) => {
    const list = global.sessions?.listSessions() || [];
    const rows = list.map(s => `
      <tr>
        <td>${s.id}</td>
        <td>${s.number ? "+" + s.number : "—"}</td>
        <td><span class="pill ${s.status}">${s.status}</span></td>
        <td>
          <form method="POST" action="/disconnect/${encodeURIComponent(s.id)}" onsubmit="return confirm('Déconnecter ce numéro ?')">
            <button class="danger" type="submit" style="margin:0;padding:6px 12px;font-size:13px">Déconnecter</button>
          </form>
        </td>
      </tr>
    `).join("") || `<tr><td colspan="4" style="color:var(--muted)">Aucune session pour l'instant.</td></tr>`;

    res.send(layout("Tableau de bord", `
      <div class="card" style="max-width:720px">
        <div class="brand">TABLEAU DE BORD</div>

        <p class="section-title">Numéros connectés</p>
        <table>
          <tr><th>Session</th><th>Numéro</th><th>Statut</th><th></th></tr>
          ${rows}
        </table>
        <a href="/add"><button style="margin-top:18px">➕ Ajouter un numéro</button></a>

        <p class="section-title">Préfixe des commandes</p>
        <form method="POST" action="/prefix" class="row">
          <input type="text" name="prefix" maxlength="3" value="${global.prefix || "."}" placeholder=".">
          <button type="submit" style="flex:0 0 auto;width:auto;padding:12px 20px">Enregistrer</button>
        </form>

        <a class="back" href="/commands">📜 Voir toutes les commandes disponibles</a><br>
        <a class="back" href="/">← Déconnexion du dashboard</a>
      </div>
    `, { wide: true }));
  });

  app.post("/prefix", requireAuth, (req, res) => {
    try {
      runtimeConfig.setPrefix(req.body.prefix);
    } catch (err) {
      return res.send(layout("Préfixe", `<div class="card"><p style="color:var(--bad)">${err.message}</p><a class="back" href="/dashboard">← Retour</a></div>`));
    }
    res.redirect("/dashboard");
  });

  app.post("/disconnect/:id", requireAuth, (req, res) => {
    global.sessions?.disconnectSession(req.params.id);
    res.redirect("/dashboard");
  });

  // 🔸 Liste des commandes
  app.get("/commands", requireAuth, (req, res) => {
    let commands = [];
    try { commands = require("../commands-list").listCommands(); } catch {}
    const prefix = global.prefix || ".";
    const chips = commands.map(c => `<span class="chip">${prefix}${c}</span>`).join("");

    res.send(layout("Commandes", `
      <div class="card" style="max-width:720px;text-align:left">
        <div class="brand" style="text-align:center">COMMANDES DISPONIBLES</div>
        <p style="text-align:center">${commands.length} commandes — préfixe actuel : <b>${prefix}</b></p>
        <div class="chip-grid">${chips}</div>
        <div style="text-align:center"><a class="back" href="/dashboard">← Retour au tableau de bord</a></div>
      </div>
    `, { wide: true }));
  });

  // 🔸 Ajout d'un numéro — QR OU code, au choix
  app.get("/add", requireAuth, (req, res) => {
    res.send(layout("Ajouter un numéro", `
      <div class="card">
        <div class="brand">AJOUTER UN NUMÉRO</div>
        <div class="tabs">
          <button id="tabQr" class="active" onclick="showTab('qr')">📷 QR Code</button>
          <button id="tabCode" onclick="showTab('code')">🔢 Code</button>
        </div>

        <div id="panelQr">
          <p>Ouvre WhatsApp → Appareils liés → Lier un appareil, et scanne :</p>
          <img id="qrImg" style="width:100%;max-width:260px;border-radius:12px;margin-top:8px" src="">
          <p class="status-line" id="qrStatus">Initialisation...</p>
        </div>

        <div id="panelCode" style="display:none">
          <p>Entre le numéro WhatsApp à connecter (avec l'indicatif pays) :</p>
          <form id="codeForm" class="row">
            <input type="text" id="phoneInput" placeholder="Ex: 50912345678">
            <button type="submit" style="flex:0 0 auto;width:auto;padding:12px 20px">Obtenir le code</button>
          </form>
          <div id="codeResult"></div>
        </div>

        <a class="back" href="/dashboard">← Retour au tableau de bord</a>
      </div>

      <script>
        let currentId = null;

        function showTab(tab) {
          document.getElementById('tabQr').classList.toggle('active', tab === 'qr');
          document.getElementById('tabCode').classList.toggle('active', tab === 'code');
          document.getElementById('panelQr').style.display = tab === 'qr' ? 'block' : 'none';
          document.getElementById('panelCode').style.display = tab === 'code' ? 'block' : 'none';
          if (tab === 'qr' && !currentId) startQr();
        }

        async function startQr() {
          const r = await fetch('/add/start-qr', { method: 'POST' });
          const data = await r.json();
          currentId = data.id;
          poll();
        }

        document.getElementById('codeForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const phone = document.getElementById('phoneInput').value.trim();
          if (!phone) return;
          document.getElementById('codeResult').innerHTML = '<p class="status-line">Génération du code...</p>';
          const r = await fetch('/add/start-code', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone })
          });
          const data = await r.json();
          if (data.error) {
            document.getElementById('codeResult').innerHTML = '<p style="color:var(--bad)">' + data.error + '</p>';
            return;
          }
          currentId = data.id;
          poll();
        });

        async function poll() {
          if (!currentId) return;
          const r = await fetch('/add-status/' + currentId);
          const data = await r.json();

          if (data.qr) document.getElementById('qrImg').src = data.qr;
          document.getElementById('qrStatus').textContent = data.status || '...';

          if (data.code) {
            document.getElementById('codeResult').innerHTML =
              '<div class="code-display">' + data.code + '</div>' +
              '<p class="status-line">À entrer dans WhatsApp → Appareils liés → Lier avec un numéro de téléphone (valable ~60s)</p>';
          }

          if (data.status === 'connected') {
            document.getElementById('qrStatus').innerHTML = '✅ Connecté : +' + (data.number || '');
            if (document.getElementById('codeResult').innerHTML) {
              document.getElementById('codeResult').innerHTML += '<p style="color:var(--good)">✅ Connecté !</p>';
            }
            return;
          }
          setTimeout(poll, 1500);
        }

        showTab('qr');
      </script>
    `));
  });

  app.post("/add/start-qr", requireAuth, (req, res) => {
    const target = nextSessionTarget();
    pendingSessions.set(target.id, { qr: null, code: null, status: "connecting" });

    global.sessions?.startSession(target.id, {
      authDir: target.authDir,
      onQR: (qr) => pendingSessions.set(target.id, { ...pendingSessions.get(target.id), qr }),
      onStatus: (status) => pendingSessions.set(target.id, { ...pendingSessions.get(target.id), status }),
      onConnected: (number) => pendingSessions.set(target.id, { qr: null, code: null, status: "connected", number })
    }).catch(err => console.error("[web/add-qr] Erreur:", err.message));

    res.json({ id: target.id });
  });

  app.post("/add/start-code", requireAuth, (req, res) => {
    const phone = String(req.body.phone || "").replace(/\D/g, "");
    if (!phone) return res.json({ error: "Numéro invalide." });

    const existing = global.sessions?.listSessions().find(s => s.number === phone);
    if (existing) return res.json({ error: "Ce numéro est déjà connecté." });

    const target = nextSessionTarget();
    pendingSessions.set(target.id, { qr: null, code: null, status: "connecting" });

    global.sessions?.startSession(target.id, {
      authDir: target.authDir,
      phoneNumber: phone,
      onPairingCode: (code) => pendingSessions.set(target.id, { ...pendingSessions.get(target.id), code }),
      onStatus: (status) => pendingSessions.set(target.id, { ...pendingSessions.get(target.id), status }),
      onConnected: (number) => pendingSessions.set(target.id, { qr: null, code: null, status: "connected", number })
    }).catch(err => console.error("[web/add-code] Erreur:", err.message));

    res.json({ id: target.id });
  });

  app.get("/add-status/:id", requireAuth, async (req, res) => {
    const entry = pendingSessions.get(req.params.id);
    if (!entry) return res.json({ status: "inconnu" });
    if (!entry.qr) return res.json({ status: entry.status, code: entry.code, number: entry.number });
    try {
      const dataUrl = await QRCode.toDataURL(entry.qr);
      res.json({ status: entry.status, qr: dataUrl, code: entry.code, number: entry.number });
    } catch {
      res.json({ status: entry.status, code: entry.code, number: entry.number });
    }
  });

  app.listen(port, () => {
    console.log(`🌐 Site web disponible sur le port ${port}`);
  });

  return app;
}

module.exports = { startWebServer };
