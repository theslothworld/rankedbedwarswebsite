# Ranked Bedwars Bot

ELO ranks, registration, season rules and game scoring for the Ranked Bedwars server.

## Setup

1. Install Node.js 20.11 or newer.
2. `.env` is already filled in. `REGISTERED_ROLE_ID` is the role given on registration.
3. In the Developer Portal, enable **Server Members Intent** and **Message Content Intent** under Bot.
4. Invite the bot with `bot` and `applications.commands`, and the permissions View Channels, Send Messages, Embed Links, Manage Roles, Manage Nicknames, Connect and Move Members (the last two are for the AFK system below).
5. In Server Settings > Roles, drag the bot's role **above** the Registered role, the AFK role and all 21 rank roles. Without this it cannot hand out roles.
6. Run:

```bash
npm install
npm start
```

On start the bot sets its avatar from `assets/logo.png`, uploads its custom emojis and deploys the slash commands. Each step is skipped when nothing has changed, so restarts are quick.

## Registration

`/register username` only works in the register channel. It replies with a green "You are registered as IGN" embed and gives the player:

- the **Registered** role
- the **Coal** role (0 ELO)
- the nickname `[0] IGN`

`/update` gives the same roles to anyone who registered earlier or rejoined the server.

## Custom emojis

Every PNG in `assets/emojis` is uploaded as a bot emoji, so they work in any channel without being added to the server. Rank icons are named `rank_<rank>.png`. The item, block and box icons are built from the Minecraft textures (nearest-neighbour upscaled, blocks drawn as inventory cubes). To change one, replace the PNG with the same file name and restart; changed files are deleted and re-uploaded automatically. If an emoji shows as plain text, give the bot (or @everyone) **Use External Emojis** in that channel.

## Commands

Players: `/register` `/nick` `/removenick` `/toggleprefix` `/update` `/upload` `/stats-upload` `/stats-upload-delete` `/bedwars` `/info` `/leaderboard` `/games` `/game` `/history` `/queuestats` `/ranks` `/rules` `/guide`

Staff (Manage Server): `/cancelgame` `/voidgame` `/elo set|add|remove` `/rulesadmin add|remove|reset`

Admins (Administrator): `/reaction-role [channel]` posts the get-roles panel (see below).

Admins (Administrator): `/unregister player reason` (both required) removes a player's registration, their Registered and rank roles, and the bot-set nickname. Anyone without the Administrator permission gets "You do not have permission to unregister players."

## Reaction roles

`/reaction-role` (Administrator only, hidden from everyone else) posts the **Select what you want to get pinged for here!** panel with the Updates, Events, Polls, Media and Giveaways reactions. Adding a reaction gives the role, removing it takes the role away. Any other emoji put on the panel is removed.

- Roles are found by name (Updates, Events, Polls, Media, Giveaways). To pin them to exact role IDs, fill in `roleId` for each entry in `src/reactionRoles.js`.
- The emoji and channel IDs are in the same file. The emojis must belong to the server the bot is in.
- The banner is `assets/get_roles.png` (1200x480, with the link text reading discord.gg/rankedbedwars). Replace the file to change it.
- The bot needs View Channel, Send Messages, Embed Links, Attach Files, Add Reactions, Read Message History, Use External Emojis and Manage Roles (its role above the five roles). Manage Messages lets it remove stray emojis.
- Panels keep working after restarts because they are saved in `database.json`.

## AFK system

Anyone sitting in the **Waiting room** voice channel with no activity for 5 minutes gets the **AFK** role first and is then moved to the **AFK** voice channel. The moment they leave the AFK channel (disconnect, or move anywhere) the role is removed.

- Counts as activity: muting or unmuting the mic, deafening or undeafening, turning the camera on or off, starting or stopping a stream, chatting, typing, reacting and using a slash command. Anyone currently streaming or on camera is never idle. Joining or returning to the Waiting room starts a fresh 5 minutes.
- Only members with the AFK role can join the AFK channel. At start the bot sets the channel permissions itself (@everyone cannot Connect; the AFK role and the bot can). Anyone who still gets in without the role (an admin, a manual move) is disconnected.
- The bot does not join voice channels. It works from Discord's voice state events (mute, deafen, camera, stream) and message activity only.
- Safety net: every 15 seconds the bot also removes the AFK role from anyone who is not in the AFK channel, which covers restarts and missed events.
- Bot permissions: Manage Roles with the bot role above the AFK role, and Move Members. Manage Channels (or Manage Roles) lets it set the AFK channel permissions automatically; without it, set them by hand. Server Members Intent must stay enabled.
- The IDs live in `src/config.js` and can be overridden in `.env`: `AFK_ROLE_ID`, `AFK_CHANNEL_ID`, `WAITING_ROOM_ID`, `AFK_TIMEOUT_MINUTES` (default 5). The logic is in `src/afk.js`.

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

## Queues and games

IDs are in `match` in `src/config.js`. Queues: 0-600 (0-599 ELO), 600+, and the PUPS, PUGS and Premium role queues.

1. The first 8 eligible players are split at random into two voice channels, `Game N Team 1` and `Game N Team 2`.
2. A private thread opens in the games channel with the players, teams and season rules.
3. A player in the game sends the screenshot in the thread (then presses the winning team) or uses `/upload`.
4. ELO is applied, the result is posted in the games channel, and the thread and voice channels are deleted.

The winner is read from the screenshot when possible; otherwise a player reports it. Check the screenshot if it is disputed and use `/voidgame`. Use `/cancelgame` for a game that never gets a screenshot; its players cannot queue again until it ends.

### Extra bot permissions

Manage Channels, Manage Roles, Move Members, Connect and View Channel (including on the Team Calls category), and in the games channel: Send Messages, Send Messages in Threads, Create Private Threads, Manage Threads, Attach Files, Embed Links. Players need View Channel, Send Messages in Threads and Attach Files in the games channel.

The `/bedwars` card uses `assets/fonts/Minecraft.otf` (OFL, by Idrees Hassan). Result images use the Monocraft font (`assets/fonts`) and player heads from mc-heads.net.

## AI keys (screenshot reading)

Add at least one to `.env` (and to the Railway variables if `.env` is not deployed). They are tried in this order:

- `GEMINI_API_KEY` from aistudio.google.com/apikey
- `GROQ_API_KEY` from console.groq.com/keys
- `OPENROUTER_API_KEY` from openrouter.ai/keys

Free tiers have daily limits and model names change. Override the models with `GEMINI_MODELS`, `GROQ_MODELS` or `OPENROUTER_MODELS` (comma separated). Screenshots are sent to the provider, and free tiers may use them for training.

## Live Hypixel stats

`/hypixel-bedwars`, `/hypixel-duels` and `/hypixel-skywars` read the official Hypixel API. Set `HYPIXEL_API_KEY` in `.env` (and in your host's variables). A Development Key expires after about two days; register an app on developer.hypixel.net for a permanent one.
