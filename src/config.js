const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.join(ROOT, '.env') });

// Persistent storage: DATA_DIR wins, then the Railway volume mount, then ./data for local runs.
const volumeDir = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || null;
const onRailway = Boolean(process.env.RAILWAY_PROJECT_ID || process.env.RAILWAY_ENVIRONMENT_NAME);
const dataDir = volumeDir || path.join(ROOT, 'data');

module.exports = {
  ROOT,
  onRailway,
  hasVolume: Boolean(volumeDir),
  token: process.env.DISCORD_TOKEN,
  clientId: process.env.CLIENT_ID,
  guildId: process.env.GUILD_ID,
  registeredRoleId: process.env.REGISTERED_ROLE_ID || '1583885646748057750',
  colors: { main: 0x0850f2, error: 0xed4245, success: 0x23a55a },
  paths: {
    data: dataDir,
    backups: path.join(dataDir, 'backups'),
    emojis: path.join(ROOT, 'assets', 'emojis'),
    logo: path.join(ROOT, 'assets', 'logo.png'),
    reactionImage: path.join(ROOT, 'assets', 'get_roles.png')
  }
};
