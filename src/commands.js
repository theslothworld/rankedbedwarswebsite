const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const categoryChoices = [
  { name: 'Allowed All Game', value: 'all' },
  { name: 'Allowed after Emerald II', value: 'emerald' },
  { name: 'Allowed after Bed Break', value: 'bedbreak' },
  { name: 'Not Allowed', value: 'banned' }
];

const commands = [
  new SlashCommandBuilder()
    .setName('register')
    .setDescription('Register your Minecraft username for Ranked Bedwars.')
    .addStringOption((option) => option.setName('username').setDescription('Your Minecraft Java username.').setRequired(true).setMinLength(1).setMaxLength(16)),

  new SlashCommandBuilder()
    .setName('nick')
    .setDescription('Change the Minecraft username linked to your Discord account.')
    .addStringOption((option) => option.setName('username').setDescription('Your new Minecraft username.').setRequired(true).setMinLength(1).setMaxLength(16)),

  new SlashCommandBuilder()
    .setName('removenick')
    .setDescription('Reset your server nickname and turn off the ELO prefix.'),

  new SlashCommandBuilder()
    .setName('toggleprefix')
    .setDescription('Turn your [ELO] nickname prefix on or off.'),

  new SlashCommandBuilder()
    .setName('update')
    .setDescription('Synchronize your rank role and nickname with your current ELO.'),

  new SlashCommandBuilder()
    .setName('elo')
    .setDescription('View or manage a registered player\'s ELO.')
    .addSubcommand((subcommand) => subcommand
      .setName('view')
      .setDescription('View a player\'s current ELO and rank.')
      .addUserOption((option) => option.setName('user').setDescription('Player to check. Defaults to you.').setRequired(false)))
    .addSubcommand((subcommand) => subcommand
      .setName('set')
      .setDescription('Set a player\'s ELO to an exact value (admin only).')
      .addUserOption((option) => option.setName('user').setDescription('Player whose ELO will be changed.').setRequired(true))
      .addIntegerOption((option) => option.setName('amount').setDescription('New ELO amount.').setMinValue(0).setMaxValue(1000000).setRequired(true))
      .addStringOption((option) => option.setName('reason').setDescription('Reason for this adjustment.').setMaxLength(200).setRequired(false)))
    .addSubcommand((subcommand) => subcommand
      .setName('add')
      .setDescription('Add ELO to a player (admin only).')
      .addUserOption((option) => option.setName('user').setDescription('Player receiving ELO.').setRequired(true))
      .addIntegerOption((option) => option.setName('amount').setDescription('Amount to add.').setMinValue(1).setMaxValue(1000000).setRequired(true))
      .addStringOption((option) => option.setName('reason').setDescription('Reason for this adjustment.').setMaxLength(200).setRequired(false)))
    .addSubcommand((subcommand) => subcommand
      .setName('remove')
      .setDescription('Remove ELO from a player (admin only).')
      .addUserOption((option) => option.setName('user').setDescription('Player losing ELO.').setRequired(true))
      .addIntegerOption((option) => option.setName('amount').setDescription('Amount to remove.').setMinValue(1).setMaxValue(1000000).setRequired(true))
      .addStringOption((option) => option.setName('reason').setDescription('Reason for this adjustment.').setMaxLength(200).setRequired(false))),

  new SlashCommandBuilder()
    .setName('info')
    .setDescription('View a player\'s Ranked Bedwars profile.')
    .addUserOption((option) => option.setName('user').setDescription('Player to view. Defaults to you.').setRequired(false)),

  new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('View the Ranked Bedwars leaderboard.')
    .addStringOption((option) => option.setName('category').setDescription('Statistic to rank players by.').setRequired(true)
      .addChoices(
        { name: 'ELO', value: 'elo' },
        { name: 'Wins', value: 'wins' },
        { name: 'Losses', value: 'losses' },
        { name: 'Games', value: 'games' },
        { name: 'Win Rate', value: 'winrate' }
      )),

  new SlashCommandBuilder()
    .setName('ranks')
    .setDescription('View all Ranked Bedwars ranks and their ELO rewards.'),

  new SlashCommandBuilder()
    .setName('rules')
    .setDescription('View the current Ranked Bedwars season rules.'),

  new SlashCommandBuilder()
    .setName('rulesadmin')
    .setDescription('Configure the Ranked Bedwars season rules (Manage Server required).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((subcommand) => subcommand
      .setName('add')
      .setDescription('Add an item to a season-rule category.')
      .addStringOption((option) => option.setName('category').setDescription('Rule category.').setRequired(true).addChoices(...categoryChoices))
      .addStringOption((option) => option.setName('item').setDescription('Item or rule to add.').setRequired(true).setMaxLength(100)))
    .addSubcommand((subcommand) => subcommand
      .setName('remove')
      .setDescription('Remove an item from a season-rule category.')
      .addStringOption((option) => option.setName('category').setDescription('Rule category.').setRequired(true).addChoices(...categoryChoices))
      .addStringOption((option) => option.setName('item').setDescription('Item to remove.').setRequired(true).setMaxLength(100)))
    .addSubcommand((subcommand) => subcommand
      .setName('reset')
      .setDescription('Restore the default season rules from the provided screenshots.')),

  new SlashCommandBuilder()
    .setName('submit')
    .setDescription('Submit a match screenshot for staff review.')
    .addAttachmentOption((option) => option.setName('image').setDescription('Screenshot showing the completed match.').setRequired(true)),

  new SlashCommandBuilder()
    .setName('submissions')
    .setDescription('Review submitted match screenshots (Manage Server required).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((subcommand) => subcommand
      .setName('list')
      .setDescription('List pending match submissions.'))
    .addSubcommand((subcommand) => subcommand
      .setName('approve')
      .setDescription('Approve a match and automatically update both players\' ELO.')
      .addIntegerOption((option) => option.setName('id').setDescription('Submission ID.').setMinValue(1).setRequired(true))
      .addUserOption((option) => option.setName('winner').setDescription('Winner of the match.').setRequired(true))
      .addUserOption((option) => option.setName('loser').setDescription('Loser of the match.').setRequired(true))
      .addUserOption((option) => option.setName('mvp').setDescription('MVP (optional; must be the winner).').setRequired(false)))
    .addSubcommand((subcommand) => subcommand
      .setName('reject')
      .setDescription('Reject a pending match submission.')
      .addIntegerOption((option) => option.setName('id').setDescription('Submission ID.').setMinValue(1).setRequired(true))
      .addStringOption((option) => option.setName('reason').setDescription('Reason for rejection.').setMaxLength(200).setRequired(false))),

  new SlashCommandBuilder()
    .setName('history')
    .setDescription('View a player\'s recent approved match history.')
    .addUserOption((option) => option.setName('user').setDescription('Player to view. Defaults to you.').setRequired(false)),

  new SlashCommandBuilder()
    .setName('game')
    .setDescription('View an approved match by its game ID.')
    .addIntegerOption((option) => option.setName('id').setDescription('Game ID.').setMinValue(1).setRequired(true)),

  new SlashCommandBuilder()
    .setName('queuestats')
    .setDescription('View registered-player, match, and pending-submission totals.'),

  new SlashCommandBuilder()
    .setName('guide')
    .setDescription('Show the bot command guide.')
].map((command) => command.toJSON());

module.exports = commands;
