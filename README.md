# Helios

A calm new tab with your day, your tools and your notes. Helios is a browser extension for Chrome and Firefox, and the successor to [Opsis](https://github.com/PraisesPJMT/opsis).

**Early days:** so far it has the clock, the day arc, themes that switch between day and night, search, bookmarks, AI links, quotes, notes, tasks, a calendar with reminders, and focus sessions, timers and alarms.

Your work stays on your computer. In Chrome, Helios can also keep it in a folder you choose, with notes as plain Markdown files.

## Run it

You need Node 22 or later.

```sh
npm install
npm run dev          # opens Chrome with Helios loaded (Chrome must be installed)
npm run dev:firefox  # the same in Firefox
```

To load it into your own browser, run `npm run build`, open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick `.output/chrome-mv3`.

## Check it

```sh
npm run typecheck
npm test
npm run build
```

Built with [WXT](https://wxt.dev), React, TypeScript and Tailwind CSS.
