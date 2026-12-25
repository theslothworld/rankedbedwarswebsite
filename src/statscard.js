// Draws the Bed Wars stats image.
const path = require('node:path');
const { createCanvas, GlobalFonts, loadImage } = require('@napi-rs/canvas');
const { ROOT } = require('./config');
const { modeStats } = require('./reader');

const LABELS = { overall: 'Overall', solo: 'Solo', doubles: 'Doubles', threes: '3v3v3v3', fours: '4v4v4v4' };

// Minecraft chat colours.
const C = {
  black: '#000000', darkBlue: '#0000aa', green: '#55ff55', darkGreen: '#00aa00', darkAqua: '#00aaaa', darkRed: '#aa0000',
  purple: '#aa00aa', gold: '#ffaa00', grey: '#aaaaaa', darkGrey: '#555555', blue: '#5555ff', aqua: '#55ffff',
  red: '#ff5555', pink: '#ff55ff', yellow: '#ffff55', white: '#ffffff'
};

GlobalFonts.registerFromPath(path.join(ROOT, 'assets', 'fonts', 'Minecraft.otf'), 'MinecraftCard');

const format = (n) => (n === undefined || n === null ? 'N/A' : n.toLocaleString('en-US'));
const ratio = (a, b) => (a === undefined || b === undefined ? 'N/A' : (a / Math.max(1, b)).toFixed(2));

// One colour per character of "[1234*]": opening bracket, digits, star, closing bracket.
function prestige(stars) {
  const n = String(stars).length;
  const fill = (open, digits, star, close) => [open, ...Array(n).fill(digits), star, close];
  if (stars < 1000) {
    const color = [C.grey, C.white, C.gold, C.aqua, C.darkGreen, C.darkAqua, C.darkRed, C.pink, C.blue, C.purple][Math.floor(stars / 100)];
    return fill(color, color, color, color);
  }
  if (stars >= 1100 && stars < 2000) {
    const [digits, star] = [[C.white, C.grey], [C.yellow, C.gold], [C.aqua, C.darkAqua], [C.green, C.darkGreen], [C.darkAqua, C.blue],
      [C.red, C.darkRed], [C.pink, C.purple], [C.blue, C.darkBlue], [C.purple, C.darkGrey]][Math.floor(stars / 100) - 11];
    return fill(C.grey, digits, star, C.grey);
  }
  // Rainbow (1000-1099), also used for 2000 and above.
  return [C.red, C.gold, C.yellow, C.green, C.aqua, C.pink, C.purple];
}

// The level star as pixel art, so it matches the font.
const STAR = ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'];

async function skin(name) {
  try {
    const res = await fetch(`https://mc-heads.net/body/${encodeURIComponent(name)}/180`, { signal: AbortSignal.timeout(4000) });
    return res.ok ? await loadImage(Buffer.from(await res.arrayBuffer())) : null;
  } catch {
    return null;
  }
}

const shade = (hex) => `#${hex.slice(1).match(/../g).map((v) => (parseInt(v, 16) >> 2).toString(16).padStart(2, '0')).join('')}`;

const width = (ctx, value, size) => {
  ctx.font = `${size}px MinecraftCard`;
  return ctx.measureText(value).width;
};

// Minecraft text: the shadow is a darker copy, one font pixel down and right.
function text(ctx, value, x, y, size, color, align = 'left') {
  const left = align === 'center' ? x - width(ctx, value, size) / 2 : x;
  ctx.font = `${size}px MinecraftCard`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const offset = size / 9;
  ctx.fillStyle = shade(color);
  ctx.fillText(value, left + offset, y + offset);
  ctx.fillStyle = color;
  ctx.fillText(value, left, y);
}

// Draws differently coloured pieces as one centred line.
function line(ctx, parts, centre, y, size) {
  let x = centre - parts.reduce((total, [value]) => total + width(ctx, value, size), 0) / 2;
  for (const [value, color] of parts) {
    text(ctx, value, x, y, size, color);
    x += width(ctx, value, size);
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 7);
  ctx.fill();
}

function star(ctx, x, y, size, color) {
  const p = size / 9;
  for (const [dx, dy, fill] of [[p, p, shade(color)], [0, 0, color]]) {
    ctx.fillStyle = fill;
    STAR.forEach((row, r) => [...row].forEach((on, c) => {
      if (on === '#') ctx.fillRect(x + dx + c * p, y + dy - 3.5 * p + r * p, p, p);
    }));
  }
}

const starWidth = (size) => (size / 9) * 8;
const levelWidth = (ctx, stars, size) => width(ctx, `[${stars}]`, size) + starWidth(size);

// "[135*]" in its prestige colours, starting at x. Returns the width used.
function level(ctx, stars, x, y, size) {
  const colors = prestige(stars);
  let at = x;
  [...`[${stars}*]`].forEach((char, i) => {
    if (char === '*') {
      star(ctx, at, y, size, colors[i]);
      at += starWidth(size);
    } else {
      text(ctx, char, at, y, size, colors[i]);
      at += width(ctx, char, size);
    }
  });
  return at - x;
}

