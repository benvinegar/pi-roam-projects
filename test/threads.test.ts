// The threads list: which group a thread is in, the line it shows, search.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { EpochMs, SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { ModelId, ProviderId } from "@earendil-works/pi-roam/v1/providers";
import type { SubagentRow } from "@earendil-works/pi-roam/v1/sessions";
import type { Place, ProjectFile } from "../contract.ts";
import { SAME } from "../src/agents/models.ts";
import { fileWords, followsMain, machineNamed, notHere, notOwn, threadNow } from "../src/agents/places.ts";
import { type ProjectContext, projectPrompt, type Role, type ToolNames, waitsForThread } from "../src/agents/prompt.ts";
import { pullNow } from "../src/pull-requests/pulls.ts";
import { pullsIn } from "../src/pull-requests/pulls-in.ts";
import { firstProject } from "../src/shared/one-project.ts";
import { isUnheard, noteUnheard, quietMinutes, seenIn } from "../src/shared/quiet.ts";
import { reviewedNow } from "../src/shared/standing.ts";
import { elsewhere, isWorking, pullGroups, threadGroups } from "../src/shared/threads.ts";

const row = (key: string, name: string, run: SubagentRow["run"], at: number): SubagentRow => ({
	conversation: key as ConversationKey,
	name,
	run,
	lastActivityAt: at as EpochMs,
	model: null,
	location: null,
	forked: false,
});

const source = {
	open: [
		row("2", "Render threads", { kind: "busy" }, 10),
		row("3", "Export comments", { kind: "idle" }, 20),
		row("4", "Test terminals", { kind: "idle" }, 30),
		row("5", "Write docs", { kind: "failed", reason: "model" }, 40),
		row("6", "Just started", { kind: "idle" }, 0),
	],
	archived: [row("7", "Data model", { kind: "idle" }, 5)],
	notes: { 3: { line: "Export works", at: 1 as EpochMs }, 4: { line: "Four layouts pass", at: 1 as EpochMs } },
	outputs: {},
	pulls: {},
	questions: new Map([
		["3", "Send resolved comments too?"],
		["7", "An old question"],
	]),
};
const tools = {
	spawn: "spawn",
	send: "send",
	stop: "stop",
	ask: "ask",
	note: "note",
	addFiles: "add",
	showArtifact: "show",
	remember: "remember",
	editMemory: "edit",
	makeWorktree: "make",
	removeWorktree: "remove",
	models: "models",
};

const names = (group: "needs" | "failed" | "working" | "idle" | "resolved", query?: string) =>
	threadGroups(source, query)
		.get(group)!
		.map(({ name }) => name);

/** A project's section, its news marked `m1`. */
const promptOf = (role: Role, context: ProjectContext, names: ToolNames) => projectPrompt(role, context, names, "m1");

const WORKSHOP = { name: "workshop", at: "there", threads: 2 };

it("groups threads by what they need", () => {
	assert.deepEqual(names("needs"), ["Export comments"]);
	assert.deepEqual(names("failed"), ["Write docs"]);
	assert.deepEqual(names("working"), ["Render threads", "Just started"]);
	assert.deepEqual(names("idle"), ["Test terminals"]);
	assert.deepEqual(names("resolved"), ["Data model"]);
});

it("shows the question over the note, and searches both names and lines", () => {
	assert.equal(threadGroups(source).get("needs")![0]!.line, "Send resolved comments too?");
	assert.deepEqual(names("idle", "layouts"), ["Test terminals"]);
	assert.deepEqual(names("working", "layouts"), []);
});

it("tells the two roles apart, and adds what a person gave the project only when there is some", () => {
	const nothing = {
		instructions: " ",
		memory: "",
		places: [],
		own: undefined,
		vm: false,
		models: SAME,
		pins: [],
		files: [],
	};
	assert.match(promptOf("orchestrator", nothing, tools), /you are its orchestrator/);
	assert.doesNotMatch(promptOf("orchestrator", nothing, tools), /as a person wrote them|Pinned in|Also added/);
	const context = {
		instructions: "Ship it",
		memory: "- Use bun",
		places: [WORKSHOP],
		own: undefined,
		vm: false,
		models: SAME,
		pins: [{ id: "1", words: "/w/brief.md" }],
		files: [{ id: "2", words: "/w/a.png" }],
	};
	assert.match(
		promptOf("thread", context, tools),
		/You are a thread[\s\S]*Ship it[\s\S]*- Use bun[\s\S]*Pinned[\s\S]*- \/w\/brief\.md[\s\S]*- \/w\/a\.png$/,
	);
});

