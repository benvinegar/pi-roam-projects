// The defaults of new projects: who may change them, and what of them a project gets when it is made.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type KindName,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	type ThingId,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Machines } from "@earendil-works/pi-roam/v1/environments";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import type { ModelId, ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { Gives, NEW_AGENTS, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { owner, type PagePerson, person, type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { DefaultsKind, FIRST_DEFAULTS, type Place, ProjectKind } from "../contract.ts";
import { placesOf } from "../src/settings/copied.ts";
import { pluginCopy } from "./plugin-copy.ts";
import { UNREACHED } from "./unreached.ts";

const at = (machine: string, folder = `/home/${machine}`, vms = false) =>
	({ machine, name: machine, folder, vms }) as Place;
const names = (...machines: string[]) => new Map(machines.map((machine) => [machine, machine]));
const HERE = { machine: "here", folder: "/work" } as unknown as Location;
const home = (vms = false) => ({ ...HERE, name: "here", vms });

it("gives a project the default machines its agents may use, and its own by where it works", () => {
	const of = (own: boolean, places: Place[], known: Map<string, string>, works: Location | undefined = HERE) =>
		placesOf({ own, places }, works, known);
	const all = names("here", "far", "attic");
	assert.deepEqual(of(true, [], all), [], "as a project nobody touched");
	assert.deepEqual(of(true, [at("far")], all), [home(), at("far")]);
	assert.deepEqual(of(false, [at("far")], all), [at("far")]);
	// Ticked by name, its own machine keeps the project's folder, and its VMs count.
	assert.deepEqual(of(true, [at("here", "/home/here", true), at("far")], all), [home(true), at("far")]);
	assert.deepEqual(of(false, [at("here")], all), [home()]);
	// Gone from Pi or closed to agents.
	assert.deepEqual(of(true, [at("far"), at("attic")], names("here", "attic")), [home(), at("attic")]);
	assert.deepEqual(of(true, [at("far")], names("here")), []);
	assert.deepEqual(of(false, [at("far")], names("here")), []);
	// A session that works nowhere.
	assert.deepEqual(placesOf({ own: true, places: [at("far")] }, undefined, all), [at("far")]);
	assert.deepEqual(of(true, [at("far")], new Map([...all, ["far", "renamed"]])), [
		home(),
		{ ...at("far"), name: "renamed" },
	]);
});

let copy: Awaited<ReturnType<typeof pluginCopy>>;
let server: TestServer;
let ann: PagePerson;
let pi: WorkspaceId;
type PiCtx = Ctx<PiRoamPrincipal>;
beforeEach(async () => {
	copy = await pluginCopy();
	server = await testServer({ plugins: [copy.dir] }, context);
	ann = await owner(server, context);
	pi = await as(ann, async (ctx) => (await ctx.get(Workspace, { workspace: PI_WORKSPACE })).info.value.workspace);
});
afterEach(async () => {
	try {
		await server?.close(context);
	} finally {
		await copy?.remove();
	}
});

const as = <T>(who: PagePerson, work: (ctx: PiCtx) => Promise<T>) =>
	server.host.root(work, context, { principal: who });
const thingOf = async (ctx: PiCtx, workspace: WorkspaceId, kind: KindName) =>
	(await until((await ctx.get(ThingsList, { workspace, kind, from: "" })).list, ({ rows }) => rows.length > 0, ctx))
		.rows[0]!;
const defaultsOf = async (ctx: PiCtx) =>
	ctx.get(DefaultsKind.contract, {
		workspace: pi,
		thing: idOf(DefaultsKind, await thingOf(ctx, pi, DefaultsKind.name))!,
	});
const change = (next: Parameters<NonNullable<Awaited<ReturnType<typeof defaultsOf>>["change"]>>[0]) =>
	as(ann, async (ctx) => void (await (await defaultsOf(ctx)).change!(next, ctx)));

/** A project in a new session that works on this machine, `hidden` disabled there; what it was made with. */
const project = (hidden?: string) =>
	as(ann, async (ctx) => {
		const top = await ctx.get(Workspace, { workspace: PI_WORKSPACE });
		const made = await top.makeWorkspace!(
			{ kind: SessionWorkspace.name, name: "Waymark", input: { model: null } } as never,
			ctx,
		);
		const { workspace } = made as { workspace: WorkspaceId };
		const here = await ctx.get(Workspace, { workspace });
		if (hidden !== undefined)
			await withTicks(here, "hide")!.hideThing({ thing: hidden as ThingId, shown: false }, ctx);
		await here.makeThing!({ kind: ProjectKind.name, name: "Waymark", input: {} }, ctx);
		return { workspace, ...(await settingsOf(ctx, workspace)) };
	});
