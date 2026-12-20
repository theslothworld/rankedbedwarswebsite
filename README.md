# Ranked Bedwars Bot

ELO ranks, registration, season rules and game scoring for the Ranked Bedwars server.

## Setup

1. Install Node.js 20.11 or newer.
2. `.env` is already filled in. `REGISTERED_ROLE_ID` is the role given on registration.
3. In the Developer Portal, enable **Server Members Intent** under Bot.
4. Invite the bot with `bot` and `applications.commands`, and the permissions View Channels, Send Messages, Embed Links, Manage Roles and Manage Nicknames.
5. In Server Settings > Roles, drag the bot's role **above** the Registered role and all 21 rank roles. Without this it cannot hand out roles.
6. Run:

```bash
npm install
npm start
```

On start the bot sets its avatar from `assets/logo.png`, uploads its custom emojis and deploys the slash commands. Each step is skipped when nothing has changed, so restarts are quick.

## Registration

`/register username` posts a public embed (`@user has been registered as IGN`) and then gives the player:

- the **Registered** role
- the **Coal** role (0 ELO)
- the nickname `[0] IGN`

`/update` gives the same roles to anyone who registered earlier or rejoined the server.

## Custom emojis

Every PNG in `assets/emojis` is uploaded as a bot emoji, so they work in any channel without being added to the server. Rank icons are named `rank_<rank>.png`. To change one, replace the PNG with the same file name and restart. If an emoji shows as plain text, give the bot (or @everyone) **Use External Emojis** in that channel.

## Commands

Players: `/register` `/nick` `/removenick` `/toggleprefix` `/update` `/submit` `/info` `/leaderboard` `/games` `/game` `/history` `/queuestats` `/ranks` `/rules` `/guide`

Staff (Manage Server): `/submissions list|approve|reject` `/elo set|add|remove` `/rulesadmin add|remove|reset`

## Data and Railway volume

Everything the bot saves lives in one folder: `database.json` (players, games, screenshots, rules) and `cache.json` (avatar, emoji and command hashes), plus `backups/`.

- On Railway the folder is the attached volume. The bot reads `DATA_DIR` first, then `RAILWAY_VOLUME_MOUNT_PATH` (set by Railway automatically). If neither exists, the bot logs a warning at start because data would be lost on every deploy.
- Locally it falls back to `./data`.
- On the first start with an empty volume, a `data/database.json` bundled with the project is copied in once. Existing volume data is never overwritten.
- A backup of the database is written at start and every 6 hours. The newest 14 are kept in `backups/`.
- To restore, stop the bot, copy a backup over `database.json`, then start it again.

The start log shows `Data directory: ...`. It should say `/data` on Railway.

## Files

- `assets/logo.png` is the bot avatar and logo.
- Rank thresholds and ELO values live in `src/ranks.js`.
