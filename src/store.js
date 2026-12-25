const fs = require('node:fs');
const path = require('node:path');
const { ROOT, paths, onRailway, hasVolume } = require('./config');

const DB_FILE = path.join(paths.data, 'database.json');
const META_FILE = path.join(paths.data, 'cache.json');

const DEFAULT_RULES = {
  all: ['Ladders', 'Packed Ice', 'Blue Side Island', 'Diamond Armour', 'Diamond Sword', 'Water (only at your base)'],
  emerald: ['Invis Potion'],
  bedbreak: ['Yellow Side Island', 'Jump Potion', 'Speed Potion', 'Bridge Eggs', 'Fireballing Diamonds', 'Knockback Sticks', 'Pearls'],
  banned: ['Obsidian', 'Bows', 'Punch Bows', 'Pop-Up Towers']
};

fs.mkdirSync(paths.data, { recursive: true });

if (onRailway && !hasVolume) {
  console.warn('WARNING: no volume detected. Data will be wiped on every redeploy. Attach a Railway volume or set DATA_DIR.');
}
console.log(`Data directory: ${paths.data}`);

// First start on an empty volume: carry over a database bundled with the project, never the other way round.
const BUNDLED_DB = path.join(ROOT, 'data', 'database.json');
if (!fs.existsSync(DB_FILE) && BUNDLED_DB !== DB_FILE && fs.existsSync(BUNDLED_DB)) {
  fs.copyFileSync(BUNDLED_DB, DB_FILE);
  console.log('Copied the bundled database into the data directory.');
}

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`Could not read ${path.basename(file)}: ${error.message}. Fix or restore the file before starting the bot.`);
  }
}

const saved = readJson(DB_FILE, {});
const db = {
  players: saved.players || {},
  submissions: saved.submissions || {},
  games: saved.games || [],
  matches: saved.matches || {},
  proofHashes: saved.proofHashes || [],
  rules: saved.rules || structuredClone(DEFAULT_RULES),
  reactionPanels: saved.reactionPanels || {},
  nextSubmissionId: saved.nextSubmissionId || 1,
  nextGameId: saved.nextGameId || 1
};
const meta = readJson(META_FILE, {});

// lowercase minecraft name -> discord id, so username checks are O(1)
const nameIndex = new Map(Object.values(db.players).map((p) => [p.minecraftName.toLowerCase(), p.userId]));

// Writes are coalesced: many changes inside 300ms produce one atomic write.
let timer = null;
function writeNow() {
  if (timer) clearTimeout(timer);
  timer = null;
  try {
    const tmp = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, DB_FILE);
  } catch (error) {
    console.error(`Could not save data (retrying in 5s): ${error.message}`);
    timer = setTimeout(writeNow, 5000);
  }
}
function save() {
  if (!timer) timer = setTimeout(writeNow, 300);
}

// Copies the database into backups/ (one file per hour at most) and keeps the newest 14.
const KEEP_BACKUPS = 14;
function backup() {
  try {
    if (timer) writeNow();
    if (!fs.existsSync(DB_FILE)) return;
    fs.mkdirSync(paths.backups, { recursive: true });
    const stamp = new Date().toISOString().slice(0, 13).replace(/\D/g, '');
    fs.copyFileSync(DB_FILE, path.join(paths.backups, `database-${stamp}.json`));
    const old = fs.readdirSync(paths.backups).filter((f) => f.startsWith('database-')).sort().slice(0, -KEEP_BACKUPS);
    for (const file of old) fs.unlinkSync(path.join(paths.backups, file));
  } catch (error) {
    console.warn(`Backup failed: ${error.message}`);
  }
}
writeNow();
backup();
setInterval(backup, 6 * 60 * 60 * 1000).unref();

function getMeta(key) {
  return meta[key];
}
function setMeta(key, value) {
  meta[key] = value;
  fs.writeFileSync(META_FILE, JSON.stringify(meta, null, 2));
}

function getPlayer(userId) {
  return db.players[userId] || null;
}

function findByName(name, exceptId = null) {
  const id = nameIndex.get(name.toLowerCase());
  return id && id !== exceptId ? db.players[id] : null;
}

function createPlayer(userId, minecraftName) {
  const player = {
    userId,
    minecraftName,
    elo: 0,
    prefixEnabled: true,
    manageNick: true,
    wins: 0,
    losses: 0,
    mvps: 0,
    games: 0,
    registeredAt: new Date().toISOString(),
    eloChanges: []
  };
  db.players[userId] = player;
  nameIndex.set(minecraftName.toLowerCase(), userId);
  save();
  return player;
}

function renamePlayer(player, minecraftName) {
  nameIndex.delete(player.minecraftName.toLowerCase());
  player.minecraftName = minecraftName;
  nameIndex.set(minecraftName.toLowerCase(), player.userId);
  save();
}

function removePlayer(userId) {
  const player = db.players[userId];
  if (!player) return null;
  nameIndex.delete(player.minecraftName.toLowerCase());
  delete db.players[userId];
  save();
  return player;
}

function logElo(player, before, actorId, reason) {
  player.eloChanges ??= [];
  player.eloChanges.unshift({ before, after: player.elo, actorId, reason, timestamp: new Date().toISOString() });
  player.eloChanges.length = Math.min(player.eloChanges.length, 25);
}

process.on('exit', () => {
  if (timer) writeNow();
});

module.exports = { db, backup, DEFAULT_RULES, save, flush: writeNow, getMeta, setMeta, getPlayer, findByName, createPlayer, renamePlayer, removePlayer, logElo };
