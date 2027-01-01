// An app whose one page lists the person's projects.

import { Container } from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { appView, ViewAgendaIcon } from "@earendil-works/pi-roam/v1/web";
import { messages, overviewPlugin } from "./plugin.ts";
import { YourProjects } from "./your-projects.tsx";

export default defineFacet((_host, self) => {
	appView(self, {
		id: overviewPlugin.app("app"),
		title: messages.message("overview"),
		icon: ViewAgendaIcon,
		component: () => (
			<Container data-overview="">
				<YourProjects />
			</Container>
		),
	});
	self.contribute(Translations, messages.translations);
});
