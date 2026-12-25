# Standalone self-hosted image (Node.js + built-in node:sqlite, no Cloudflare Workers required)
FROM node:22-alpine AS build
WORKDIR /app/web

ARG VITE_DISABLE_LANDING=
ARG VITE_TELEGRAM_BOT=
ENV VITE_DISABLE_LANDING=$VITE_DISABLE_LANDING
ENV VITE_TELEGRAM_BOT=$VITE_TELEGRAM_BOT

COPY web/package.json web/package-lock.json ./
RUN npm ci

COPY web/ ./
RUN npm run build:all

FROM node:22-alpine AS runtime
WORKDIR /app/web
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATABASE_PATH=/data/noteklase.sqlite

RUN mkdir -p /data && chown -R node:node /data
COPY --from=build --chown=node:node /app/web/dist ./dist
COPY --from=build --chown=node:node /app/web/dist-server ./dist-server

USER node
EXPOSE 3000
VOLUME ["/data"]

CMD ["node", "dist-server/index.mjs"]
