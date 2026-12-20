const TABLE = [
  ['coal', 'Coal', 0, '1583885585397850223', 35, 10, 15],
  ['iron', 'Iron', 100, '1583885568151003248', 30, 10, 15],
  ['gold', 'Gold', 200, '1583885546093023313', 30, 15, 15],
  ['diamond', 'Diamond', 300, '1583885522726555718', 25, 15, 10],
  ['emerald', 'Emerald', 400, '1583885498378616854', 25, 20, 10],
  ['sapphire', 'Sapphire', 500, '1583885467038916649', 20, 20, 10],
  ['ruby', 'Ruby', 600, '1583885438798798918', 20, 25, 5],
  ['crystal', 'Crystal', 700, '1583885415117758504', 15, 25, 5],
  ['opal', 'Opal', 800, '1583885395660116019', 15, 30, 5],
  ['amethyst', 'Amethyst', 900, '1583885332003422340', 10, 30, 5],
  ['obsidian', 'Obsidian', 1000, '1583885300868841544', 10, 35, 5],
  ['aquamarine', 'Aquamarine', 1100, '1583886730208223232', 10, 35, 5],
  ['aventurine', 'Aventurine', 1200, '1583885267729776712', 10, 35, 5],
  ['onyx', 'Onyx', 1300, '1583885232237580409', 10, 40, 5],
  ['quartz', 'Quartz', 1400, '1583885205821853789', 5, 45, 5],
  ['topaz', 'Topaz', 1500, '1583885173722841250', 5, 50, 5],
  ['zircon', 'Zircon', 1600, '1583885144178163864', 5, 55, 5],
  ['pearl', 'Pearl', 1700, '1583885114218123315', 5, 60, 5],
  ['moonstone', 'Moonstone', 1800, '1583885073835360317', 5, 65, 5],
  ['celestite', 'Celestite', 1900, '1583885034597785843', 5, 70, 5],
  ['elite', 'Elite', 2000, '1583884979216064703', 5, 75, 5]
];

// key, display name, minimum ELO, role id, win, loss, mvp bonus
const RANKS = TABLE.map(([key, name, min, roleId, win, loss, mvp]) => ({ key, name, min, roleId, win, loss, mvp }));
const RANK_ROLE_IDS = new Set(RANKS.map((rank) => rank.roleId));

function getRank(elo) {
  const value = Math.max(0, Number(elo) || 0);
  let current = RANKS[0];
  for (const rank of RANKS) {
    if (value >= rank.min) current = rank;
    else break;
  }
  return current;
}

function nextRank(elo) {
  return RANKS.find((rank) => rank.min > Math.max(0, Number(elo) || 0)) || null;
}

function formatNick(player) {
  const name = player.minecraftName;
  return (player.prefixEnabled === false ? name : `[${player.elo}] ${name}`).slice(0, 32);
}

module.exports = { RANKS, RANK_ROLE_IDS, getRank, nextRank, formatNick };
