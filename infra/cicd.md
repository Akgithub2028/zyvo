# CI/CD for Zyvo itself

`.github/workflows/ci.yml` has three jobs.

- **check** runs on every push and pull request: installs dependencies, type-checks, builds the
  dashboard and the CLI package, checks `install.sh`, runs every migration on a fresh Postgres
  (twice, so a migration that cannot run again fails here instead of on the server), boots the API
  and calls it.
- **images** builds the multi-platform Docker images.
- **deploy** runs after `check` passes on a push to `main`. It runs the native installer over SSH,
  then checks `https://<domain>/api/health`. Deploys run one at a time.

Apps deployed *on* Zyvo do not need this: pushes to their repositories deploy them through the
GitHub App (Settings → GitHub).

## How native updates handle traffic

On an existing systemd installation the installer starts a temporary API and proxy on
loopback ports 14000 and 18080. Leave both ports free. Caddy reloads in place. The installer
checks both routes through Caddy before replacing the primary processes and again before
stopping the temporary services. The worker restarts last and consumes jobs as a single instance.
Custom Caddy routes must honor `ZYVO_API_UPSTREAM` and `ZYVO_PROXY_UPSTREAM`.

The first upgrade transfers loopback ports 4000 and 8080 to systemd while Caddy uses the
temporary services. Later restarts queue new local connections on the systemd sockets.
Long-lived streams may reconnect. The checkout, dependencies, Postgres and Redis are shared,
so keep migrations backward compatible. This process does not roll back code or database changes.

If the primary fails to start, the temporary listeners stay available. Check
`journalctl -u zyvo@api -u zyvo@proxy -u zyvo-standby@api -u zyvo-standby@proxy -u caddy`,
fix the cause and rerun the installer. Avoid stopping the temporary units or rebooting during
recovery. The routing override in `/run/zyvo-upstreams.env` is temporary.

## Turn on deploys

Until `ZYVO_HOST` is set, only `check` runs.

**1. A key for GitHub Actions.** On your computer:

```sh
ssh-keygen -t ed25519 -f zyvo-deploy -N "" -C "zyvo github actions"
```

**2. A deploy user on the server**, allowed to run the installer as root (it installs packages and
restarts services, so this key is root on the server: keep it only in GitHub's secrets):

```sh
sudo useradd --create-home --shell /bin/bash zyvo-deploy
sudo install -d -m 700 -o zyvo-deploy -g zyvo-deploy /home/zyvo-deploy/.ssh
echo 'PASTE THE CONTENTS OF zyvo-deploy.pub HERE' | sudo tee /home/zyvo-deploy/.ssh/authorized_keys
sudo chown zyvo-deploy:zyvo-deploy /home/zyvo-deploy/.ssh/authorized_keys
sudo chmod 600 /home/zyvo-deploy/.ssh/authorized_keys
echo 'zyvo-deploy ALL=(root) NOPASSWD: ALL' | sudo tee /etc/sudoers.d/zyvo-deploy
sudo chmod 440 /etc/sudoers.d/zyvo-deploy
```

Check it from your computer: `ssh -i zyvo-deploy zyvo-deploy@<server-ip> sudo true`.

**3. GitHub settings** (repository → Settings):

| Where | Name | Value |
|---|---|---|
| Secrets and variables → Actions → **Variables** | `ZYVO_HOST` | the server's IP |
| Secrets and variables → Actions → **Variables** | `ZYVO_DOMAIN` | e.g. `zyvo.example.com` |
| Secrets and variables → Actions → **Variables** | `ZYVO_SSH_USER` | `zyvo-deploy` |
| Environments → `production` → **Secrets** | `ZYVO_SSH_KEY` | the whole `zyvo-deploy` private key file |
| Environments → `production` → **Secrets** | `ZYVO_KNOWN_HOSTS` | output of `ssh-keyscan -t ed25519 <server-ip>` |

`ZYVO_HOST` must be a repository variable (not an environment variable): the workflow reads it
to decide whether to deploy at all. Under Environments → `production` you can also require a
reviewer, so each deploy waits for a click.

With the `gh` CLI the same settings are:

```sh
gh variable set ZYVO_HOST --body <server-ip>
gh variable set ZYVO_DOMAIN --body zyvo.example.com
gh variable set ZYVO_SSH_USER --body zyvo-deploy
gh secret set ZYVO_SSH_KEY --env production < zyvo-deploy
ssh-keyscan -t ed25519 <server-ip> | gh secret set ZYVO_KNOWN_HOSTS --env production
```

Then delete the local private key file, or keep it in a password manager.

**4. Push to `main`** (or Actions → CI/CD → Run workflow). The deploy job's log shows the
installer's output with keys masked as `[hidden]`, since the log of a public repository is public.
Read the setup key on the server instead: `sudo cat /root/zyvo-credentials.txt`.

If a deploy fails, the old version usually keeps running: the installer stops at the failing step
and says which. Fix it and push again, or run the installer by hand on the server.
