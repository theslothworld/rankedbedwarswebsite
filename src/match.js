// Queues, team channels, game threads and results.
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType,
  Events, PermissionFlagsBits
} = require('discord.js');
const { guildId, paths, match: cfg } = require('./config');
const store = require('./store');
const embeds = require('./embeds');
const { applyResult } = require('./scoring');
const { resultCard } = require('./card');
const ai = require('./ai');
const { readResult, decideWinner } = require('./reader');
const { syncMember } = require('./members');
const { EPHEMERAL, NO_PING, nameOf } = require('./util');

const { db } = store;
const PROOFS = path.join(paths.data, 'proofs');
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const KEEP_PROOFS = 200;

// queue channel id -> user ids in join order
const waiting = new Map(cfg.queues.map((q) => [q.channelId, []]));
const queueById = new Map(cfg.queues.map((q) => [q.channelId, q]));

const mention = (id) => `<@${id}>`;
const activeMatchOf = (userId) => Object.values(db.matches).find((m) => m.status === 'active' && m.players.includes(userId));
const matchByThread = (threadId) => Object.values(db.matches).find((m) => m.threadId === threadId);
const leaveQueues = (userId) => {
  for (const list of waiting.values()) {
    const index = list.indexOf(userId);
    if (index !== -1) list.splice(index, 1);
  }
};

// Why this member may not use this queue, or null if they may.
function refusal(member, queue) {
  const player = store.getPlayer(member.id);
  if (!player) return `Couldn't queue: you're not registered. Use \`/register\` in <#${cfg.registerChannelId}> first.`;
  if (activeMatchOf(member.id)) return "Couldn't queue: you're already in a match. Finish the current game and return to lobby first.";
  if (queue.roleId && !member.roles.cache.has(queue.roleId)) return `Couldn't queue: you need the <@&${queue.roleId}> role for this queue.`;
  if (queue.minElo !== undefined && player.elo < queue.minElo) return `Couldn't queue: this queue needs ${queue.minElo} ELO or more. You have ${player.elo}.`;
  if (queue.maxElo !== undefined && player.elo > queue.maxElo) return `Couldn't queue: this queue is for 0-${queue.maxElo} ELO. You have ${player.elo}.`;
  return null;
}

async function reject(member, channel, reason) {
  await member.voice.disconnect('Not allowed in this queue').catch((error) => console.warn(`Could not disconnect ${member.id}: ${error.message}`));
  const sent = await channel.send({
    content: mention(member.id),
    embeds: [embeds.error(reason)],
    allowedMentions: { users: [member.id] }
  }).catch(() => null);
  if (sent) setTimeout(() => sent.delete().catch(() => {}), 15000).unref();
}

