// The page's part: the Tree / Inbox switch and the Inbox list, both ordinary sections of the coding app's rail.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { InboxList } from "./list.tsx";
import { messages } from "./messages.ts";
import { ViewSwitch } from "./view.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	self.contribute(CodingRailSections, [
		// After Search (2) and Better interface's buttons (3), which share Search's row.
		{ slot: "header", part: "mark.inbox.switch", order: 4, component: ViewSwitch },
		{ slot: "body", part: "mark.inbox.list", order: 1, component: InboxList },
	]);
});
