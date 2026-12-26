FROM node:22-slim
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter '!@lecit/desktop' && pnpm build
RUN mkdir /data && chown node /data
USER node
CMD ["node", "apps/server/src/main.ts"]
