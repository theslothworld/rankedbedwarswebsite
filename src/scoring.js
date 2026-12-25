const { getRank } = require('./ranks');
const store = require('./store');

// Scores a team game. Every player wins or loses by their own rank's values.
// Returns { [userId]: { name, won, before, after } }.
function applyResult(winnerIds, loserIds, mvpId, actorId, gameId) {
  const changes = {};
  const apply = (userId, won) => {
    const player = store.getPlayer(userId);
    if (!player) return; // unregistered during the game
    const rank = getRank(player.elo);
    const mvp = won && userId === mvpId;
    const before = player.elo;
    player.elo = won ? before + rank.win + (mvp ? rank.mvp : 0) : Math.max(0, before - rank.loss);
    player.games = (player.games || 0) + 1;
    if (won) player.wins = (player.wins || 0) + 1;
    else player.losses = (player.losses || 0) + 1;
    if (mvp) player.mvps = (player.mvps || 0) + 1;
    store.logElo(player, before, actorId, `${won ? 'Win' : 'Loss'} in game #${gameId}${mvp ? ' (MVP)' : ''}`);
    changes[userId] = { name: player.minecraftName, won, before, after: player.elo };
  };
  winnerIds.forEach((id) => apply(id, true));
  loserIds.forEach((id) => apply(id, false));
  store.save();
  return changes;
}

// Takes a scored game back: reverses each player's ELO change and stats.
function revertResult(game, actorId) {
  for (const [userId, change] of Object.entries(game.changes)) {
    const player = store.getPlayer(userId);
    if (!player) continue;
    const before = player.elo;
    player.elo = Math.max(0, before - (change.after - change.before));
    player.games = Math.max(0, (player.games || 0) - 1);
    const key = change.won ? 'wins' : 'losses';
    player[key] = Math.max(0, (player[key] || 0) - 1);
    if (userId === game.mvpId) player.mvps = Math.max(0, (player.mvps || 0) - 1);
    store.logElo(player, before, actorId, `Game #${game.id} voided`);
  }
  game.voided = true;
  store.save();
}

module.exports = { applyResult, revertResult };
