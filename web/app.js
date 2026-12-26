const INVITE = 'https://discord.gg/DH4XWvvNyS';
const SERVER_IP = '';

const $ = (s) => document.querySelector(s);
const esc = (v) =>
  String(v).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );
const who = (n) =>
  n === 'Unregistered'
    ? n
    : `<a href="#player/${esc(n)}"><img src="https://mc-heads.net/avatar/${esc(n)}/52" alt="">${esc(n)}</a>`;
const table = (head, rows) =>
  rows.length
    ? `<section class="scroll"><table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr><td>${r.join('</td><td>')}</td></tr>`).join('')}</table></section>`
    : '<section><p>Nothing here yet. Play a ranked game and it will show up.</p></section>';
const rate = (p) => (p.games ? Math.round((100 * p.wins) / p.games) + '%' : '-');
const board = (list, all) =>
  table(
    ['#', 'Player', 'Rank', 'ELO', 'W', 'L', 'Win rate', 'MVP'],
    list.map((p) => [
      all.indexOf(p) + 1,
      who(p.name),
      p.rank,
      p.elo,
      p.wins,
      p.losses,
      rate(p),
      p.mvps,
    ]),
  );
const matches = (list) =>
  table(
    ['Game', 'Date', 'Winners', 'Losers', 'MVP'],
    list.map((g) => [
      '#' + g.id,
      new Date(g.date).toLocaleDateString(),
      g.teams[g.winner - 1].map(who).join(' '),
      g.teams[2 - g.winner].map(who).join(' '),
      g.mvp ? who(g.mvp) : '-',
    ]),
  );

let data = { ...DEFAULTS, players: [], games: [], offline: true };
const views = {
  home: () =>
    (data.offline
      ? ''
      : `<div class="stats">
      <section><b>${data.players.length}</b>registered players</section>
      <section><b>${data.games.length}</b>recent games</section>
      <section><b>${data.players[0]?.elo ?? 0}</b>highest ELO</section></div>`) +
    `<div class="stats steps">
      <section><h2>Register</h2><p>Join the Discord and run <b>/register</b> with your Minecraft name.</p></section>
      <section><h2>Queue</h2><p>Join a queue voice channel and wait for your team.</p></section>
      <section><h2>Climb</h2><p>Win, post the screenshot and collect your ELO.</p></section></div>
    <section><h2>Questions</h2>
      <details><summary>How is ELO worked out?</summary><p>Each rank has its own win, loss and MVP values. See <a href="#ranks">Ranks</a>.</p></details>
      <details><summary>What items can I use?</summary><p>Check the season <a href="#rules">Rules</a>.</p></details>
      <details><summary>A result is wrong. What now?</summary><p>Message staff with the game number and your screenshot.</p></details></section>` +
    (data.offline
      ? ''
      : `<h2>Top players</h2>${board(data.players.slice(0, 5), data.players)}<h2>Latest games</h2>${matches(data.games.slice(0, 5))}`),
  leaderboard: () => board(data.players.slice(0, 100), data.players),
  player: (name) => {
    const p = data.players.find((x) => x.name.toLowerCase() === name.toLowerCase());
    return (
      `<input id="search" placeholder="Minecraft name, then press Enter" aria-label="Minecraft name" value="${esc(name)}">` +
      (p
        ? board([p], data.players) +
          matches(data.games.filter((g) => g.teams.flat().includes(p.name)))
        : name
          ? '<section><p>No registered player has that name.</p></section>'
          : '')
    );
  },
  games: () => matches(data.games.slice(0, 100)),
  ranks: () =>
    table(
      ['Rank', 'From ELO', 'Win', 'Loss', 'MVP'],
      data.ranks.map((r) => [r.name, r.min, '+' + r.win, '-' + r.loss, '+' + r.mvp]),
    ),
  rules: () =>
    [
      ['all', 'Allowed all game'],
      ['emerald', 'Allowed after Emerald II'],
      ['bedbreak', 'Allowed after bed break'],
      ['banned', 'Not allowed'],
    ]
      .map(
        ([key, title]) =>
          `<section><h2>${title}</h2><ul>${data.rules[key].map((i) => `<li>${esc(i)}</li>`).join('')}</ul></section>`,
      )
      .join(''),
};
const titles = {
  home: ['Ranked Bedwars', 'Balanced ranked matches, ELO and a live leaderboard.'],
  leaderboard: ['Leaderboard', 'The top 100 players by ELO.'],
  player: ['Player stats', 'Look up any registered player.'],
  games: ['Game results', 'The latest scored matches.'],
  ranks: ['Ranks', 'ELO needed for each rank and what a game is worth.'],
  rules: ['Rules', 'What is allowed this season.'],
  privacy: ['Privacy Policy', 'What is saved about you, where it goes and how to remove it.'],
  terms: ['Terms of Service', 'The rules for registering and playing.'],
};

function show() {
  const [page, arg = ''] = location.hash.slice(1).split('/');
  const id = page in titles ? page : 'home';
  [$('#title').textContent, $('#lead').textContent] = titles[id];
  document.title = titles[id][0] + (id === 'home' ? '' : ' | Ranked Bedwars');
  for (const a of document.querySelectorAll('nav a'))
    a.toggleAttribute('aria-current', a.hash === '#' + id);
  for (const key of ['privacy', 'terms']) $('#' + key).hidden = key !== id;
  $('.banner').hidden = id !== 'home';
  $('main').className = id;
  const waiting = data.offline && ['leaderboard', 'player', 'games'].includes(id);
  $('#view').innerHTML = !views[id]
    ? ''
    : waiting
      ? '<section><p>Live stats are not connected yet. Check back soon.</p></section>'
      : views[id](decodeURIComponent(arg));
  $('#search')?.addEventListener('change', (e) => {
    location.hash = 'player/' + encodeURIComponent(e.target.value.trim());
  });
  scrollTo(0, 0);
}

if (INVITE) {
  $('#discord').href = INVITE;
  $('#discord').hidden = false;
}
if (SERVER_IP) {
  $('#ip').textContent = 'Server IP: ' + SERVER_IP;
  $('#ip').hidden = false;
}
for (const p of document.querySelectorAll('.contact'))
  p.textContent = 'Questions or requests: message a staff member in our Discord server.';
addEventListener('hashchange', show);
show();
fetch('api/data')
  .then((r) => {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  })
  .then((d) => {
    data = d;
    show();
  })
  .catch(() => {});
fetch('https://discord.com/api/v10/invites/DH4XWvvNyS?with_counts=true')
  .then((r) => r.json())
  .then((d) => {
    if (d.approximate_member_count)
      $('#members').textContent =
        `${d.approximate_member_count} members, ${d.approximate_presence_count} online`;
  })
  .catch(() => {});
