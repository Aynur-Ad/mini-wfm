FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN npm install --global pnpm@11.25.0
# Share downloaded packages across the five images. Limit registry traffic on slow links.
ENV pnpm_config_store_dir=/pnpm/store \
    pnpm_config_network_concurrency=6 \
    pnpm_config_fetch_timeout=180000 \
    pnpm_config_fetch_retries=4
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=mini-wfm-pnpm-v11,target=/pnpm/store,sharing=locked \
    --mount=type=cache,id=mini-wfm-pnpm-meta-v11,target=/root/.cache/pnpm \
    pnpm install --prefer-offline --frozen-lockfile
COPY tsconfig*.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src
RUN pnpm run build

FROM nginx:1.28-alpine
COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/dist /usr/share/nginx/html
USER nginx
EXPOSE 8080
ENTRYPOINT ["nginx", "-g", "daemon off;"]