async function joinQueue(member, channel) {
  const queue = queueById.get(channel.id);
  if (!queue || member.user.bot) return;
  const reason = refusal(member, queue);
  if (reason) return reject(member, channel, reason);
  const list = waiting.get(channel.id);
  if (!list.includes(member.id)) list.push(member.id);
  await tryStart(channel.guild, queue);
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function tryStart(guild, queue) {
  const list = waiting.get(queue.channelId);
  const size = cfg.teamSize * 2;

  // Drop anyone who left or stopped qualifying while they waited.
  for (const id of [...list]) {
    const member = guild.members.cache.get(id);
    if (!member || member.voice.channelId !== queue.channelId || refusal(member, queue)) list.splice(list.indexOf(id), 1);
  }
  if (list.length < size) return;

  // Everything up to the first await is synchronous, so two joins cannot take the same players.
  const players = list.splice(0, size);
  const mixed = shuffle(players);
  const match = {
    id: db.nextGameId++,
    queue: queue.key,
    players,
    teams: [mixed.slice(0, cfg.teamSize), mixed.slice(cfg.teamSize)],
    channelIds: [],
    threadId: null,
    status: 'active',
    startedAt: new Date().toISOString()
  };
  db.matches[match.id] = match;
  store.save();

  try {
    await openMatch(guild, queue, match);
  } catch (error) {
    console.error(`Could not start game #${match.id}:`, error);
    await removeChannels(guild, match);
    delete db.matches[match.id];
    store.save();
    const games = await guild.channels.fetch(cfg.gamesChannelId).catch(() => null);
    await games?.send({ embeds: [embeds.error(`Couldn't start game #${match.id}. Please rejoin the queue. Staff: check the bot's permissions.`)] }).catch(() => {});
  }
}

async function openMatch(guild, queue, match) {
  const me = guild.client.user.id;
  const P = PermissionFlagsBits;

  for (const [index, team] of match.teams.entries()) {
    const channel = await guild.channels.create({
      name: `Game ${match.id} Team ${index + 1}`,
      type: ChannelType.GuildVoice,
      parent: cfg.teamCategoryId,
      userLimit: cfg.teamSize,
      permissionOverwrites: [
        { id: guild.id, deny: [P.Connect] },
        { id: me, allow: [P.ViewChannel, P.Connect, P.MoveMembers, P.ManageChannels] },
        ...team.map((id) => ({ id, allow: [P.ViewChannel, P.Connect] }))
      ]
    });
    match.channelIds.push(channel.id);
    store.save();
  }

  const games = await guild.channels.fetch(cfg.gamesChannelId);
  const thread = await games.threads.create({
    name: `Game ${match.id} · ${queue.name}`,
    type: ChannelType.PrivateThread,
    invitable: false,
    autoArchiveDuration: 1440
  });
  match.threadId = thread.id;
  store.save();
  await Promise.all(match.players.map((id) => thread.members.add(id).catch((error) => console.warn(`Could not add ${id} to thread: ${error.message}`))));

  const info = embeds.rules(db)
    .setTitle(`Game ${match.id} · Season Rules`)
    .addFields(
      ...match.teams.map((team, index) => ({
        name: `Team ${index + 1}`,
        value: team.map((id) => `${mention(id)} \`${nameOf(id)}\``).join('\n'),
        inline: true
      })),
      { name: 'In game', value: 'Party up with your team on Hypixel and pick Red or Green there.' },
      {
        name: '📸 Show Screenshot',
        value: 'When the game ends, one player sends the win screenshot **in this thread**, or uses `/upload` here.'
      }
    );
  await thread.send({
    content: match.players.map(mention).join(' '),
    embeds: [info],
    allowedMentions: { users: match.players }
  });

  await Promise.all(match.teams.flatMap((team, index) => team.map(async (id) => {
    const member = guild.members.cache.get(id);
    if (!member?.voice.channelId) return;
    await member.voice.setChannel(match.channelIds[index], `Game ${match.id}`)
      .catch((error) => console.warn(`Could not move ${id}: ${error.message}`));
  })));
}

async function removeChannels(guild, match) {
  for (const id of match.channelIds) {
    const channel = await guild.channels.fetch(id).catch(() => null);
    if (!channel) continue;
    for (const member of channel.members.values()) {
      await member.voice.setChannel(cfg.lobbyChannelId).catch(() => {});
    }
    await channel.delete().catch((error) => console.warn(`Could not delete channel ${id}: ${error.message}`));
  }
  if (match.threadId) {
    const thread = await guild.channels.fetch(match.threadId).catch(() => null);
    await thread?.delete().catch((error) => console.warn(`Could not delete thread: ${error.message}`));
  }
}

async function closeMatch(guild, match) {
  await removeChannels(guild, match);
  delete db.matches[match.id];
  store.save();
}

/* ---------- screenshots and results ---------- */

const isImage = (file) => (file.contentType || '').startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(file.name || '');

function checkImage(file) {
  if (!isImage(file)) return "Couldn't upload: attach an image (PNG, JPG, WEBP or GIF).";
  if (file.size > MAX_IMAGE_BYTES) return "Couldn't upload: the image must be 10 MB or smaller.";
  return null;
}

// Why this user cannot submit a result here, or null.
function uploadRefusal(match, userId) {
  if (!match) return 'Upload your screenshot in your game thread.';
  if (!match.players.includes(userId)) return "Couldn't upload: you're not playing in this game.";
  if (match.status !== 'active') return "Couldn't upload: this game already has a result.";
  return null;
}

async function download(file) {
  const res = await fetch(file.url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const buffer = Buffer.from(await res.arrayBuffer());
  return { buffer, name: file.name || '', hash: crypto.createHash('sha256').update(buffer).digest('hex') };
}

// The thread gets deleted, taking its attachments with it, so keep our own copy.
function saveProof(match, shot) {
  const ext = (path.extname(shot.name).toLowerCase().match(/^\.(png|jpe?g|webp|gif)$/) || ['.png'])[0];
  fs.mkdirSync(PROOFS, { recursive: true });
  const name = `game-${match.id}${ext}`;
  fs.writeFileSync(path.join(PROOFS, name), shot.buffer);
  const files = fs.readdirSync(PROOFS)
    .map((f) => ({ f, time: fs.statSync(path.join(PROOFS, f)).mtimeMs }))
    .sort((a, b) => b.time - a.time);
  for (const old of files.slice(KEEP_PROOFS)) fs.unlinkSync(path.join(PROOFS, old.f));
  return name;
}

const reused = (shot) => db.proofHashes.includes(shot.hash);
const REUSED = "Couldn't upload: that screenshot was already used for another game.";

// The winner according to the screenshot, or null if it cannot be told.
async function readWinner(match, shot, userId) {
  if (!ai.configured()) return null;
  const data = await readResult(shot.buffer, match.players.map(nameOf));
  return decideWinner(match, data, userId, nameOf);
}

async function finishMatch(guild, match, { winner, mvpId, shot, userId, readFromImage }) {
  // Checked and claimed with no await in between, so a game is scored once.
  if (match.status !== 'active') return false;
  match.status = 'scoring';

  let proof;
  try {
    proof = saveProof(match, shot);
  } catch (error) {
    match.status = 'active';
    throw error;
  }
  db.proofHashes.push(shot.hash);
  db.proofHashes.splice(0, db.proofHashes.length - 1000);
  if (mvpId && !match.teams[winner - 1].includes(mvpId)) mvpId = null;

  const winners = match.teams[winner - 1];
  const losers = match.teams[2 - winner];
  const changes = applyResult(winners, losers, mvpId, userId, match.id);
  const game = {
    id: match.id,
    queue: match.queue,
    teams: match.teams,
    winner,
    mvpId,
    changes,
    proof,
    readFromImage,
    submittedBy: userId,
    startedAt: match.startedAt,
    playedAt: new Date().toISOString()
  };
  db.games.unshift(game);
  db.games.length = Math.min(db.games.length, 500);
  match.status = 'scored';
  store.save();

  // Delete the thread a few seconds from now, whatever happens to the steps below.
  setTimeout(() => closeMatch(guild, match).catch((error) => console.warn('Cleanup failed:', error.message)), cfg.closeDelayMs);

  await Promise.all(Object.keys(changes).map(async (id) => {
    const member = await guild.members.fetch(id).catch(() => null);
    const player = store.getPlayer(id);
    if (member && player) await syncMember(member, player).catch((error) => console.warn(`Sync failed for ${id}: ${error.message}`));
  }));
  await postResult(guild, game).catch((error) => console.error(`Could not post result for game #${game.id}:`, error));
  return true;
}

async function postResult(guild, game) {
  const channel = await guild.channels.fetch(cfg.gamesChannelId);
  const queueName = cfg.queues.find((q) => q.key === game.queue)?.name || game.queue;
  const players = game.teams.flat();
  const payload = {
    content: `${players.map(mention).join(' ')}\n**Game ${game.id}** — ${queueName}`,
    allowedMentions: { users: players },
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`match:proof:${game.id}`).setLabel('Show Screenshot').setEmoji('📸').setStyle(ButtonStyle.Secondary)
    )]
  };
  try {
    payload.files = [new AttachmentBuilder(await resultCard({ game, queueName, nameOf }), { name: `game-${game.id}.png` })];
  } catch (error) {
    console.warn(`Result image failed: ${error.message}`);
    payload.embeds = [embeds.game(game, nameOf)];
  }
  await channel.send(payload);
}

