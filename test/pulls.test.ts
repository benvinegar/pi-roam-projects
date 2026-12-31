// Pull requests as the server reads them, with a stand-in for `gh`: whose are read, and how many at once.
import assert from "node:assert/strict";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ids, type KindServer, kindServer, within } from "@earendil-works/pi-roam/v1/testing";
import { type ProjectId, ProjectKind } from "../contract.ts";
import { projectsPlugin } from "../plugin.ts";
import server from "../server.ts";
import { MISSED_MAX } from "../src/pull-requests/news.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const PATH = process.env.PATH;

/** Signed in as maya, it answers from a file for each pull request and notes when each call began and ended. */
const GH = `#!/bin/sh
cd "$(dirname "$0")"
echo "+ $*" >> calls
sleep 0.05
case "$1 $2" in
"api --hostname") f=$(printf %s "$4" | tr / _); [ -f "$f" ] && cat "$f" ;;
"pr view") f=$(printf %s "$3" | tr / _); case "$5" in *comments*) [ ! -f "$f.words" ] || f=$f.words ;; esac; [ -f "$f" ] && cat "$f" ;;
esac
code=$?
echo "- $*" >> calls
exit $code
`;

let bin: string;
let k: KindServer<typeof ProjectKind>;
let project: ProjectId;
let where: WorkspaceId;
const SESSION = ids.session("s1");
beforeEach(async () => {
	bin = await mkdtemp(join(tmpdir(), "pi-projects-gh-"));
	await writeFile(join(bin, "gh"), GH);
	await chmod(join(bin, "gh"), 0o755);
	await writeFile(join(bin, "user"), "maya\n");
	process.env.PATH = `${bin}${delimiter}${PATH}`;
	k = await kindServer({ name: projectsPlugin.name, root: ROOT, server }, ProjectKind, context);
	where = await k.workspace(SESSION);
	project = await k.thingIn(where);
});
afterEach(async () => {
	process.env.PATH = PATH;
	await k.close();
	await rm(bin, { recursive: true, force: true });
});

const url = (number: number, repo = "maya/films") => `https://github.com/${repo}/pull/${number}`;
const onGitHub = (address: string, pull: object) =>
	writeFile(
		join(bin, address.replaceAll("/", "_")),
		JSON.stringify({ state: "OPEN", isDraft: false, author: { login: "maya" }, headRefOid: "aaaaaaaa", ...pull }),
	);
const calls = async (what: string) =>
	(await readFile(join(bin, "calls"), "utf8").catch(() => "")).split("\n").filter((line) => line.startsWith(what));
const THREAD = "2" as ConversationKey;
type Ref = Parameters<Parameters<typeof k.holding>[3]>[0];
type Ctx = Parameters<Parameters<typeof k.holding>[3]>[1];
const asPerson = async (work: (ref: Ref, ctx: Ctx) => Promise<void>) => {
	const ann = await k.person("Ann");
	await k.role(where, project, { kind: "person", person: ann.person }, "viewer");
	await k.holding(ann, where, project, work);
};
const asAgents = <T>(work: (ref: Ref, ctx: Ctx) => Promise<T>) =>
	k.holding({ kind: "worker", session: SESSION }, where, project, work);

it("shows people only what the signed-in person wrote", async () => {
	await onGitHub(url(1), { title: "Mine" });
	await onGitHub(url(2), { title: "Kim's", author: { login: "kim" }, state: "MERGED" });
	await asAgents((ref, ctx) => ref.addPulls!({ conversation: THREAD, pulls: [url(1), url(2)] }, ctx));
	await asPerson(async (ref, ctx) => {
		await ref.refreshPulls!({}, ctx);
		const read = await until(ref.pulls!, (all) => Object.keys(all).length === 2, within("both", ctx));
		assert.equal(read[url(1)]?.is.title, "Mine");
		assert.deepEqual(read[url(2)]?.is, { state: "unknown", checks: "none", title: "" });
	});
});

it("asks nothing of GitHub while nobody is signed in", async () => {
	await rm(join(bin, "user"));
	await onGitHub(url(1), { title: "Mine" });
	await asAgents((ref, ctx) => ref.addPulls!({ conversation: THREAD, pulls: [url(1)] }, ctx));
	await asPerson(async (ref, ctx) => {
		await ref.refreshPulls!({}, ctx);
		assert.deepEqual(ref.pulls!.value, {});
	});
	assert.deepEqual(await calls("+ pr"), []);
});