async function settingsOf(ctx: PiCtx, workspace: WorkspaceId) {
	const thing = idOf(ProjectKind, await thingOf(ctx, workspace, ProjectKind.name))!;
	const ref = withTicks(await ctx.get(ProjectKind.contract, { workspace, thing }), "read")!;
	return { places: ref.places.value, threadModels: ref.threadModels.value, reacts: ref.reacts.value };
}

const addMachine = (name: string) =>
	as(ann, async (ctx) => {
		const top = await ctx.get(Workspace, { workspace: PI_WORKSPACE });
		const input = { address: { host: "127.0.0.1", port: 9 }, hostKeys: [UNREACHED], signIn: { kind: "system" } };
		const made = await top.makeThing!({ kind: "pi.ssh.host" as KindName, name, input }, ctx);
		const { machines } = await ctx.get(Machines, { workspace: pi });
		await until(machines, ({ rows }) => rows.some(({ machine }) => (machine as string) === made.thing), ctx);
		return made.thing;
	});
const place = (machine: string, name: string, vms = false) => ({
	machine: machine as Place["machine"],
	place: { machine, name, folder: "/home/maya", vms } as Place,
});

it("asks of a person what Pi's own session defaults ask, and lets no agent at them", async () => {
	const role = async (name: string, rung: "viewer" | "participant" | "editor") => {
		const who = await person(server, { name, in: [pi], role: rung }, context);
		return as(who, async (ctx) => {
			const ref = await defaultsOf(ctx);
			assert.deepEqual(ref.defaults!.value, FIRST_DEFAULTS);
			if (ref.change !== undefined) await ref.change({ reacts: false }, ctx);
			const session = await thingOf(ctx, pi, "pi.sessions.defaults" as KindName);
			const own = await server.host.root(
				async (root) =>
					(await root.get(Things, {})).answerOf(
						{ workspace: pi, thing: session.thing, callerKey: `person:${who.person}` as never },
						root,
					),
				context,
			);
			assert.equal(ref.change !== undefined, own!.ticks.includes("edit"), name);
			return ref.change !== undefined;
		});
	};
	assert.equal(await role("Vic", "viewer"), false);
	assert.equal(await role("Pat", "participant"), false);
	assert.equal(await role("Eda", "editor"), true);
	await server.host.root(async (root) => {
		const { thing } = await thingOf(root, pi, DefaultsKind.name);
		const given = await root.get(Gives, { workspace: pi, callerKey: NEW_AGENTS });
		const answers = await until(given.answers, (all) => Object.keys(all).length > 0, root);
		assert.deepEqual(answers[thing]?.ticks ?? [], []);
	}, context);
});

it("copies the defaults into a project as it is made, and changes none there is", async () => {
	const before = await project();
	const plain = { places: [], threadModels: { choose: "same", only: [] }, reacts: true };
	const { workspace: first, ...untouched } = before;
	assert.deepEqual(untouched, plain);

	const far = await addMachine("workshop");
	const model = { provider: "01" as ProviderId, model: "swift" as ModelId, name: "Swift" };
	await change({
		places: [place(far, "workshop", true)],
		threadModels: { choose: "only", add: model },
		reacts: false,
	});
	const { workspace: second, ...made } = await project();
	assert.equal(made.reacts, false);
	assert.deepEqual(made.threadModels, { choose: "only", only: [model] });
	assert.deepEqual(
		made.places.map(({ name, vms }) => [name, vms]),
		[
			["This device", false],
			["workshop", true],
		],
	);
	assert.notEqual(made.places[0]!.folder, "/home/maya", "where the project works");
	assert.equal(made.places[1]!.folder, "/home/maya");

	await change({ places: [{ machine: far as never }], threadModels: { choose: "same" }, reacts: true });
	assert.deepEqual(await as(ann, (ctx) => settingsOf(ctx, first)), plain);
	assert.deepEqual(await as(ann, (ctx) => settingsOf(ctx, second)), made);
});

it("leaves out a machine that is gone or closed to agents", async () => {
	const [gone, closed] = [await addMachine("attic"), await addMachine("office")];
	await change({ own: false, places: [place(gone, "attic"), place(closed, "office")] });
	assert.deepEqual(
		(await project()).places.map(({ name }) => name),
		["attic", "office"],
	);
	await as(ann, async (ctx) => {
		const top = await ctx.get(Workspace, { workspace: PI_WORKSPACE });
		await top.removeThing!({ thing: gone as ThingId }, ctx);
	});
	assert.deepEqual(
		(await project()).places.map(({ name }) => name),
		["office"],
	);
	// Disabled in a session, it is none its agents may use. None is left, so as in any other project threads run there.
	assert.deepEqual((await project(closed)).places, []);
	assert.deepEqual(server.errors, []);
});
