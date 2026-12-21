# Helios

A new-tab dashboard, shipped as a browser extension. It is the successor to
[Opsis](https://github.com/PraisesPJMT/opsis) (React, Vite, Tailwind), whose code can be reused.

## Working agreements

- **The owner writes the commit messages.** Do not commit or push. Leave changes in the working tree and say what changed.
- Build one feature at a time, matching the Figma design. Read the screen in Figma before building it.
- Run `npm run typecheck`, `npm test` and `npm run build` before calling something done.

## Design

Figma: https://www.figma.com/design/ZvxAk254r35cmIestnJrB7 (file key `ZvxAk254r35cmIestnJrB7`)

- **Design System** page: foundations and components (Button, Icon Tile, Toggle, Chip, Field, Manage Row, Toast, App Rail, Nav Item, Day Arc, Clock Digital, Clock Analog...).
- **Flow Map** page: every feature from start to finish. Each box links to its screen.
- **App** page: 102 screens, 1440 x 900, wired as a clickable prototype.

`src/styles/tokens.css` mirrors the Figma variables. If a value changes in one, change it in the other.
Use the Tailwind names (`bg-canvas`, `text-secondary`, `rounded-card`, `p-card`), never raw hex values.
Fonts: Funnel Display (headings, clock), Funnel Sans (interface), JetBrains Mono (code, times, paths). Icons: lucide.

Rules the design follows:

- Tools and settings share one shell: App Rail on the left, then the heading, then cards.
- Every list (bookmarks, search engines, AI links, quotes, calendars) is managed the same way: add, edit, drag to reorder (Alt + up/down on the keyboard), remove with an undo toast. Build this once and reuse it.
- Problem messages say what happened, what is safe, and what to press.

## Stack

| Part | Choice | Status |
|---|---|---|
| Extension | WXT, React, TypeScript, Vite | set up |
| Styling | Tailwind 4 on CSS variables | set up |
| Navigation | TanStack Router with hash history (extension pages have no server) | add with the first tool |
| Remote data | TanStack Query (GitHub pull requests, service status) | add with Developer desk |
| Notes editor | Tiptap, saved as Markdown | add with Notes |
| Local data | IndexedDB as the fast copy, `~/Documents/Helios` as the readable copy | add with bookmarks |

Next.js and TanStack Start were ruled out: there is no server, and extension security rules block the inline scripts Next.js exports.

## Decisions

- **Themes:** five day/night pairs, or any light theme mixed with any dark one. Open sky (daylight, midnight), Horizon (dawn, dusk), Woodland (meadow, forest), Contrast (paper, eclipse), Slate (stone, graphite). Six accents, four roundness levels, three densities.
- **Theme schedule:** sunrise to sunset, follow the computer, set times, always day, always night. Location never leaves the computer.
- **Clock faces:** digital Classic, Stacked, Mono, Flip, Words, Dots. Analog Classic, Minimal, Numerals, Station, Orbit, Rings.
- **Every tool can be turned off** and is syncable: calendar (always on, on hover, off), notes, ideas board, tasks, timer and alarms, developer desk. Wallpaper is optional.
- **Storage:** notes are Markdown files, everything else is JSON.
- **GitHub sync:** device code sign-in, into one private repository the person picks.
- **Google Drive sync:** extension sign-in with the `drive.file` scope, so Helios only sees files it made.
- **Permissions:** ask for each one when its feature needs it, not at install.

## Known limits

- Firefox does not let extensions write to a folder. It needs a small native helper app; until it is installed, notes stay in browser storage.
- In Chrome, folder access may have to be granted again after a restart. The design has a screen for this.
- Alarms ring only while the browser is running.
- Test Google sign-in on Firefox early. It works differently from Chrome.

## Where things are

- `src/entrypoints/newtab/` the page, `src/entrypoints/background.ts` the background worker
- `src/lib/appearance.ts` theme pairs, schedule and saving. Set times, follow computer, always day and always night work; real sunrise and sunset is not built.
- `src/components/` Home and DayArc

## Build order

1. ~~Project, tokens, clock, day arc, automatic day/night switch~~ done
2. Settings shell with Appearance and Clock (all 12 faces)
3. The shared list manager, with bookmarks, search engines, AI links and quotes
4. Calendar, tasks, timer and alarms
5. Notes, with the local folder
6. GitHub sync, then Google Drive sync
7. Ideas board, developer desk, command palette
8. First run, wallpaper, Firefox helper
