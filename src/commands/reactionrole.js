const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const store = require('../store');
const embeds = require('../embeds');
const { ENTRIES, emojiText, findRole, panelPayload } = require('../reactionRoles');
const { isAdmin, respond, fail, defer } = require('../util');

module.exports = [
  {
    data: new SlashCommandBuilder()
      .setName('reaction-role')
      .setDescription('Post the get-roles reaction panel.')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .addChannelOption((o) => o.setName('channel').setDescription('Where to post it. Defaults to this channel.')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),
    async execute(i) {
      if (!isAdmin(i)) return fail(i, 'You do not have permission to use this.');
      await defer(i, true);

      const picked = i.options.getChannel('channel');
      const channel = await i.guild.channels.fetch(picked?.id || i.channelId).catch(() => null);
      if (!channel?.isTextBased()) return respond(i, embeds.error('I could not find that channel.'));

      const warnings = [];
      for (const entry of ENTRIES) {
        if (!findRole(i.guild, entry)) warnings.push(`I could not find the **${entry.name}** role. Create it or set its ID in \`src/reactionRoles.js\`.`);
      }

      let message;
      try {
        message = await channel.send(panelPayload(i.guild));
      } catch (error) {
        return respond(i, embeds.error(`I could not post in <#${channel.id}>. I need View Channel, Send Messages, Embed Links and Attach Files there.`));
      }

      for (const entry of ENTRIES) {
        try {
          await message.react(emojiText(entry));
        } catch (error) {
          warnings.push(`I could not add ${emojiText(entry)}. I need Add Reactions, Read Message History and Use External Emojis.`);
        }
      }

      store.db.reactionPanels[message.id] = { channelId: channel.id, createdAt: new Date().toISOString() };
      store.save();

      const lines = [`The panel is live in <#${channel.id}>. [Jump to it](${message.url})`];
      if (warnings.length) lines.push('', ...new Set(warnings));
      return respond(i, embeds.success(lines.join('\n')));
    }
  }
];
