# Zyvo documentation

Deploy from Git or your terminal, manage your databases, and host your applications on infrastructure you control. Zyvo brings builds, releases, logs, domains, and team access together on your own server.

## Get started

Start with Docker running on your machine. Clone Zyvo and build the self-hosted instance from source.

```sh
git clone https://github.com/Akgithub2028/zyvo.git
cd zyvo
sh install.sh --build
```

On Windows PowerShell, use `.\install.ps1 -Build` instead. Open `http://127.0.0.1:4080` on the Docker host and create your first admin account. Follow the [installation guide](compose.md) for requirements, setup keys, network settings, and updates.

Zyvo runs on a laptop, home server, or VPS with Docker. The host needs Git, free ports 80, 443 and 4080, and enough memory for your applications and builds. For a small VPS, start with 2 vCPUs, 2 GB RAM and 30 GB of disk. Restrict deployment access to trusted users and repositories.

## Deploy an application

From the dashboard, select **New project**, enter a Git repository URL, and select **Deploy** on the project page. Use the [GitHub integration](deploy/github.md) to deploy private repositories or build on every push. You can also [deploy a folder with the CLI](deploy/cli.md).

## Choose your hosting setup

- [Local network](start/lan.md) — serve an app to devices on the same network.
- [VPS with a domain](start/vps.md) — run public applications with HTTPS.
- [Temporary public link](start/share.md) — share a local app with someone outside your network.
- [Cloudflare Tunnel](start/cloudflare.md) or [Tailscale Funnel](start/funnel.md) — publish from behind a router.

## Manage your infrastructure

Add [custom domains](domains.md), provision [databases and backups](databases.md), configure [team access](accounts.md), and inspect [logs and hardware usage](logs.md). The [architecture guide](architecture.md) explains the release lifecycle and how requests reach your apps.

If something is not working, start with [troubleshooting](troubleshooting.md).
