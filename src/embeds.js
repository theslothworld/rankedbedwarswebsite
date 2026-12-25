const { EmbedBuilder } = require('discord.js');
const { colors } = require('./config');
const { RANKS, getRank, nextRank } = require('./ranks');
const rankOf = (player) => getRank(player.elo);
const { e } = require('./emojis');

const embed = (description) => new EmbedBuilder().setColor(colors.main).setDescription(description);
const error = (text) => new EmbedBuilder().setColor(colors.error).setDescription(text);
const success = (text) => new EmbedBuilder().setColor(colors.success).setDescription(text);

const head = (name, size = 128) => `https://mc-heads.net/avatar/${encodeURIComponent(name)}/${size}`;
const rankLine = (rank) => `${e(`rank_${rank.key}`)} <@&${rank.roleId}>`;
const winRate = (p) => (p.games ? `${((p.wins / p.games) * 100).toFixed(1)}%` : '0.0%');
const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);
const unix = (iso) => Math.floor(new Date(iso).getTime() / 1000);

/* ---------- season rules ---------- */

const SECTIONS = [
  { key: 'all', title: 'Allowed All Game', icon: 'check', badge: 'ok_box' },
  { key: 'emerald', title: 'Allowed after Emerald II', icon: 'emerald', badge: 'warn_box' },
  { key: 'bedbreak', title: 'Allowed after Bed Break', icon: 'bed', badge: 'warn_box' },
  { key: 'banned', title: 'Not Allowed', icon: 'cross', badge: 'no_box' }
];

const ITEM_ICON = {
  'ladders': 'ladder', 'packed ice': 'packed_ice', 'blue side island': 'blue_island',
  'diamond armour': 'diamond_armour', 'diamond armor': 'diamond_armour', 'diamond sword': 'diamond_sword',
  'water': 'water_bucket', 'water (only at your base)': 'water_bucket', 'invis potion': 'invis_potion',
  'yellow side island': 'yellow_island', 'jump potion': 'jump_potion', 'speed potion': 'speed_potion',
  'bridge eggs': 'bridge_egg', 'fireballing diamonds': 'fireball', 'knockback sticks': 'kb_stick',
  'pearls': 'ender_pearl', 'obsidian': 'obsidian', 'bows': 'bow', 'punch bows': 'punch_bow',
  'pop-up towers': 'popup_tower'
};

function rules(db) {
  const blocks = SECTIONS.map(({ key, title, icon, badge }) => {
    const items = db.rules[key] || [];
    const lines = items.map((item) => {
      const itemIcon = ITEM_ICON[item.toLowerCase()];
      return `- ${e(badge)} - ${itemIcon ? `${e(itemIcon)} ` : ''}${item}`;
    });
    return `**${title} ${e(icon)}**\n${lines.join('\n') || '- None'}`;
  });
  return embed(blocks.join('\n\n')).setTitle('Season Rules');
}

/* ---------- elo system ---------- */

function ranks() {
  const lines = RANKS.map((r) => `- ${rankLine(r)}: **${r.min} ELO** \`+${r.win}\` \`-${r.loss}\` MVP: \`+${r.mvp}\``);
  return embed(lines.join('\n')).setTitle('Elo System');
}

/* ---------- bot guide ---------- */

function guide() {
  const text = [
    'This guide covers the usage of our custom bot\'s most important commands.',
    '',
    '**Commands related to Registration**',
    '- `/register [username]` – Links your Discord with your Minecraft account.',
    '- `/nick [username]` – Change the Minecraft name linked to your account.',
    '- `/removenick` – Reset your nickname.',
    '- `/toggleprefix` – Remove the ELO from your Discord name.',
    '- `/update` – Sync your roles with your stats if you\'ve left the server and rejoined.',
    '',
    '**Commands related to Matches**',
    '- Join a queue voice channel. At 8 players, teams and a private game thread are created.',
    '- `/upload [screenshot] [winner] [mvp]` – Report your game, inside its thread.',
    '- `/stats-upload` – Save your Bed Wars stats. Attach screenshots, or run it empty and paste them.',
    '- `/stats-upload-delete` – Delete all your uploaded stats.',
    '- `/bedwars [user]` – Show Bed Wars stats by mode.',
    '',
    '**Commands related to Player Stats**',
    '- `/info [user]` – Bring up a player\'s info card.',
    '- `/leaderboard [category]` – View leaderboards for any stat.',
    '- `/games [user]` – View a player\'s game history.',
    '- `/game [id]` – View the teams and results of a specific game.',
    '- `/history [user]` – Lists a player\'s recent ELO changes.',
    '- `/queuestats` – Quickly list the totals of the server.',
    '- `/ranks` – Bring up rank info.',
    '- `/rules` – Bring up the season rules.',
    '',
    '**Commands related to Staff**',
    '- `/cancelgame [game]` – Cancel a running game.',
    '- `/voidgame [game]` – Undo a wrongly reported result.',
    '- `/elo set|add|remove [user] [amount]` – Adjust a player\'s ELO.',
    '- `/rulesadmin add|remove|reset` – Edit the season rules.',
    '',
    '**Commands related to Admins**',
    '- `/unregister [player] [reason]` – Unregister a player (Administrator only).',
    '- `/reaction-role [channel]` – Post the get-roles panel (Administrator only).'
  ].join('\n');
  return embed(text).setTitle('Bot Guide');
}

