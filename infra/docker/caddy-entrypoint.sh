#!/bin/sh
# Caddy for Zyvo in Docker. Public mode gets HTTPS certificates (Caddyfile); LAN and tunnel mode
# serve plain HTTP (Caddyfile.http). Caddy needs the root key for its certificate check.
set -eu
set -a
. /secrets/zyvo.env
set +a
unset POSTGRES_PASSWORD GITHUB_WEBHOOK_SECRET
settings="${ZYVO_NETWORK_DIR:-/zyvo-network}/dashboard"
if [ -s "$settings" ]; then
  {
    read -r ZYVO_MODE
    read -r ZYVO_BASE_DOMAIN
  } < "$settings"
  export ZYVO_MODE ZYVO_BASE_DOMAIN
fi
case "${ZYVO_MODE:-lan}" in
  public) config=/etc/caddy/Caddyfile ;;
  lan|tunnel) config=/etc/caddy/Caddyfile.http ;;
  *) echo "ZYVO_MODE must be public, lan or tunnel (got: $ZYVO_MODE)" >&2; exit 1 ;;
esac
if [ "${1:-}" = reload ]; then
  exec caddy reload --config "$config" --adapter caddyfile
fi
exec caddy run --config "$config" --adapter caddyfile