/* ---------- interactions ---------- */

async function upload(i, { file, winner, mvpId }) {
  const match = matchByThread(i.channelId);
  const no = (text) => i.reply({ embeds: [embeds.error(text)], flags: EPHEMERAL });
  const reason = uploadRefusal(match, i.user.id) || checkImage(file);
  if (reason) return no(reason);

  await i.deferReply({ flags: EPHEMERAL });
  const edit = (embed) => i.editReply({ embeds: [embed] }).catch(() => {}); // the thread may already be gone
  try {
    const shot = await download(file);
    if (reused(shot)) return await edit(embeds.error(REUSED));
    const read = await readWinner(match, shot, i.user.id);
    const decided = read || winner;
    if (!decided) {
      return await edit(embeds.error("I couldn't read the winner. Run `/upload` again with the `winner` option, or send the picture in this thread."));
    }
    const done = await finishMatch(i.guild, match, { winner: decided, mvpId, shot, userId: i.user.id, readFromImage: Boolean(read) });
    await edit(done ? embeds.success(`Team ${decided} won. This thread closes in a few seconds.`) : embeds.error("Couldn't upload: this game already has a result."));
  } catch (error) {
    console.error('Upload failed:', error);
    await edit(embeds.error("Couldn't upload right now. Please try again later."));
  }
}

const reading = new Set();

