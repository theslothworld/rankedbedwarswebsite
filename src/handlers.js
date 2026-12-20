const {
  EmbedBuilder,
  PermissionFlagsBits
} = require('discord.js');
const { RANKS, RULE_CATEGORIES, DEFAULT_RULES } = require('./constants');
const { getDatabase, saveDatabase, createPlayer, recordEloChange } = require('./store');
const { getRank, syncPlayer } = require('./ranks');

const BLUE = 0x2463EB;
const GREEN = 0x22C55E;
const RED = 0xEF4444;

function isAdmin(interaction) {
  return Boolean(
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ||
    interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
  );
}

function validMinecraftName(name) {
  return /^[A-Za-z0-9_]{1,16}$/.test(name);
}

function getRegisteredPlayer(userId) {
  return getDatabase().players[userId] || null;
}

function usernameAlreadyLinked(username, exceptUserId = null) {
  const normalized = username.toLowerCase();
  return Object.values(getDatabase().players).some((player) =>
    player.userId !== exceptUserId && String(player.minecraftName || '').toLowerCase() === normalized
  );
}

async function getGuildMember(interaction, userId) {
  return interaction.guild.members.fetch(userId).catch(() => null);
}

function syncMessage(result) {
  if (!result) return '';
  if (!result.warnings.length) return `\nRole and nickname synchronized: **${result.rank.name}**.`;
  return `\n⚠️ ELO was saved, but synchronization needs attention:\n${result.warnings.map((warning) => `• ${warning}`).join('\n')}`;
}

function statsEmbed(user, player) {
  const rank = getRank(player.elo);
  const totalGames = player.games || 0;
  const winRate = totalGames > 0 ? ((player.wins / totalGames) * 100).toFixed(1) : '0.0';
  return new EmbedBuilder()
    .setColor(BLUE)
    .setAuthor({ name: `${user.username}'s Ranked Bedwars Profile`, iconURL: user.displayAvatarURL() })
    .setThumbnail(user.displayAvatarURL({ size: 256 }))
    .addFields(
      { name: 'Minecraft Username', value: `\`${player.minecraftName}\``, inline: true },
      { name: 'ELO', value: `**${player.elo}**`, inline: true },
      { name: 'Rank', value: `<@&${rank.roleId}>`, inline: true },
      { name: 'Wins', value: String(player.wins || 0), inline: true },
      { name: 'Losses', value: String(player.losses || 0), inline: true },
      { name: 'MVPs', value: String(player.mvps || 0), inline: true },
      { name: 'Games', value: String(totalGames), inline: true },
      { name: 'Win Rate', value: `${winRate}%`, inline: true }
    )
    .setFooter({ text: `Registered ${new Date(player.registeredAt).toLocaleDateString('en-US')}` });
}

function makeRulesEmbed() {
  const db = getDatabase();
  const embed = new EmbedBuilder()
    .setColor(BLUE)
    .setTitle('Season Rules')
    .setDescription('Ranked Bedwars — current season rules')
    .setFooter({ text: 'Rules can be updated by server administrators.' });

  for (const [key, metadata] of Object.entries(RULE_CATEGORIES)) {
    const items = Array.isArray(db.rules[key]) ? db.rules[key] : [];
    const value = items.length ? items.map((item) => `• ${metadata.emoji} ${item}`).join('\n') : '*No items configured.*';
    embed.addFields({ name: metadata.title, value: value.slice(0, 1024) });
  }
  return embed;
}

function makeRanksEmbed() {
  const lines = RANKS.map((rank) =>
    `<@&${rank.roleId}> — **${rank.min} ELO**  \`+${rank.win}\`  \`-${rank.loss}\`  MVP: \`+${rank.mvp}\``
  );
  return new EmbedBuilder()
    .setColor(BLUE)
    .setTitle('ELO System')
    .setDescription(lines.join('\n'))
    .setFooter({ text: 'Win / Loss / MVP ELO values are based on the player’s rank before the match.' });
}

