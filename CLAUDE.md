# Helios

A new-tab dashboard, shipped as a browser extension. It is the successor to
[Opsis](https://github.com/PraisesPJMT/opsis) (React, Vite, Tailwind), whose code can be reused.

## Working agreements

- **The owner writes the commit messages.** Do not commit or push. Leave changes in the working tree and say what changed.
- Build one feature at a time, matching the Figma design. Read the screen in Figma before building it.
- Run `npm run typecheck`, `npm test` and `npm run build` before calling something done.

## Design

Figma: https://www.figma.com/design/ZvxAk254r35cmIestnJrB7 (file key `ZvxAk254r35cmIestnJrB7`)

- **Design System** page: foundations and components (Button, Icon Tile, Toggle, Chip, Tag, Field, Manage Row, Toast, App Rail, Nav Item, Day Arc, Clock Digital, Clock Analog...).
- **Flow Map** page: every feature from start to finish. Each box links to its screen.
- **App** page: 140 screens, 1440 x 900, wired as a clickable prototype.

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
| Navigation | TanStack Router with hash history (extension pages have no server) | set up |
| Remote data | TanStack Query (GitHub pull requests, service status, local servers) | set up |
| Notes editor | Tiptap, saved as Markdown, loaded only when Notes opens | set up |
| Local data | IndexedDB as the fast copy, a folder the person picks as the readable copy | set up, folder in Chrome only |

Next.js and TanStack Start were ruled out: there is no server, and extension security rules block the inline scripts Next.js exports.

## Decisions

- **Themes:** three modes: a day and night pair, one light theme, or one dark theme. A single theme stays on day and night. There are five pairs, or any light theme mixed with any dark one. Open sky (daylight, midnight), Horizon (dawn, dusk), Woodland (meadow, forest), Contrast (paper, eclipse), Slate (stone, graphite). Six accents, four roundness levels, three densities.
- **Theme schedule:** only for a pair. Sunrise to sunset, follow the computer, or set times. The old "always day" and "always night" are converted to a single theme when settings load. Location never leaves the computer.
- **Clock faces:** digital Classic, Stacked, Mono, Flip, Words, Dots. Analog Classic, Minimal, Numerals, Station, Orbit, Rings.
- **Day arc:** optional, on by default. Six styles: Arc (default), Band, Hours, Wave, Loop, Line. All share one 1000 x 360 frame and work with every clock face; a face too large for a style is scaled down. When it is off, the clock moves to the middle of the free space. On Wave, sunrise and sunset always sit on the horizon, whatever the length of the day.
- **Every tool can be turned off** and is syncable: calendar (always on, on hover, off), notes, ideas board, tasks, timer and alarms, developer desk. Wallpaper is optional.
- **Calendars:** a Helios calendar can be edited; an `.ics` address is read only, read again every hour, and kept from a year back to two years ahead. Google sign-in comes with step 6; until then a Google calendar works through its secret `.ics` address. An event's times are wall-clock times. All-day reminders count back from 9:00.
- **Tasks:** a task typed without a day is for today; clearing its date in Edit moves it to "No date". "This week" is the six days after today. Late tasks stay in Today. A ticked task stays in view until midnight and is kept after that, though no screen shows it yet. A repeating task makes its next one when it is ticked. A project exists while a task uses it.
- **Timer:** focus, countdown and stopwatch run side by side and are counted from the clock, so they are right after a sleep. A long break is 15 minutes. Sessions count from one each day. A session that is reset still counts the minutes done. The three sounds are made in code, with no audio files.
- **Alarms:** with no days picked, an alarm rings once and turns itself off. It rings for 30 seconds and its card stays until dismissed. If the browser was closed, it still rings up to an hour late. Quiet hours show alarms without a sound. Only alarms that ring once show in the calendar.
- **"Remind me about tasks"** starts off, although Figma shows it on, as it needs permission. A task's own choice wins over it.
- **Turning tools off:** only the calendar has a switch so far. The rest belong to the Widgets settings page, which is not built.
- **Storage:** notes are Markdown files, everything else is JSON. The location, the folder and a running timer are never written to the folder.
- **Folder:** notes go both ways, so they can be edited in any app. Changed on one side, the other follows. Changed on both, both versions are kept, the folder's one as "(from the folder)". A file that goes missing is written again: notes are only removed in Helios. Lists and settings go both ways too, so two browsers that share a folder (on one computer, or through an app like Dropbox) stay the same: they are merged item by item and field by field, and if both changed the same field, this browser wins. The folder is looked at when a tab is opened, shown or brought to the front, and after each change. The first time a folder is chosen, nothing says what either side removed, so both are joined and the folder's own file is also put in `older/`; so is a file that cannot be read, before it is written again. Unlike GitHub's "Look and layout", settings always go to the folder.
- **Notes:** the file starts with `tags:` and `created:`, then `# Title`. "Edited" is the file's own time. A note from another app that does not say when it was made shows only "Edited". Its name follows the title, and so do `[[links]]` in other notes. Opening a note never changes its file; the first edit writes it the way Helios writes Markdown. Pictures are files in `notes/images/` and are never removed.
- **Ideas board:** each board starts from a question in the middle, blank or from a template (mind map, pros and cons, five whys, crazy eights). Ideas sit on their own or in groups, joined by links. The note, link and group tools act on a click; V, N, L and G pick them. Drag the background or scroll to move around; there is no zoom yet. A selected idea shows votes, "Expand idea" and a remove button the design does not have (Delete works too). "Give me a prompt" adds a question from a list kept in Helios. "Expand idea" and the sparkles open the first AI link that takes a question, with the board's question and ideas in the address; nothing is sent otherwise. "Turn group into tasks" makes tasks for today, each linked back to its idea, and opens Tasks; a project is one word, so a group's name is offered only when it is one. Pictures are kept with the notes' pictures, so they go to `notes/images/` and sync with Notes. Every board, group, idea and link is one item in the `ideas` list, so sync merges them one by one. Boards are listed and removed from "Boards" beside the count, which the design does not show.
- **Developer desk:** GitHub goes through a second GitHub App that may only read pull requests, checks and commit statuses, so "It cannot change your code" is true even on work repositories. Its sign-in is kept apart from sync's: disconnecting one leaves the other. Public repositories show at once; private ones once the app is installed on them ("Choose repositories"). Reviews and your pull requests are read every two minutes while a tab is in front. "Use GitLab instead" is left out, as there is no GitLab support; "Not now" hides the GitHub card instead. A desktop alert says when a check fails on one of your pull requests, once per commit; what was failing when alerts were turned on is not announced. A task linked to a GitHub pull request is ticked when it merges, looked at every five minutes. Local servers need leave to reach `localhost` the first time; a browser can only talk to web servers, so a database port shows as "not a web server" rather than running or stopped, and a web server is named by its page's title. Service status reads the GitHub, npm and Vercel status pages, which any page may read. The JWT decoder, regex tester and quick tools (JSON, Base64, UUID, Timestamp, Colour, Hash, Cron, Diff) run on the computer. Hash leaves out MD5, which browsers cannot make. Snippets are a managed list at Settings → Developer desk → Manage snippets; pressing one on the desk copies it. "Choose tools" opens the desk's settings.
- **`@` in a note** adds its line to Tasks, linked to the note. The words stay in the note, and ticking one does not tick the other.
- **"Search your notes too"** is on, as nothing leaves the computer. The words as typed stay the first row, so Enter still searches the web.
- **GitHub sync:** device code sign-in through a GitHub App that may only read and write file contents, in the private repositories the person picks. Making the repository happens on GitHub's own filled-in form, although Figma has Helios do it, as that would need the much wider "Administration" permission. Everything goes in a `helios/` folder. Each sync takes over changes first, then saves its own as one commit. It runs in the page, not in the background worker: when a tab opens or is shown, and five seconds after a change.
- **Sync and changes on both sides:** lists are merged item by item and field by field; if both changed the same field, the computer that syncs last wins. Only notes ask. `notes-index.json` says which file is which note, so ids, and the links from tasks, are the same everywhere. Something changed on one side and removed on the other stays. An emptied folder on GitHub is filled again and removes nothing here.
- **What syncs:** "Calendar", "Ideas" and "Snippets" were added to the design's list. Calendar addresses go along, and they can be secret. Look and layout starts off.
- **Encrypt before upload** starts off, although Figma shows it on, as it needs a passphrase. It is a property of the repository: other computers follow and ask for the passphrase. File names are hidden too. Older versions in the history stay readable.
- **Google Drive sync:** extension sign-in with the `drive.file` scope, so Helios only sees files it made. It uses Google's sign-in for web pages that have no server (the "implicit" flow, which Google calls legacy but still supports), through `identity.launchWebAuthFlow`, as Firefox has no `getAuthToken`. The token lasts an hour and is renewed without a window. The folder is one Helios made, found by a hidden mark, so the design's "Another folder" is left out: Google's folder picker cannot run in an extension page. Drive and GitHub follow the same rules (`src/lib/sync.ts`), and both can be on at once; a deleted file goes to Drive's bin.
- **Permissions:** ask for each one when its feature needs it, not at install. So far: `bookmarks` (Import from browser), `notifications` (reminders and failed builds), and single sites for search suggestions, calendar addresses, signing in to GitHub and `localhost` for the desk's local servers. Any site may be asked for, but only the one needed is. `alarms`, `identity` (Google sign-in, which Firefox cannot ask for later), and `offscreen` in Chrome, are granted at install, and browsers do not show them. Notifications are asked for once, when the first alarm or timer is set; it rings whatever the answer.
- **Search suggestions** start off, although Figma shows them on: they need permission and send what is typed to the engine. Each engine only gets words meant for it.
- **Bookmark names and icons:** the name is guessed from the address, not read from the page, because reading it would need permission for every site. Unknown sites load their own `/favicon.ico`, or show their first letter.

## Known limits

- Firefox does not let extensions write to a folder. It needs a small native helper app; until it is installed, notes stay in browser storage.
- The folder has only been tested with a stand-in for Chrome's folder picker, not in Chrome itself. Chrome gives the folder's name but not its full path, and cannot open it, so the design's path and "Open" button are left out.
- The developer desk's GitHub cards have only been tested with a stand-in for GitHub's GraphQL API, not with GitHub itself. They need a second GitHub App in `.env`, see the README. Without it the desk offers no GitHub card.
- Reaching `localhost` from an extension page has only been tried in Firefox's test browser, not in Chrome, which may also ask about the local network.
- GitHub sync has only been tested with a stand-in that follows git's rules, not with GitHub itself. It needs a GitHub App and a `.env` file, see the README. Without them the Connect button is off.
- Google Drive sync has only been tested with a stand-in for Drive and for the browser's sign-in window, not with Google itself. It needs a Google client in `.env`, see the README.
- Drive cannot save several files as one step. Helios looks again just before saving, but two computers saving the same note in the same second can still lose one of the two edits.
- Two computers that tick the same repeating task before they sync each make its next one.
- Markdown the editor does not know, such as footnotes or raw HTML, may be simplified when that note is edited.
- In Chrome, folder access may have to be granted again after a restart. The design has a screen for this.
- Alarms ring only while the browser is running.
- Chrome's background worker cannot play sound, so it opens a hidden page, `src/entrypoints/ring/`. This has not been tried in Chrome yet.
- Test Google sign-in on Firefox early. It works differently from Chrome.

## Where things are

- `src/entrypoints/newtab/` the page, `src/entrypoints/background.ts` the background worker
- `src/router.tsx` the routes. A new settings section needs a route here and a `to` in `src/components/settings/SettingsShell.tsx`.
- `src/lib/store.ts` settings in localStorage, shared by every open tab
- `src/lib/appearance.ts` theme pairs and schedule, `src/lib/sun.ts` sunrise and sunset. The location is stored under its own key so it is never synced.
- `src/lib/clock.ts` clock faces, day arc styles and options, `src/lib/day-arc.ts` where the sun sits in each style, `src/components/clock/` how they are drawn. `ClockStage` puts the clock and arc together, on Home and in the previews.
- `src/lib/list-store.ts` lists in IndexedDB, `src/lib/list.ts` add, move, remove and undo. `src/lib/lists.ts` has every list, its starting items and its options.
- `src/components/settings/ListPage.tsx` a whole settings page for one list. A new list needs a `createList`, a dialog in `src/components/lists/` and a page that passes both to `ListPage`.
- `src/lib/links.ts` web addresses and known sites. A new brand icon needs an SVG in `src/assets/brands/` (black changed to `currentColor`) and a line in `SITES`.
- `src/lib/search.ts` short codes and "ai", `src/lib/suggest.ts` suggestions, `src/lib/quotes.ts` which quote shows
- `src/lib/calendar.ts` calendars, events, options and month maths. `src/lib/ics.ts` reads calendar files (ical.js, loaded only when needed), `src/lib/feeds.ts` keeps addresses up to date, `src/lib/event-text.ts` reads "tomorrow 3pm".
- `src/lib/reminders.ts` the page sets one browser alarm for the next reminder, from events, tasks, alarms and timers together; the background worker shows and rings it. The worker cannot read localStorage, so the page saves what it needs with `savePlan`.
- `src/lib/timer.ts` timers, focus sessions and their settings. `src/lib/alarms.ts` when alarms ring, and what is ringing. `src/lib/sounds.ts` the sounds. `src/lib/use-reminders.ts` runs in every tab and moves the timers on. `src/components/timer/` the tool.
- `src/components/calendar/` the calendar tool. `useCalendar()` gives every event that is shown. A new tool needs a route, a `to` in `AppRail.tsx` and a tile in `src/components/home/Dock.tsx`.
- `src/lib/tasks.ts` tasks: reading "ship docs friday 5pm #work", repeating, grouping and wording. `src/components/tasks/` the tool.
- `src/lib/notes.ts` notes, their files, tags, links and search. `src/components/notes/` the tool: `NoteEditor.tsx`, and `extensions.ts` for what the editor understands.
- `src/lib/folder.ts` the folder: choosing it, reading, writing and "Export everything". `src/lib/note-sync.ts` decides what to do with each note and has no side effects. A new list needs a line in `LISTS` there, or it is not backed up. `src/lib/saved.ts` tells the folder and GitHub sync when something was saved, and by whom.
- `src/lib/sync.ts` sync for every service: what syncs, each round, encrypting and when it runs. A new list needs a line in `GROUPS` there. `src/lib/github.ts` and `src/lib/drive.ts` fit GitHub and Drive to it, `src/lib/github-api.ts` and `src/lib/drive-api.ts` sign in and send requests, `src/lib/services.ts` lists them. `src/lib/remote-notes.ts` (notes) and `src/lib/merge.ts` (lists) decide what to do and have no side effects. `src/lib/encrypt.ts` the passphrase. `src/components/sync/` the cards and dialogs.
- `src/lib/desk.ts` the desk's options, snippets, ports and service status. `src/lib/desk-github.ts` pull requests, checks, alerts and merged tasks, through `DESK_APP` in `github-api.ts`. `src/lib/devtools.ts` the tools themselves, with no side effects. `src/lib/use-desk.ts` the TanStack Query client and `useDeskWatch`, which runs in every tab. `src/components/desk/` the page, `ToolDialog.tsx` the quick tools.
- `src/lib/ideas.ts` boards, templates, moving ideas between groups, prompts and making tasks. `src/components/ideas/` the tool: `Board.tsx` the canvas, `MakeTasks.tsx` the dialog.
- `src/components/home/` what sits around the clock on Home
- `src/components/ui/` shared controls (Button, Chip, Card, SettingRow, Dialog, Field, ListManager, Toaster, SiteIcon). Call `showToast` from `src/lib/toast.ts`; its button says Undo unless given another label.

## Build order

1. ~~Project, tokens, clock, day arc, automatic day/night switch~~ done
2. ~~Settings shell with Appearance and Clock (all 12 faces)~~ done, except one switch in Set times: "Fade between them"
3. ~~The shared list manager, with bookmarks, search engines, AI links and quotes~~ done, except the ⌘K hint in the search bar (needs the command palette)
4. ~~Calendar~~ done, except Google sign-in (step 6). ~~Tasks~~ done. ~~Timer and alarms~~ done, except "Join" on a ringing meeting (events have no links yet) and ringing before a calendar event as an alarm
5. ~~Notes, with the local folder~~ done, except Firefox (step 8)
6. ~~GitHub sync~~ done, ~~Google Drive sync~~ done
7. ~~Ideas board~~ done, ~~developer desk~~ done, then command palette
8. First run, wallpaper, Firefox helper
