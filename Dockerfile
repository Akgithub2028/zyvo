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
RUN apk add --no-cache docker-cli docker-cli-buildx docker-cli-compose git openssl tini \
 && docker compose version
# Railpack plans builds for repositories without a Dockerfile or package.json (Python, Go, PHP,
# Ruby, Java, ...); Docker's own BuildKit runs the plan through Railpack's frontend image.
ARG RAILPACK_VERSION=0.46.1
ARG TARGETARCH
RUN set -eu; \
    case "${TARGETARCH:-amd64}" in amd64) arch=x86_64 ;; arm64) arch=arm64 ;; *) echo "No Railpack build for $TARGETARCH" >&2; exit 1 ;; esac; \
    file="railpack-v${RAILPACK_VERSION}-${arch}-unknown-linux-musl.tar.gz"; \
    cd /tmp; \
    base="https://github.com/railwayapp/railpack/releases/download/v${RAILPACK_VERSION}"; \
    for attempt in 1 2 3; do \
      wget -q -T 60 "$base/$file" "$base/checksums.txt" && break; \
      [ "$attempt" = 3 ] && exit 1; rm -f "$file" checksums.txt; sleep 5; \
    done; \
    grep " ${file}\$" checksums.txt | sha256sum -c -; \
    tar -xzf "$file" -C /usr/local/bin railpack; \
    rm -f "$file" checksums.txt; \
    railpack --version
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
