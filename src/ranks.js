const { RANKS } = require('./constants');

function getRank(elo) {
  const value = Math.max(0, Number.isFinite(Number(elo)) ? Number(elo) : 0);
  for (let index = RANKS.length - 1; index >= 0; index -= 1) {
    if (value >= RANKS[index].min) return RANKS[index];
  }
  return RANKS[0];
}

function formatNickname(player) {
  const name = String(player.minecraftName || 'Player');
  const base = player.prefixEnabled ? `[${player.elo}] ` : '';
  return `${base}${name}`.slice(0, 32);
}

async function syncPlayer(member, player) {
  const guild = member.guild;
  const rank = getRank(player.elo);
  const warnings = [];
  const mappedRoleIds = RANKS.map((entry) => entry.roleId);

  let targetRole = guild.roles.cache.get(rank.roleId);
  if (!targetRole) {
    targetRole = await guild.roles.fetch(rank.roleId).catch(() => null);
  }

  let roleSyncSucceeded = false;
  if (!targetRole) {
    warnings.push(`The ${rank.name} role was not found. Check the role ID in src/constants.js.`);
  } else {
    try {
      if (!member.roles.cache.has(targetRole.id)) {
        await member.roles.add(targetRole, 'Ranked Bedwars ELO rank synchronization');
      }
      roleSyncSucceeded = true;
    } catch (error) {
      warnings.push(`Could not assign ${rank.name}: ${error.message}`);
    }
  }

  if (roleSyncSucceeded) {
    const outdated = member.roles.cache.filter((role) => mappedRoleIds.includes(role.id) && role.id !== rank.roleId);
    if (outdated.size > 0) {
      try {
        await member.roles.remove(outdated.map((role) => role.id), 'Removing outdated Ranked Bedwars rank role');
      } catch (error) {
        warnings.push(`Could not remove an old rank role: ${error.message}`);
      }
    }
  }

  try {
    await member.setNickname(player.prefixEnabled ? formatNickname(player) : null, 'Ranked Bedwars nickname synchronization');
  } catch (error) {
    warnings.push(`Could not update the server nickname: ${error.message}`);
  }

  return { rank, nickname: player.prefixEnabled ? formatNickname(player) : '(server display name)', warnings };
}

module.exports = { getRank, formatNickname, syncPlayer };
