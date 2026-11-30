FROM node:22-bookworm-slim

# Prisma needs OpenSSL
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npx prisma generate && npm run build

ENV NODE_ENV=production \
    PORT=3000 \
    DATABASE_URL=file:/data/masterji.db
EXPOSE 3000
VOLUME /data

CMD ["sh", "docker-entrypoint.sh"]
