// The maker of the plugin's names, and its texts.

import { plugin } from "@earendil-works/pi-roam/v1";

export const overviewPlugin = plugin("acme.overview");

export const messages = overviewPlugin.messages({
	en: {
		overview: "Overview",
		projects: "Your projects",
		newProject: "New project",
		waiting: (count: number) => `${count} waiting on you`,
	},
});
