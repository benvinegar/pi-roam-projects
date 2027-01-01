// The defaults of new projects on the server: where they are kept, and what of them a project being made gets.

import {
	type Ctx,
	idOf,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Machine } from "@earendil-works/pi-roam/v1/environments";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { Gives, NEW_AGENTS, OneThing, thingServer } from "@earendil-works/pi-roam/v1/server";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import { Defaults, DefaultsKind, FIRST_DEFAULTS } from "../../contract.ts";
import { projectsPlugin } from "../../plugin.ts";
import { changedModels, changedPlaces } from "../shared/changes-of-settings.ts";
import { placesOf } from "./copied.ts";

const Stored = projectsPlugin.thingValue(DefaultsKind, "new-projects", {
	version: 1,
	schema: Defaults,
	empty: FIRST_DEFAULTS,
});

export function serveDefaults(host: Parameters<typeof thingServer>[0]): void {
	thingServer(host, DefaultsKind, {
		values: [Stored],
		implement: ({ thing, self }) => {
			const stored = Stored.at(self, thing);
			return {
				defaults: () => stored.value,
				change: async ({ own, places = [], threadModels, reacts }, ctx) => {
					await stored.update(
						(before) => ({
							own: own ?? before.own,
							places: places.reduce(changedPlaces, before.places),
							threadModels:
								threadModels === undefined
									? before.threadModels
									: changedModels(before.threadModels, threadModels),
							reacts: reacts ?? before.reacts,
						}),
						ctx,
					);
					return null;
				},
			};
		},
	});
}

/** What a project being made in `session` starts with; none where nobody set anything. */
export async function defaultsFor(
	session: WorkspaceId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Pick<Defaults, "places" | "threadModels" | "reacts"> | undefined> {
	const thing = (await ctx.get(OneThing, { kind: DefaultsKind.name })).thing.value;
	// Not there yet while the plugin is being installed.
	const kept = thing === "" ? undefined : idOf(DefaultsKind, { thing, kind: DefaultsKind.name });
	if (kept === undefined) return undefined;
	const pi = (await ctx.get(Workspace, { workspace: PI_WORKSPACE })).info.value.workspace;
	const held = await ctx.get(DefaultsKind.contract, { workspace: pi, thing: kept });
	const defaults = withTicks(held, "read")?.defaults.value ?? FIRST_DEFAULTS;
	const { threadModels, reacts } = defaults;
	if (defaults.own && defaults.places.length === 0) return { places: [], threadModels, reacts };
	const own = await worksAt(session, ctx);
	// Those the agents of a session there may work on, as Pi's own list of machines says it.
	const given = await ctx.get(Gives, { workspace: session, callerKey: NEW_AGENTS });
	const names = new Map<string, string>();
	for (const [thing, answer] of Object.entries(await until(given.answers, () => true, ctx)))
		if (answer.implements === Machine.name && answer.ticks.includes("work")) names.set(thing, answer.name);
	return { places: placesOf(defaults, own, names), threadModels, reacts };
}

/** Where a session's main conversation works; none where it works nowhere. */
async function worksAt(session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<Location | undefined> {
	const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "here" });
	const row = (await until(things.list, () => true, ctx)).rows[0];
	const thing = row === undefined ? undefined : idOf(AgentKind, row);
	if (thing === undefined) return undefined;
	const agent = withTicks(await ctx.get(AgentKind.contract, { workspace: session, thing }), "read");
	if (agent === undefined) return undefined;
	// Set once the agent's row is read, and its location with it.
	const main = await until(agent.main, (key) => key !== null, ctx);
	const { rows } = await until(agent.settings, () => true, ctx);
	const chosen = rows.find(({ conversation }) => conversation === main)?.location;
	return (chosen === undefined ? agent.location.value : chosen) ?? undefined;
}