it("gives each thread the model it runs on", () => {
	const model = {
		provider: "anthropic" as ProviderId,
		model: "claude-sonnet-4-5" as ModelId,
		thinking: "high" as const,
	};
	const withModel = { ...source, open: source.open.map((row, at) => (at === 0 ? { ...row, model } : row)) };
	const thread = threadGroups(withModel)
		.get("working")!
		.find(({ name }) => name === "Render threads");
	assert.deepEqual(thread?.model, model);
	assert.equal(threadGroups(source).get("working")![0]?.model, null);
});

it("knows the calls that would hold the orchestrator", () => {
	assert.equal(waitsForThread("spawn", { once: true }, tools), true);
	assert.equal(waitsForThread("send", { wait: true }, tools), true);
	assert.equal(waitsForThread("spawn", { wait: false }, tools), false);
	assert.equal(waitsForThread("other", { wait: true }, tools), false);
});

const url = (number: number) => `https://github.com/modem-dev/hunk/pull/${number}`;
const pull = (number: number, state: "open" | "merged" | "draft") => ({
	[url(number)]: { is: { state, checks: "passed", title: `Change ${number}` } as const, at: 1 as EpochMs },
});

it("puts a resting thread where it says, or under review while a pull request of its own is open", () => {
	const with_ = (outputs: (typeof source)["outputs"], pulls: (typeof source)["pulls"] = {}) =>
		[...threadGroups({ ...source, outputs, pulls })].flatMap(([group, threads]) =>
			threads.filter(({ name }) => name === "Test terminals").map(() => group),
		);
	assert.deepEqual(with_({ 4: { status: "ready", files: [], pulls: [] } }), ["ready"]);
	assert.deepEqual(with_({ 4: { status: "waiting", files: [], pulls: [url(1)] } }, pull(1, "open")), ["waiting"]);
	assert.deepEqual(with_({ 4: { files: [], pulls: [url(1)] } }, pull(1, "open")), ["ready"]);
	assert.deepEqual(with_({ 4: { files: [], pulls: [url(1)] } }, pull(1, "merged")), ["idle"]);
});

it("names up to two pull requests of a state and counts more", () => {
	const all = [1, 2].map((n) => ({ url: url(n), number: `${n}`, is: pull(n, "open")[url(n)]!.is }));
	const merged = [3, 4, 5].map((n) => ({ url: url(n), number: `${n}`, is: pull(n, "merged")[url(n)]!.is }));
	assert.deepEqual(
		pullGroups([...merged, ...all]).map(({ state, pulls }) => [state, pulls.length]),
		[
			["open", 1],
			["open", 1],
			["merged", 3],
		],
	);
});

it("finds the pull request gh opened, where a command ran it", () => {
	const answer = { output: [{ type: "text", text: `Creating…\n${url(12)}\nsee ${url(9)}/files` }] };
	for (const command of [
		"git push && gh pr create --fill",
		"cat > body.md <<'EOF'\nIt doesn't wait.\nEOF\nGH_TOKEN=x timeout 60 gh pr create --title 'Export' --body-file body.md",
		'url="$(gh pr create --title "Export")"; echo "Opened $url"',
	])
		assert.deepEqual(pullsIn("bash", { command }, answer), [url(12)], command);
	for (const command of ['grep -rn "gh pr create" docs', "git log --grep 'gh pr create'"])
		assert.deepEqual(pullsIn("bash", { command }, answer), [], command);
	assert.deepEqual(pullsIn("bash", { command: "gh pr list" }, answer), []);
	assert.deepEqual(pullsIn("read", { command: "gh pr create" }, answer), []);
});

it("reads GitHub's answer, whatever it holds", () => {
	const of = (answer: object) => pullNow(JSON.stringify({ author: { login: "maya" }, ...answer }), "maya").is;
	assert.deepEqual(of({ state: "OPEN", isDraft: false, title: "A", statusCheckRollup: [{ conclusion: "SUCCESS" }] }), {
		state: "open",
		checks: "passed",
		title: "A",
	});
	assert.equal(of({ state: "OPEN", isDraft: true }).state, "draft");
	assert.equal(
		of({ state: "OPEN", statusCheckRollup: [{ conclusion: "", status: "IN_PROGRESS" }] }).checks,
		"running",
	);
	assert.equal(
		of({ state: "OPEN", statusCheckRollup: [{ state: "SUCCESS" }, { conclusion: "FAILURE" }] }).checks,
		"failed",
	);
	assert.equal(of({ state: "MERGED" }).state, "merged");
	assert.equal(pullNow("not json", "maya").is.state, "unknown");
	const other = { state: "OPEN", title: "Someone else's", headRefOid: "abc", author: { login: "kim" } };
	assert.deepEqual(pullNow(JSON.stringify(other), "maya"), pullNow("not json", "maya"), "only one's own is read");
});

