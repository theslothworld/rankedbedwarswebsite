const crypto = require('node:crypto');
const { REST, Routes } = require('discord.js');
const { token, clientId, guildId } = require('./config');
const { json } = require('./commands');

// Pushes slash commands to the server. Skipped when nothing changed since the last push.
async function deployCommands({ force = false } = {}) {
  const store = require('./store');
  const hash = crypto.createHash('sha1').update(JSON.stringify(json)).digest('hex');
  if (!force && store.getMeta('commandsHash') === hash) return false;
  const rest = new REST({ version: '10' }).setToken(token);
  await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: json });
  store.setMeta('commandsHash', hash);
  console.log(`Slash commands deployed (${json.length}).`);
  return true;
}

if (require.main === module) {
  deployCommands({ force: true }).catch((error) => {
    console.error('Deploy failed:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { deployCommands };
