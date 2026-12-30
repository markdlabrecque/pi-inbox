# Inbox

A second view of Pi Roam's sidebar, after T3 Code's: every session under **Waiting**, **Working** or **Archived**.

- **Tree / Inbox** at the top of the sidebar switches views; the choice is kept on this device.
- **All projects** under the switch narrows all three lists to one project.
- **Waiting** is every session with no run under way, latest activity first.
- **Working** is every session with a run under way.
- **Archived** is the Inbox's own archive, kept per person, so an archived session stays readable. A new message in it
  brings it back to Waiting. The Tree view still shows it.
- Working and Archived sit at the bottom of the sidebar; Waiting scrolls above them.
- Each row is one line: its project, quieter, then the session's name. Archive (with Undo) shows on hover; Archived rows
  have Restore (the box with the arrow out). The ⋯ menu is the tree's.
- Sessions in Pi Roam's own archive (the tree's Archive) are listed under Archived too. Opening one moves it to the
  Inbox's archive, as Pi lets nobody read it where it is.
- The project's placement relies on the row's `data-coding-row-name` attribute, also not a public API.

The other sidebar groups are hidden by the coding app's `data-coding-section` attribute, which is not a public API:
`npm test` says whether it still holds after a Pi Roam update.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```

`npm test` drives the app in a real browser (Chrome or Chromium; `CHROMIUM_BIN` names one).
