const fs = require('node:fs');
const crypto = require('node:crypto');
const { Client, GatewayIntentBits, Partials, Events } = require('discord.js');
const { token, clientId, guildId, paths } = require('./config');
const store = require('./store');
const embeds = require('./embeds');
const { byName } = require('./commands');
const { syncEmojis } = require('./emojis');
const { deployCommands } = require('./deploy');
const { EPHEMERAL } = require('./util');
const { handleReaction } = require('./reactionRoles');
const afk = require('./afk');
const matches = require('./match');
require('./web');

if (!token || !clientId || !guildId) {
  console.error('DISCORD_TOKEN, CLIENT_ID and GUILD_ID must be set in .env');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions,
    // Voice states (AFK system and queues), and message/typing events.
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageTyping,
    // Needed to see screenshots posted in game threads. Enable it in the Developer Portal.
    GatewayIntentBits.MessageContent
  ],
  // Partials let reactions on panels posted before a restart still be received.
  partials: [Partials.Message, Partials.Channel, Partials.Reaction]
});

// Sets the bot avatar to assets/logo.png, but only when the file has changed.
async function syncAvatar() {
  const logo = fs.readFileSync(paths.logo);
  const hash = crypto.createHash('sha1').update(logo).digest('hex');
  if (store.getMeta('logoHash') === hash) return;
  await client.user.setAvatar(logo);
  store.setMeta('logoHash', hash);
  console.log('Bot avatar updated.');
}

client.once(Events.ClientReady, async (ready) => {
  console.log(`Logged in as ${ready.user.tag}`);
  const tasks = { avatar: syncAvatar(), emojis: syncEmojis(ready), commands: deployCommands() };
  for (const [name, task] of Object.entries(tasks)) {
    await task.catch((error) => console.warn(`Startup step "${name}" failed: ${error.message}`));
  }
  if (!ready.guilds.cache.has(guildId)) console.warn(`The bot is not in server ${guildId}. Check the invite and GUILD_ID.`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (interaction.isButton() && interaction.guildId === guildId) {
    return matches.onButton(interaction).catch((error) => console.error('Button failed:', error));
  }
  if (!interaction.isChatInputCommand()) return;
  const command = byName.get(interaction.commandName);
  if (!command) return;
  if (interaction.guildId !== guildId) {
    return interaction.reply({ embeds: [embeds.error('This bot only works in the Ranked Bedwars server.')], flags: EPHEMERAL }).catch(() => {});
  }

  try {
    await command.execute(interaction);
  } catch (error) {
    console.error(`/${interaction.commandName} failed:`, error);
    const payload = { embeds: [embeds.error(interaction.commandName === 'register'
      ? "Couldn't register right now. Please try again later."
      : 'Something went wrong. Try again in a moment.')], flags: EPHEMERAL };
    const send = interaction.deferred || interaction.replied ? interaction.followUp(payload) : interaction.reply(payload);
    send.catch(() => {});
  }
});

client.on(Events.MessageReactionAdd, (reaction, user) => handleReaction(reaction, user, true).catch((error) => console.warn('Reaction add failed:', error.message)));
client.on(Events.MessageReactionRemove, (reaction, user) => handleReaction(reaction, user, false).catch((error) => console.warn('Reaction remove failed:', error.message)));

afk.init(client);
matches.init(client);

client.on(Events.Error, (error) => console.error('Client error:', error.message));
process.on('unhandledRejection', (error) => console.error('Unhandled rejection:', error));

function shutdown() {
  store.flush();
  client.destroy();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

client.login(token).catch((error) => {
  console.error(/disallowed intents/i.test(error.message)
    ? 'Login failed: enable "Server Members Intent" and "Message Content Intent" in the Developer Portal (Bot page).'
    : `Login failed: ${error.message}`);
  process.exit(1);
});
