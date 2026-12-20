const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const store = require('../store');
const embeds = require('../embeds');
const { getRank, RANK_ROLE_IDS, formatNick } = require('../ranks');
const { registeredRoleId } = require('../config');
const { e } = require('../emojis');
const { syncMember } = require('../members');
const { isStaff, isAdmin, respond, fail, defer, memberOf, nameOf } = require('../util');

const { db } = store;
const staffOnly = (builder) => builder.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
const NO_PERMISSION = 'You need the **Manage Server** permission to use this.';

const CATEGORIES = [
  { name: 'Allowed All Game', value: 'all' },
  { name: 'Allowed after Emerald II', value: 'emerald' },
  { name: 'Allowed after Bed Break', value: 'bedbreak' },
  { name: 'Not Allowed', value: 'banned' }
];
const categoryTitle = (value) => CATEGORIES.find((c) => c.value === value).name;

async function syncById(i, player) {
  const member = await memberOf(i, player.userId);
  return member ? syncMember(member, player) : null;
}

const eloCommand = {
  data: staffOnly(new SlashCommandBuilder().setName('elo').setDescription('Adjust a player\'s ELO.'))
    .addSubcommand((s) => s.setName('set').setDescription('Set a player\'s ELO.')
      .addUserOption((o) => o.setName('user').setDescription('Player.').setRequired(true))
      .addIntegerOption((o) => o.setName('amount').setDescription('New ELO.').setMinValue(0).setMaxValue(100000).setRequired(true))
      .addStringOption((o) => o.setName('reason').setDescription('Reason.').setMaxLength(100)))
    .addSubcommand((s) => s.setName('add').setDescription('Add ELO to a player.')
      .addUserOption((o) => o.setName('user').setDescription('Player.').setRequired(true))
      .addIntegerOption((o) => o.setName('amount').setDescription('Amount.').setMinValue(1).setMaxValue(100000).setRequired(true))
      .addStringOption((o) => o.setName('reason').setDescription('Reason.').setMaxLength(100)))
    .addSubcommand((s) => s.setName('remove').setDescription('Remove ELO from a player.')
      .addUserOption((o) => o.setName('user').setDescription('Player.').setRequired(true))
      .addIntegerOption((o) => o.setName('amount').setDescription('Amount.').setMinValue(1).setMaxValue(100000).setRequired(true))
      .addStringOption((o) => o.setName('reason').setDescription('Reason.').setMaxLength(100))),
  async execute(i) {
    if (!isStaff(i)) return fail(i, NO_PERMISSION);
    const action = i.options.getSubcommand();
    const user = i.options.getUser('user', true);
    const player = store.getPlayer(user.id);
    if (!player) return fail(i, `**${user.username}** is not registered.`);

    await defer(i, true);
    const amount = i.options.getInteger('amount', true);
    const before = player.elo;
    player.elo = action === 'set' ? amount : action === 'add' ? before + amount : Math.max(0, before - amount);
    store.logElo(player, before, i.user.id, i.options.getString('reason') || `Staff ${action}`);
    store.save();

    const result = await syncById(i, player);
    const rank = getRank(player.elo);
    const lines = [`**${player.minecraftName}** · \`${before} → ${player.elo}\` (${embeds.signed(player.elo - before)})`, embeds.rankLine(rank)];
    if (result?.warnings.length) lines.push('', ...result.warnings);
    return respond(i, embeds.embed(lines.join('\n')).setTitle('ELO Updated'));
  }
};

