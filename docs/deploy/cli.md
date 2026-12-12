# Deploy from your computer

Use Node.js 20 or newer. These commands assume a local LAN install on port 80. For a VPS use the HTTPS dashboard URL in both commands.

```sh
npm install -g http://127.0.0.1/zyvo-cli.tgz
zyvo login --url http://127.0.0.1
zyvo projects
```

From the Zyvo checkout on the Docker host, `zyvo status`, `zyvo pause`, `zyvo stop` and `zyvo start` call the [Compose launchers](../compose.md). They always manage the local installation regardless of the selected login profile. Use `zyvo pause` for an [automatic two-minute warning](../compose.md#automatic-pause-warnings) before stopping local hosting, or `zyvo stop` for an immediate stop.

Sign in with your email and password. The CLI saves credentials in `~/.zyvo/config.json`. An existing single login becomes the `default` profile. Logging in selects the new profile. Use different names to keep both logins.

```sh
zyvo login --profile laptop --url http://127.0.0.1
zyvo login --profile vps --url https://zyvo.example.com
zyvo profiles
zyvo use laptop
```

Commands that take a project slug use the selected profile. Folder uploads and variable commands use the folder's saved server even after you switch profiles. A missing or changed login stops deployment. Select the intended server and use `zyvo link <slug>` to change an association.

After publishing an app, an admin can [verify its public route](../development.md#verify-public-hostnames) with `zyvo verify cloudflare shop "Shop home"` or `zyvo verify funnel shop "Shop home"`. Replace the quoted text with something unique in the public home page HTML.

## Upload a folder

From the folder containing the app, run the following.

```sh
zyvo deploy
```

The first deployment creates a project named after the folder. It records the project ID, slug, profile and server URL in `.zyvo/project.json`. It asks before adding `.zyvo/` to `.gitignore` in a terminal. See [monorepos](monorepo.md) for subfolders. Run the same command after editing the app. To associate a different folder with an existing project, use `zyvo link <slug>` before deploying.

- The CLI picks static mode for a front-end build without a start script or a plain HTML site. A Dockerfile, a start script or a recognized language project file selects server mode. Use `--mode`, `--name`, `--slug` and `--port` to override defaults on the first upload.
- In Git it includes tracked files and untracked files allowed by `.gitignore`. It skips `node_modules`, `.git`, `.zyvo` and `.env` or `.env.*` files except `.env.example`. Git deployments still include committed files. Keep secrets outside the upload and add them in **Configuration → Environment variables**.
- Compressed uploads have a 100 MB default limit (`ZYVO_UPLOAD_MAX_MB`). The dashboard's **Deploy** button can rebuild the last upload.

## Import variables

Run these in a linked folder. Use HTTPS for remote servers. The CLI shows the destination and names before importing. Press Enter to decline or type `y` to merge. Matching keys are replaced. Other keys are kept.

```sh
zyvo env push .env.production
zyvo env list
zyvo env set MAIL_TOKEN
zyvo env unset OLD_TOKEN
zyvo deploy
```

Without a file argument, `push` tries `.env.local` then `.env.production`. For scripts, `--yes` skips the prompt. Use `set NAME` for a hidden prompt. Passing `NAME=value` can leave the value in shell history. The CLI lists names only. A build warning lists missing keys from `.env.example`.

In **Configuration → Environment variables**, open **Paste a .env file**, paste the block, import it and review before saving. Both importers accept comments, quoted values, multiline quotes and optional `export`. They do not execute commands or expand references. Redeploy after changes.

## Manage a deployment

Use `zyvo --help` for logs, metrics, redeploys and rollback. For a project called `shop`, the following commands show the [custom domain](../domains.md) workflow. Check the DNS instructions after adding the hostname.

```sh
zyvo domains add shop store.example.org --www
zyvo domains list shop
```

Use `zyvo domains www shop store.example.org off` to disable the redirect and `zyvo domains remove shop store.example.org` to detach the domain. Reinstall the CLI from the dashboard URL after a server upgrade to get new commands.

[Zyvo guides](../../README.md)
