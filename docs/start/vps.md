# VPS with a domain

Use a Linux VPS with Docker Engine and Compose. For small apps, start with 2 vCPUs, 2 GB RAM and 30 GB disk. Allow extra memory or swap for builds.

1. Reserve a stable public IP. Set A records for `zyvo.example.com` and `*.zyvo.example.com` to that IP. Add AAAA records only if IPv6 reaches this server.
2. Allow TCP 80 and 443 in the provider and host firewalls. Restrict SSH to your admin addresses. Keep Postgres, Redis, API and proxy ports private.
3. Replace the sample domain and run these commands on the VPS.

```sh
git clone https://github.com/Akgithub2028/zyvo.git
cd zyvo
sh install.sh --mode public --domain zyvo.example.com
curl -fsS https://zyvo.example.com/api/health
```

4. Allow time for Caddy to issue a certificate. Open the HTTPS dashboard and enter the setup key privately. [Deploy a project](../deploy/github.md) and check its HTTPS address. Each app host gets a certificate on first access.
5. Schedule [backups](../compose.md#backups). Rerun `sh install.sh` from the checkout to update. To place new projects elsewhere, [add an SSH server](ssh.md).

For a systemd install on Ubuntu or Debian, see [native hosting](../host-install.md).

[Zyvo guides](../../README.md)