function levelPanel(ctx, stats) {
  panel(ctx, 171, 67, 368, 100);
  if (stats.stars === undefined) {
    text(ctx, 'Level: not uploaded', 355, 103, 19, C.grey, 'center');
    text(ctx, 'Add your lobby profile', 355, 133, 17, C.grey, 'center');
    return;
  }
  const label = 'Level: ';
  const left = 355 - (width(ctx, label, 19) + levelWidth(ctx, stats.stars, 19)) / 2;
  text(ctx, label, left, 85, 19, C.grey);
  level(ctx, stats.stars, left + width(ctx, label, 19), 85, 19);

  const max = stats.progressMax || 5000;
  const progress = stats.progress;
  if (progress === undefined && !stats.live) return;
  line(ctx, [['EXP Progress: ', C.grey], [format(progress), C.aqua], ['/', C.grey], [format(max), C.green]], 355, 116, 18);

  // [135*] [ten squares] [136*]
  const size = 17;
  const bar = 10 * 14;
  const gap = 8;
  const brackets = width(ctx, '[', size) + width(ctx, ']', size);
  let x = 355 - (levelWidth(ctx, stats.stars, size) + levelWidth(ctx, stats.stars + 1, size) + bar + brackets + gap * 2) / 2;
  x += level(ctx, stats.stars, x, 147, size) + gap;
  text(ctx, '[', x, 147, size, C.grey);
  x += width(ctx, '[', size) + 2;
  const filled = Math.min(10, Math.floor(((progress || 0) / max) * 10));
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i < filled ? C.aqua : C.grey;
    ctx.fillRect(x + i * 14, 141, 10, 10);
  }
  x += bar;
  text(ctx, ']', x, 147, size, C.grey);
  level(ctx, stats.stars + 1, x + width(ctx, ']', size) + gap, 147, size);
}

// Only the values that were actually read are listed.
function sidebar(ctx, stats, s) {
  panel(ctx, 544, 14, 291, 192);
  const tickets = stats.tickets === undefined ? undefined
    : [[format(stats.tickets), C.aqua], ...(stats.ticketsMax === undefined ? [] : [[`/${format(stats.ticketsMax)}`, C.grey]])];
  const one = (value, color) => (value === undefined ? undefined : [[format(value), color]]);
  const rows = [
    [stats.live ? 'Tokens' : 'Coins', one(s.coins, C.darkGreen), C.darkGreen], ['Iron', one(s.iron, C.grey), C.grey], ['Gold', one(s.gold, C.gold), C.gold],
    ['Diamonds', one(s.diamonds, C.aqua), C.aqua], ['Emeralds', one(s.emeralds, C.darkGreen), C.darkGreen],
    ['Slumber Tickets', tickets, C.aqua],
    ['Winstreak', one(s.winstreak, C.green) || (stats.live ? [['Hidden', C.grey]] : undefined), C.green]
  ].filter(([, value]) => value);
  const gap = Math.min(24, 180 / Math.max(1, rows.length));
  rows.forEach(([label, value, dot], i) => {
    const y = 30 + i * gap;
    ctx.fillStyle = dot;
    ctx.fillRect(553, y - 3, 5, 5);
    let x = 564;
    const size = 17;
    for (const [part, color] of [[`${label}: `, C.white], ...value]) {
      text(ctx, part, x, y, size, color);
      x += width(ctx, part, size);
    }
  });
}

async function background(ctx) {
  try {
    // Replace assets/stats_background.png to use another map.
    const image = await loadImage(path.join(ROOT, 'assets', 'stats_background.png'));
    ctx.filter = 'blur(3px)';
    ctx.drawImage(image, -12, -12, 873, 622);
    ctx.filter = 'none';
  } catch {
    ctx.fillStyle = '#1c2740';
    ctx.fillRect(0, 0, 849, 598);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 0, 849, 598);
}

async function footer(ctx) {
  panel(ctx, 14, 547, 821, 38);
  const logo = await loadImage(path.join(ROOT, 'assets', 'logo_footer.png')).catch(() => null);
  const title = 'Ranked Bedwars';
  const left = 425 - (width(ctx, title, 19) + 34) / 2;
  if (logo) {
    const fit = Math.min(28 / logo.width, 28 / logo.height);
    ctx.drawImage(logo, left + 13 - (logo.width * fit) / 2, 566 - (logo.height * fit) / 2, logo.width * fit, logo.height * fit);
  }
  text(ctx, title, left + 34, 567, 19, C.aqua);
}

