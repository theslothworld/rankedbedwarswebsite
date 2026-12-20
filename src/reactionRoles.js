const fs = require('node:fs');
const { EmbedBuilder, AttachmentBuilder } = require('discord.js');
const { colors, guildId, paths } = require('./config');
const store = require('./store');

// roleId: paste the role's ID here to pin it. While it is null the bot finds the role by its name.
const ENTRIES = [
  { name: 'Updates', roleId: null, emojiName: 'rbw_role_updates', emojiId: '1584118229872156683', channelId: '1583539018547601609' },
  { name: 'Events', roleId: null, emojiName: 'rbw_role_events', emojiId: '1584118279868391557', channelId: '1583538993444815099' },
  { name: 'Polls', roleId: null, emojiName: 'rbw_role_polls', emojiId: '1584118263191830651', channelId: '1583539105134813214' },
  { name: 'Media', roleId: null, emojiName: 'rbw_role_media', emojiId: '1584118333824045086', channelId: '1583541084766609529' },
  { name: 'Giveaways', roleId: null, emojiName: 'rbw_role_giveaways', emojiId: '1584118295030927431', channelId: '1583539074457665717' }
];

const emojiText = (entry) => `<:${entry.emojiName}:${entry.emojiId}>`;

function findRole(guild, entry) {
  return (entry.roleId && guild.roles.cache.get(entry.roleId))
    || guild.roles.cache.find((role) => role.name.toLowerCase() === entry.name.toLowerCase())
    || null;
}

function panelPayload(guild) {
  const lines = ENTRIES.map((entry) => {
    const role = findRole(guild, entry);
    return `${emojiText(entry)} ${role ? `<@&${role.id}>` : `**@${entry.name}**`} for ${entry.name} in <#${entry.channelId}>`;
  });
  const embed = new EmbedBuilder()
    .setColor(colors.main)
    .setTitle('Select what you want to get pinged for here!')
    .setDescription(['Simply add or remove the reaction to add or remove the role.', '', ...lines].join('\n'));

  const files = [];
  if (fs.existsSync(paths.reactionImage)) {
    files.push(new AttachmentBuilder(paths.reactionImage, { name: 'get_roles.png' }));
    embed.setImage('attachment://get_roles.png');
  }
  return { embeds: [embed], files };
}

// Gives or takes the role when someone adds or removes a reaction on a posted panel.
async function handleReaction(reaction, user, added) {
  if (user.bot || !store.db.reactionPanels[reaction.message.id]) return;
  if (reaction.partial) await reaction.fetch();

  const guild = reaction.message.guild || reaction.client.guilds.cache.get(reaction.message.guildId);
  if (!guild || guild.id !== guildId) return;

  const entry = ENTRIES.find((item) => item.emojiId === reaction.emoji.id);
  if (!entry) {
    // Keep the panel clean: other emojis are removed straight away.
    if (added) await reaction.users.remove(user.id).catch(() => {});
    return;
  }

  const role = findRole(guild, entry);
  if (!role) return console.warn(`Reaction role "${entry.name}" was not found. Set its roleId in src/reactionRoles.js.`);
  const member = await guild.members.fetch(user.id).catch(() => null);
  if (!member) return;

  try {
    if (added) await member.roles.add(role, 'Reaction role');
    else await member.roles.remove(role, 'Reaction role');
  } catch (error) {
    console.warn(`Reaction role "${entry.name}" failed for ${user.id}: ${error.message}. Move the bot role above the ${entry.name} role.`);
  }
}

module.exports = { ENTRIES, emojiText, findRole, panelPayload, handleReaction };
