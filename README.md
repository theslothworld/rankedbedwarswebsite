# Ranked Bedwars

Discord bot for ranked games, plus the website (`web/`).

Things to know before touching it:

- Use your own bot token and test server. Two bots on one token will both reply.
- Channel and role IDs are hardcoded in `src/config.js`, `src/ranks.js` and `src/reactionRoles.js`.
- The bot needs the Server Members and Message Content intents.
- Its role has to sit above the roles it hands out.
- Data is a JSON file in `DATA_DIR` (or `./data`). On Railway, attach a volume or it gets wiped on deploy.
- Screenshot reading needs a Gemini, Groq or OpenRouter key.
- The website is on Vercel, the API runs inside the bot (`src/web.js`).

Never commit `.env`.
