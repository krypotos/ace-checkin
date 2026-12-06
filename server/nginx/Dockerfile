# Production nginx image: builds the web client and serves it alongside the API proxy.
# Build context is the repository root (see docker-compose.prod.yml).

FROM node:20-alpine AS web-build
WORKDIR /web
COPY web-client/package.json web-client/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web-client/ ./
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=web-build /web/dist /usr/share/nginx/html