const rulesAdminCommand = {
  data: staffOnly(new SlashCommandBuilder().setName('rulesadmin').setDescription('Edit the season rules.'))
    .addSubcommand((s) => s.setName('add').setDescription('Add an item to a rule category.')
      .addStringOption((o) => o.setName('category').setDescription('Category.').setRequired(true).addChoices(...CATEGORIES))
      .addStringOption((o) => o.setName('item').setDescription('Item name.').setRequired(true).setMaxLength(60)))
    .addSubcommand((s) => s.setName('remove').setDescription('Remove an item from a rule category.')
      .addStringOption((o) => o.setName('category').setDescription('Category.').setRequired(true).addChoices(...CATEGORIES))
      .addStringOption((o) => o.setName('item').setDescription('Item name.').setRequired(true).setMaxLength(60)))
    .addSubcommand((s) => s.setName('reset').setDescription('Restore the default season rules.')),
  execute(i) {
    if (!isStaff(i)) return fail(i, NO_PERMISSION);
    const action = i.options.getSubcommand();
    if (action === 'reset') {
      db.rules = structuredClone(store.DEFAULT_RULES);
      store.save();
      return respond(i, embeds.success('Season rules restored to default.'), { ephemeral: true });
    }

    const category = i.options.getString('category', true);
    const item = i.options.getString('item', true).trim();
    const list = (db.rules[category] ??= []);
    const index = list.findIndex((entry) => entry.toLowerCase() === item.toLowerCase());

    if (action === 'add') {
      if (index !== -1) return fail(i, `**${item}** is already in ${categoryTitle(category)}.`);
      if (list.length >= 25) return fail(i, `${categoryTitle(category)} is full (25 items).`);
      list.push(item);
      store.save();
      return respond(i, embeds.success(`Added **${item}** to ${categoryTitle(category)}.`), { ephemeral: true });
    }
    if (index === -1) return fail(i, `**${item}** is not in ${categoryTitle(category)}.`);
    const [removed] = list.splice(index, 1);
    store.save();
    return respond(i, embeds.success(`Removed **${removed}** from ${categoryTitle(category)}.`), { ephemeral: true });
  }
};

function scoreGame(winner, loser, mvp) {
  const winnerRank = getRank(winner.elo);
  const loserRank = getRank(loser.elo);
  const gain = winnerRank.win + (mvp ? winnerRank.mvp : 0);
  const loss = Math.min(loserRank.loss, loser.elo);
  const snapshot = { winnerBefore: winner.elo, loserBefore: loser.elo };
  winner.elo += gain;
  loser.elo -= loss;
  winner.wins = (winner.wins || 0) + 1;
  loser.losses = (loser.losses || 0) + 1;
  winner.games = (winner.games || 0) + 1;
  loser.games = (loser.games || 0) + 1;
  if (mvp) winner.mvps = (winner.mvps || 0) + 1;
  return { ...snapshot, gain, loss };
}

