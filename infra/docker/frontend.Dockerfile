ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-alpine AS build
ENV CI=true
RUN npm install --global pnpm@12.23.0
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter "@platform/frontend..." --ignore-scripts
RUN pnpm --filter "@platform/frontend^..." build
RUN pnpm --filter @platform/frontend exec vite build

FROM nginxinc/nginx-unprivileged:stable-alpine AS runtime
COPY infra/nginx/frontend.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/frontend/dist /usr/share/nginx/html
EXPOSE 8080
