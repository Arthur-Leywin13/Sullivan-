FROM node:22-alpine

WORKDIR /app

COPY package*.json
RUN npm ci --omit=dev

# COPY CODE SOURCE DU BOT
COPY . .
RUN mkdir -p /app/data &&  chown -R node:node /app

USER node
ENV NODE_ENV=production

CMD ["npm", "start"]