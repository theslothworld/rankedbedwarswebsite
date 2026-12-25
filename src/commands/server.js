const { SlashCommandBuilder } = require('discord.js');
const store = require('../store');
const embeds = require('../embeds');
const { respond } = require('../util');

module.exports = [
  {
    data: new SlashCommandBuilder().setName('rules').setDescription('Bring up the season rules.'),
    execute: (i) => respond(i, embeds.rules(store.db))
  },
  {
    data: new SlashCommandBuilder().setName('guide').setDescription('Bring up the bot guide.'),
    execute: (i) => respond(i, embeds.guide())
  }
];
