FROM node:24-bookworm-slim AS dependencies
WORKDIR /app
RUN npm install --global pnpm@11.25.0
# Share downloaded packages across the five images. Limit registry traffic on slow links.
ENV pnpm_config_store_dir=/pnpm/store \
    pnpm_config_network_concurrency=6 \
    pnpm_config_fetch_timeout=180000 \
    pnpm_config_fetch_retries=4
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

FROM dependencies AS build
RUN --mount=type=cache,id=mini-wfm-pnpm-v11,target=/pnpm/store,sharing=locked \
    --mount=type=cache,id=mini-wfm-pnpm-meta-v11,target=/root/.cache/pnpm \
    pnpm install --prefer-offline --frozen-lockfile
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN pnpm build \
    && find dist -type f ! -name '*.js' -delete \
    && test -f dist/main.js \
    && test -f dist/seed/demo.js \
    && test -f dist/seed/staff-demo.js \
    && test -f dist/dashboard/refresh-summary.js \
    && test -f dist/leaves/expire-pending-leaves.js

FROM dependencies AS production-dependencies
RUN --mount=type=cache,id=mini-wfm-pnpm-v11,target=/pnpm/store,sharing=locked \
    --mount=type=cache,id=mini-wfm-pnpm-meta-v11,target=/root/.cache/pnpm \
    pnpm install --prefer-offline --prod --frozen-lockfile

RUN node -e 'const p = require("./package.json"); p.scripts = {"seed:demo": "node dist/seed/demo.js", "seed:staff": "node dist/seed/staff-demo.js", "dashboard:refresh": "node dist/dashboard/refresh-summary.js", "leaves:expire": "node dist/leaves/expire-pending-leaves.js"}; delete p.devDependencies; require("fs").writeFileSync("package.json", JSON.stringify(p))'

FROM node:24-bookworm-slim AS runtime
RUN npm install --global pnpm@11.25.0

ENV NODE_ENV=production
WORKDIR /app
RUN echo "verifyDepsBeforeRun: false" > pnpm-workspace.yaml
COPY --from=production-dependencies /app/package.json ./
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
RUN mkdir -p /data/attachments && chown node:node /data/attachments
USER node
CMD ["node", "dist/main.js"]
