// Algo Arena server: static page + JSON API on top of SQLite (built into Node, zero dependencies).
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const db = new DatabaseSync(process.env.DB || join(here, 'arena.db'));
db.exec(`
  create table if not exists scores(id integer primary key, game text, name text, score integer, created text default current_timestamp);
  create table if not exists mazes(id integer primary key, name text, grid text, start integer, goal integer, created text default current_timestamp);
  create table if not exists runs(id integer primary key, algo text, visited integer, cost real, ms real, created text default current_timestamp);
`);

const COLS = 31, ROWS = 19;
const ALGOS = ['bfs', 'dijkstra', 'astar', 'greedy'];
const q = {
  topScores: db.prepare('select name, score from scores where game=? order by score desc, id asc limit 10'),
  addScore: db.prepare('insert into scores(game,name,score) values(?,?,?)'),
  mazes: db.prepare('select id, name from mazes order by id desc limit 30'),
  maze: db.prepare('select id, name, grid, start, goal from mazes where id=?'),
  addMaze: db.prepare('insert into mazes(name,grid,start,goal) values(?,?,?,?)'),
  addRun: db.prepare('insert into runs(algo,visited,cost,ms) values(?,?,?,?)'),
  stats: db.prepare('select algo, count(*) runs, round(avg(visited)) visited, round(avg(cost),1) cost, round(avg(ms),2) ms from runs group by algo order by algo'),
};

const send = (res, code, data) => {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(data));
};
const readBody = (req) => new Promise((ok, fail) => {
  let s = '';
  req.on('data', (c) => { s += c; if (s.length > 20000) { fail(new Error('too big')); req.destroy(); } });
  req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch (e) { fail(e); } });
});
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(readFileSync(join(here, 'index.html')));
    }
    if (p === '/api/scores' && req.method === 'GET') return send(res, 200, q.topScores.all(url.searchParams.get('game') || 'snake'));
    if (p === '/api/scores' && req.method === 'POST') {
      const b = await readBody(req);
      const name = String(b.name || '').trim().slice(0, 20);
      if (b.game !== 'snake' || !name || !int(b.score, 0, 1000)) return send(res, 400, { error: 'bad score' });
      q.addScore.run(b.game, name, b.score);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/mazes' && req.method === 'GET') return send(res, 200, q.mazes.all());
    if (p === '/api/mazes' && req.method === 'POST') {
      const b = await readBody(req);
      const name = String(b.name || '').trim().slice(0, 30) || 'untitled';
      const ok = typeof b.grid === 'string' && b.grid.length === COLS * ROWS && /^[012]+$/.test(b.grid)
        && int(b.start, 0, COLS * ROWS - 1) && int(b.goal, 0, COLS * ROWS - 1) && b.start !== b.goal
        && b.grid[b.start] === '0' && b.grid[b.goal] === '0';
      if (!ok) return send(res, 400, { error: 'bad maze' });
      return send(res, 200, { id: Number(q.addMaze.run(name, b.grid, b.start, b.goal).lastInsertRowid) });
    }
    const m = p.match(/^\/api\/mazes\/(\d+)$/);
    if (m && req.method === 'GET') {
      const row = q.maze.get(Number(m[1]));
      return row ? send(res, 200, row) : send(res, 404, { error: 'not found' });
    }
    if (p === '/api/runs' && req.method === 'POST') {
      const b = await readBody(req);
      if (!ALGOS.includes(b.algo) || !int(b.visited, 0, COLS * ROWS) || !(b.cost >= 0 && b.cost < 1e5) || !(b.ms >= 0 && b.ms < 1e5))
        return send(res, 400, { error: 'bad run' });
      q.addRun.run(b.algo, b.visited, b.cost, b.ms);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/stats' && req.method === 'GET') return send(res, 200, q.stats.all());
    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, 400, { error: String(e.message || e) });
  }
}).listen(process.env.PORT || 3000, '127.0.0.1', () =>
  console.log(`Algo Arena: http://localhost:${process.env.PORT || 3000}`));
