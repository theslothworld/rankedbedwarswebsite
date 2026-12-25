// Draws the game result image.
const path = require('node:path');
const { createCanvas, GlobalFonts, loadImage } = require('@napi-rs/canvas');
const { ROOT, paths } = require('./config');
const { getRank } = require('./ranks');
const embeds = require('./embeds');

for (const weight of [400, 700]) {
  GlobalFonts.registerFromPath(path.join(ROOT, 'assets', 'fonts', `monocraft-latin-${weight}-normal.woff2`), 'Monocraft');
}

const W = 1100;
const H = 700;
const GREEN = '#55ff55';
const RED = '#ff5555';
const GOLD = '#ffaa00';
const AQUA = '#55ffff';
const GREY = '#aaaaaa';

async function image(source) {
  try {
    return await loadImage(source);
  } catch {
    return null;
  }
}

async function headImage(name) {
  try {
    const res = await fetch(embeds.head(name, 64), { signal: AbortSignal.timeout(4000) });
    return res.ok ? await loadImage(Buffer.from(await res.arrayBuffer())) : null;
  } catch {
    return null;
  }
}

function text(ctx, value, x, y, { size = 20, color = '#fff', bold = false, align = 'left' } = {}) {
  ctx.font = `${bold ? 700 : 400} ${size}px Monocraft`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillText(value, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,12,24,0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
}

async function teamTable(ctx, y, { title, color, ids, changes, heads, mvpId, nameOf }) {
  const x = 290;
  const w = 790;
  panel(ctx, x, y, w, 48);
  text(ctx, title, x + 18, y + 25, { size: 22, color, bold: true });
  text(ctx, 'ELO +/-', x + 480, y + 25, { size: 17, color: GREY, align: 'center' });
  text(ctx, 'RANK', x + 660, y + 25, { size: 17, color: GREY, align: 'center' });

  for (let n = 0; n < ids.length; n++) {
    const id = ids[n];
    const rowY = y + 54 + n * 62;
    panel(ctx, x, rowY, w, 56);
    const change = changes[id];
    const head = heads.get(id);
    if (head) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(head, x + 10, rowY + 8, 40, 40);
    } else {
      ctx.fillStyle = '#4a5068';
      ctx.fillRect(x + 10, rowY + 8, 40, 40);
    }
    const name = change?.name || nameOf(id);
    text(ctx, name, x + 64, rowY + 29, { size: 20, color: id === mvpId ? GOLD : '#fff' });
    if (!change) {
      text(ctx, 'unregistered', x + 480, rowY + 29, { size: 17, color: GREY, align: 'center' });
      continue;
    }
    const diff = change.after - change.before;
    text(ctx, `${diff >= 0 && change.won ? '+' : diff === 0 ? '-' : ''}${diff} (${change.after})`, x + 480, rowY + 29, {
      size: 20, color: change.won ? GREEN : RED, align: 'center'
    });

    const before = getRank(change.before);
    const after = getRank(change.after);
    const icon = async (rank, ix) => {
      const img = await image(path.join(paths.emojis, `rank_${rank.key}.png`));
      if (img) ctx.drawImage(img, ix, rowY + 12, 32, 32);
    };
    if (before.key === after.key) {
      await icon(after, x + 600);
      text(ctx, after.name, x + 640, rowY + 29, { size: 17, color: GREY });
    } else {
      // Rank up or down: old icon -> new icon, with the names underneath.
      const up = change.after > change.before;
      await icon(before, x + 605);
      text(ctx, '->', x + 660, rowY + 22, { size: 18, color: up ? GREEN : RED, align: 'center', bold: true });
      await icon(after, x + 685);
      text(ctx, `${before.name}->${after.name}`, x + 660, rowY + 47, { size: 11, color: up ? GREEN : RED, align: 'center' });
    }
  }
}

async function resultCard({ game, queueName, nameOf }) {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const background = ctx.createLinearGradient(0, 0, W, H);
  background.addColorStop(0, '#2b3f6b');
  background.addColorStop(1, '#141a2e');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, W, H);

  const winners = game.teams[game.winner - 1];
  const losers = game.teams[2 - game.winner];
  const heads = new Map(await Promise.all(
    [...winners, ...losers].map(async (id) => [id, await headImage(game.changes[id]?.name || nameOf(id))])
  ));

  panel(ctx, 20, 20, 250, 610);
  text(ctx, 'GAME DETAILS', 145, 55, { size: 21, bold: true, color: GREY, align: 'center' });
  const detail = (label, value, y, color = '#fff') => {
    text(ctx, label, 40, y, { size: 15, color: GREY });
    text(ctx, value, 40, y + 28, { size: 21, color });
  };
  const seconds = Math.max(0, Math.round((new Date(game.playedAt) - new Date(game.startedAt)) / 1000));
  detail('GAME', `#${game.id}`, 110, AQUA);
  detail('QUEUE', queueName, 190);
  detail('DURATION', `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`, 270);
  detail('DATE', game.playedAt.slice(0, 10), 350);
  detail('WINNER', `Team ${game.winner}`, 430, GREEN);
  detail('MVP', game.mvpId ? game.changes[game.mvpId]?.name || nameOf(game.mvpId) : 'None', 510, GOLD);

  const shared = { changes: game.changes, heads, mvpId: game.mvpId, nameOf };
  await teamTable(ctx, 20, { ...shared, title: `WINNING TEAM · ${game.winner}`, color: GOLD, ids: winners });
  await teamTable(ctx, 328, { ...shared, title: `LOSING TEAM · ${3 - game.winner}`, color: RED, ids: losers });

  panel(ctx, 20, 642, 1060, 44);
  text(ctx, `RANKED BEDWARS  ·  winner ${game.readFromImage ? 'read from screenshot' : 'reported by a player'}`, W / 2, 665, { size: 20, color: AQUA, bold: true, align: 'center' });
  return canvas.toBuffer('image/png');
}

module.exports = { resultCard };
