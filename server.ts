import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveMarks, serveSelections } from "@earendil-works/pi-roam/v1/server";
import { Filed, FiledAt, FiledSessions, Projects, Sessions } from "./sessions.ts";

export default defineFacet((host) => {
	serveMarks(host, [Filed, FiledAt]);
	serveSelections(host, [Sessions, FiledSessions, Projects]);
});
