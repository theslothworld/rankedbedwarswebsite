const { ActionRowBuilder, AttachmentBuilder, ComponentType, SlashCommandBuilder, StringSelectMenuBuilder } = require('discord.js');
const store = require('../store');
const embeds = require('../embeds');
const ai = require('../ai');
const { MODES, clean, readStats, mergePanels } = require('../reader');
const { statsCard, LABELS } = require('../statscard');
const { fail, requirePlayer, EPHEMERAL, NO_PING } = require('../util');

const MENU_MS = 2 * 60 * 1000;
const MAX_IMAGES = 8;
const MAX_BYTES = 10 * 1024 * 1024;
const busy = new Set();
const PASTE_MS = 2 * 60 * 1000;

const menu = (selected) => new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
  .setCustomId('bw:mode')
  .addOptions(MODES.map((mode) => ({ label: LABELS[mode], value: mode, default: mode === selected }))));

const image = async (player, mode) => new AttachmentBuilder(
  await statsCard(player.minecraftName, player.bwStats, mode), { name: `bedwars-${mode}.png` });

// Replies with the card and a mode menu. The menu is removed after a while; the image stays.
async function showStats(i, player, content = '') {
  const first = 'overall';
  const message = await i.editReply({ content, files: [await image(player, first)], components: [menu(first)], allowedMentions: NO_PING });
  const collector = message.createMessageComponentCollector({ componentType: ComponentType.StringSelect, time: MENU_MS });
  collector.on('collect', async (choice) => {
    try {
      if (choice.user.id !== i.user.id) {
        return await choice.reply({ embeds: [embeds.error('Run `/bedwars` yourself to use the menu.')], flags: EPHEMERAL });
      }
      await choice.deferUpdate();
      const mode = choice.values[0];
      await choice.editReply({ files: [await image(player, mode)], attachments: [], components: [menu(mode)] });
    } catch (error) {
      console.warn(`Stats menu failed: ${error.message}`);
    }
  });
  collector.on('end', () => i.editReply({ components: [] }).catch(() => {}));
}

const upload = new SlashCommandBuilder().setName('stats-upload').setDescription('Upload screenshots of your Bed Wars stats.');
for (let n = 1; n <= MAX_IMAGES; n++) {
  upload.addAttachmentOption((o) => o.setName(`image${n}`).setDescription('Stats screenshot. Leave empty to paste instead.'));
}

// Waits for a message with pictures (pasted, dragged or picked) from the person who ran the command.
async function waitForPaste(i) {
  await i.editReply({ content: 'Paste your screenshots here (**Ctrl+V**) and send them within 2 minutes. You can send several in one message.' });
  const found = await i.channel.awaitMessages({
    filter: (m) => m.author.id === i.user.id && m.attachments.size > 0,
    max: 1,
    time: PASTE_MS
  });
  return [...(found.first()?.attachments.values() || [])].slice(0, MAX_IMAGES);
}

async function download(file) {
  if (!(file.contentType || '').startsWith('image/') || file.size > MAX_BYTES) return null;
  const res = await fetch(file.url, { signal: AbortSignal.timeout(15000) });
  return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
}

module.exports = [
  {
    data: upload,
    async execute(i) {
      const player = requirePlayer(i);
      if (!player) return;
      if (!ai.configured()) {
        console.warn('/stats-upload needs GEMINI_API_KEY, GROQ_API_KEY or OPENROUTER_API_KEY in .env');
        return fail(i, "Couldn't read stats right now. Please try again later.");
      }
      if (busy.has(i.user.id)) return fail(i, "Your last upload is still being read.");
      let files = [];
      for (let n = 1; n <= MAX_IMAGES; n++) {
        const file = i.options.getAttachment(`image${n}`);
        if (file) files.push(file);
      }
      // A picture pasted in a game thread counts as the match result, so pasting stats is not offered there.
      const inGameThread = Object.values(store.db.matches).some((m) => m.threadId === i.channelId);
      if (!files.length && (inGameThread || !i.channel)) return fail(i, "Couldn't upload stats here. Use `/stats-upload` in another channel.");
      busy.add(i.user.id);
      try {
        await i.deferReply();
        if (!files.length) files = await waitForPaste(i);
        if (!files.length) return await i.editReply({ content: '', embeds: [embeds.error("Couldn't upload: no screenshot was sent in time.")] });
        const panels = [];
        const problems = [];
        for (const [index, file] of files.entries()) {
          const n = index + 1;
          if (files.length > 1) await i.editReply({ content: `Reading image ${n} of ${files.length}...` }).catch(() => {});
          const buffer = await download(file).catch(() => null);
          if (!buffer) {
            problems.push(`Image ${n}: couldn't download it (images only, up to 10 MB).`);
            continue;
          }
          const read = await readStats(buffer);
          if (!read) {
            problems.push(`Image ${n}: the reader is busy, upload this one again in a minute.`);
            continue;
          }
          if (read.dropped) problems.push(`Image ${n}: left out ${read.dropped} number(s) that could not be confirmed.`);
          if (!read.length) {
            problems.push(`Image ${n}: no readable Bed Wars stats.`);
            continue;
          }
          // A readable name must be the uploader's own.
          const other = read.find((p) => p.player_name && clean(p.player_name) !== clean(player.minecraftName));
          if (other) problems.push(`Image ${n}: shows **${clean(other.player_name)}**, not your linked name.`);
          else panels.push(...read);
        }

        const { stats, added } = mergePanels(structuredClone(player.bwStats || null), panels);
        if (!added.size) {
          return await i.editReply({ content: '', embeds: [embeds.error(["Couldn't save any stats.", ...problems].join('\n'))] });
        }
        player.bwStats = stats;
        store.save();
        const modes = MODES.filter((m) => added.has(m)).map((m) => LABELS[m]);
        await showStats(i, player, [`Stats updated: ${modes.join(', ') || 'level'}.`, ...problems].join('\n'));
      } finally {
        busy.delete(i.user.id);
      }
    }
  },
  {
    data: new SlashCommandBuilder().setName('stats-upload-delete').setDescription('Delete all the Bed Wars stats you uploaded.'),
    async execute(i) {
      const player = requirePlayer(i);
      if (!player) return;
      // An upload that is still being read would save the stats again.
      if (busy.has(i.user.id)) return fail(i, 'Your last upload is still being read. Try again when it finishes.');
      if (!player.bwStats) return fail(i, "You don't have any uploaded stats.");
      delete player.bwStats;
      store.save();
      await i.reply({ content: 'Your uploaded Bed Wars stats were deleted.', flags: EPHEMERAL });
    }
  },
  {
    data: new SlashCommandBuilder().setName('bedwars').setDescription('Show Bed Wars stats.')
      .addUserOption((o) => o.setName('user').setDescription('Defaults to you.')),
    async execute(i) {
      const user = i.options.getUser('user') || i.user;
      const player = store.getPlayer(user.id);
      if (!player) return fail(i, `**${user.username}** is not registered.`);
      if (!player.bwStats) return fail(i, `No stats saved for **${player.minecraftName}** yet. Use \`/stats-upload\`.`);
      await i.deferReply();
      await showStats(i, player);
    }
  }
];