const submissionsCommand = {
  data: staffOnly(new SlashCommandBuilder().setName('submissions').setDescription('Review game screenshots.'))
    .addSubcommand((s) => s.setName('list').setDescription('List pending game screenshots.'))
    .addSubcommand((s) => s.setName('approve').setDescription('Score a game and update both players.')
      .addIntegerOption((o) => o.setName('id').setDescription('Screenshot ID.').setMinValue(1).setRequired(true))
      .addUserOption((o) => o.setName('winner').setDescription('Winner.').setRequired(true))
      .addUserOption((o) => o.setName('loser').setDescription('Loser.').setRequired(true))
      .addUserOption((o) => o.setName('mvp').setDescription('MVP (must be the winner).')))
    .addSubcommand((s) => s.setName('reject').setDescription('Reject a game screenshot.')
      .addIntegerOption((o) => o.setName('id').setDescription('Screenshot ID.').setMinValue(1).setRequired(true))
      .addStringOption((o) => o.setName('reason').setDescription('Reason.').setMaxLength(100))),
  async execute(i) {
    if (!isStaff(i)) return fail(i, NO_PERMISSION);
    const action = i.options.getSubcommand();

    if (action === 'list') {
      const pending = Object.values(db.submissions).filter((s) => s.status === 'pending');
      if (!pending.length) return fail(i, 'There are no pending screenshots.');
      const lines = pending.slice(0, 15).map((s) => `**#${s.id}** · <@${s.userId}> · <t:${embeds.unix(s.submittedAt)}:R> · [Screenshot](${s.imageUrl})`);
      return respond(i, embeds.embed(lines.join('\n')).setTitle(`Pending Screenshots (${pending.length})`), { ephemeral: true });
    }

    const id = i.options.getInteger('id', true);
    const submission = db.submissions[id];
    if (!submission) return fail(i, `Screenshot #${id} does not exist.`);
    if (submission.status !== 'pending') return fail(i, `Screenshot #${id} was already ${submission.status}.`);

    if (action === 'reject') {
      Object.assign(submission, {
        status: 'rejected',
        reviewedAt: new Date().toISOString(),
        reviewedBy: i.user.id,
        reviewReason: i.options.getString('reason') || 'No reason given'
      });
      store.save();
      return respond(i, embeds.success(`Screenshot **#${id}** rejected.`), { ephemeral: true });
    }

    const winnerUser = i.options.getUser('winner', true);
    const loserUser = i.options.getUser('loser', true);
    const mvpUser = i.options.getUser('mvp');
    if (winnerUser.id === loserUser.id) return fail(i, 'The winner and loser must be different players.');
    if (mvpUser && mvpUser.id !== winnerUser.id) return fail(i, 'The MVP must be the winner.');
    const winner = store.getPlayer(winnerUser.id);
    const loser = store.getPlayer(loserUser.id);
    if (!winner || !loser) return fail(i, 'Both players must be registered.');

    await defer(i);
    const { winnerBefore, loserBefore, gain, loss } = scoreGame(winner, loser, Boolean(mvpUser));
    const gameId = db.nextGameId++;
    db.games.unshift({
      id: gameId,
      winnerId: winnerUser.id,
      loserId: loserUser.id,
      mvpId: mvpUser?.id || null,
      winnerBefore,
      winnerAfter: winner.elo,
      loserBefore,
      loserAfter: loser.elo,
      submissionId: id,
      proofUrl: submission.imageUrl,
      playedAt: new Date().toISOString(),
      approvedBy: i.user.id
    });
    db.games.length = Math.min(db.games.length, 500);
    store.logElo(winner, winnerBefore, i.user.id, `Win in game #${gameId}${mvpUser ? ' (MVP)' : ''}`);
    store.logElo(loser, loserBefore, i.user.id, `Loss in game #${gameId}`);
    Object.assign(submission, { status: 'approved', reviewedAt: new Date().toISOString(), reviewedBy: i.user.id, gameId });
    store.save();

    const results = await Promise.all([syncById(i, winner), syncById(i, loser)]);
    const warnings = results.flatMap((r) => r?.warnings || []);
    const lines = [
      `${e('ok_box')} **${nameOf(winnerUser.id)}** · \`${winnerBefore} → ${winner.elo}\` (+${gain}) ${e(`rank_${getRank(winner.elo).key}`)}`,
      `${e('no_box')} **${nameOf(loserUser.id)}** · \`${loserBefore} → ${loser.elo}\` (-${loss}) ${e(`rank_${getRank(loser.elo).key}`)}`
    ];
    if (mvpUser) lines.push(`**MVP:** ${nameOf(mvpUser.id)}`);
    if (warnings.length) lines.push('', ...new Set(warnings));
    return respond(i, embeds.embed(lines.join('\n')).setTitle(`Game #${gameId} Scored`));
  }
};

const unregisterCommand = {
  data: new SlashCommandBuilder()
    .setName('unregister')
    .setDescription('Unregister a player.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption((o) => o.setName('player').setDescription('Player to remove.').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason for unregistering.').setRequired(true).setMinLength(1).setMaxLength(100)),
  async execute(i) {
    if (!isAdmin(i)) return fail(i, 'You do not have permission to unregister players.');
    const user = i.options.getUser('player', true);
    const reasonText = i.options.getString('reason', true).trim();

    const player = store.getPlayer(user.id);
    if (!player) return fail(i, `**${user.username}** is not registered.`);

    await defer(i, true);
    store.removePlayer(player.userId);

    // Take the bot-managed roles and nickname back, if the member is still in the server.
    const warnings = [];
    const member = await memberOf(i, player.userId);
    if (member) {
      const reason = `Unregistered by ${i.user.tag}: ${reasonText}`.slice(0, 512);
      const held = [...RANK_ROLE_IDS, registeredRoleId].filter((id) => member.roles.cache.has(id));
      if (held.length) {
        await member.roles.remove(held, reason).catch(() => warnings.push('I could not remove their roles. Move the bot role above the rank roles and the Registered role.'));
      }
      const managed = member.nickname && (member.nickname === formatNick(player) || member.nickname === player.minecraftName || /^\[\d+\] /.test(member.nickname));
      if (managed && member.id !== i.guild.ownerId) {
        await member.setNickname(null, reason).catch(() => warnings.push('I could not reset their nickname.'));
      }
    }

    const lines = [`<@${player.userId}> (**${player.minecraftName}**) has been unregistered.`];
    lines.push(`**Reason:** ${reasonText}`);
    if (warnings.length) lines.push('', ...new Set(warnings));
    return respond(i, embeds.success(lines.join('\n')));
  }
};

module.exports = [eloCommand, rulesAdminCommand, submissionsCommand, unregisterCommand];
