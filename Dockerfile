# Zyvo in Docker: one image runs the API, the worker or the proxy (see compose.yaml), and the
# `caddy` target serves the dashboard and HTTPS. Builds for linux/amd64 and linux/arm64.
#
#   docker compose up -d --build

FROM node:24-alpine AS build
WORKDIR /srv/zyvo
COPY . .
RUN npm ci --no-audit --no-fund --loglevel=error \
 && npm run build:web --silent \
 && test -s apps/web/dist/index.html

FROM node:24-alpine AS zyvo
# The worker builds and runs apps with the host's Docker (its socket is mounted): it needs the
# Docker CLI with BuildKit, and Git to clone repositories.
RUN apk add --no-cache docker-cli docker-cli-buildx git openssl tini
WORKDIR /srv/zyvo
COPY --from=build /srv/zyvo /srv/zyvo
COPY infra/docker/entrypoint.sh /usr/local/bin/zyvo-entrypoint
COPY infra/docker/setup-key.sh /usr/local/bin/setup-key
RUN chmod 755 /usr/local/bin/zyvo-entrypoint /usr/local/bin/setup-key
ENV NODE_ENV=production \
    ZYVO_APP_NETWORK=direct \
    API_HOST=0.0.0.0 \
    PROXY_HOST=0.0.0.0
ENTRYPOINT ["/sbin/tini", "--", "zyvo-entrypoint"]
CMD ["api"]

FROM caddy:2.11.9-alpine AS caddy
COPY --from=build /srv/zyvo/apps/web/dist /srv/zyvo/apps/web/dist
COPY infra/Caddyfile infra/Caddyfile.http infra/zyvo-common.caddy /etc/caddy/
COPY infra/docker/caddy-entrypoint.sh /usr/local/bin/zyvo-caddy
RUN chmod 755 /usr/local/bin/zyvo-caddy
ENTRYPOINT ["zyvo-caddy"]
