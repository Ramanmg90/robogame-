// RoboGame server: rooms (5-digit codes), authoritative Hokm rules, bots for empty/offline seats.
const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');

const WWW = path.join(__dirname, '..', 'www');
const SPEED = +process.env.SPEED || 1, D = ms => ms / SPEED;
const SN = ['پیک', 'دل', 'خشت', 'گشنیز'];
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };

const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/health') { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ pid: process.pid, rooms: rooms.size, codes: [...rooms.keys()], up: Math.round(process.uptime()) })); }
  if (u === '/') u = '/index.html';
  const f = path.join(WWW, u);
  if (!f.startsWith(WWW)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => {
    if (e) { r.writeHead(404); return r.end('not found'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    r.end(d);
  });
});
const wss = new WebSocketServer({ server: srv });
const rooms = new Map();
const rnd = n => Math.random() * n | 0;
const sortH = h => h.sort((a, b) => a.s - b.s || b.v - a.v);

function mkdeck() {
  const d = [];
  for (let s = 0; s < 4; s++) for (let v = 2; v <= 14; v++) d.push({ s, v });
  for (let i = 51; i > 0; i--) { const j = rnd(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
const beats = (g, a, b) => (a.s === b.s && a.v > b.v) || (a.s === g.trump && b.s !== g.trump);
const legal = (h, L) => { if (L == null) return h; const f = h.filter(c => c.s === L); return f.length ? f : h; };
const leader = g => g.trick.reduce((b, t) => beats(g, t.c, b.c) ? t : b, g.trick[0]);
const isBot = (r, i) => !r.seats[i] || !r.seats[i].ws;
const nm = (r, i) => r.seats[i] ? r.seats[i].name : '—';

function botTrump(g) {
  const n = [0, 0, 0, 0];
  g.first5.forEach(c => n[c.s] += c.v > 10 ? 2 : 1);
  return n.indexOf(Math.max(...n));
}
function botCard(r, p) {
  const g = r.g, h = g.hands[p], L = g.trick.length ? g.trick[0].c.s : null, ok = legal(h, L);
  const low = a => [...a].sort((x, y) => (x.s === g.trump ? 100 : 0) + x.v - ((y.s === g.trump ? 100 : 0) + y.v))[0];
  if (L == null) {
    const nt = h.filter(c => c.s !== g.trump).sort((a, b) => b.v - a.v);
    return nt.length ? nt[0] : [...h].sort((a, b) => b.v - a.v)[0];
  }
  const best = leader(g);
  if ((best.p + 2) % 4 === p) return low(ok);
  const w = ok.filter(c => beats(g, c, best.c));
  return w.length ? low(w) : low(ok);
}

function view(r, i) {
  const g = r.g;
  const base = {
    t: 'state', pid: process.pid, code: r.code, me: i, host: r.host, started: !!g,
    seats: r.seats.map((s, j) => s ? { name: s.name, bot: !s.ws, n: g && g.hands ? g.hands[j].length : 0 } : null)
  };
  if (!g) return base;
  const choosing = g.phase === 'choose';
  const hand = choosing ? (i === g.hakem ? g.first5 : []) : g.hands[i];
  const ok = g.phase === 'play' && g.turn === i ? legal(g.hands[i], g.trick.length ? g.trick[0].c.s : null) : [];
  return {
    ...base, phase: g.phase, hakem: g.hakem, trump: g.trump, turn: g.turn, tricks: g.tricks,
    score: g.score, trick: g.trick, win: g.win == null ? null : g.win, hand, legal: hand.map(c => ok.includes(c)), msg: g.msg, last: g.last
  };
}
function broadcast(r) {
  r.seats.forEach((s, i) => { if (s && s.ws && s.ws.readyState === 1) s.ws.send(JSON.stringify(view(r, i))); });
}

function newRound(r) {
  const g = r.g, d = mkdeck();
  g.hands = [0, 1, 2, 3].map(i => d.slice(i * 13, i * 13 + 13));
  g.first5 = sortH(g.hands[g.hakem].slice(0, 5));
  g.hands.forEach(sortH);
  g.trump = null; g.tricks = [0, 0]; g.trick = []; g.turn = -1; g.phase = 'choose';
  g.msg = `${nm(r, g.hakem)} حاکم است و حکم را انتخاب می‌کند`;
  broadcast(r); step(r);
}
function setTrump(r, s) {
  const g = r.g;
  g.trump = s; g.phase = 'play'; g.turn = g.hakem;
  g.msg = `${nm(r, g.hakem)} حکم را ${SN[s]} کرد`;
  broadcast(r); step(r);
}
function step(r) {
  const g = r.g;
  if (!g || r.busy) return;
  if (g.phase === 'choose' && isBot(r, g.hakem)) {
    r.busy = 1;
    setTimeout(() => { r.busy = 0; if (g.phase === 'choose') setTrump(r, botTrump(g)); }, D(900));
  } else if (g.phase === 'play' && g.turn >= 0 && isBot(r, g.turn)) {
    r.busy = 1;
    setTimeout(() => {
      r.busy = 0;
      if (g.phase === 'play' && g.turn >= 0 && isBot(r, g.turn)) play(r, g.turn, botCard(r, g.turn)); else step(r);
    }, D(750));
  }
}
function play(r, p, c) {
  const g = r.g;
  if (g.phase !== 'play' || g.turn !== p || !g.hands[p].includes(c)) return;
  if (!legal(g.hands[p], g.trick.length ? g.trick[0].c.s : null).includes(c)) return;
  g.hands[p] = g.hands[p].filter(x => x !== c);
  g.trick.push({ p, c });
  if (g.trick.length === 4) { g.turn = -1; g.win = leader(g).p; broadcast(r); setTimeout(() => resolve(r), D(2000)); }
  else { g.turn = (p + 1) % 4; broadcast(r); step(r); }
}
function resolve(r) {
  const g = r.g, w = leader(g).p;
  g.tricks[w % 2]++; g.trick = []; g.turn = w; g.win = null;
  g.msg = `${nm(r, w)} دست را برد`;
  if (g.tricks[0] === 7 || g.tricks[1] === 7) return endRound(r, g.tricks[0] === 7 ? 0 : 1);
  broadcast(r); step(r);
}
function endRound(r, t) {
  const g = r.g, pts = g.tricks[1 - t] === 0 ? 2 : 1;
  g.score[t] += pts;
  if (t !== g.hakem % 2) g.hakem = (g.hakem + 1) % 4;
  g.last = { team: t, pts };
  const over = g.score[t] >= 7;
  g.phase = over ? 'over' : 'roundEnd';
  g.msg = `تیم ${t + 1} دست را برد`;
  broadcast(r);
  if (!over) setTimeout(() => { if (g.phase === 'roundEnd') newRound(r); }, D(6000));
}

function fixHost(r) {
  if (r.seats[r.host]) return true;
  const n = r.seats.findIndex(x => x && x.ws);
  if (n < 0) { rooms.delete(r.code); return false; }
  r.host = n; return true;
}
function leave(ws, explicit) {
  const r = ws.room;
  if (!r) return;
  ws.room = null;
  const s = r.seats[ws.seat];
  if (!s || s.ws !== ws) return;
  s.ws = null;
  const i = ws.seat;
  if (!r.g) {
    const drop = () => { if (r.seats[i] === s && !s.ws && !r.g) { r.seats[i] = null; if (fixHost(r)) broadcast(r); } };
    if (explicit || !s.id) drop(); else setTimeout(drop, 120000);
  } else if (r.host === i) {
    const n = r.seats.findIndex(x => x && x.ws);
    if (n >= 0) r.host = n;
  }
  if (rooms.has(r.code)) { broadcast(r); step(r); }
}

const clean = n => String(n || '').trim().slice(0, 14) || 'بازیکن';
const err = (ws, m) => ws.send(JSON.stringify({ t: 'err', m }));

wss.on('connection', ws => {
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('close', () => leave(ws, false));
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const r = ws.room;

    if (m.t === 'create' && !r) {
      let code; do { code = String(10000 + rnd(90000)); } while (rooms.has(code));
      const room = { code, seats: [null, null, null, null], host: 0, g: null, busy: 0, idle: 0 };
      room.seats[0] = { id: String(m.id || '').slice(0, 40), name: clean(m.name), ws };
      rooms.set(code, room); ws.room = room; ws.seat = 0;
      return broadcast(room);
    }
    if (m.t === 'join' && !r) {
      const room = rooms.get(String(m.code));
      if (!room) return err(ws, `اتاقی با این کد پیدا نشد (سرور ${process.pid}، ${rooms.size} اتاق فعال)`);
      const id = String(m.id || '').slice(0, 40);
      let i = id ? room.seats.findIndex(s => s && s.id === id) : -1;
      if (i >= 0) {
        const old = room.seats[i].ws;
        if (old && old !== ws) { old.room = null; old.close(); }
        room.seats[i].ws = ws;
      } else {
        if (room.g) return err(ws, 'بازی این اتاق شروع شده است');
        i = room.seats.indexOf(null);
        if (i < 0) return err(ws, 'اتاق پر است');
        room.seats[i] = { id, name: clean(m.name), ws };
      }
      ws.room = room; ws.seat = i;
      broadcast(room); return step(room);
    }
    if (!r) return;

    if (m.t === 'leave') return leave(ws, true);
    if (m.t === 'start' && ws.seat === r.host && !r.g) {
      r.seats = r.seats.map((s, i) => s || { id: null, name: `ربات ${i + 1}`, ws: null });
      r.g = { score: [0, 0], hakem: rnd(4) };
      return newRound(r);
    }
    const g = r.g;
    if (!g) return;
    if (m.t === 'trump' && g.phase === 'choose' && ws.seat === g.hakem && m.s >= 0 && m.s <= 3) return setTrump(r, m.s | 0);
    if (m.t === 'play') {
      const c = g.hands[ws.seat].find(x => x.s === m.s && x.v === m.v);
      if (c) play(r, ws.seat, c);
    }
    if (m.t === 'again' && g.phase === 'over' && ws.seat === r.host) {
      g.score = [0, 0]; g.hakem = rnd(4); newRound(r);
    }
  });
});

setInterval(() => wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); }), 25000);
setInterval(() => rooms.forEach((r, c) => {
  if (r.seats.some(s => s && s.ws)) r.idle = 0; else if (++r.idle >= 10) rooms.delete(c);
}), 60000);

const PORT = process.env.PORT || 3000;
srv.listen(PORT, () => console.log('RoboGame server on :' + PORT));
