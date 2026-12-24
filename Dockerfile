FROM node:22-bookworm-slim

ENV NODE_ENV=production
ENV DATABASE_PATH=/app/data/database.sqlite

WORKDIR /app

COPY package*.json ./
# Build sqlite3 against this container's glibc instead of downloading a
# prebuilt native binary that may require a newer GLIBC than Debian provides.
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && npm_config_build_from_source=true npm ci --omit=dev \
    && npm cache clean --force \
    && apt-get purge -y --auto-remove python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY --chown=node:node . .

RUN mkdir -p /app/data && chown -R node:node /app

USER node

CMD ["npm", "start"]
