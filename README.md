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

Every PNG in `assets/emojis` is uploaded as a bot emoji, so they work in any channel without being added to the server. Rank icons are named `rank_<rank>.png`. The item, block and box icons are built from the Minecraft textures (nearest-neighbour upscaled, blocks drawn as inventory cubes). To change one, replace the PNG with the same file name and restart; changed files are deleted and re-uploaded automatically. If an emoji shows as plain text, give the bot (or @everyone) **Use External Emojis** in that channel.

## Commands

Players: `/register` `/nick` `/removenick` `/toggleprefix` `/update` `/submit` `/info` `/leaderboard` `/games` `/game` `/history` `/queuestats` `/ranks` `/rules` `/guide`

Staff (Manage Server): `/submissions list|approve|reject` `/elo set|add|remove` `/rulesadmin add|remove|reset`

Admins (Administrator): `/reaction-role [channel]` posts the get-roles panel (see below).

Admins (Administrator): `/unregister player reason` (both required) removes a player's registration, their Registered and rank roles, and the bot-set nickname. Anyone without the Administrator permission gets "You do not have permission to unregister players."

## Reaction roles

`/reaction-role` (Administrator only, hidden from everyone else) posts the **Select what you want to get pinged for here!** panel with the Updates, Events, Polls, Media and Giveaways reactions. Adding a reaction gives the role, removing it takes the role away. Any other emoji put on the panel is removed.

- Roles are found by name (Updates, Events, Polls, Media, Giveaways). To pin them to exact role IDs, fill in `roleId` for each entry in `src/reactionRoles.js`.
- The emoji and channel IDs are in the same file. The emojis must belong to the server the bot is in.
- The banner is `assets/get_roles.png` (1200x480, with the link text reading discord.gg/rankedbedwars). Replace the file to change it.
- The bot needs View Channel, Send Messages, Embed Links, Attach Files, Add Reactions, Read Message History, Use External Emojis and Manage Roles (its role above the five roles). Manage Messages lets it remove stray emojis.
- Panels keep working after restarts because they are saved in `database.json`.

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
