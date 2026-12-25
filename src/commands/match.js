const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const store = require('../store');
const embeds = require('../embeds');
const matches = require('../match');
const { revertResult } = require('../scoring');
const { syncMember } = require('../members');
const { isStaff, respond, fail, defer, memberOf } = require('../util');

const staffOnly = (builder) => builder.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
const gameOption = (o) => o.setName('game').setDescription('Game number.').setMinValue(1).setRequired(true);
const NO_PERMISSION = 'You need the **Manage Server** permission to use this.';

module.exports = [
  {
    data: new SlashCommandBuilder()
      .setName('upload')
      .setDescription('Upload your match screenshot (inside your game thread).')
      .addAttachmentOption((o) => o.setName('screenshot').setDescription('Screenshot of the win message.').setRequired(true))
      .addIntegerOption((o) => o.setName('winner').setDescription('Only needed if the screenshot cannot be read.')
        .addChoices({ name: 'Team 1', value: 1 }, { name: 'Team 2', value: 2 }))
      .addUserOption((o) => o.setName('mvp').setDescription('MVP (on the winning team).')),
    execute: (i) => matches.upload(i, {
      file: i.options.getAttachment('screenshot', true),
      winner: i.options.getInteger('winner'),
      mvpId: i.options.getUser('mvp')?.id || null
    })
  },
  {
    data: staffOnly(new SlashCommandBuilder().setName('cancelgame').setDescription('Cancel a running game without changing ELO.'))
      .addIntegerOption(gameOption),
    async execute(i) {
      if (!isStaff(i)) return fail(i, NO_PERMISSION);
      const id = i.options.getInteger('game', true);
      await defer(i, true);
      const done = await matches.cancelMatch(i.guild, id);
      // If the command was run inside the deleted thread there is nowhere left to reply.
      return respond(i, done ? embeds.success(`Game #${id} cancelled.`) : embeds.error(`Game #${id} is not running.`)).catch(() => {});
    }
  },
  {
    data: staffOnly(new SlashCommandBuilder().setName('voidgame').setDescription('Undo the ELO from a wrongly reported game.'))
      .addIntegerOption(gameOption),
    async execute(i) {
      if (!isStaff(i)) return fail(i, NO_PERMISSION);
      const id = i.options.getInteger('game', true);
      const game = store.db.games.find((g) => g.id === id);
      if (!game?.changes) return fail(i, `Game #${id} does not exist.`);
      if (game.voided) return fail(i, `Game #${id} is already voided.`);
      await defer(i);
      revertResult(game, i.user.id);
      for (const userId of Object.keys(game.changes)) {
        const player = store.getPlayer(userId);
        const member = player && await memberOf(i, userId);
        if (member) await syncMember(member, player);
      }
      return respond(i, embeds.success(`Game #${id} voided. ELO and stats have been restored.`));
    }
  }
];