/* ---------- registration ---------- */

// Underscores are escaped so names like Itz_Some_Name are not shown in italics.
const registered = (player) => success(`You are registered as **${player.minecraftName.replace(/_/g, '\\_')}**`);

/* ---------- player info ---------- */

function info(user, player) {
  const rank = getRank(player.elo);
  const next = nextRank(player.elo);
  const lines = [`<@${user.id}>`, `${rankLine(rank)} · **${player.elo} ELO**`];
  if (next) lines.push(`Next rank: <@&${next.roleId}> in **${next.min - player.elo}** ELO`);

  return embed(lines.join('\n'))
    .setTitle(player.minecraftName)
    .setThumbnail(head(player.minecraftName))
    .addFields(
      { name: 'Wins', value: String(player.wins || 0), inline: true },
      { name: 'Losses', value: String(player.losses || 0), inline: true },
      { name: 'Win Rate', value: winRate(player), inline: true },
      { name: 'Games', value: String(player.games || 0), inline: true },
      { name: 'MVPs', value: String(player.mvps || 0), inline: true },
      { name: 'Registered', value: `<t:${unix(player.registeredAt)}:D>`, inline: true }
    );
}

/* ---------- leaderboard ---------- */

const LABELS = { elo: 'ELO', wins: 'Wins', losses: 'Losses', games: 'Games', winrate: 'Win Rate' };
const MEDALS = ['🥇', '🥈', '🥉'];

function leaderboard(category, players) {
  const value = (p) => (category === 'winrate' ? winRate(p) : String(p[category] || 0));
  const lines = players.map((p, i) => {
    const place = MEDALS[i] || `**${i + 1}.**`;
    return `${place} ${e(`rank_${getRank(p.elo).key}`)} ${p.minecraftName} – **${value(p)}**`;
  });
  return embed(lines.join('\n')).setTitle(`${LABELS[category]} Leaderboard`);
}

/* ---------- games ---------- */

// Staff-scored 1v1 games from older versions are shown in the same shape as team games.
const changesOf = (g) => g.changes || {
  [g.winnerId]: { won: true, before: g.winnerBefore, after: g.winnerAfter },
  [g.loserId]: { won: false, before: g.loserBefore, after: g.loserAfter }
};
const played = (g, userId) => Boolean(changesOf(g)[userId]);

function gameLines(games, userId) {
  return games.map((g) => {
    const c = changesOf(g)[userId];
    return `${e(c.won ? 'ok_box' : 'no_box')} **#${g.id}** · \`${c.before} → ${c.after}\` (${signed(c.after - c.before)})${g.voided ? ' · voided' : ''}`;
  });
}

function game(g, nameOf) {
  const lines = (won) => Object.entries(changesOf(g))
    .filter(([, c]) => c.won === won)
    .map(([id, c]) => {
      const before = getRank(c.before);
      const after = getRank(c.after);
      const rank = before.key === after.key ? e(`rank_${after.key}`) : `${before.name} → ${after.name}`;
      return `${e(won ? 'ok_box' : 'no_box')} ${nameOf(id)} · \`${c.before} → ${c.after}\` (${signed(c.after - c.before)}) ${rank}`;
    });
  return embed([
    '**Winning Team**', ...lines(true), '', '**Losing Team**', ...lines(false), '',
    `**MVP:** ${g.mvpId ? nameOf(g.mvpId) : 'None'}`,
    `**Played:** <t:${unix(g.playedAt)}:R>`,
    g.voided ? '**This game was voided.**' : ''
  ].filter((line, i, all) => line || all[i - 1]).join('\n')).setTitle(`Game #${g.id}`);
}

function eloHistory(player) {
  const lines = player.eloChanges.slice(0, 10).map((c) =>
    `<t:${unix(c.timestamp)}:R> · \`${c.before} → ${c.after}\` (${signed(c.after - c.before)}) · ${c.reason}`);
  return embed(lines.join('\n')).setTitle(`${player.minecraftName} · ELO History`);
}

module.exports = {
  embed, error, success, head, rankOf, rankLine, rules, ranks, guide, registered, info,
  leaderboard, gameLines, game, played, eloHistory, signed, unix
};
