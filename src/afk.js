const { Events } = require('discord.js');
const { guildId, afk: defaults } = require('./config');

const SWEEP_MS = 15_000;
// How long a role the bot just handed out is trusted while Discord's voice and member events catch up.
const GRANT_GRACE_MS = 30_000;

// Moves people who sit idle in the Waiting room to the AFK channel:
//   idle for the timeout -> AFK role -> moved to the AFK channel -> role removed as soon as they leave it.
// Activity is opening or closing the mic or headset (mute/deafen), camera or a stream, chatting, typing,
// reacting or using a command.
function createAfkMonitor(client, { now = Date.now, settings = defaults } = {}) {
  const lastActivity = new Map(); // userId -> when they were last active in the Waiting room
  const grantedAt = new Map(); // userId -> when the bot gave them the AFK role
  const inFlight = new Set(); // users being moved right now
  const warned = new Set();
  let sweeping = false;

  const touch = (userId) => lastActivity.set(userId, now());
  const recentlyGranted = (userId) => now() - (grantedAt.get(userId) ?? -Infinity) < GRANT_GRACE_MS;
  const guild = () => client.guilds.cache.get(guildId);
  const warnOnce = (key, text) => {
    if (warned.has(key)) return;
    warned.add(key);
    console.warn(text);
  };

  const waitingRoom = () => {
    const channel = guild()?.channels.cache.get(settings.waitingRoomId);
    return channel?.isVoiceBased() ? channel : null;
  };
  const humansIn = (channel) => [...channel.members.values()].filter((member) => !member.user.bot);

  async function removeRole(member, reason) {
    if (!member.roles.cache.has(settings.roleId) && !recentlyGranted(member.id)) return;
    grantedAt.delete(member.id);
    await member.roles.remove(settings.roleId, reason)
      .catch((error) => console.warn(`Could not remove the AFK role from ${member.id}: ${error.message}. Keep the bot role above the AFK role.`));
  }

  async function moveToAfk(member) {
    const afkChannel = guild().channels.cache.get(settings.channelId);
    if (!afkChannel?.isVoiceBased()) {
      warnOnce('afk-channel', `AFK channel ${settings.channelId} was not found or is not a voice channel.`);
      return touch(member.id);
    }
    if (!guild().roles.cache.has(settings.roleId)) {
      warnOnce('afk-role', `AFK role ${settings.roleId} was not found.`);
      return touch(member.id);
    }

    inFlight.add(member.id);
    grantedAt.set(member.id, now());
    try {
      const minutes = Math.round(settings.timeoutMs / 60_000);
      await member.roles.add(settings.roleId, `Inactive for ${minutes}+ minutes in the Waiting room`);
      if (member.voice.channelId !== settings.waitingRoomId) return await removeRole(member, 'Left the Waiting room before the AFK move');
      await member.voice.setChannel(afkChannel, 'Inactive in the Waiting room');
      lastActivity.delete(member.id);
    } catch (error) {
      console.warn(`Could not move ${member.id} to the AFK channel: ${error.message}. The bot needs Manage Roles (role above AFK), Move Members and Connect on the AFK channel.`);
      touch(member.id); // try again after another full timeout instead of every sweep
      await removeRole(member, 'AFK move failed');
    } finally {
      inFlight.delete(member.id);
    }
  }

  // Safety net: only the AFK channel may hold the AFK role (covers restarts and missed events).
  async function releaseStaleRoles() {
    const role = guild()?.roles.cache.get(settings.roleId);
    if (!role) return;
    for (const member of role.members.values()) {
      if (member.voice.channelId === settings.channelId || inFlight.has(member.id) || recentlyGranted(member.id)) continue;
      await removeRole(member, 'Not in the AFK channel');
    }
  }

  async function sweep() {
    if (sweeping) return;
    sweeping = true;
    try {
      const channel = waitingRoom();
      if (!channel) return warnOnce('waiting-room', `Waiting room ${settings.waitingRoomId} was not found or is not a voice channel.`);

      const members = humansIn(channel);
      const present = new Set(members.map((member) => member.id));
      for (const userId of lastActivity.keys()) if (!present.has(userId)) lastActivity.delete(userId);

      for (const member of members) {
        if (inFlight.has(member.id)) continue;
        const live = member.voice.streaming || member.voice.selfVideo;
        if (live || !lastActivity.has(member.id)) {
          touch(member.id);
          continue;
        }
        if (now() - lastActivity.get(member.id) >= settings.timeoutMs) await moveToAfk(member);
      }
      await releaseStaleRoles();
    } catch (error) {
      console.warn(`AFK check failed: ${error.message}`);
    } finally {
      sweeping = false;
    }
  }

  function onVoiceState(oldState, newState) {
    if (newState.guild.id !== guildId) return;
    const from = oldState.channelId;
    const to = newState.channelId;
    const member = newState.member || oldState.member;
    if (!member || member.user.bot) return;

    if (from === settings.channelId && to !== settings.channelId) {
      removeRole(member, 'Left the AFK channel');
    } else if (to === settings.channelId && from !== settings.channelId) {
      // Normally Discord's channel permissions already block this; this covers anyone who slips through.
      if (!member.roles.cache.has(settings.roleId) && !recentlyGranted(member.id)) {
        console.warn(`${member.id} entered the AFK channel without the AFK role and was disconnected.`);
        member.voice.disconnect('Only members with the AFK role can use the AFK channel')
          .catch((error) => console.warn(`Could not disconnect ${member.id} from the AFK channel: ${error.message}`));
      }
    }

    if (to !== settings.waitingRoomId) return void lastActivity.delete(member.id);
    const toggled = ['selfMute', 'selfDeaf', 'streaming', 'selfVideo'].some((key) => oldState[key] !== newState[key]);
    if (from !== to || toggled) touch(member.id);
  }

  // Only the AFK role and the bot can connect to the AFK channel; @everyone is denied Connect.
  async function ensureChannelAccess() {
    const channel = guild()?.channels.cache.get(settings.channelId);
    const role = guild()?.roles.cache.get(settings.roleId);
    if (!channel?.isVoiceBased() || !role) return;
    const wanted = [
      [client.user, { ViewChannel: true, Connect: true }],
      [role, { ViewChannel: true, Connect: true }],
      [guild().roles.everyone, { Connect: false }]
    ];
    try {
      for (const [target, permissions] of wanted) {
        const overwrite = channel.permissionOverwrites.cache.get(target.id);
        const done = Object.entries(permissions).every(([name, allow]) => (allow ? overwrite?.allow.has(name) : overwrite?.deny.has(name)));
        if (!done) await channel.permissionOverwrites.edit(target, permissions, { reason: 'AFK channel is only for the AFK role' });
      }
    } catch (error) {
      console.warn(`Could not set permissions on the AFK channel: ${error.message}. Deny Connect for @everyone there and allow it for the AFK role and the bot.`);
    }
  }

  async function start() {
    if (!guild()) return;
    await guild().members.fetch().catch((error) => console.warn(`Could not load members for the AFK system: ${error.message}. Enable Server Members Intent.`));
    await ensureChannelAccess();
    await sweep();
    setInterval(sweep, SWEEP_MS).unref();
  }

  return { start, sweep, onVoiceState, touch, ensureChannelAccess };
}

// Hooks the monitor up to the client. Call once after creating it.
function init(client) {
  const monitor = createAfkMonitor(client);
  const inGuild = (id) => id === guildId;

  client.once(Events.ClientReady, () => monitor.start().catch((error) => console.error('AFK system failed to start:', error)));
  client.on(Events.VoiceStateUpdate, (oldState, newState) => monitor.onVoiceState(oldState, newState));
  client.on(Events.MessageCreate, (message) => {
    if (inGuild(message.guildId) && !message.author.bot) monitor.touch(message.author.id);
  });
  client.on(Events.TypingStart, (typing) => {
    if (inGuild(typing.guild?.id)) monitor.touch(typing.user.id);
  });
  client.on(Events.MessageReactionAdd, (reaction, user) => {
    if (inGuild(reaction.message.guildId) && !user.bot) monitor.touch(user.id);
  });
  client.on(Events.InteractionCreate, (interaction) => {
    if (inGuild(interaction.guildId)) monitor.touch(interaction.user.id);
  });
  return monitor;
}

module.exports = { init, createAfkMonitor };
