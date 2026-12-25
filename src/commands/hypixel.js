const { ActionRowBuilder, AttachmentBuilder, ComponentType, SlashCommandBuilder, StringSelectMenuBuilder } = require('discord.js');
const store = require('../store');
const embeds = require('../embeds');
const hypixel = require('../hypixel');
const { statsCard, gameCard, ratio, LABELS } = require('../statscard');
const { fail, EPHEMERAL } = require('../util');

const { num } = hypixel;

function duels(player, mode) {
  const d = player.stats?.Duels || {};
  const prefixes = { overall: [''], uhc: ['uhc_duel_'], sumo: ['sumo_duel_'], classic: ['classic_duel_'], op: ['op_duel_'],
    bow: ['bow_duel_'], bridge: ['bridge_duel_', 'bridge_doubles_', 'bridge_threes_', 'bridge_four_'] }[mode];
  const sum = (name) => prefixes.reduce((total, p) => total + num(d[`${p}${name}`]), 0);
  // The Bridge counts its kills and deaths under separate names.
  const kills = sum(mode === 'bridge' ? 'bridge_kills' : 'kills');
  const deaths = sum(mode === 'bridge' ? 'bridge_deaths' : 'deaths');
  const wins = sum('wins');
  const losses = sum('losses');
  return {
    info: [['Coins', num(d.coins), '#ffaa00'], ['Winstreak', d.current_winstreak ?? 'Hidden', '#55ff55'], ['Best Winstreak', d.best_overall_winstreak ?? 'Hidden', '#ff55ff']],
    rows: [
      [['Wins', wins], ['Losses', losses], ['WLR', ratio(wins, losses)]],
      [['Kills', kills], ['Deaths', deaths], ['KDR', ratio(kills, deaths)]]
    ]
  };
}

function skywars(player, mode) {
  const d = player.stats?.SkyWars || {};
  const suffix = { overall: '', solo: '_solo', doubles: '_team' }[mode];
  const get = (name) => num(d[`${name}${suffix}`]);
  // Hypixel sends the level with colour codes; the card shows it plain.
  const level = String(d.levelFormattedWithBrackets || d.levelFormatted || 'N/A').replace(/§./g, '');
  return {
    info: [['Level', level, '#55ffff'], ['Coins', num(d.coins), '#ffaa00'], ['Souls', num(d.souls), '#55ffff']],
    rows: [
      [['Wins', get('wins')], ['Losses', get('losses')], ['WLR', ratio(get('wins'), get('losses'))]],
      [['Kills', get('kills')], ['Deaths', get('deaths')], ['KDR', ratio(get('kills'), get('deaths'))]]
    ]
  };
}

const GAMES = {
  bedwars: { title: 'Bed Wars', modes: LABELS, draw: (name, player, mode) => statsCard(name, hypixel.bedwars(player), mode) },
  duels: {
    title: 'Duels',
    modes: { overall: 'Overall', uhc: 'UHC', sumo: 'Sumo', classic: 'Classic', op: 'OP', bow: 'Bow', bridge: 'Bridge' },
    draw: (name, player, mode) => gameCard(name, { game: 'Duels', mode: GAMES.duels.modes[mode], ...duels(player, mode) })
  },
  skywars: {
    title: 'SkyWars',
    modes: { overall: 'Overall', solo: 'Solo', doubles: 'Doubles' },
    draw: (name, player, mode) => gameCard(name, { game: 'SkyWars', mode: GAMES.skywars.modes[mode], ...skywars(player, mode) })
  }
};

module.exports = Object.entries(GAMES).map(([key, game]) => ({
  data: new SlashCommandBuilder().setName(`hypixel-${key}`).setDescription(`Live Hypixel ${game.title} stats.`)
    .addStringOption((o) => o.setName('username').setDescription('Minecraft name. Defaults to your linked name.').setMaxLength(16)),
  async execute(i) {
    const username = i.options.getString('username') || store.getPlayer(i.user.id)?.minecraftName;
    if (!username) return fail(i, 'Give a `username`, or `/register` first.');
    await i.deferReply();
    let player;
    try {
      player = await hypixel.getPlayer(username);
    } catch (error) {
      if (!(error instanceof hypixel.HypixelError)) throw error;
      return i.editReply({ embeds: [embeds.error(error.message)] });
    }
    const name = player.displayname || username;
    const view = async (mode) => ({
      files: [new AttachmentBuilder(await game.draw(name, player, mode), { name: `${key}-${mode}.png` })],
      components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('hp:mode')
        .addOptions(Object.entries(game.modes).map(([value, label]) => ({ label, value, default: value === mode }))))]
    });
    const message = await i.editReply(await view('overall'));
    const collector = message.createMessageComponentCollector({ componentType: ComponentType.StringSelect, time: 2 * 60 * 1000 });
    collector.on('collect', async (choice) => {
      try {
        if (choice.user.id !== i.user.id) {
          return await choice.reply({ embeds: [embeds.error(`Run \`/hypixel-${key}\` yourself to use the menu.`)], flags: EPHEMERAL });
        }
        await choice.deferUpdate();
        await choice.editReply({ ...await view(choice.values[0]), attachments: [] });
      } catch (error) {
        console.warn(`Stats menu failed: ${error.message}`);
      }
    });
    collector.on('end', () => i.editReply({ components: [] }).catch(() => {}));
  }
}));