it("refreshes a project once at a time, so many and no more, the others next", async () => {
	const all = Array.from({ length: 60 }, (_, index) => url(index + 1));
	await asAgents((ref, ctx) => ref.addPulls!({ conversation: THREAD, pulls: all }, ctx));
	await asPerson(async (ref, ctx) => {
		await Promise.all(Array.from({ length: 10 }, () => ref.refreshPulls!({}, ctx)));
		assert.equal((await calls("+ pr")).length, 50);
		assert.equal((await calls("+ api")).length, 1);
		await ref.refreshPulls!({}, ctx);
		assert.equal(new Set(await calls("+ pr")).size, 60);
	});
	let running = 0;
	let most = 0;
	for (const line of (await readFile(join(bin, "calls"), "utf8")).trim().split("\n")) {
		running += line.startsWith("+") ? 1 : -1;
		most = Math.max(most, running);
	}
	assert.ok(most <= 6, `${most} at once`);
});

/** What `login` may do in a repository; GitHub tells nobody who can't write there. */
const permission = (repo: string, login: string, may: string) =>
	writeFile(join(bin, `repos_${repo.replace("/", "_")}_collaborators_${login}_permission`), `${may}\n`);
const word = (login: string, authorAssociation: string, createdAt: string) => ({
	author: { login },
	authorAssociation,
	createdAt,
});
const opened = (...pulls: string[]) =>
	asAgents((ref, ctx) => ref.addPulls!({ conversation: THREAD, pulls, opened: true }, ctx));
const news = () => asAgents((ref, ctx) => ref.pullNews!({}, ctx));

it("follows only what the signed-in account wrote, also of those it followed before", async () => {
	const failed = { statusCheckRollup: [{ conclusion: "FAILURE" }] };
	await onGitHub(url(1), failed);
	await onGitHub(url(2, "kim/clips"), { ...failed, author: { login: "kim" } });
	await opened(url(1), url(2, "kim/clips"));
	assert.deepEqual(
		(await news()).map(({ url, kind }) => [url, kind]),
		[[url(1), "failed"]],
	);
});

it("hears those who can write to the repository, as GitHub says", async () => {
	await onGitHub(url(1), {
		comments: [
			word("mo", "MEMBER", "2026-01-01"),
			word("al", "COLLABORATOR", "2026-01-02"),
			word("stranger", "NONE", "2026-01-03"),
		],
	});
	await permission("maya/films", "al", "read");
	await opened(url(1));
	assert.deepEqual(await news(), [], "none of them can");
	await onGitHub(url(3, "maya/trails"), {
		comments: [word("mo", "MEMBER", "2026-01-01"), word("al", "COLLABORATOR", "2026-01-02")],
	});
	await permission("maya/trails", "al", "read");
	await permission("maya/trails", "mo", "write");
	await opened(url(3, "maya/trails"));
	const [said, ...none] = await news();
	assert.deepEqual([said?.by, said?.mark, none], ["mo", "2026-01-01", []]);
	await asAgents((ref, ctx) => ref.newsTold!({ news: said! }, ctx));
	assert.deepEqual(await news(), [], "told once");
	assert.deepEqual(await calls("+ api --hostname github.com repos/maya/films/collaborators/stranger"), []);
});

it("hears nobody in a repository the signed-in account can't write to, but its checks and conflicts", async () => {
	await onGitHub(url(4, "kim/clips"), {
		comments: [word("kim", "OWNER", "2026-01-01")],
		statusCheckRollup: [{ conclusion: "FAILURE" }],
		mergeable: "CONFLICTING",
	});
	await opened(url(4, "kim/clips"));
	assert.deepEqual(
		(await news()).map(({ kind }) => kind),
		["failed", "conflict"],
	);
});

it("wakes a thread for what people write twenty times at most", async () => {
	const address = url(5, "maya/maps");
	await permission("maya/maps", "mo", "admin");
	await opened(address);
	let woken = 0;
	for (let day = 1; day <= 24; day++) {
		await onGitHub(address, { comments: [word("mo", "MEMBER", `2026-01-${String(day).padStart(2, "0")}`)] });
		for (const one of await news()) {
			woken += 1;
			await asAgents((ref, ctx) => ref.newsTold!({ news: one }, ctx));
		}
	}
	assert.equal(woken, 20);
});

it("stops following what is merged, closed, or can't be read for long, and nothing while nobody is signed in", async () => {
	const failed = { statusCheckRollup: [{ conclusion: "FAILURE" }] };
	const asked = async (address: string) => (await calls(`+ pr view ${address} `)).length;
	await onGitHub(url(1), { state: "MERGED" });
	await onGitHub(url(2), { state: "CLOSED" });
	await onGitHub(url(4), failed);
	await opened(url(1), url(2), url(3), url(4));
	assert.deepEqual(
		(await news()).map(({ url }) => url),
		[url(4)],
	);
	await rm(join(bin, "user"));
	await news();
	await writeFile(join(bin, "user"), "maya\n");
	for (let look = 2; look <= MISSED_MAX + 3; look++) await news();
	assert.deepEqual(await Promise.all([1, 2, 3].map((number) => asked(url(number)))), [1, 1, MISSED_MAX]);
	assert.equal((await news()).length, 1, "the readable one is still followed");
});

