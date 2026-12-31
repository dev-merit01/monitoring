FROM node:24.24.0-bookworm-slim
WORKDIR /srv/demo
ENV NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends python3 && rm -rf /var/lib/apt/lists/*
RUN npm install --global pnpm@11.25.0
COPY . .
RUN pnpm install --frozen-lockfile && INTERNAL_API=http://api:4100 pnpm build
RUN install -d -m 0700 -o node -g node /srv/demo/.demo && chown -R node:node /srv/demo/apps/web/.next
USER node
CMD ["node","--import","tsx","apps/api/main.ts"]