// A picture posted straight into a game thread: read the winner, or ask.
async function onMessage(message) {
  if (message.author.bot || message.guildId !== guildId) return;
  const match = matchByThread(message.channelId);
  if (!match || uploadRefusal(match, message.author.id) || reading.has(match.id)) return;
  const file = message.attachments.find(isImage);
  if (!file) return;
  const say = (embed, components = []) => message.reply({ embeds: [embed], components, allowedMentions: NO_PING });
  const bad = checkImage(file);
  if (bad) return say(embeds.error(bad));

  reading.add(match.id);
  try {
    const shot = await download(file);
    if (reused(shot)) return await say(embeds.error(REUSED));
    await message.channel.sendTyping().catch(() => {});
    const winner = await readWinner(match, shot, message.author.id);
    if (winner) {
      await say(embeds.success(`Team ${winner} won. This thread closes in a few seconds.`)).catch(() => {});
      return await finishMatch(message.guild, match, { winner, mvpId: null, shot, userId: message.author.id, readFromImage: true });
    }
    const row = new ActionRowBuilder().addComponents([1, 2].map((team) =>
      new ButtonBuilder().setCustomId(`match:win:${match.id}:${team}`).setLabel(`Team ${team} won`).setStyle(ButtonStyle.Primary)));
    await say(embeds.embed("Screenshot received, but I couldn't read the winner. Which team won?"), [row]);
  } finally {
    reading.delete(match.id);
  }
}

async function onButton(i) {
  const [scope, action, id, team] = i.customId.split(':');
  if (scope !== 'match') return;
  const no = (text) => i.reply({ embeds: [embeds.error(text)], flags: EPHEMERAL });

  if (action === 'proof') {
    const game = db.games.find((g) => g.id === Number(id));
    const file = game?.proof && path.join(PROOFS, game.proof);
    if (!file || !fs.existsSync(file)) return no('That screenshot is no longer stored.');
    return i.reply({ files: [new AttachmentBuilder(file)], flags: EPHEMERAL });
  }

  const match = db.matches[id];
  const reason = uploadRefusal(match, i.user.id);
  if (reason) return no(reason);
  const source = await i.channel.messages.fetch(i.message.reference?.messageId).catch(() => null);
  const file = source?.attachments.find(isImage);
  if (!file) return no("Couldn't find the screenshot. Please send it again.");
  await i.deferUpdate();
  const fail = (text) => i.followUp({ embeds: [embeds.error(text)], flags: EPHEMERAL }).catch(() => {});
  try {
    const shot = await download(file);
    if (reused(shot)) return await fail(REUSED);
    await finishMatch(i.guild, match, { winner: Number(team), mvpId: null, shot, userId: i.user.id, readFromImage: false });
  } catch (error) {
    console.error('Upload failed:', error);
    await fail("Couldn't upload right now. Please try again later.");
  }
}

async function cancelMatch(guild, id) {
  const match = db.matches[id];
  if (!match || match.status !== 'active') return false;
  match.status = 'cancelled';
  await closeMatch(guild, match);
  return true;
}

/* ---------- startup ---------- */

async function recover(client) {
  const guild = client.guilds.cache.get(guildId);
  if (!guild) return;
  // Games that were mid-cleanup or mid-scoring when the bot stopped.
  for (const match of Object.values(db.matches)) {
    if (match.status === 'scoring') match.status = db.games.some((g) => g.id === match.id) ? 'scored' : 'active';
    if (match.status !== 'active') await closeMatch(guild, match);
  }
  for (const queue of cfg.queues) {
    const channel = await guild.channels.fetch(queue.channelId).catch(() => null);
    if (!channel) {
      console.warn(`Queue channel ${queue.channelId} (${queue.name}) was not found.`);
      continue;
    }
    for (const member of channel.members.values()) await joinQueue(member, channel);
  }
}

function init(client) {
  client.on(Events.VoiceStateUpdate, (before, after) => {
    if (after.guild.id !== guildId || before.channelId === after.channelId) return;
    if (queueById.has(before.channelId)) leaveQueues(after.id);
    if (queueById.has(after.channelId) && after.member) {
      joinQueue(after.member, after.channel).catch((error) => console.error('Queue join failed:', error));
    }
  });
  client.on(Events.MessageCreate, (message) => onMessage(message).catch((error) => console.warn('Screenshot message failed:', error.message)));
  client.once(Events.ClientReady, () => recover(client).catch((error) => console.error('Match recovery failed:', error)));
}

module.exports = { init, upload, onButton, cancelMatch, waiting };
