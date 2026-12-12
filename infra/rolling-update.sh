#!/usr/bin/env bash
# Sourced by install.sh. The optional, root-owned environment file affects Caddy's
# next reload only. A reboot always uses the enabled primary services.
upstreams=/run/zyvo-upstreams.env

install_listener() {
  local name=$1 port=$2
  cat > "/etc/systemd/system/zyvo-$name.socket" <<EOF
[Unit]
Description=Zyvo $name loopback socket

[Socket]
ListenStream=127.0.0.1:$port
Service=zyvo@$name.service

[Install]
WantedBy=sockets.target
EOF
  install -d "/etc/systemd/system/zyvo@$name.service.d"
  printf '[Unit]\nRequires=zyvo-%s.socket\nAfter=zyvo-%s.socket\n' "$name" "$name" \
    > "/etc/systemd/system/zyvo@$name.service.d/listener.conf"
}

probe() {
  local role=$1 url=$2
  shift 2
  curl -fsS --noproxy '*' --max-time 3 -D - -o /dev/null "http://127.0.0.1:$url" "$@" 2>/dev/null \
    | tr -d '\r' | grep -ix "X-Zyvo-Listener: $role" >/dev/null
}

ready() {
  local role=$1 api proxy
  case "$2" in
    caddy) api=8082/api/health; proxy=8081 ;;
    direct)
      if [ "$role" = standby ]; then api=14000/health; proxy=18080
      else api=4000/health; proxy=8080; fi ;;
  esac
  probe "$role" "$api" && probe "$role" "$proxy/ready" -H 'Host: zyvo-probe.invalid'
}

wait_ready() {
  local deadline=$((SECONDS + 60))
  until ready "$@"; do
    [ "$SECONDS" -lt "$deadline" ] || return 1
    sleep 1
  done
}

route() {
  if [ "$1" = standby ]; then
    printf '%s\n' ZYVO_API_UPSTREAM=127.0.0.1:14000 ZYVO_PROXY_UPSTREAM=127.0.0.1:18080 \
      > "$upstreams.new" || return 1
    mv -f "$upstreams.new" "$upstreams" || return 1
  else
    rm -f "$upstreams" || return 1
  fi
  systemctl reload caddy && wait_ready "$1" caddy
}

update_primary() {
  local name=$1
  if systemctl is-active --quiet "zyvo-$name.socket"; then
    systemctl restart "zyvo@$name"
  else
    # One-time adoption. The legacy process owns the port until it exits.
    systemctl stop "zyvo@$name" &&
      systemctl start "zyvo-$name.socket" &&
      systemctl start "zyvo@$name"
  fi
}

rollout() {
  local rolling=false
  if [ -f "$upstreams" ] || { systemctl is-active --quiet caddy &&
    systemctl is-active --quiet zyvo@api && systemctl is-active --quiet zyvo@proxy; }; then
    rolling=true
    # 'start' also resumes an interrupted rollout without killing a serving standby.
    systemctl start zyvo-standby@api zyvo-standby@proxy
    if ! wait_ready standby direct; then
      if [ ! -f "$upstreams" ]; then systemctl stop zyvo-standby@api zyvo-standby@proxy; fi
      die "Standby readiness failed. Check journalctl -u zyvo-standby@api -u zyvo-standby@proxy"
    fi
    info "Standby API and proxy are ready"
    if ! route standby; then
      # A failed reload can still leave either configuration live. Keep both.
      die "Could not verify the standby through Caddy. Both services were kept. Check Caddy and rerun."
    fi
    info "Verified Caddy is routing to standby"
  fi

  if ! update_primary api || ! update_primary proxy || ! wait_ready primary direct; then
    die "Primary startup failed. Caddy routing was left in place. Check journalctl -u zyvo@api -u zyvo@proxy and rerun."
  fi
  info "Primary API and proxy are ready"
  if [ "$rolling" = true ]; then
    if ! route primary; then
      route standby || warn "Could not verify the fallback. Both pairs are still running."
      die "Caddy failed the primary routing check. Inspect its configuration and rerun."
    fi
    info "Verified Caddy is routing to primary"
    systemctl stop zyvo-standby@api zyvo-standby@proxy
  else
    if systemctl is-active --quiet caddy; then systemctl reload caddy; else systemctl start caddy; fi
    wait_ready primary caddy || die "Caddy could not reach the Zyvo listeners"
  fi
  # Only one worker consumes the queue. Its post-start hooks can now use port 4000.
  systemctl restart zyvo@worker
}