it("keeps threads to the machines the person ticked, and says which", () => {
	const workshop = { machine: "h", name: "workshop", folder: "/home/maya", vms: true } as Place;
	assert.equal(notHere("h", [workshop]), undefined);
	assert.match(notHere("mac", [workshop]) ?? "", /workshop: `location: \{ machine: "h", folder: "\/home\/maya" \}`/);
});

it("tells of a file with the name of its machine, and with its id where the name says too little", () => {
	const names = new Map([
		["d", "This device"],
		["t1", "twin"],
		["t2", "twin"],
	]);
	const words = (machine: string) => fileWords({ machine, path: "/w/a.png" } as ProjectFile, names);
	assert.equal(words("d"), "/w/a.png (on This device)");
	assert.equal(words("gone"), "/w/a.png (on machine gone)");
	assert.notEqual(words("t1"), words("t2"));
});

it("finds a machine as Pi's spawn does: by id, else by a name only one has, as written", () => {
	const machines = [
		{ machine: "d", name: "This device" },
		{ machine: "w", name: "workshop" },
		{ machine: "t1", name: "twin" },
		{ machine: "t2", name: "twin" },
		{ machine: "x", name: "w" },
	];
	const found = (asked: string) => machineNamed(asked, machines);
	assert.equal(found("w"), "w", "an id wins over another machine's name");
	assert.equal(found("workshop"), "w");
	assert.equal(found("This device"), "d");
	assert.equal(found("t2"), "t2");
	assert.equal(found("twin"), undefined, "two have the name");
	for (const other of ["this device", "Workshop", " workshop", "nowhere", ""]) assert.equal(found(other), undefined);
	// A name no machine or several have is refused, with the ids to choose from.
	const place = { machine: "t1", name: "twin", folder: "/home/maya", vms: false } as Place;
	assert.match(notHere(found("twin"), [place]) ?? "", /machine: "t1"/);
});

