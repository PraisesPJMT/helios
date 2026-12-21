# Helios

A calm new tab with your day, your tools and your notes. Helios is a browser extension for Chrome and Firefox, and the successor to [Opsis](https://github.com/PraisesPJMT/opsis).

**Early days:** so far it has the clock, the day arc, themes that switch between day and night, search, bookmarks, AI links, quotes, notes, tasks, a calendar with reminders, and focus sessions, timers and alarms.

Your work stays on your computer. In Chrome, Helios can also keep it in a folder you choose, with notes as plain Markdown files. If you want it on another computer too, it can sync with a private GitHub repository of yours, encrypted if you like.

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

## Check it

```sh
npm run typecheck
npm test
npm run build
```

Built with [WXT](https://wxt.dev), React, TypeScript and Tailwind CSS.
