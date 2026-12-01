# syntax=docker/dockerfile:1
# Shared image for the Node.js services. Build from the repo root:
#   docker build -f infra/docker/node-service.Dockerfile --build-arg SERVICE=auth-service .
ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-alpine AS build
ARG SERVICE
ENV CI=true
RUN npm install --global pnpm@12.23.0
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter "@platform/${SERVICE}..." --ignore-scripts
RUN pnpm --filter "@platform/${SERVICE}..." build
RUN pnpm --filter "@platform/${SERVICE}" deploy --legacy --prod /out

FROM node:${NODE_VERSION}-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out ./
RUN mkdir -p /tmp/uploads && chown node:node /tmp/uploads
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
