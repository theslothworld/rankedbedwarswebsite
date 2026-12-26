// Small website server that runs inside the bot, so the site always shows live data.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { db } = require('./store');
const { RANKS, getRank } = require('./ranks');

const ROOT = path.join(__dirname, '..', 'web');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg' };

// Only public fields leave the bot: no Discord IDs, staff reasons or screenshots.
function publicData() {
  const name = (id) => db.players[id]?.minecraftName || 'Unregistered';
  return {
    players: Object.values(db.players)
      .map((p) => ({ name: p.minecraftName, elo: p.elo, rank: getRank(p.elo).name, wins: p.wins, losses: p.losses, mvps: p.mvps, games: p.games }))
      .sort((a, b) => b.elo - a.elo || b.wins - a.wins),
    games: db.games.filter((g) => !g.voided).map((g) => ({
      id: g.id, date: g.playedAt, winner: g.winner, mvp: g.mvpId ? name(g.mvpId) : null,
      teams: g.teams.map((team) => team.map(name))
    })),
    ranks: RANKS.map(({ name, min, win, loss, mvp }) => ({ name, min, win, loss, mvp })),
    rules: db.rules
  };
}

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/api/data') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=15' });
    return res.end(JSON.stringify(publicData()));
  }
  const file = path.join(ROOT, path.normalize(url === '/' ? '/index.html' : url));
  if (!file.startsWith(ROOT + path.sep)) return res.writeHead(403).end();
  fs.readFile(file, (error, body) => {
    if (error) return res.writeHead(404).end('Not found');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  });
});

server.on('error', (error) => console.warn(`Website did not start: ${error.message}`));
server.listen(process.env.PORT || 3000, () => console.log(`Website on port ${server.address().port}`));
