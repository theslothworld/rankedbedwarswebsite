const fs = require('node:fs');
const path = require('node:path');
const { DEFAULT_RULES } = require('./constants');

const dataDirectory = path.resolve(process.cwd(), 'data');
const databasePath = path.join(dataDirectory, 'database.json');
const temporaryPath = `${databasePath}.tmp`;

const defaultDatabase = () => ({
  players: {},
  submissions: {},
  games: [],
  rules: structuredClone(DEFAULT_RULES),
  nextSubmissionId: 1,
  nextGameId: 1
});

fs.mkdirSync(dataDirectory, { recursive: true });
let database = defaultDatabase();

if (fs.existsSync(databasePath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(databasePath, 'utf8'));
    database = {
      ...defaultDatabase(),
      ...parsed,
      players: parsed.players && typeof parsed.players === 'object' ? parsed.players : {},
      submissions: parsed.submissions && typeof parsed.submissions === 'object' ? parsed.submissions : {},
      games: Array.isArray(parsed.games) ? parsed.games : [],
      rules: parsed.rules && typeof parsed.rules === 'object' ? parsed.rules : structuredClone(DEFAULT_RULES)
    };
  } catch (error) {
    throw new Error(`Could not read data/database.json: ${error.message}. Back up the file and fix its JSON before starting the bot.`);
  }
}

function getDatabase() {
  return database;
}

function saveDatabase() {
  fs.writeFileSync(temporaryPath, `${JSON.stringify(database, null, 2)}\n`, 'utf8');
  fs.renameSync(temporaryPath, databasePath);
}

function createPlayer(userId, minecraftName) {
  const player = {
    userId,
    minecraftName,
    elo: 0,
    prefixEnabled: true,
    wins: 0,
    losses: 0,
    mvps: 0,
    games: 0,
    registeredAt: new Date().toISOString(),
    eloChanges: []
  };
  database.players[userId] = player;
  saveDatabase();
  return player;
}

function recordEloChange(player, before, after, actorId, reason) {
  player.eloChanges ??= [];
  player.eloChanges.unshift({
    before,
    after,
    actorId,
    reason: reason || 'No reason provided',
    timestamp: new Date().toISOString()
  });
  player.eloChanges = player.eloChanges.slice(0, 25);
}

saveDatabase();

module.exports = { getDatabase, saveDatabase, createPlayer, recordEloChange, databasePath };
