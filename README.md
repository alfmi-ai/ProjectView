# ProjectView Standalone

This is an independent Node.js app containing the ProjectView interface, JSON
import/export, task queue, and time tracker. It has no runtime dependencies and
does not require AlfeCode or Aurora.

Run it with Node.js 18 or newer:

```sh
npm start
```

Open <http://localhost:4177>. Set `PORT` to use a different port. Project and
queue data are stored in `data/projects.json` and `data/queue.json`.
The task ID prefix visibility preference and theme are stored in
`data/settings.json`, and grouped-view dividers are stored in
`data/grouped-dividers.json`. The task ID prefix defaults to hidden, and the
theme defaults to blue (purple is also available). These data files are tracked
in git so saved tasks can be synced between machines (see
`.gitignore`, which un-ignores each synced file). The chosen theme is also kept
in `localStorage` for this browser and restored on reload.

Each project has a unique `taskIdPrefix` in `data/projects.json`. Prefixes are
preserved when possible, and colliding prefixes are migrated on load so every
project keeps its own task ID namespace (for example `LO-01` for Lochner.tech
and `LA-01` for Lochner Apparel). Run the tests with `npm test`.

In the Grouped tab, Manual sort lets you drag tasks across project boundaries.
The grouped order is saved as `groupedOrder` on each task, so tasks from one
project (for example `LO-*`) can stay above tasks from another project (for
example `AL-*`) without moving the task out of its project.

Every project selected in Grouped keeps that same relative task order in its own
project tab. Reordering in Grouped rewrites each selected project's task list;
reordering inside one of those projects updates `groupedOrder` so the Grouped
view follows it. The two orders are re-synced whenever the app loads.

## Saving tasks to git

When the app runs inside a git work tree, every save is committed automatically
(or `git add`ed if a commit is not possible yet). Saves are debounced, so a
burst of autosaves produces a single commit:

```
ProjectView: sync saved data (data/projects.json, data/queue.json)
```

Only the data files are added and committed, so unrelated working-tree changes
are left untouched. Commits fail silently into a warning when git is
unavailable, the directory is not a repository, or no git identity is
configured.

Set `PROJECTVIEW_GIT_SYNC=0` to disable git syncing, and
`PROJECTVIEW_GIT_SYNC_DELAY_MS` (default `1500`) to change the debounce window.

The AlfeCode task-launch action is intentionally unavailable in standalone mode.
