import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CalendarMonthIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { AutomationKind, messages } from "./contract.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	thingPage(self, AutomationKind, {
		title: messages.message("title"),
		icon: CalendarMonthIcon,
		views: [],
		settings: { component: () => <p data-stand-in="">Its own page</p>, read: [] },
	});
});
