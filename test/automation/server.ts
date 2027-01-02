import { type Ctx, defineFacet, type PiRoamPrincipal, type ThingId } from "@earendil-works/pi-roam/v1";
import { setRowFacts, Things, thingServer } from "@earendil-works/pi-roam/v1/server";
import { AutomationKind, type Summary } from "./contract.ts";

const say = async (thing: ThingId, summary: Summary, ctx: Ctx<PiRoamPrincipal>) => {
	await setRowFacts(await ctx.get(Things, {}), AutomationKind, { row: thing, summary }, ctx);
	return null;
};

export default defineFacet((host) => {
	thingServer(host, AutomationKind, {
		implement: ({ thing }) => ({ say: (summary, ctx) => say(thing, summary, ctx) }),
		made: async ({ thing, input }, ctx) => void (await say(thing, input, ctx)),
	});
});
