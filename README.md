# Helios

A calm new tab with your day, your tools and your notes. Helios is a browser extension for Chrome and Firefox, and the successor to [Opsis](https://github.com/PraisesPJMT/opsis).

**Early days:** so far it has the clock, the day arc, themes that switch between day and night, search, bookmarks, AI links, quotes, notes, tasks, a calendar with reminders, and focus sessions, timers and alarms.

Your work stays on your computer. In Chrome, Helios can also keep it in a folder you choose, with notes as plain Markdown files. Browsers that share that folder keep the same notes, lists and settings. If you want it on another computer too, it can sync with a private GitHub repository of yours or a Google Drive folder, encrypted if you like.

## Run it

You need Node 22 or later.

```sh
npm install
npm run dev          # opens Chrome with Helios loaded (Chrome must be installed)
npm run dev:firefox  # the same in Firefox
```

To load it into your own browser, run `npm run build`, open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick `.output/chrome-mv3`.

## GitHub sync

Signing in goes through a GitHub App that you register once. It has no server and no secret.

1. Open **GitHub → Settings → Developer settings → GitHub Apps → New GitHub App**.
2. Give it a name, such as `Helios yourname`, and any homepage address.
3. Tick **Enable Device Flow**. Under **Webhook**, untick **Active**.
4. Under **Repository permissions**, set **Contents** to **Read and write**. Leave everything else as it is.
5. Choose where it can be installed: **Only on this account** for yourself, or **Any account** to share your build.
6. Create it, then put its Client ID and the last part of its address (`github.com/apps/...`) in a file called `.env`:

```sh
WXT_GITHUB_CLIENT_ID=Iv23...
WXT_GITHUB_APP=helios-yourname
```

7. Start Helios again and open **Settings → Storage and sync → Connect GitHub**.

## Developer desk

The desk reads pull requests and checks through a second GitHub App, separate from sync, so it can read your work repositories without being able to change them.

1. Make another GitHub App as above, with **Enable Device Flow** ticked and **Webhook** off.
2. Under **Repository permissions**, set **Pull requests**, **Checks** and **Commit statuses** to **Read-only**. Leave **Contents** at **No access**.
3. Put its Client ID and name in `.env`:

```sh
WXT_GITHUB_DESK_CLIENT_ID=Iv23...
WXT_GITHUB_DESK_APP=helios-desk-yourname
```

4. Start Helios again and press **Connect GitHub** on the desk. Pull requests in public repositories show at once. For private ones, press **Choose repositories** and install the app on them.

The desk's other tools need no account.

## Google Drive sync

Signing in goes through a Google client that you register once. Helios asks only for the `drive.file` scope, so it sees only the files it made.

1. Open the [Google Cloud console](https://console.cloud.google.com/), make a project, and turn on the **Google Drive API** for it.
2. Under **Google Auth Platform**, fill in the consent screen. Add `.../auth/drive.file` under **Data access**, and yourself under **Audience → Test users** while it is in testing.
3. Under **Clients**, create a client of type **Web application**. It needs no secret.
4. Under **Authorised redirect URIs**, add the address the browser gives Helios. **Settings → Storage and sync** shows it on the Google Drive card while no client is set. It looks like `https://<id>.chromiumapp.org/` in Chrome and `https://<id>.extensions.allizom.org/` in Firefox. Chrome's changes if the extension's folder changes, so add each one you use.
5. Put the Client ID in `.env`:

```sh
WXT_GOOGLE_CLIENT_ID=1234...apps.googleusercontent.com
```

6. Start Helios again and open **Settings → Storage and sync → Connect Google Drive**.

Google signs Helios out after an hour and Helios signs in again by itself, without a window, while you stay signed in to Google in that browser.

## A new wallpaper every day

The daily picture comes from Unsplash, which asks for a key. Without one, the switch in **Settings → Appearance → Wallpaper** stays off; Ridgeline and your own picture work either way.

1. Make an app at [unsplash.com/oauth/applications](https://unsplash.com/oauth/applications). It needs no extra permissions.
2. Put its **Access Key** in `.env`:

```sh
WXT_UNSPLASH_KEY=abc123...
```

3. Start Helios again. A new app may ask Unsplash for 50 pictures an hour, and Helios asks for one a day on each computer.

## The Firefox helper

Firefox does not let extensions write to a folder, so in Firefox Helios asks a small program, the Helios helper, to do it. It is in `helper/`, written in Rust with no dependencies. It answers only Helios (`helios@praisespjmt`), and only reads and writes inside the folder Helios names. It never removes a folder.

To try it from this repository:

```sh
npm run build:helper
./helper/target/release/helios-helper install
```

`install` copies it to `~/.local/share/helios` (macOS: `~/Library/Application Support/Helios`, Windows: `%LOCALAPPDATA%\Helios`) and tells Firefox where it is. `uninstall` takes it away again and leaves the Helios folder alone.

People get it from **Download helper** in Helios, which points at a GitHub release named `helper-v` plus the version in `src/lib/helper.ts`. Pushing a tag such as `helper-v1.0.0` builds it for Linux, macOS and Windows (`.github/workflows/helper.yml`). Change the version in `src/lib/helper.ts`, `helper/Cargo.toml` and the tag together.

## Check it

```sh
npm run typecheck
npm run build:helper  # npm test talks to the real helper when it is built
npm test
npm run build
cargo test --manifest-path helper/Cargo.toml
```

Built with [WXT](https://wxt.dev), React, TypeScript and Tailwind CSS.
