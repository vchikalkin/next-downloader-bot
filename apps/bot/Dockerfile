ARG NODE_VERSION=22
ARG PROJECT=bot

# Alpine image
FROM node:${NODE_VERSION}-alpine AS alpine
RUN apk update
RUN apk add --no-cache libc6-compat

FROM alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PNPM_HOME/bin:$PATH"
RUN mkdir -p /pnpm/bin && \
    apk add --no-cache libc6-compat && \
    corepack enable && \
    pnpm install turbo dotenv-cli --global

FROM base AS pruner
ARG PROJECT
WORKDIR /app
COPY . .
RUN turbo prune --scope=${PROJECT} --docker

FROM base AS builder
WORKDIR /app

COPY --from=pruner /app/out/json/ .
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=pruner /app/out/pnpm-workspace.yaml ./pnpm-workspace.yaml

RUN --mount=type=cache,id=pnpm,target=~/.pnpm-store pnpm install --frozen-lockfile

COPY --from=pruner /app/out/full/ .

COPY turbo.json turbo.json

# Build-time placeholders only. Runtime env comes from Compose. Do not copy host .env.
RUN printf '%s\n' \
    'BOT_TOKEN=build' \
    'TELEGRAM_API_ROOT=http://localhost:8081' \
    'REDIS_PASSWORD=build' \
    'DONATE_LINK=https://example.com' \
    'DATABASE_URL=postgres://build' \
    'ADMIN_TELEGRAM_ID=1' \
    > .env

RUN dotenv -e .env turbo run build --filter=${PROJECT}...
RUN rm -f .env
RUN --mount=type=cache,id=pnpm,target=~/.pnpm-store pnpm prune --prod --no-optional
RUN rm -rf ./**/*/src

FROM alpine AS runner
ARG PROJECT

# Pin yt-dlp (Alpine package is often too old for YouTube). Bump version + sha when updating.
ARG YT_DLP_VERSION=2026.11.23
ARG YT_DLP_SHA256=e8665ed64d6b9172773e812f891fb707a0cb1ee8d9ef4fc1acb00cabee4c5256
RUN apk add --no-cache \
    ca-certificates \
    ffmpeg \
    python3 \
    curl \
  && curl -fsSL "https://github.com/yt-dlp/yt-dlp/releases/download/${YT_DLP_VERSION}/yt-dlp" -o /usr/local/bin/yt-dlp \
  && echo "${YT_DLP_SHA256}  /usr/local/bin/yt-dlp" | sha256sum -c - \
  && chmod a+rx /usr/local/bin/yt-dlp \
  && apk del curl

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 botuser
RUN mkdir -p /media && chown botuser:nodejs /media
USER botuser

WORKDIR /app
COPY --from=builder --chown=nodejs:nodejs /app .
WORKDIR /app/apps/${PROJECT}

CMD ["node", "dist/index.cjs"]
