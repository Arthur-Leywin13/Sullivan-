FROM node:22-bookworm-slim

ENV NODE_ENV=production
ENV DATABASE_PATH=/app/data/database.sqlite

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --chown=node:node . .

RUN mkdir -p /app/data && chown -R node:node /app

USER node

CMD ["npm", "start"]
