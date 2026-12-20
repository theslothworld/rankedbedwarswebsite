const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { paths } = require('./config');
const store = require('./store');

// Shown until the bot-side emojis finish uploading, or if an upload fails.
const FALLBACK = {
  ladder: '🪜', packed_ice: '🧊', blue_island: '🟦', yellow_island: '🟨', diamond_armour: '🛡️', diamond_sword: '🗡️',
  water_bucket: '🪣', invis_potion: '🧪', jump_potion: '🧪', speed_potion: '🧪', bridge_egg: '🥚', fireball: '🔥',
  kb_stick: '🪄', ender_pearl: '🟢', obsidian: '⬛', bow: '🏹', punch_bow: '🏹', popup_tower: '📦',
  ok_box: '✅', warn_box: '🟨', no_box: '❌', check: '✅', cross: '❌', emerald: '💚', bed: '🛏️'
};

const live = new Map();

// e('ladder') -> '<:ladder:123>' once uploaded, a unicode stand-in before that.
function e(name) {
  return live.get(name) || FALLBACK[name] || (name.startsWith('rank_') ? '🔹' : '');
}

const sha1 = (buffer) => crypto.createHash('sha1').update(buffer).digest('hex');

// Uploads every PNG in assets/emojis as an application (bot-side) emoji.
// Replace a PNG with the same file name and it is re-uploaded on the next start.
async function syncEmojis(client) {
  const files = fs.readdirSync(paths.emojis).filter((file) => file.endsWith('.png'));
  const remote = await client.application.emojis.fetch();
  const byName = new Map(remote.map((emoji) => [emoji.name, emoji]));
  const hashes = store.getMeta('emojiHashes') || {};
  let uploaded = 0;

  for (const file of files) {
    const name = path.basename(file, '.png');
    const buffer = fs.readFileSync(path.join(paths.emojis, file));
    const hash = sha1(buffer);
    let emoji = byName.get(name);

    if (emoji && hashes[name] && hashes[name] !== hash) {
      await emoji.delete().catch(() => {});
      emoji = null;
    }
    if (!emoji) {
      try {
        emoji = await client.application.emojis.create({ attachment: buffer, name });
        uploaded += 1;
      } catch (error) {
        console.warn(`Emoji "${name}" could not be uploaded: ${error.message}`);
        continue;
      }
    }
    hashes[name] = hash;
    live.set(name, `<:${emoji.name}:${emoji.id}>`);
  }

  store.setMeta('emojiHashes', hashes);
  console.log(`Emojis ready: ${live.size}/${files.length}${uploaded ? ` (${uploaded} uploaded)` : ''}`);
}

module.exports = { e, syncEmojis };
