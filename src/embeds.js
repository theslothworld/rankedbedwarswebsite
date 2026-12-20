const { EmbedBuilder } = require('discord.js');
const { colors, registeredRoleId } = require('./config');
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
    '- `/submit [attach image]` – Send the screenshot of the win message to score your game.',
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
    '- `/submissions list` – List pending game screenshots.',
    '- `/submissions approve [id] [winner] [loser] [mvp]` – Score a game.',
    '- `/submissions reject [id] [reason]` – Reject a game screenshot.',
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

function registered({ user, player, result, logo }) {
  const fields = [
    { name: 'Rank', value: rankLine(result.rank), inline: true },
    { name: 'ELO', value: `\`${player.elo}\``, inline: true }
  ];
  if (result.nick) fields.push({ name: 'Nickname', value: `\`${result.nick}\``, inline: true });
  fields.push({ name: 'Roles', value: `<@&${registeredRoleId}> ${rankLine(result.rank)}` });

  return embed(`<@${user.id}> has been registered as **${player.minecraftName}**`)
    .setAuthor({ name: 'Ranked Bedwars', iconURL: logo })
    .setTitle('Registration Complete')
    .setThumbnail(head(player.minecraftName))
    .addFields(fields);
}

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

function gameLines(games, userId, nameOf) {
  return games.map((g) => {
    const won = g.winnerId === userId;
    const opponent = nameOf(won ? g.loserId : g.winnerId);
    const before = won ? g.winnerBefore : g.loserBefore;
    const after = won ? g.winnerAfter : g.loserAfter;
    return `${e(won ? 'ok_box' : 'no_box')} **#${g.id}** vs ${opponent} · \`${before} → ${after}\` (${signed(after - before)})`;
  });
}

function game(g, nameOf) {
  const winnerRank = getRank(g.winnerAfter);
  const loserRank = getRank(g.loserAfter);
  return embed([
    `${e('ok_box')} **Winner:** ${nameOf(g.winnerId)} · \`${g.winnerBefore} → ${g.winnerAfter}\` ${e(`rank_${winnerRank.key}`)}`,
    `${e('no_box')} **Loser:** ${nameOf(g.loserId)} · \`${g.loserBefore} → ${g.loserAfter}\` ${e(`rank_${loserRank.key}`)}`,
    `**MVP:** ${g.mvpId ? nameOf(g.mvpId) : 'None'}`,
    `**Played:** <t:${unix(g.playedAt)}:R>`,
    g.proofUrl ? `[Screenshot](${g.proofUrl})` : ''
  ].filter(Boolean).join('\n')).setTitle(`Game #${g.id}`);
}

function eloHistory(player) {
  const lines = player.eloChanges.slice(0, 10).map((c) =>
    `<t:${unix(c.timestamp)}:R> · \`${c.before} → ${c.after}\` (${signed(c.after - c.before)}) · ${c.reason}`);
  return embed(lines.join('\n')).setTitle(`${player.minecraftName} · ELO History`);
}

module.exports = {
  embed, error, success, head, rankOf, rankLine, rules, ranks, guide, registered, info,
  leaderboard, gameLines, game, eloHistory, signed, unix
};
