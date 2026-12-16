FROM node:24-alpine AS dependencies
WORKDIR /app
RUN npm install -g pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
FROM dependencies AS build
COPY . .
RUN pnpm build
FROM dependencies AS runtime
ENV NODE_ENV=production
COPY --from=build /app/dist ./dist
USER node
CMD ["node","dist/main.js"]
