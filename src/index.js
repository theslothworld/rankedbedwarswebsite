require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  Events,
  REST,
  Routes
} = require('discord.js');
const commands = require('./commands');
const { runCommand } = require('./handlers');

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
if (!DISCORD_TOKEN || DISCORD_TOKEN === 'PASTE_YOUR_NEW_BOT_TOKEN_HERE') {
  console.error('Missing bot token. Put a newly generated token in .env as DISCORD_TOKEN.');
  process.exit(1);
}
if (!CLIENT_ID || !GUILD_ID) {
  console.error('Missing CLIENT_ID or GUILD_ID in .env.');
  process.exit(1);
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers]
});

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`Logged in as ${readyClient.user.tag}`);

  try {
    const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);
    await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands });
    console.log(`Registered ${commands.length} slash commands in guild ${GUILD_ID}.`);
  } catch (error) {
    console.error('Slash command registration failed:', error);
  }

  const guild = readyClient.guilds.cache.get(GUILD_ID);
  if (!guild) {
    console.warn(`Configured guild ${GUILD_ID} is not available to the bot. Check the invite and GUILD_ID.`);
  } else {
    console.log(`Ready in ${guild.name}.`);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (!interaction.inGuild() || interaction.guildId !== GUILD_ID) {
    return interaction.reply({ content: 'This is a private Ranked Bedwars server bot.', ephemeral: true }).catch(() => {});
  }

  try {
    await runCommand(interaction);
  } catch (error) {
    console.error(`Command /${interaction.commandName} failed:`, error);
    const message = 'The command failed unexpectedly. Check the bot console for details.';
    if (interaction.deferred || interaction.replied) {
      await interaction.followUp({ content: message, ephemeral: true }).catch(() => {});
    } else {
      await interaction.reply({ content: message, ephemeral: true }).catch(() => {});
    }
  }
});

client.on(Events.Error, (error) => console.error('Discord client error:', error));
process.on('unhandledRejection', (error) => console.error('Unhandled promise rejection:', error));
process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
  process.exit(1);
});

client.login(DISCORD_TOKEN);