it("counts the project's own machine as the only one ticked until the person changes that", () => {
	const machines = [
		{ machine: "d", name: "This device" },
		{ machine: "w", name: "workshop" },
	];
	// Wherever the project works, This device or not, by id or name.
	assert.equal(notOwn("d", "d", machines), undefined);
	assert.equal(notOwn("workshop", "w", machines), undefined);
	for (const [asked, own] of [
		["workshop", "d"],
		["This device", "w"],
		["nowhere", "d"],
	] as const) {
		assert.match(notOwn(asked, own, machines) ?? "", /only on its own machine[\s\S]*under Machines/);
		assert.match(notOwn(asked, own, machines) ?? "", new RegExp(`machine: "${own}"`));
	}
	// Removed from Pi, or none: no other takes its place by itself.
	for (const own of ["gone", undefined])
		for (const asked of ["gone", "d", "workshop"])
			assert.match(notOwn(asked, own, machines) ?? "", /isn't in Pi[\s\S]*under Machines/);
});

it("tells the orchestrator of an untouched project to stay on its own machine, and nobody else", () => {
	const context = {
		instructions: "",
		memory: "",
		places: [],
		own: "location: home",
		vm: false,
		models: SAME,
		pins: [],
		files: [],
	};
	const told = promptOf("orchestrator", context, tools);
	assert.match(told, /only on this project's own machine[\s\S]*`location: home`[\s\S]*under Machines/);
	assert.doesNotMatch(told, /The person chose where threads run/);
	assert.match(promptOf("orchestrator", { ...context, own: undefined }, tools), /works on no machine/);
	assert.doesNotMatch(promptOf("thread", context, tools), /own machine/);
	const ticked = promptOf("orchestrator", { ...context, places: [WORKSHOP] }, tools);
	assert.match(ticked, /The person chose where threads run/);
	assert.doesNotMatch(ticked, /own machine/);
});

it("tells only a thread on a machine with VMs to use one, and only the orchestrator where to start threads", () => {
	const context = {
		instructions: "",
		memory: "",
		places: [WORKSHOP],
		own: "location: home",
		vm: true,
		models: SAME,
		pins: [],
		files: [],
	};
	assert.match(promptOf("thread", context, tools), /boxery lease acquire[\s\S]*boxery new/);
	assert.doesNotMatch(promptOf("thread", { ...context, vm: false }, tools), /boxery/);
	assert.doesNotMatch(promptOf("thread", context, tools), /workshop/);
	assert.match(promptOf("orchestrator", context, tools), /- workshop: `there` \(2 open threads\)/);
	assert.doesNotMatch(promptOf("orchestrator", context, tools), /boxery/);
});

it("takes the first project made, in whatever order they are listed", () => {
	const [first, second] = [{ thing: "01a2be34-c510" }, { thing: "01a2be35-0001" }];
	assert.equal(firstProject([first, second]), first);
	assert.equal(firstProject([second, first]), first);
	assert.equal(firstProject([]), undefined);
});

it("knows which conversation a thread's name means, and which threads follow the main one", () => {
	const at = { machine: "w", folder: "/work" };
	const conversations = new Map([
		["1", {}],
		["2", { name: "Clips", archived: true as const }],
		["3", { name: "Clips", location: at }],
		["4", { name: "Notes", archived: true as const }],
		["5", { name: "Export" }],
	]);
	assert.equal(threadNow(conversations, "Clips"), "3");
	assert.equal(threadNow(conversations, "Notes"), "4");
	assert.equal(threadNow(conversations, "Nothing"), undefined);
	assert.equal(threadNow(conversations, undefined), undefined);
	assert.deepEqual(
		[...conversations].filter(([, choices]) => followsMain(choices)).map(([key]) => key),
		["5"],
	);
});

it("tells how long a thread at work has been quiet, and which was never heard of", () => {
	const MINUTE = 60_000;
	const clock = (now: number, seen: Record<string, number> = {}, written: Record<string, number> = {}) => ({
		now,
		seen: new Map(Object.entries(seen)),
		notes: Object.fromEntries(
			Object.entries(written).map(([key, at]) => [key, { line: "Going", at: at as EpochMs }]),
		),
	});
	const busy = row("2", "Render threads", { kind: "busy" }, 1);
	assert.equal(quietMinutes(busy, clock(10 * MINUTE)), undefined);
	assert.equal(quietMinutes(busy, clock(10 * MINUTE + 1)), 10);
	assert.equal(quietMinutes(row("3", "Rests", { kind: "idle" }, 1), clock(99 * MINUTE)), undefined);
	const started = row("6", "Just started", { kind: "idle" }, 0);
	assert.equal(isUnheard(started, clock(5 * MINUTE)), false, "not seen before");
	assert.equal(isUnheard(started, clock(5 * MINUTE, { 6: 3 * MINUTE + 1 })), false);
	assert.equal(isUnheard(started, clock(5 * MINUTE, { 6: 3 * MINUTE })), true);
	// What it wrote itself counts, for as long: then it is quiet again, or lost.
	assert.equal(quietMinutes(busy, clock(12 * MINUTE, {}, { 2: 9 * MINUTE })), undefined);
	assert.equal(quietMinutes(busy, clock(50 * MINUTE, {}, { 2: 9 * MINUTE })), 41);
	assert.equal(quietMinutes(busy, clock(12 * MINUTE + 1, {}, { 2: 0, 3: 9 * MINUTE })), 12, "not another's");
	assert.equal(isUnheard(started, clock(5 * MINUTE, { 6: 0 }, { 6: 4 * MINUTE })), false);
	assert.equal(isUnheard(started, clock(6 * MINUTE, { 6: 0 }, { 6: 4 * MINUTE })), true);
	assert.equal(isWorking(started), true);
	assert.equal(isWorking(started, clock(5 * MINUTE, { 6: 0 })), false);

	const later = threadGroups({ ...source, clock: clock(39 * MINUTE, { 6: 0 }) });
	assert.deepEqual(
		later.get("working")!.map(({ name, quiet }) => [name, quiet]),
		[["Render threads", 38]],
	);
	assert.deepEqual(
		later.get("idle")!.flatMap(({ name, quiet }) => (quiet === undefined ? [] : [[name, quiet]])),
		[["Just started", "unheard"]],
	);
	assert.deepEqual(
		later.get("working")!.map(({ at, active }) => [at, active]),
		[[10, 10]],
	);
	const wrote = { ...source, notes: { 2: { line: "Halfway", at: (30 * MINUTE) as EpochMs } } };
	const [going] = threadGroups({ ...wrote, clock: { ...clock(39 * MINUTE), notes: wrote.notes } }).get("working")!;
	assert.deepEqual([going!.quiet, going!.at, going!.active], [undefined, 10, 30 * MINUTE]);
	// A question and what is resolved say it themselves.
	for (const group of ["needs", "resolved", "failed"] as const)
		assert.ok(later.get(group)!.every(({ quiet }) => quiet === undefined));

	const session = "s-quiet" as SessionId;
	noteUnheard(session, [started, busy], 1);
	noteUnheard(session, [started], 2);
	noteUnheard(session, [], 3);
	assert.deepEqual([...seenIn(session)], [["6", 1]], "from when it was first seen");
	noteUnheard(session, [row("6", "Just started", { kind: "busy" }, 4)], 5);
	assert.deepEqual([...seenIn(session)], []);
});

it("names a thread's machine where it isn't the project's own, and says when it is offline", () => {
	const known = [
		{ machine: "a", name: "This device", status: "ready" },
		{ machine: "b", name: "workshop", status: "unavailable" },
	] as const;
	assert.equal(elsewhere({ machine: "a" }, "a", known), undefined);
	assert.deepEqual(elsewhere({ machine: "b" }, "a", known), { name: "workshop", offline: true });
	assert.deepEqual(elsewhere({ machine: "a" }, "b", known), { name: "This device", offline: false });
	assert.equal(elsewhere({ machine: "gone" }, "a", known), undefined);
	assert.equal(elsewhere({ machine: undefined }, "a", known), undefined);
});

it("leaves an open pull request out of the review once the orchestrator said so, and hides nothing else", () => {
	const url = "https://github.com/acme/films/pull/1";
	const pulls = { [url]: { is: { state: "open", checks: "passed", title: "" } as const, at: 1 as EpochMs } };
	const made = { files: [], pulls: [url] };
	const settled = { 2: 1, 3: 1, 4: 1, 5: 1 } as never;
	const groupOf = (name: string, outputs: object) =>
		[...threadGroups({ ...source, outputs: outputs as never, pulls, settled })].find(([, threads]) =>
			threads.some((thread) => thread.name === name),
		)?.[0];
	assert.equal(groupOf("Test terminals", { 4: made }), "idle");
	assert.equal(groupOf("Test terminals", { 4: { ...made, status: "waiting" } }), "waiting");
	assert.equal(groupOf("Export comments", { 3: made }), "needs");
	assert.equal(groupOf("Write docs", { 5: made }), "failed");
	assert.equal(groupOf("Render threads", { 2: made }), "working");
});

it("ends a thread's review with its last open pull request, unless it said since that it is ready", () => {
	const [one, two] = [1, 2].map((number) => `https://github.com/acme/films/pull/${number}`) as [string, string];
	const pulls = (first: string, second: string) =>
		Object.fromEntries(
			[
				[one, first],
				[two, second],
			].map(([url, state]) => [url, { is: { state, checks: "none", title: "" }, at: 1 }]),
		) as never;
	const over = (before: [string, string], now: [string, string], at: number, status = "ready") =>
		reviewedNow(
			{ 4: { status, files: [], pulls: [one, two] } } as never,
			{ 4: { line: "Done", at } } as never,
			pulls(...before),
			pulls(...now),
			() => "2026-01-02T00:00:00Z",
		);
	const closed = Date.parse("2026-01-02T00:00:00Z");
	assert.deepEqual(over(["merged", "open"], ["merged", "merged"], closed - 1), ["4"]);
	assert.deepEqual(over(["draft", "open"], ["closed", "merged"], closed - 1), ["4"]);
	assert.deepEqual(over(["open", "open"], ["merged", "open"], closed - 1), [], "one is still open");
	assert.deepEqual(over(["merged", "merged"], ["merged", "merged"], closed - 1), [], "nothing closed just now");
	assert.deepEqual(over(["merged", "open"], ["merged", "merged"], closed + 1), [], "it said so after that");
	assert.deepEqual(over(["merged", "open"], ["merged", "merged"], closed - 1, "waiting"), []);
	assert.deepEqual(over(["unknown", "unknown"], ["merged", "merged"], closed - 1), [], "never seen open");
});

it("tells the orchestrator to settle threads, and a thread to say ready only for the person's sake", () => {
	const nothing = {
		instructions: "",
		memory: "",
		places: [],
		own: undefined,
		vm: false,
		models: SAME,
		pins: [],
		files: [],
	};
	const main = promptOf("orchestrator", nothing, tools);
	assert.match(main, /Settle a thread on every report, before you end your turn\./);
	assert.match(main, /resolve it with stop and `archive: true`/);
	assert.match(main, /say where it stands with note, `\{ thread, status \}`: "waiting".*"ready" only when.*"idle"/);
	assert.match(main, /settle the other threads too whose last open point it was/);
	assert.match(main, /the person's to-do list, not a record of finished runs/);
	const thread = promptOf("thread", nothing, tools);
	assert.match(thread, /`status: "ready"` only when the person should look at something or decide/);
	assert.doesNotMatch(thread, /Settle a thread|\{ thread, status \}/);
});