async function runCommand(interaction) {
  const db = getDatabase();
  const command = interaction.commandName;

  if (command === 'register') {
    const username = interaction.options.getString('username', true).trim();
    if (!validMinecraftName(username)) {
      return interaction.reply({ content: 'That is not a valid Minecraft username. Use 1–16 letters, numbers, or underscores.', ephemeral: true });
    }
    if (getRegisteredPlayer(interaction.user.id)) {
      return interaction.reply({ content: 'You are already registered. Use `/nick username:` to change your linked Minecraft username.', ephemeral: true });
    }
    if (usernameAlreadyLinked(username)) {
      return interaction.reply({ content: 'That Minecraft username is already linked to another Discord account.', ephemeral: true });
    }
    await interaction.deferReply({ ephemeral: true });
    const player = createPlayer(interaction.user.id, username);
    const member = await getGuildMember(interaction, interaction.user.id);
    const result = member ? await syncPlayer(member, player) : null;
    return interaction.editReply({
      content: `✅ **${username}** is now registered with **0 ELO** and the Coal rank. Your nickname will be [0] ${username}.${syncMessage(result)}`,
      allowedMentions: { parse: [] }
    });
  }

  if (command === 'nick') {
    const username = interaction.options.getString('username', true).trim();
    if (!validMinecraftName(username)) {
      return interaction.reply({ content: 'That is not a valid Minecraft username. Use 1–16 letters, numbers, or underscores.', ephemeral: true });
    }
    const player = getRegisteredPlayer(interaction.user.id);
    if (!player) return interaction.reply({ content: 'Register first using `/register username:`.', ephemeral: true });
    if (usernameAlreadyLinked(username, interaction.user.id)) {
      return interaction.reply({ content: 'That Minecraft username is already linked to another Discord account.', ephemeral: true });
    }
    await interaction.deferReply({ ephemeral: true });
    player.minecraftName = username;
    saveDatabase();
    const member = await getGuildMember(interaction, interaction.user.id);
    const result = member ? await syncPlayer(member, player) : null;
    return interaction.editReply({ content: `✅ Your linked Minecraft username is now **${username}**.${syncMessage(result)}` });
  }

  if (command === 'removenick') {
    const player = getRegisteredPlayer(interaction.user.id);
    if (!player) return interaction.reply({ content: 'You are not registered yet. Use `/register` first.', ephemeral: true });
    await interaction.deferReply({ ephemeral: true });
    player.prefixEnabled = false;
    saveDatabase();
    const member = await getGuildMember(interaction, interaction.user.id);
    const result = member ? await syncPlayer(member, player) : null;
    return interaction.editReply({ content: `✅ Your server nickname has been reset and the ELO prefix is disabled. Use `/toggleprefix` to turn it back on.${syncMessage(result)}` });
  }

  if (command === 'toggleprefix') {
    const player = getRegisteredPlayer(interaction.user.id);
    if (!player) return interaction.reply({ content: 'You are not registered yet. Use `/register` first.', ephemeral: true });
    await interaction.deferReply({ ephemeral: true });
    player.prefixEnabled = !player.prefixEnabled;
    saveDatabase();
    const member = await getGuildMember(interaction, interaction.user.id);
    const result = member ? await syncPlayer(member, player) : null;
    return interaction.editReply({ content: `✅ ELO nickname prefix **${player.prefixEnabled ? 'enabled' : 'disabled'}**.${syncMessage(result)}` });
  }

  if (command === 'update') {
    const player = getRegisteredPlayer(interaction.user.id);
    if (!player) return interaction.reply({ content: 'You are not registered yet. Use `/register` first.', ephemeral: true });
    await interaction.deferReply({ ephemeral: true });
    const member = await getGuildMember(interaction, interaction.user.id);
    if (!member) return interaction.editReply({ content: 'I could not find your member record in this server.' });
    const result = await syncPlayer(member, player);
    return interaction.editReply({ content: `✅ Your profile has been synchronized.${syncMessage(result)}` });
  }

  if (command === 'elo') {
    const subcommand = interaction.options.getSubcommand();
    if (subcommand === 'view') {
      const user = interaction.options.getUser('user') || interaction.user;
      const player = getRegisteredPlayer(user.id);
      if (!player) return interaction.reply({ content: `${user.username} is not registered.`, ephemeral: true });
      return interaction.reply({ embeds: [statsEmbed(user, player)], ephemeral: true, allowedMentions: { parse: [] } });
    }

    if (!isAdmin(interaction)) {
      return interaction.reply({ content: 'You need **Manage Server** permission to change player ELO.', ephemeral: true });
    }

    const user = interaction.options.getUser('user', true);
    const player = getRegisteredPlayer(user.id);
    if (!player) return interaction.reply({ content: 'That player is not registered. They must use `/register` first.', ephemeral: true });
    await interaction.deferReply({ ephemeral: true });

    const action = subcommand;
    const amount = interaction.options.getInteger('amount', true);
    const reason = interaction.options.getString('reason') || `Admin ${action}`;
    const before = player.elo;
    if (action === 'set') player.elo = amount;
    if (action === 'add') player.elo += amount;
    if (action === 'remove') player.elo = Math.max(0, player.elo - amount);
    recordEloChange(player, before, player.elo, interaction.user.id, reason);
    saveDatabase();

    const member = await getGuildMember(interaction, user.id);
    const result = member ? await syncPlayer(member, player) : null;
    const rank = getRank(player.elo);
    return interaction.editReply({
      content: `✅ Updated **${user.username}**: **${before} → ${player.elo} ELO** (${rank.name}).\nReason: ${reason}${syncMessage(result)}`,
      allowedMentions: { parse: [] }
    });
  }

  if (command === 'info') {
    const user = interaction.options.getUser('user') || interaction.user;
    const player = getRegisteredPlayer(user.id);
    if (!player) return interaction.reply({ content: `${user.username} is not registered.`, ephemeral: true });
    return interaction.reply({ embeds: [statsEmbed(user, player)], allowedMentions: { parse: [] } });
  }

  if (command === 'leaderboard') {
    const category = interaction.options.getString('category', true);
    const players = Object.values(db.players);
    const score = (player) => {
      if (category === 'winrate') return player.games > 0 ? (player.wins / player.games) * 100 : 0;
      return Number(player[category] || 0);
    };
    players.sort((a, b) => score(b) - score(a) || b.elo - a.elo);
    const top = players.slice(0, 10);
    if (!top.length) return interaction.reply({ content: 'There are no registered players yet.' });
    const lines = top.map((player, index) => {
      const value = category === 'winrate' ? `${score(player).toFixed(1)}%` : String(score(player));
      return `**${index + 1}.** <@${player.userId}> — **${value}**`;
    });
    const label = { elo: 'ELO', wins: 'Wins', losses: 'Losses', games: 'Games', winrate: 'Win Rate' }[category];
    const embed = new EmbedBuilder().setColor(BLUE).setTitle(`${label} Leaderboard`).setDescription(lines.join('\n'));
    return interaction.reply({ embeds: [embed], allowedMentions: { parse: [] } });
  }

  if (command === 'ranks') {
    return interaction.reply({ embeds: [makeRanksEmbed()], allowedMentions: { parse: [] } });
  }

  if (command === 'rules') {
    return interaction.reply({ embeds: [makeRulesEmbed()] });
  }

  if (command === 'rulesadmin') {
    if (!isAdmin(interaction)) return interaction.reply({ content: 'You need **Manage Server** permission to configure season rules.', ephemeral: true });
    const subcommand = interaction.options.getSubcommand();
    if (subcommand === 'reset') {
      db.rules = structuredClone(DEFAULT_RULES);
      saveDatabase();
      return interaction.reply({ content: '✅ Season rules have been restored to the defaults from your screenshots.', ephemeral: true });
    }

    const category = interaction.options.getString('category', true);
    const item = interaction.options.getString('item', true).trim();
    if (!item) return interaction.reply({ content: 'The item cannot be empty.', ephemeral: true });
    db.rules[category] ??= [];

    if (subcommand === 'add') {
      const exists = db.rules[category].some((entry) => entry.toLowerCase() === item.toLowerCase());
      if (exists) return interaction.reply({ content: 'That item is already in this category.', ephemeral: true });
      if (db.rules[category].length >= 25) return interaction.reply({ content: 'That category already has 25 items. Remove an item before adding another.', ephemeral: true });
      db.rules[category].push(item);
      saveDatabase();
      return interaction.reply({ content: `✅ Added **${item}** to **${RULE_CATEGORIES[category].title}**.`, ephemeral: true });
    }

    const index = db.rules[category].findIndex((entry) => entry.toLowerCase() === item.toLowerCase());
    if (index === -1) return interaction.reply({ content: 'I could not find that item in the selected category.', ephemeral: true });
    const [removed] = db.rules[category].splice(index, 1);
    saveDatabase();
    return interaction.reply({ content: `✅ Removed **${removed}** from **${RULE_CATEGORIES[category].title}**.`, ephemeral: true });
  }

  if (command === 'submit') {
    const player = getRegisteredPlayer(interaction.user.id);
    if (!player) return interaction.reply({ content: 'Register first using `/register username:` before submitting a match.', ephemeral: true });
    const attachment = interaction.options.getAttachment('image', true);
    const isImage = (attachment.contentType || '').startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(attachment.name || '');
    if (!isImage) return interaction.reply({ content: 'Please attach an image file (PNG, JPG, WEBP, or GIF).', ephemeral: true });
    if (attachment.size > 10 * 1024 * 1024) return interaction.reply({ content: 'The screenshot must be 10 MB or smaller.', ephemeral: true });
    const id = db.nextSubmissionId++;
    db.submissions[String(id)] = {
      id,
      userId: interaction.user.id,
      imageUrl: attachment.url,
      attachmentName: attachment.name,
      submittedAt: new Date().toISOString(),
      status: 'pending'
    };
    saveDatabase();
    return interaction.reply({ content: `✅ Match screenshot submitted for staff review. Your submission ID is **#${id}**. Staff will review it before ELO is changed.`, ephemeral: true });
  }

  if (command === 'submissions') {
    if (!isAdmin(interaction)) return interaction.reply({ content: 'You need **Manage Server** permission to review submissions.', ephemeral: true });
    const subcommand = interaction.options.getSubcommand();
    if (subcommand === 'list') {
      const pending = Object.values(db.submissions).filter((submission) => submission.status === 'pending').sort((a, b) => a.id - b.id);
      if (!pending.length) return interaction.reply({ content: 'There are no pending match submissions.', ephemeral: true });
      const lines = pending.slice(0, 10).map((submission) => {
        const timestamp = Math.floor(new Date(submission.submittedAt).getTime() / 1000);
        return `**#${submission.id}** • <@${submission.userId}> • <t:${timestamp}:R> • [Screenshot](${submission.imageUrl})`;
      });
      return interaction.reply({ content: `**Pending submissions (${pending.length})**\n${lines.join('\n')}`, ephemeral: true, allowedMentions: { parse: [] } });
    }

    const id = interaction.options.getInteger('id', true);
    const submission = db.submissions[String(id)];
    if (!submission) return interaction.reply({ content: `Submission #${id} does not exist.`, ephemeral: true });
    if (submission.status !== 'pending') return interaction.reply({ content: `Submission #${id} has already been ${submission.status}.`, ephemeral: true });

    if (subcommand === 'reject') {
      const reason = interaction.options.getString('reason') || 'No reason provided';
      submission.status = 'rejected';
      submission.reviewedAt = new Date().toISOString();
      submission.reviewedBy = interaction.user.id;
      submission.reviewReason = reason;
      saveDatabase();
      return interaction.reply({ content: `❌ Submission **#${id}** rejected. Reason: ${reason}`, ephemeral: true });
    }

    const winner = interaction.options.getUser('winner', true);
    const loser = interaction.options.getUser('loser', true);
    const mvp = interaction.options.getUser('mvp');
    if (winner.id === loser.id) return interaction.reply({ content: 'Winner and loser must be two different players.', ephemeral: true });
    if (mvp && mvp.id !== winner.id) return interaction.reply({ content: 'For this ELO system, the MVP must be the winning player.', ephemeral: true });
    const winnerPlayer = getRegisteredPlayer(winner.id);
    const loserPlayer = getRegisteredPlayer(loser.id);
    if (!winnerPlayer || !loserPlayer) return interaction.reply({ content: 'Both winner and loser must be registered before a match can be approved.', ephemeral: true });
    await interaction.deferReply({ ephemeral: true });

    const winnerRank = getRank(winnerPlayer.elo);
    const loserRank = getRank(loserPlayer.elo);
    const winnerBefore = winnerPlayer.elo;
    const loserBefore = loserPlayer.elo;
    const winGain = winnerRank.win + (mvp ? winnerRank.mvp : 0);
    const lossAmount = loserRank.loss;

    winnerPlayer.elo += winGain;
    loserPlayer.elo = Math.max(0, loserPlayer.elo - lossAmount);
    winnerPlayer.wins = (winnerPlayer.wins || 0) + 1;
    loserPlayer.losses = (loserPlayer.losses || 0) + 1;
    winnerPlayer.games = (winnerPlayer.games || 0) + 1;
    loserPlayer.games = (loserPlayer.games || 0) + 1;
    if (mvp) winnerPlayer.mvps = (winnerPlayer.mvps || 0) + 1;

    const gameId = db.nextGameId++;
    const game = {
      id: gameId,
      winnerId: winner.id,
      loserId: loser.id,
      mvpId: mvp?.id || null,
      winnerBefore,
      winnerAfter: winnerPlayer.elo,
      loserBefore,
      loserAfter: loserPlayer.elo,
      submissionId: id,
      proofUrl: submission.imageUrl,
      playedAt: new Date().toISOString(),
      approvedBy: interaction.user.id
    };
    db.games.unshift(game);
    db.games = db.games.slice(0, 500);
    recordEloChange(winnerPlayer, winnerBefore, winnerPlayer.elo, interaction.user.id, `Win in game #${gameId}${mvp ? ' (MVP)' : ''}`);
    recordEloChange(loserPlayer, loserBefore, loserPlayer.elo, interaction.user.id, `Loss in game #${gameId}`);
    submission.status = 'approved';
    submission.reviewedAt = new Date().toISOString();
    submission.reviewedBy = interaction.user.id;
    submission.gameId = gameId;
    saveDatabase();

    const [winnerMember, loserMember] = await Promise.all([
      getGuildMember(interaction, winner.id),
      getGuildMember(interaction, loser.id)
    ]);
    const [winnerSync, loserSync] = await Promise.all([
      winnerMember ? syncPlayer(winnerMember, winnerPlayer) : null,
      loserMember ? syncPlayer(loserMember, loserPlayer) : null
    ]);
    const winnerNewRank = getRank(winnerPlayer.elo);
    const loserNewRank = getRank(loserPlayer.elo);
    const warnings = [...(winnerSync?.warnings || []), ...(loserSync?.warnings || [])];
    const embed = new EmbedBuilder()
      .setColor(GREEN)
      .setTitle(`Match #${gameId} Approved`)
      .addFields(
        { name: 'Winner', value: `<@${winner.id}> — ${winnerBefore} → **${winnerPlayer.elo}** (+${winGain}) · ${winnerNewRank.name}`, inline: false },
        { name: 'Loser', value: `<@${loser.id}> — ${loserBefore} → **${loserPlayer.elo}** (-${Math.min(lossAmount, loserBefore)}) · ${loserNewRank.name}`, inline: false },
        { name: 'MVP', value: mvp ? `<@${mvp.id}> (+${winnerRank.mvp} bonus)` : 'No MVP selected', inline: true },
        { name: 'Proof', value: `[Open submitted screenshot](${submission.imageUrl})`, inline: true }
      );
    if (warnings.length) embed.addFields({ name: 'Synchronization warnings', value: warnings.slice(0, 5).map((warning) => `• ${warning}`).join('\n').slice(0, 1024) });
    return interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
  }

  if (command === 'history') {
    const user = interaction.options.getUser('user') || interaction.user;
    const player = getRegisteredPlayer(user.id);
    if (!player) return interaction.reply({ content: `${user.username} is not registered.`, ephemeral: true });
    const games = db.games.filter((game) => game.winnerId === user.id || game.loserId === user.id).slice(0, 10);
    if (!games.length) return interaction.reply({ content: `No approved matches found for **${player.minecraftName}** yet.`, ephemeral: true });
    const lines = games.map((game) => {
      const won = game.winnerId === user.id;
      const opponentId = won ? game.loserId : game.winnerId;
      const before = won ? game.winnerBefore : game.loserBefore;
      const after = won ? game.winnerAfter : game.loserAfter;
      const change = after - before;
      return `**#${game.id}** ${won ? '✅ Win' : '❌ Loss'} vs <@${opponentId}> · ${before} → ${after} (${change >= 0 ? '+' : ''}${change})`;
    });
    const embed = new EmbedBuilder().setColor(BLUE).setTitle(`${player.minecraftName} — Recent Matches`).setDescription(lines.join('\n'));
    return interaction.reply({ embeds: [embed], ephemeral: true, allowedMentions: { parse: [] } });
  }

  if (command === 'game') {
    const id = interaction.options.getInteger('id', true);
    const game = db.games.find((entry) => entry.id === id);
    if (!game) return interaction.reply({ content: `Game #${id} was not found.`, ephemeral: true });
    const embed = new EmbedBuilder()
      .setColor(BLUE)
      .setTitle(`Ranked Bedwars Game #${id}`)
      .addFields(
        { name: 'Winner', value: `<@${game.winnerId}> · ${game.winnerBefore} → ${game.winnerAfter}`, inline: false },
        { name: 'Loser', value: `<@${game.loserId}> · ${game.loserBefore} → ${game.loserAfter}`, inline: false },
        { name: 'MVP', value: game.mvpId ? `<@${game.mvpId}>` : 'None', inline: true },
        { name: 'Played', value: `<t:${Math.floor(new Date(game.playedAt).getTime() / 1000)}:F>`, inline: true },
        { name: 'Proof', value: game.proofUrl ? `[Open screenshot](${game.proofUrl})` : 'Not attached', inline: true }
      );
    return interaction.reply({ embeds: [embed], allowedMentions: { parse: [] } });
  }

  if (command === 'queuestats') {
    const registered = Object.keys(db.players).length;
    const pending = Object.values(db.submissions).filter((submission) => submission.status === 'pending').length;
    const embed = new EmbedBuilder()
      .setColor(BLUE)
      .setTitle('Ranked Bedwars Statistics')
      .addFields(
        { name: 'Registered Players', value: String(registered), inline: true },
        { name: 'Approved Matches', value: String(db.games.length), inline: true },
        { name: 'Pending Submissions', value: String(pending), inline: true }
      );
    return interaction.reply({ embeds: [embed] });
  }

  if (command === 'guide') {
    const embed = new EmbedBuilder()
      .setColor(BLUE)
      .setTitle('Ranked Bedwars Bot Guide')
      .setDescription('Commands available in this private server.')
      .addFields(
        { name: 'Registration & Nicknames', value: '`/register username` — register and receive Coal with `[0]` prefix.\n`/nick username` — change linked Minecraft name.\n`/removenick` — reset nickname and disable prefix.\n`/toggleprefix` — toggle `[ELO]` prefix.\n`/update` — sync your rank and nickname.' },
        { name: 'ELO & Player Stats', value: '`/elo view [user]` — view ELO.\n`/elo set user amount` — set ELO (staff).\n`/elo add user amount` — add ELO (staff).\n`/elo remove user amount` — remove ELO (staff).\n`/info [user]` — profile.\n`/leaderboard category` — leaderboard.\n`/ranks` — rank thresholds and match rewards.\n`/history [user]` and `/game id` — match history.' },
        { name: 'Matches', value: '`/submit image` — submit match proof.\n`/submissions list` — list pending proofs (staff).\n`/submissions approve` — approve a result and award ELO (staff).\n`/submissions reject` — reject a proof (staff).' },
        { name: 'Season Rules', value: '`/rules` — view season rules.\n`/rulesadmin add` — add a rule (staff).\n`/rulesadmin remove` — remove a rule (staff).\n`/rulesadmin reset` — restore screenshot defaults (staff).' }
      );
    return interaction.reply({ embeds: [embed], ephemeral: true });
  }

  return interaction.reply({ content: 'This command is not implemented.', ephemeral: true });
}

module.exports = { runCommand, isAdmin };