it("keeps one set of limits for a pull request, however it is written and wherever its repository went", async () => {
	const failed = { statusCheckRollup: [{ conclusion: "FAILURE" }] };
	await onGitHub(url(6), { ...failed, url: "https://github.com/Maya/Films/pull/6" });
	// The repository's name before: GitHub answers for the one it has now.
	await onGitHub(url(6, "maya/movies"), { ...failed, url: url(6) });
	await opened("https://github.com/Maya/films/pull/6", url(6), "https://github.com/maya/films/pull/06");
	await opened(url(6, "maya/movies"));
	assert.deepEqual(
		(await news()).map(({ url }) => url),
		[url(6)],
	);
});

it("finds who can write to the repository behind any number of people who only read it", async () => {
	const address = url(8, "maya/readers");
	const readers = Array.from({ length: 12 }, (_, index) => `reader-${index}`);
	await onGitHub(address, {
		comments: [
			word("mo", "MEMBER", "2026-01-01T00"),
			...readers.map((login, index) => word(login, "MEMBER", `2026-01-02T${String(index).padStart(2, "0")}`)),
		],
	});
	for (const login of readers) await permission("maya/readers", login, "read");
	await permission("maya/readers", "mo", "write");
	await opened(address);
	const looks = [];
	for (let look = 0; look < 4; look++) looks.push((await news()).map(({ by }) => by));
	assert.deepEqual(looks.findLast((by) => by.length > 0) ?? [], ["mo"]);
	assert.ok((await calls("+ api --hostname github.com repos/")).length <= 13, "nobody is asked about twice");
});

it("follows the pull request a command made, and none that was there long before", async () => {
	const failed = { statusCheckRollup: [{ conclusion: "FAILURE" }] };
	const began = Date.now();
	const at = (time: number) => new Date(time).toISOString();
	const [old, made, kept] = [url(1, "maya/ages"), url(2, "maya/ages"), url(3, "maya/ages")];
	await onGitHub(old, { ...failed, createdAt: at(began - 2 * 86_400_000) });
	await onGitHub(made, { ...failed, createdAt: at(began + 1_000) });
	await onGitHub(kept, { ...failed, createdAt: at(began - 2 * 86_400_000) });
	// One followed since before this was asked stays, also when a command names it again.
	await opened(kept);
	await asAgents((ref, ctx) =>
		ref.addPulls!({ conversation: THREAD, pulls: [old, made, kept], opened: true, since: began }, ctx),
	);
	const urls = async () => (await news()).map(({ url }) => url).toSorted();
	assert.deepEqual(await urls(), [made, kept]);
	assert.deepEqual(await urls(), [made, kept], "for good");
});

it("hears of failed checks also while the comments can't be read, and of the comments once they can", async () => {
	const address = url(9, "maya/crowd");
	await onGitHub(address, {
		statusCheckRollup: [{ conclusion: "FAILURE" }],
		comments: [word("mo", "MEMBER", "2026-01-01")],
	});
	await permission("maya/crowd", "mo", "write");
	// More than one answer may hold: what a call for the comments would bring if it asked for their text.
	const words = join(bin, `${address.replaceAll("/", "_")}.words`);
	await writeFile(words, "x".repeat(5 * 1024 * 1024));
	await opened(address);
	const [failed, ...none] = await news();
	assert.deepEqual([failed?.kind, none], ["failed", []]);
	await asAgents((ref, ctx) => ref.newsTold!({ news: failed! }, ctx));
	for (let look = 0; look <= MISSED_MAX; look++) await news();
	await rm(words);
	assert.deepEqual(
		(await news()).map(({ kind, by }) => [kind, by]),
		[["said", "mo"]],
	);
	const asked = await calls(`+ pr view ${address} --json `);
	assert.ok(asked.every((call) => !call.includes("comments") || /--jq .*authorAssociation/.test(call)));
});

it("asks about who wrote first, first", async () => {
	const address = url(10, "maya/queue");
	const people = Array.from({ length: 8 }, (_, index) => word(`person-${index}`, "MEMBER", `2026-01-0${index + 1}`));
	await onGitHub(address, { comments: people });
	await permission("maya/queue", "person-0", "write");
	await opened(address);
	assert.deepEqual(
		(await news()).map(({ by }) => by),
		["person-0"],
	);
});
