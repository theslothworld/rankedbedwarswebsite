const { SlashCommandBuilder } = require('discord.js');
const { db, getPlayer } = require('../store');
const embeds = require('../embeds');
const { respond, fail, nameOf } = require('../util');

const userOption = (o) => o.setName('user').setDescription('Defaults to you.');
const targetPlayer = (i) => {
  const user = i.options.getUser('user') || i.user;
  const player = getPlayer(user.id);
  if (!player) fail(i, user.id === i.user.id ? 'You are not registered yet. Use `/register` first.' : `**${user.username}** is not registered.`);
  return player && { user, player };
};

module.exports = [
  {
    data: new SlashCommandBuilder().setName('info').setDescription('Bring up a player\'s info card.').addUserOption(userOption),
    execute(i) {
      const target = targetPlayer(i);
      if (target) return respond(i, embeds.info(target.user, target.player));
    }
  },
  {
    data: new SlashCommandBuilder()
      .setName('leaderboard')
      .setDescription('View leaderboards for any stat.')
      .addStringOption((o) => o.setName('category').setDescription('Stat to rank by.').setRequired(true).addChoices(
        { name: 'ELO', value: 'elo' }, { name: 'Wins', value: 'wins' }, { name: 'Losses', value: 'losses' },
        { name: 'Games', value: 'games' }, { name: 'Win Rate', value: 'winrate' })),
    execute(i) {
      const category = i.options.getString('category', true);
      const score = (p) => (category === 'winrate' ? (p.games ? p.wins / p.games : 0) : p[category] || 0);
      const top = Object.values(db.players).sort((a, b) => score(b) - score(a) || b.elo - a.elo).slice(0, 10);
      if (!top.length) return fail(i, 'Nobody is registered yet.');
      return respond(i, embeds.leaderboard(category, top));
    }
  },
  {
    data: new SlashCommandBuilder().setName('ranks').setDescription('Bring up rank info.'),
    execute: (i) => respond(i, embeds.ranks())
  },
  {
    data: new SlashCommandBuilder().setName('games').setDescription('View a player\'s game history.').addUserOption(userOption),
    execute(i) {
      const target = targetPlayer(i);
      if (!target) return;
      const mine = db.games.filter((g) => g.winnerId === target.user.id || g.loserId === target.user.id).slice(0, 10);
      if (!mine.length) return fail(i, `No games found for **${target.player.minecraftName}**.`);
      return respond(i, embeds.embed(embeds.gameLines(mine, target.user.id, nameOf).join('\n')).setTitle(`${target.player.minecraftName} · Games`));
    }
  },
  {
    data: new SlashCommandBuilder()
      .setName('game')
      .setDescription('View the teams and results of a specific game.')
      .addIntegerOption((o) => o.setName('id').setDescription('Game ID.').setMinValue(1).setRequired(true)),
    execute(i) {
      const id = i.options.getInteger('id', true);
      const game = db.games.find((g) => g.id === id);
      return game ? respond(i, embeds.game(game, nameOf)) : fail(i, `Game #${id} does not exist.`);
    }
  },
  {
    data: new SlashCommandBuilder().setName('history').setDescription('Lists a player\'s recent ELO changes.').addUserOption(userOption),
    execute(i) {
      const target = targetPlayer(i);
      if (!target) return;
      if (!target.player.eloChanges?.length) return fail(i, `No ELO changes recorded for **${target.player.minecraftName}**.`);
      return respond(i, embeds.eloHistory(target.player));
    }
  },
  {
    data: new SlashCommandBuilder().setName('queuestats').setDescription('Quickly list the totals of the server.'),
    execute(i) {
      const pending = Object.values(db.submissions).filter((s) => s.status === 'pending').length;
      return respond(i, embeds.embed([
        `**Registered players:** ${Object.keys(db.players).length}`,
        `**Games played:** ${db.games.length}`,
        `**Pending screenshots:** ${pending}`
      ].join('\n')).setTitle('Queue Stats'));
    }
  }
];
