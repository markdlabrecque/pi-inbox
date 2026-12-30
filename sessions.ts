// The Inbox's own archive and the Selections that list by it. An archived session stays a session, readable: Pi's
// archive lets nobody open one. It is the person's two marks: `Filed`, and `FiledAt`, the session's `touchedAt` when
// they archived it. A newer message moves `touchedAt` past `FiledAt`, which takes the session out of the archive.
import { anyOf, attention, bool, int, marked, unread } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { inboxPlugin } from "./plugin.ts";

export const Filed = inboxPlugin.mark("filed", bool(), false);

export const FiledAt = inboxPlugin.mark("filed-at", int({ min: 0 }), 0);

/** Every session below the rail's root that isn't archived or is working, the latest activity first. */
export const Sessions = inboxPlugin.selection("sessions", {
	kinds: [SessionWorkspace],
	depth: "below",
	// Never archived, or a message newer than its archive (`unread` alone leaves out a row with no mark).
	where: anyOf(marked(Filed, false), unread(FiledAt, "touchedAt"), attention("working")),
	sort: [{ by: "touchedAt", dir: "desc" }],
});

/** The sessions the person archived; one a newer message brought back is still here, for the page to leave out. */
export const FiledSessions = inboxPlugin.selection("filed", {
	kinds: [SessionWorkspace],
	depth: "below",
	where: marked(Filed, true),
	sort: [{ by: "touchedAt", dir: "desc" }],
});

/** The projects below the rail's root, by name: what the Inbox's lists can be narrowed to. */
export const Projects = inboxPlugin.selection("projects", {
	kinds: [Project],
	depth: "below",
	sort: [{ by: "name", dir: "asc" }],
});
