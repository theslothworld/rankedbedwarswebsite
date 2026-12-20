const { RANK_ROLE_IDS, getRank, formatNick } = require('./ranks');
const { registeredRoleId } = require('./config');

const REASON = 'Ranked Bedwars sync';

function sameSet(a, b) {
  return a.size === b.size && [...a].every((id) => b.has(id));
}

// Brings a member's rank role, Registered role and nickname in line with their
// stored ELO. Everything goes out as one request, and nothing is sent if the
// member is already up to date.
async function syncMember(member, player, { clearNick = false } = {}) {
  const { guild } = member;
  const rank = getRank(player.elo);
  const warnings = [];

  const current = new Set(member.roles.cache.keys());
  current.delete(guild.id);
  const target = new Set([...current].filter((id) => !RANK_ROLE_IDS.has(id)));
  for (const id of [rank.roleId, registeredRoleId]) {
    if (guild.roles.cache.has(id)) target.add(id);
    else warnings.push(`Role ${id} does not exist in this server. Check the role ID in the bot config.`);
  }

  const edits = {};
  if (!sameSet(current, target)) edits.roles = [...target];

  let nick = null;
  if (clearNick) {
    if (member.nickname) edits.nick = null;
  } else if (player.manageNick !== false) {
    nick = formatNick(player);
    // The server owner's nickname can never be changed by a bot.
    if (member.id !== guild.ownerId && member.nickname !== nick) edits.nick = nick;
  }

  const applied = {};
  const keys = Object.keys(edits);
  if (keys.length) {
    try {
      await member.edit({ ...edits, reason: REASON });
      Object.assign(applied, edits);
    } catch (error) {
      // One part may be allowed while the other is not, so retry them one by one.
      for (const key of keys) {
        try {
          await member.edit({ [key]: edits[key], reason: REASON });
          applied[key] = edits[key];
        } catch (inner) {
          warnings.push(key === 'roles'
            ? 'I could not update roles. Move the bot role above every rank role and the Registered role.'
            : 'I could not change this nickname. It may belong to someone above the bot role.');
          if (inner.code !== 50013) console.warn(`Sync failed for ${member.id}:`, inner.message);
        }
      }
    }
  }

  return { rank, nick: 'nick' in applied ? applied.nick : (member.nickname === nick ? nick : null), warnings };
}

module.exports = { syncMember };
