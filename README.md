# Next Downloader Bot

**Language:** English | [Русский](README.ru.md)

<p align="center">
  <a href="https://t.me/next_downloader_bot"><img src="https://img.shields.io/badge/Telegram-@next__downloader__bot-26A5E4?style=for-the-badge&logo=telegram&logoColor=white" alt="Open in Telegram" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/grammY-009dca?style=flat-square&logo=telegram&logoColor=white" alt="grammY" />
  <img src="https://img.shields.io/badge/pnpm-9.15.9-F69220?style=flat-square&logo=pnpm&logoColor=white" alt="pnpm" />
  <img src="https://img.shields.io/badge/Node.js-%3E%3D18-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Redis-DC382D?style=flat-square&logo=redis&logoColor=white" alt="Redis" />
  <a href="https://github.com/vchikalkin/next-downloader-bot"><img src="https://img.shields.io/github/stars/vchikalkin/next-downloader-bot?style=flat-square" alt="GitHub stars" /></a>
</p>

Telegram bot for **TikTok**, **Instagram**, **YouTube** (including Shorts), and **Pinterest**. Send a link in a private chat, a group, or a group with topics, and it returns the file. TikTok and Instagram come without watermarks when the source allows it.

Live bot: [t.me/next_downloader_bot](https://t.me/next_downloader_bot)

## What it supports

| Platform | Media | Notes |
|----------|--------|--------|
| TikTok | Video, photo posts | Short links (`vt` / `vm`) and full URLs. Built-in page resolver first. If that path fails, [saveapi.org](https://saveapi.org/) is the fallback when `SAVEAPI_ORG_API_KEY` is set |
| Instagram | Reels, posts, IGTV, stories, `/share/` URLs | The bot resolves `/share/` to the post, then uses the usual path. `/p/` goes to the built-in resolver first. Reels, IGTV, and stories try yt-dlp first. If that path fails, [saveapi.org](https://saveapi.org/) is the fallback when `SAVEAPI_ORG_API_KEY` is set |
| YouTube | Videos and Shorts | Free: [saveapi.org](https://saveapi.org/) around 480p when `SAVEAPI_ORG_API_KEY` is set, else [yt-dlp](https://github.com/yt-dlp/yt-dlp); up to **3 minutes** and **50 MB**. Plus: videos up to **720p**, **30 minutes**, **500 MB** |
| Pinterest | Image, carousel, video, and story pins | `/pin/` URLs, country domains, and `pin.it`. Built-in PinResource first. If that path fails, [saveapi.org](https://saveapi.org/) is the fallback when `SAVEAPI_ORG_API_KEY` is set. Free videos up to **3 minutes** |

Redis caches repeat URLs separately for Free and Plus. There is rate limiting, English and Russian i18n, optional Sentry, PostgreSQL for Plus, and Docker Compose for the bot, Redis, and a local Telegram Bot API.

## Plus

Plus is personal. Pay only with Telegram Stars in a private chat with the bot.

Default prices: 150 ★ for 1 month with renewal every 30 days, 400 ★ for 3 months, 700 ★ for 6 months, 1100 ★ for 12 months. Longer periods are one payment. The admin can change a price or take a period off sale with `/tariffs`.

`/plus` opens the plans. A 3-day trial is available once per account. `/terms` has the exact limits. `/paysupport` is for payment issues. `/support` is for other help. `/donate` is a voluntary thank-you and does not unlock Plus.

Free downloads stay at 3 minutes, current quality, and 50 MB. Streams are not downloaded.

## Commands

Private chat menu: `/start`, `/plus`, `/donate`, `/terms`, `/paysupport`, `/support`.

Admin private chat menu also lists `/grant`, `/stats`, `/users`, and `/tariffs`. `/grant` adds 7 days of Plus and takes a Telegram ID or a reply to a forwarded message. `/users` opens a paged list. Plus users have `⭐` on the left. Tap a user for Plus, trial, payments, and grants. The ID sits on its own line and copies with one tap. `Plus for 7 days` grants Plus from that card. Back returns to the same page. `/tariffs` opens the four Plus periods. Tap a period to change the price or turn it off. Back returns to the list.

## Try it

1. Open [@next_downloader_bot](https://t.me/next_downloader_bot)
2. Paste a URL, for example:
   - `https://vt.tiktok.com/...`
   - `https://www.instagram.com/reel/...`, `/p/...`, or `/share/...`
   - `https://www.youtube.com/watch?v=...` or `/shorts/...`
   - `https://www.pinterest.com/pin/...` or `https://pin.it/...`
3. Wait for the media. In a private chat the bot also sends the post text when it can extract one.

### Groups

Add the bot to a group or a forum (topics). Same rules in both.

To see every link, turn off Group Privacy in [@BotFather](https://t.me/BotFather) or make the bot an admin. Otherwise Telegram only sends it @mentions and replies to its own messages.

If the bot is an admin with **Delete messages**, it removes the original link (and your @mention message, when you used one) and posts the media with a short credit: `by @user from TikTok` / `Прислал @user из TikTok`. If that author has Plus, the credit starts with `⭐`. That is the usual setup for groups and topics.

Without delete rights, it replies to the link and leaves the message in place. There is no credit line on the media, and platform post text is private-chat only.

You can also reply to a link message and @mention the bot; it downloads that link.

Support: [@vchikalkin](https://t.me/vchikalkin)

## Stack

- [TypeScript](https://www.typescriptlang.org/) monorepo ([Turborepo](https://turbo.build/) + [pnpm](https://pnpm.io/))
- [grammY](https://grammy.dev/) Telegram bot framework
- [Redis](https://redis.io/) / [ioredis](https://github.com/redis/ioredis) for rate limits, media cache, and the Plus user row
- PostgreSQL for users, Plus, trial, payments, admin grants, and Plus tariffs
- [Zod](https://zod.dev/) for env validation
- [saveapi.org](https://saveapi.org/) for YouTube when `SAVEAPI_ORG_API_KEY` is set; [yt-dlp](https://github.com/yt-dlp/yt-dlp) + ffmpeg as fallback. Instagram, Pinterest, and TikTok use the same key only after the current download path fails
- [Pino](https://getpino.io/) logging, optional [Sentry](https://sentry.io/)

## Prerequisites

- Node.js >= 18
- pnpm 9.15.9 (see `packageManager` in root `package.json`)
- Redis
- PostgreSQL
- Telegram bot token from [@BotFather](https://t.me/BotFather)
- For YouTube outside Docker: `yt-dlp` on `PATH` (or set `YTDLP_PATH`)

## Install and run

```bash
git clone https://github.com/vchikalkin/next-downloader-bot.git
cd next-downloader-bot
pnpm install
```

Create `.env` in the repo root (the dev script also loads `.env.local`):

```env
BOT_TOKEN=
TELEGRAM_API_ROOT=https://api.telegram.org
DONATE_LINK=https://example.com
DATABASE_URL=postgres://user:pass@localhost:5432/bot
ADMIN_TELEGRAM_ID=

REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# Optional
RATE_LIMIT=2
RATE_LIMIT_TIME=3000
SENTRY_DSN=
YTDLP_PATH=
SAVEAPI_ORG_API_KEY=
```

```bash
pnpm dev      # apps/bot with tsx watch
pnpm build
pnpm start
```

Other scripts: `pnpm lint`, `pnpm format`.

## Environment variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `BOT_TOKEN` | yes | | Token from @BotFather |
| `TELEGRAM_API_ROOT` | yes | | API base URL (`https://api.telegram.org` or local Bot API) |
| `DONATE_LINK` | yes | | CloudTips URL on the donate `RUS Cards` button |
| `DATABASE_URL` | yes | | Aiven PostgreSQL URL. Keep `sslmode=require`. Compose mounts `certs/ca.pem` and sets `NODE_EXTRA_CA_CERTS` |
| `ADMIN_TELEGRAM_ID` | yes | | Telegram ID that can `/grant`, `/stats`, `/users`, and `/tariffs` |
| `MEDIA_DIR` | no | OS temp | Shared folder the local Bot API can read |
| `TELEGRAM_LOCAL` | no | off | Set to `1` when the Bot API runs with `--local` |
| `REDIS_PASSWORD` | yes | | Redis password |
| `REDIS_HOST` | no | `redis` | Redis host |
| `REDIS_PORT` | no | `6379` | Redis port |
| `RATE_LIMIT` | no | `2` | Max requests per timeframe (per user) |
| `RATE_LIMIT_TIME` | no | `3000` | Rate-limit window in ms |
| `SENTRY_DSN` | no | | Sentry DSN |
| `YTDLP_PATH` | no | | Path to `yt-dlp` binary if not on `PATH` |
| `SAVEAPI_ORG_API_KEY` | no locally, yes in production | | [saveapi.org](https://saveapi.org/) key. YouTube primary path (480p); yt-dlp is the fallback. Instagram, Pinterest, and TikTok fallback after the current download path fails. Free plan is 10 req/min and 1000 credits, enough for local checks. Production needs a paid plan. Deploy fails if the GitHub secret is empty |

For Compose with [aiogram/telegram-bot-api](https://hub.docker.com/r/aiogram/telegram-bot-api), also set `TELEGRAM_API_ID` and `TELEGRAM_API_HASH` from [my.telegram.org](https://my.telegram.org).

## Docker

Local / self-host stack (builds the bot image):

```bash
# .env as above, plus TELEGRAM_API_ID / TELEGRAM_API_HASH for the Bot API container
docker compose -f docker-compose.dev.yml up -d
```

Production compose (`docker-compose.yml`) pulls `${DOCKERHUB_USERNAME}/next-downloader-bot:${BOT_IMAGE_TAG}` and runs Redis, the bot, and Telegram Bot API. Put the Aiven project CA at `certs/ca.pem` next to that compose file. CI on `master` builds the image, pushes it to Docker Hub, and deploys via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

## Project layout

```
apps/bot/                 Telegram bot (grammY)
  src/bot/features/       welcome, download, unhandled
  src/utils/              tiktok, instagram, pinterest, youtube / yt-dlp, redis, extract
  locales/                en.ftl, ru.ftl
packages/                 shared eslint / typescript / lint-staged configs
docker-compose.yml        production stack
docker-compose.dev.yml    local build + ports for Redis / Bot API
```

Download flow: validate URL → detect platform → Redis cache hit or fetch → send media → cache file ids for the next request with the same URL and the same plan.

Daily dump: `DATABASE_URL=... scripts/backup-postgres.sh`. Keep dumps off the bot VPS disk if you can. If PostgreSQL is briefly down, the bot answers with the generic error, sends the real error to Sentry, and does not drop a file it already sent.

## Internationalization

Fluent files live in `apps/bot/locales/`:

- `en.ftl` — English
- `ru.ftl` — Russian

To add a language, add a `.ftl` file, wire it in `apps/bot/src/bot/i18n.ts`, and update the bot name / descriptions through the settings helpers if you need them on Telegram’s side.

## Contributing

1. Fork and branch from `master`
2. Keep the diff small and match the existing TypeScript and lint setup
3. Open a PR against [vchikalkin/next-downloader-bot](https://github.com/vchikalkin/next-downloader-bot)

Issues: [github.com/vchikalkin/next-downloader-bot/issues](https://github.com/vchikalkin/next-downloader-bot/issues)

## Disclaimer

You are responsible for how you use downloaded media. Respect platform terms and copyright. Do not use this for content you are not allowed to copy or redistribute.

## Links

| | |
|--|--|
| Bot | [t.me/next_downloader_bot](https://t.me/next_downloader_bot) |
| Source | [github.com/vchikalkin/next-downloader-bot](https://github.com/vchikalkin/next-downloader-bot) |
| Support | [t.me/vchikalkin](https://t.me/vchikalkin) |
| grammY | [grammy.dev](https://grammy.dev/) |
| Telegram Bot API | [core.telegram.org/bots/api](https://core.telegram.org/bots/api) |
| yt-dlp | [github.com/yt-dlp/yt-dlp](https://github.com/yt-dlp/yt-dlp) |
| Redis | [redis.io/docs](https://redis.io/docs/) |
