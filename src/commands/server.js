const { SlashCommandBuilder } = require('discord.js');
const store = require('../store');
const embeds = require('../embeds');
const { respond, fail, requirePlayer } = require('../util');

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

module.exports = [
  {
    data: new SlashCommandBuilder().setName('rules').setDescription('Bring up the season rules.'),
    execute: (i) => respond(i, embeds.rules(store.db))
  },
  {
    data: new SlashCommandBuilder().setName('guide').setDescription('Bring up the bot guide.'),
    execute: (i) => respond(i, embeds.guide())
  },
  {
    data: new SlashCommandBuilder()
      .setName('submit')
      .setDescription('Send the screenshot of the win message to score your game.')
      .addAttachmentOption((o) => o.setName('image').setDescription('Screenshot of the win message.').setRequired(true)),
    execute(i) {
      if (!requirePlayer(i)) return;
      const file = i.options.getAttachment('image', true);
      const isImage = (file.contentType || '').startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(file.name || '');
      if (!isImage) return fail(i, 'Attach an image (PNG, JPG, WEBP or GIF).');
      if (file.size > MAX_IMAGE_BYTES) return fail(i, 'The image must be 10 MB or smaller.');

      const { db } = store;
      const id = db.nextSubmissionId++;
      db.submissions[id] = {
        id,
        userId: i.user.id,
        imageUrl: file.url,
        attachmentName: file.name,
        submittedAt: new Date().toISOString(),
        status: 'pending'
      };
      store.save();
      return respond(i, embeds.success(`Screenshot **#${id}** received. Staff will score it shortly.`), { ephemeral: true });
    }
  }
];
