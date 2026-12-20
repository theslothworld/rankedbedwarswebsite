require('dotenv').config();
const { REST, Routes } = require('discord.js');
const commands = require('./commands');

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
if (!DISCORD_TOKEN || DISCORD_TOKEN === 'PASTE_YOUR_NEW_BOT_TOKEN_HERE') {
  console.error('Set DISCORD_TOKEN in .env before deploying commands.');
  process.exit(1);
}
if (!CLIENT_ID || !GUILD_ID) {
  console.error('CLIENT_ID and GUILD_ID must both be set in .env.');
  process.exit(1);
}

const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);
rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands })
  .then(() => console.log(`Successfully registered ${commands.length} guild slash commands.`))
  .catch((error) => {
    console.error('Could not register slash commands:', error);
    process.exitCode = 1;
  });
