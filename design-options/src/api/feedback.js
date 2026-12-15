// Passes a comment from the design review site on to Telegram.
//
// POST /api/feedback with JSON from ../hub/feedback.js. GET answers whether sending is set up (no secrets).
// Environment (set in the Vercel project, never in a file): TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID.
// Plain text only (no parse_mode), so nothing a visitor types can change how the message is formatted.
const LIMIT_BYTES = 20000;
const WINDOW_MS = 10 * 60 * 1000;
const PER_WINDOW = 30;
const MOODS = { like: '👍 Meeldib', dislike: '👎 Ei meeldi', change: '✏️ Muuda' };
const DEVICES = { phone: 'telefon', tablet: 'tahvel', desktop: 'arvuti' };
const hits = new Map(); // ip -> [times]; per running instance, so a best effort only

function clean(v, max) {
  if (typeof v !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
}

function tooMany(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 2000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return list.length > PER_WINDOW;
}

function sameSite(link, host) {
  try {
    const u = new URL(link);
    return (u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1') && u.host === host ? u.href : '';
  } catch {
    return '';
  }
}

function compose(b, host) {
  const opt = b.option && typeof b.option === 'object' ? b.option : {};
  const scr = b.screen && typeof b.screen === 'object' ? b.screen : {};
  const place = b.place && typeof b.place === 'object' ? b.place : null;
  const name = clean(b.name, 60) || 'Keegi';
  const which = [clean(opt.letter, 2), clean(opt.name, 30)].filter(Boolean).join(' ') || 'Ülevaade';
  const width = Number.isFinite(b.width) ? Math.round(b.width) : 0;
  const lines = [`💬 ${name}: kommentaar`];
  if (MOODS[b.mood]) lines.push(MOODS[b.mood]);
  const text = clean(b.text, 4000);
  if (text) lines.push('', text);
  lines.push('', `Variant: ${which}`);
  const screen = clean(scr.title, 80);
  if (screen) lines.push(`Ekraan: ${screen}`);
  if (place) {
    lines.push(`Koht: ${clean(place.label, 80) || 'märgitud'}`);
    const snippet = clean(place.snippet, 140);
    if (snippet && snippet !== clean(place.label, 80)) lines.push(`Tekst seal: ${snippet}`);
  }
  lines.push(`Seade: ${DEVICES[b.device] || 'teadmata'}${width ? `, ${width} px` : ''}`);
  const link = sameSite(clean(b.link, 2000), host) || sameSite(clean(b.url, 2000), host);
  if (link) lines.push(`${place ? 'Näita kohta' : 'Leht'}: ${link}`);
  return lines.join('\n');
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  const configured = Boolean(token && chat);

  if (req.method === 'GET') return res.status(200).json({ ok: true, configured });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'method' });
  }

  // Only the site's own pages may post here.
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  const origin = req.headers.origin;
  if (origin) {
    let from = '';
    try { from = new URL(origin).host; } catch { from = ''; }
    if (from !== host) return res.status(403).json({ ok: false, error: 'origin' });
  }
  if (Number(req.headers['content-length'] || 0) > LIMIT_BYTES) return res.status(413).json({ ok: false, error: 'size' });

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  } catch {
    body = null;
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return res.status(400).json({ ok: false, error: 'json' });
  if (JSON.stringify(body).length > LIMIT_BYTES) return res.status(413).json({ ok: false, error: 'size' });

  // The hidden field only robots fill in: say thank you and drop it.
  if (clean(body.website, 200)) return res.status(200).json({ ok: true });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || '?';
  if (tooMany(ip)) return res.status(429).json({ ok: false, error: 'rate' });

  if (!clean(body.text, 4000) && !MOODS[body.mood]) return res.status(400).json({ ok: false, error: 'empty' });
  if (!configured) return res.status(503).json({ ok: false, error: 'not_configured' });

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: compose(body, host).slice(0, 3900), disable_web_page_preview: true }),
      signal: ctl.signal,
    });
    if (!r.ok) {
      // The address holds the token: log the status only.
      console.error('feedback: Telegram answered', r.status);
      return res.status(502).json({ ok: false, error: 'telegram' });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('feedback: Telegram not reached', e && e.name);
    return res.status(502).json({ ok: false, error: 'telegram' });
  } finally {
    clearTimeout(timer);
  }
};
