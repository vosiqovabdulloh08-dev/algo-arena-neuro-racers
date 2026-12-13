// Neuro Racers server: serves the page + stores evolved "brains" in SQLite (built into Node).
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const db = new DatabaseSync(process.env.DB || join(here, 'racers.db'));
db.exec(`create table if not exists brains(
  id integer primary key, name text, seed integer, gen integer, fitness real, lap_frames integer, genome text,
  created text default current_timestamp)`);
const GENES = 74;
const top = db.prepare('select id, name, seed, gen, round(fitness,2) fitness, lap_frames from brains order by fitness desc, id asc limit 12');
const one = db.prepare('select id, name, seed, gen, fitness, genome from brains where id=?');
const add = db.prepare('insert into brains(name,seed,gen,fitness,lap_frames,genome) values(?,?,?,?,?,?)');

const send = (res, code, data) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
const body = (req) => new Promise((ok, fail) => {
  let s = ''; req.on('data', (c) => { s += c; if (s.length > 20000) { fail(new Error('too big')); req.destroy(); } });
  req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch (e) { fail(e); } });
});

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), p = url.pathname;
  try {
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(readFileSync(join(here, 'index.html')));
    }
    if (p === '/api/brains' && req.method === 'GET') return send(res, 200, top.all());
    if (p === '/api/brains' && req.method === 'POST') {
      const b = await body(req), name = String(b.name || '').trim().slice(0, 20) || 'anon';
      const ok = Number.isInteger(b.seed) && b.seed >= 0 && b.seed < 1e6 && Number.isInteger(b.gen) && b.gen >= 0 && b.gen < 1e5
        && Number.isFinite(b.fitness) && b.fitness >= 0 && b.fitness < 1e4 && Number.isInteger(b.lap_frames) && b.lap_frames >= 0 && b.lap_frames < 1e6
        && Array.isArray(b.genome) && b.genome.length === GENES && b.genome.every((x) => Number.isFinite(x) && Math.abs(x) < 50);
      if (!ok) return send(res, 400, { error: 'bad brain' });
      return send(res, 200, { id: Number(add.run(name, b.seed, b.gen, b.fitness, b.lap_frames, JSON.stringify(b.genome)).lastInsertRowid) });
    }
    const m = p.match(/^\/api\/brains\/(\d+)$/);
    if (m && req.method === 'GET') {
      const r = one.get(Number(m[1]));
      return r ? send(res, 200, { ...r, genome: JSON.parse(r.genome) }) : send(res, 404, { error: 'not found' });
    }
    send(res, 404, { error: 'not found' });
  } catch (e) { send(res, 400, { error: String(e.message || e) }); }
}).listen(process.env.PORT || 3001, '127.0.0.1', () => console.log(`Neuro Racers: http://localhost:${process.env.PORT || 3001}`));
