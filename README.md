# Ranked Bedwars Discord Bot

A private Discord bot for the Ranked Bedwars server. It includes the ELO/rank system from your screenshots, automatic rank-role and nickname synchronization, editable season rules, player profiles/leaderboards, and staff-reviewed match submissions.

## 1. Important token security

The bot token pasted into the chat must be treated as compromised. Open the Discord Developer Portal, select this application, open **Bot**, and click **Reset Token**. Copy the newly generated token into `.env`. Do not reuse or share the old token.

The `.env` file already contains the Application ID and Server ID you supplied. The token field is intentionally a placeholder until you paste the newly generated token:

```env
DISCORD_TOKEN=PASTE_YOUR_NEW_BOT_TOKEN_HERE
CLIENT_ID=1584060332501110866
GUILD_ID=1577895652514594916
```

Keep `.env` private. Do not upload it to GitHub or send it to anyone.

## 2. Discord Developer Portal setup

1. Open the application with ID `1584060332501110866`.
2. Under **Bot**, reset the token and copy the new one into `.env`.
3. Enable **Server Members Intent** under Privileged Gateway Intents.
4. Under **OAuth2 → URL Generator**, select the `bot` and `applications.commands` scopes.
5. Give the bot these server permissions: **View Channels**, **Send Messages**, **Embed Links**, **Read Message History**, **Manage Roles**, and **Manage Nicknames**.
6. Invite the bot to server `1577895652514594916`.

### Role hierarchy is essential

In **Server Settings → Roles**, move the bot's role above every one of the 21 Ranked Bedwars rank roles and above the highest roles held by members whose nicknames it must manage. The bot also needs permission to manage nicknames. All role IDs are configured in `src/constants.js`; they must exist in this server and must match the IDs you supplied.

## 3. Install and start

Use Node.js 20.11 or newer.

```bash
npm install
npm start
```

The bot registers its guild slash commands automatically when it starts. You can also deploy them without starting the bot by running `npm run deploy`.

## 4. ELO and rank behavior

- New registrations start at **0 ELO** and receive the **Coal** role.
- Their nickname becomes `[0] MinecraftName`.
- The bot chooses the highest rank threshold the player has reached.
- When ELO changes, the bot assigns the new rank role and removes the other Ranked Bedwars rank roles. Unrelated roles are left alone.
- The nickname is updated to `[current ELO] MinecraftName`.
- `/removenick` resets the server nickname and turns off the ELO prefix. `/toggleprefix` turns the prefix back on or off.
- `/elo set`, `/elo add`, and `/elo remove` require **Manage Server** permission. They also synchronize the player's rank and nickname immediately.

### Rank thresholds and match values

The following values are copied from the ELO screenshot. For a match approval, the winner receives the win value for their rank before the match. The loser loses the loss value for their rank before the match. If the winner is marked MVP, the winner also receives their rank's MVP bonus. ELO cannot go below 0.

| Rank | Starting threshold | Win | Loss | MVP |
|---|---:|---:|---:|---:|
| Coal | 0 | +35 | -10 | +15 |
| Iron | 100 | +30 | -10 | +15 |
| Gold | 200 | +30 | -15 | +15 |
| Diamond | 300 | +25 | -15 | +10 |
| Emerald | 400 | +25 | -20 | +10 |
| Sapphire | 500 | +20 | -20 | +10 |
| Ruby | 600 | +20 | -25 | +5 |
| Crystal | 700 | +15 | -25 | +5 |
| Opal | 800 | +15 | -30 | +5 |
| Amethyst | 900 | +10 | -30 | +5 |
| Obsidian | 1000 | +10 | -35 | +5 |
| Aquamarine | 1100 | +10 | -35 | +5 |
| Aventurine | 1200 | +10 | -35 | +5 |
| Onyx | 1300 | +10 | -40 | +5 |
| Quartz | 1400 | +5 | -45 | +5 |
| Topaz | 1500 | +5 | -50 | +5 |
| Zircon | 1600 | +5 | -55 | +5 |
| Pearl | 1700 | +5 | -60 | +5 |
| Moonstone | 1800 | +5 | -65 | +5 |
| Celestite | 1900 | +5 | -70 | +5 |
| Elite | 2000 | +5 | -75 | +5 |

## 5. Commands

### Players

- `/register username` — register a Minecraft username, start at 0 ELO, receive Coal. Minecraft names are kept unique within this Discord server.
- `/nick username` — change the registered Minecraft username.
- `/removenick` — reset the server nickname and disable its ELO prefix.
- `/toggleprefix` — toggle the `[ELO]` nickname prefix.
- `/update` — synchronize your own rank role and nickname.
- `/elo view user` — view ELO and profile information.
- `/info user` — view a public player profile.
- `/leaderboard category` — ELO, wins, losses, games, or win rate.
- `/ranks` — show all rank thresholds and ELO rewards.
- `/history user` — show the player's recent approved matches.
- `/game id` — view a match by ID.
- `/rules` — display the current season rules.
- `/queuestats` — show registered players, approved matches, and pending proofs.
- `/guide` — show the command guide.

### Staff (Manage Server)

- `/elo set user amount reason` — set exact ELO.
- `/elo add user amount reason` — add ELO.
- `/elo remove user amount reason` — remove ELO; ELO is floored at 0.
- `/rulesadmin add category item` — add a season rule.
- `/rulesadmin remove category item` — remove a season rule.
- `/rulesadmin reset` — restore the screenshot defaults.
- `/submissions list` — review pending match proof submissions.
- `/submissions approve id winner loser mvp` — approve a match and apply ELO/stat changes. MVP is optional and must be the winner.
- `/submissions reject id reason` — reject a submission.

## 6. Season rules included by default

- **Allowed All Game:** Ladders, Packed Ice, Blue Side Island, Diamond Armour, Diamond Sword, Water (only at your base).
- **Allowed after Emerald II:** Invis Potion.
- **Allowed after Bed Break:** Yellow Side Island, Jump Potion, Speed Potion, Bridge Eggs, Fireballing Diamonds, Knockback Sticks, Pearls.
- **Not Allowed:** Obsidian, Bows, Punch Bows, Pop-Up Towers.

Use `/rulesadmin` to customize these lists. `/rules` always displays the latest saved version.

## 7. Match submission and review flow

1. A registered player runs `/submit image` and attaches the match screenshot.
2. Staff run `/submissions list` and open the proof link.
3. Staff verify the result themselves, then run `/submissions approve id winner loser mvp` or `/submissions reject id reason`.
4. On approval, the bot updates ELO, win/loss/game/MVP stats, player rank roles, and `[ELO]` nicknames.

The bot does **not** read or verify screenshots automatically. Staff must verify the screenshot and enter the correct winner, loser, and optional MVP. Each submission can only be reviewed once. Registration stores the Minecraft username the member enters; it does not verify Hypixel/Minecraft account ownership.

## 8. Data and backups

Player profiles, match history, pending submissions, and season rules are stored in `data/database.json`. Back this file up regularly. Do not edit it while the bot is running. The bot keeps the most recent 500 approved matches and the last 25 manual/match ELO adjustments per player.

## Notes

This build implements the requested ELO/rank/nickname system, player stats, screenshot submission review, and configurable season rules. The reference guide also shows queue captain selection, team-call permissions, voice-party management, cosmetics, and screenshare workflows; those features need their own queue/voice/channel configuration and are not included in this first build.
