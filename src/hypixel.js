// Live player data from the official Hypixel API.
const TTL = 60 * 1000;
const cache = new Map();

class HypixelError extends Error {}

async function getJson(url, headers) {
  try {
    return await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
  } catch {
    throw new HypixelError("Couldn't reach the stats service. Try again.");
  }
}

async function getPlayer(username) {
  const key = process.env.HYPIXEL_API_KEY;
  if (!key) throw new HypixelError('`HYPIXEL_API_KEY` is not set on the bot.');
  if (!/^\w{1,16}$/.test(username)) throw new HypixelError('That is not a valid Minecraft username.');
  const id = username.toLowerCase();
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < TTL) return hit.player;

  const mojang = await getJson(`https://api.mojang.com/users/profiles/minecraft/${id}`);
  if (mojang.status === 404 || mojang.status === 204) throw new HypixelError('No Minecraft account has that name.');
  if (!mojang.ok) throw new HypixelError("Couldn't look up that name. Try again shortly.");
  const { id: uuid } = await mojang.json();

  const res = await getJson(`https://api.hypixel.net/v2/player?uuid=${uuid}`, { 'API-Key': key });
  if (res.status === 403) throw new HypixelError('The Hypixel API key is invalid or has expired.');
  if (res.status === 429) throw new HypixelError('Too many lookups right now. Try again in a few minutes.');
  if (!res.ok) throw new HypixelError('Hypixel did not answer. Try again shortly.');
  const { player } = await res.json();
  if (!player) throw new HypixelError('That player has never joined Hypixel.');
  if (cache.size > 500) cache.clear();
  cache.set(id, { at: Date.now(), player });
  return player;
}

const num = (value) => value || 0;

// Bed Wars XP needed: 500, 1000, 2000, 3500, then 5000 per level. Repeats every 100 levels.
function bedwarsProgress(exp) {
  let left = exp % 487000;
  for (const need of [500, 1000, 2000, 3500]) {
    if (left < need) return { progress: left, progressMax: need };
    left -= need;
  }
  return { progress: left % 5000, progressMax: 5000 };
}

// Same shape as uploaded stats, so the ranked Bed Wars card can draw it.
function bedwars(player) {
  const data = player.stats?.Bedwars || {};
  const modes = {};
  for (const [mode, prefix] of [['solo', 'eight_one'], ['doubles', 'eight_two'], ['threes', 'four_three'], ['fours', 'four_four']]) {
    const get = (name) => num(data[`${prefix}_${name}_bedwars`]);
    modes[mode] = {
      wins: get('wins'), losses: get('losses'), final_kills: get('final_kills'), final_deaths: get('final_deaths'),
      kills: get('kills'), deaths: get('deaths'), beds_broken: get('beds_broken'), beds_lost: get('beds_lost'),
      iron: get('iron_resources_collected'), gold: get('gold_resources_collected'),
      diamonds: get('diamond_resources_collected'), emeralds: get('emerald_resources_collected'), coins: num(data.coins),
      winstreak: data[`${prefix}_winstreak`]
    };
  }
  // Players can hide their winstreak, and then Hypixel does not send it.
  if (data.winstreak !== undefined) modes.overall = { winstreak: data.winstreak };
  const slumber = data.slumber || {};
  const wallet = { MINI_WALLET: 25, LIGHT_SLUMBERS_WALLET: 99, LIGHT_IMPERIAL_WALLET: 500, EXPLORERS_WALLET: 5000,
    HOTEL_STAFF_WALLET: 10000, PLATINUM_MEMBERSHIP_WALLET: 100000 }[slumber.bag_type];
  return {
    stars: num(player.achievements?.bedwars_level), ...bedwarsProgress(num(data.Experience)), modes,
    tickets: num(slumber.tickets), ticketsMax: wallet, totalTickets: num(slumber.total_tickets_earned), live: true
  };
}

module.exports = { getPlayer, bedwars, num, HypixelError };
