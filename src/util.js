const { MessageFlags, PermissionFlagsBits, GuildMember } = require('discord.js');
const embeds = require('./embeds');
const store = require('./store');

const EPHEMERAL = MessageFlags.Ephemeral;
const NO_PING = { parse: [] };

const validName = (name) => /^[A-Za-z0-9_]{1,16}$/.test(name);
const isStaff = (i) => Boolean(i.memberPermissions?.has(PermissionFlagsBits.ManageGuild));
const isAdmin = (i) => Boolean(i.memberPermissions?.has(PermissionFlagsBits.Administrator));

// Sends an embed, replying or editing depending on whether the interaction was deferred.
function respond(i, embed, { ephemeral = false } = {}) {
  const payload = { embeds: [embed], allowedMentions: NO_PING };
  if (i.deferred || i.replied) return i.editReply(payload);
  if (ephemeral) payload.flags = EPHEMERAL;
  return i.reply(payload);
}

const fail = (i, text) => respond(i, embeds.error(text), { ephemeral: true });
const defer = (i, ephemeral = false) => i.deferReply(ephemeral ? { flags: EPHEMERAL } : {});

function memberOf(i, userId = i.user.id) {
  if (userId === i.user.id && i.member instanceof GuildMember) return Promise.resolve(i.member);
  return i.guild.members.fetch(userId).catch(() => null);
}

// Returns the invoker's player record, or replies with an error and returns null.
function requirePlayer(i) {
  const player = store.getPlayer(i.user.id);
  if (!player) fail(i, 'You are not registered yet. Use `/register` first.');
  return player;
}

const nameOf = (userId) => store.getPlayer(userId)?.minecraftName || `<@${userId}>`;

module.exports = { EPHEMERAL, NO_PING, validName, isStaff, isAdmin, respond, fail, defer, memberOf, requirePlayer, nameOf };
