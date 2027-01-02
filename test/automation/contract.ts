// What Projects reads of github.com/badlogic/pi-roam-automation (MIT, at c670285), and no more: the kind's name and the
// summary its lists show. Here a test says what the summary is.

import {
	bool,
	defineSummary,
	EpochMs as Epoch,
	type EpochMs,
	editor,
	int,
	method,
	nul,
	obj,
	oneOf,
	opt,
	plugin,
	type Static,
	viewer,
} from "@earendil-works/pi-roam/v1";

export const automationPlugin = plugin("badlogic.automation");

export const messages = automationPlugin.messages({
	en: { title: "Automation", read: "Read", edit: "Edit" },
});

export const Summary = obj({
	phase: oneOf("waiting", "paused", "done"),
	rank: int(),
	nextAt: opt(Epoch),
	once: bool(),
	failed: bool(),
});
export type Summary = Static<typeof Summary>;
export type { EpochMs };

export const AutomationKind = automationPlugin.thing("schedule", {
	version: 1,
	make: { atLeast: editor },
	state: {},
	methods: { say: method(Summary, nul()) },
	ticks: {
		read: { label: messages.message("read"), gives: [], atLeast: viewer },
		edit: { label: messages.message("edit"), gives: ["read", "say"], atLeast: editor },
	},
	input: Summary,
	summary: defineSummary({ version: 1, schema: Summary, fields: ["rank", "nextAt"] }),
});