// A card for any other game: header lines plus rows of [label, value] (green, red, gold).
async function gameCard(name, { game, mode, info, rows }) {
  const canvas = createCanvas(1698, 1196);
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  await background(ctx);

  panel(ctx, 14, 14, 152, 192);
  const body = await skin(name);
  if (body) {
    ctx.imageSmoothingEnabled = false;
    const scale = Math.min(132 / body.width, 180 / body.height);
    ctx.drawImage(body, 90 - (body.width * scale) / 2, 110 - (body.height * scale) / 2, body.width * scale, body.height * scale);
    ctx.imageSmoothingEnabled = true;
  }
  panel(ctx, 171, 14, 664, 74);
  text(ctx, name, 503, 52, 44, C.aqua, 'center');
  panel(ctx, 171, 93, 664, 74);
  info.forEach(([label, value, color], i) => {
    const x = 171 + (664 / info.length) * (i + 0.5);
    text(ctx, label, x, 112, 18, C.white, 'center');
    text(ctx, typeof value === 'string' ? value : format(value), x, 146, 26, color, 'center');
  });
  panel(ctx, 171, 172, 664, 34);
  line(ctx, [[`${game} Stats `, C.white], [`(${mode})`, C.grey]], 503, 190, 20);

  const h = (330 - (rows.length - 1) * 5) / rows.length;
  rows.forEach((row, r) => row.forEach(([label, value], c) => {
    const x = 14 + c * 275.5;
    const y = 211 + r * (h + 5);
    const color = [C.green, C.red, C.gold][c];
    panel(ctx, x, y, 270, h);
    text(ctx, label, x + 135, y + h * 0.27, 19, color, 'center');
    text(ctx, typeof value === 'string' ? value : format(value), x + 135, y + h * 0.68, 36, color, 'center');
  }));
  await footer(ctx);
  return canvas.toBuffer('image/png');
}

async function statsCard(name, stats, mode) {
  const s = modeStats(stats, mode);
  // Drawn at double size so it stays sharp in Discord.
  const canvas = createCanvas(1698, 1196);
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  await background(ctx);

  panel(ctx, 14, 14, 152, 192);
  const body = await skin(name);
  if (body) {
    ctx.imageSmoothingEnabled = false;
    const scale = Math.min(132 / body.width, 180 / body.height);
    ctx.drawImage(body, 90 - (body.width * scale) / 2, 110 - (body.height * scale) / 2, body.width * scale, body.height * scale);
    ctx.imageSmoothingEnabled = true;
  }

  panel(ctx, 171, 14, 368, 48);
  let nameSize = 40;
  while (nameSize > 18 && width(ctx, name, nameSize) > 348) nameSize -= 1;
  text(ctx, name, 355, 39, nameSize, C.aqua, 'center');
  levelPanel(ctx, stats);

  panel(ctx, 171, 172, 368, 34);
  const shown = LABELS[mode];
  let titleSize = 19;
  while (titleSize > 9 && width(ctx, `BedWars Stats (${shown})`, titleSize) > 352) titleSize -= 1;
  line(ctx, [['Bed', C.red], ['Wars Stats ', C.white], [`(${shown})`, C.grey]], 355, 190, titleSize);
  sidebar(ctx, stats, s);

  const count = (label, key) => [label, format(s[key])];
  const rate = (label, a, b) => [label, ratio(s[a], s[b])];
  let rows = [
    [count('Wins', 'wins'), count('Losses', 'losses'), rate('WLR', 'wins', 'losses')],
    [count('Final Kills', 'final_kills'), count('Final Deaths', 'final_deaths'), rate('FKDR', 'final_kills', 'final_deaths')],
    [count('Kills', 'kills'), count('Deaths', 'deaths'), rate('KDR', 'kills', 'deaths')],
    [count('Beds Broken', 'beds_broken'), count('Beds Lost', 'beds_lost'), rate('BBLR', 'beds_broken', 'beds_lost')]
  ];
  // Uploaded cards list only what the screenshots had. Hypixel cards keep the fixed layout.
  if (!stats.live) {
    rows.push([count('Games Played', 'games'), count('Blocks Placed', 'blocks_placed'), count('Blocks Broken', 'blocks_broken')],
      [count('Blocks Walked', 'blocks_walked'), count('Bow Shots', 'bow_shots'), count('Bow Hits', 'bow_hits')]);
    rows = rows.map((row) => row.map((tile, c) => [...tile, c]).filter(([, value]) => value !== 'N/A')).filter((row) => row.length);
  }
  const h = (330 - (rows.length - 1) * 5) / Math.max(1, rows.length);
  rows.forEach((row, r) => row.forEach(([label, value, tone = null], c) => {
    const w = (821 - (row.length - 1) * 5.5) / row.length;
    const x = 14 + c * (w + 5.5);
    const y = 211 + r * (h + 5);
    const color = [C.green, C.red, C.gold][tone ?? c];
    panel(ctx, x, y, w, h);
    text(ctx, label, x + w / 2, y + h * 0.27, Math.min(19, h * 0.3), color, 'center');
    text(ctx, value, x + w / 2, y + h * 0.69, Math.min(36, h * 0.48), value === 'N/A' ? C.grey : color, 'center');
  }));

  await footer(ctx);
  return canvas.toBuffer('image/png');
}

module.exports = { statsCard, gameCard, ratio, LABELS };
