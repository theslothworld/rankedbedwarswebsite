const { SlashCommandBuilder } = require('discord.js');
const store = require('../store');
const embeds = require('../embeds');
const { syncMember } = require('../members');
const { match } = require('../config');
const { EPHEMERAL, NO_PING, validName, respond, fail, defer, memberOf, requirePlayer } = require('../util');

const usernameOption = (o, text) => o.setName('username').setDescription(text).setRequired(true).setMinLength(1).setMaxLength(16);
const INVALID = 'Invalid username. Use 1-16 characters: letters, numbers and underscores.';

// Shows sync problems only to the person who ran the command.
const warn = (i, result) => result?.warnings.length
  ? i.followUp({ embeds: [embeds.error(result.warnings.join('\n'))], flags: EPHEMERAL })
  : null;

module.exports = [
  {
    data: new SlashCommandBuilder()
      .setName('register')
      .setDescription('Link your Minecraft account and join Ranked Bedwars.')
      .addStringOption((o) => usernameOption(o, 'Your Minecraft username.')),
    async execute(i) {
      const no = (text) => fail(i, `Couldn't register: ${text}`);
      if (i.channelId !== match.registerChannelId) return no(`use \`/register\` in <#${match.registerChannelId}>.`);
      const name = i.options.getString('username', true).trim();
      if (!validName(name)) return no('use 1-16 characters: letters, numbers and underscores.');
      const existing = store.getPlayer(i.user.id);
      if (existing) return no(`you are already registered as **${existing.minecraftName}**. Use \`/nick\` to change it.`);
      if (store.findByName(name)) return no(`**${name}** is already linked to another account.`);

      const player = store.createPlayer(i.user.id, name);
      await defer(i);
      const member = await memberOf(i);
      const result = member ? await syncMember(member, player) : null;
      await i.editReply({ embeds: [embeds.registered(player)], allowedMentions: NO_PING });
      await warn(i, result);
    }
  },
  {
    data: new SlashCommandBuilder()
      .setName('nick')
      .setDescription('Change the Minecraft username linked to your account.')
      .addStringOption((o) => usernameOption(o, 'Your new Minecraft username.')),
    async execute(i) {
      const name = i.options.getString('username', true).trim();
      if (!validName(name)) return fail(i, INVALID);
      const player = requirePlayer(i);
      if (!player) return;
      if (store.findByName(name, i.user.id)) return fail(i, `**${name}** is already linked to another account.`);

      await defer(i, true);
      store.renamePlayer(player, name);
      player.manageNick = true;
      const member = await memberOf(i);
      const result = member ? await syncMember(member, player) : null;
      await respond(i, embeds.success(`Your linked username is now **${name}**.`));
      await warn(i, result);
    }
  },
  {
    data: new SlashCommandBuilder().setName('removenick').setDescription('Reset your nickname.'),
    async execute(i) {
      const player = requirePlayer(i);
      if (!player) return;
      await defer(i, true);
      player.manageNick = false;
      store.save();
      const member = await memberOf(i);
      const result = member ? await syncMember(member, player, { clearNick: true }) : null;
      await respond(i, embeds.success('Your nickname has been reset. Use `/toggleprefix` to get it back.'));
      await warn(i, result);
    }
  },
  {
    data: new SlashCommandBuilder().setName('toggleprefix').setDescription('Remove the ELO from your Discord name.'),
    async execute(i) {
      const player = requirePlayer(i);
      if (!player) return;
      await defer(i, true);
      player.prefixEnabled = player.manageNick === false ? true : player.prefixEnabled === false;
      player.manageNick = true;
      store.save();
      const member = await memberOf(i);
      const result = member ? await syncMember(member, player) : null;
      await respond(i, embeds.success(player.prefixEnabled ? 'Your ELO is now shown in your name.' : 'Your ELO has been removed from your name.'));
      await warn(i, result);
    }
  },
  {
    data: new SlashCommandBuilder().setName('update').setDescription('Sync your roles with your stats.'),
    async execute(i) {
      const player = requirePlayer(i);
      if (!player) return;
      await defer(i, true);
      const member = await memberOf(i);
      if (!member) return fail(i, 'I could not find you in this server.');
      const result = await syncMember(member, player);
      await respond(i, result.warnings.length ? embeds.error(result.warnings.join('\n')) : embeds.success('Your roles and nickname are up to date.'));
    }
  }
];
