// Pull requests' state, read on the server's machine with the GitHub CLI a person signed in there (`gh`). Without it, or
// where it may not read one, a pull request shows by its number alone. So does one that person didn't write: people and
// agents of a project may name any address, and what GitHub shows that person may not be theirs to see.

import { execFile } from "node:child_process";
import type { PullState } from "../../contract.ts";
import { pullAddress } from "./address.ts";
import { isOpen, type PullNow } from "./news.ts";

/** Where `gh` may be: an app started from the desktop has none of the shell's PATH. */
const PLACES = ["gh", "/opt/homebrew/bin/gh", "/usr/local/bin/gh", "/home/linuxbrew/.linuxbrew/bin/gh"];

const FIELDS = "url,createdAt,closedAt,state,isDraft,title,statusCheckRollup,headRefOid,mergeable,author";
const TIMEOUT_MS = 15_000;

/** Who may be able to write to a repository, as GitHub says how someone belongs to it; some of them only read it. */
const BELONGS = ["OWNER", "MEMBER", "COLLABORATOR"];

/**
 * Who of these wrote when, and nothing of what they wrote: anyone may write any amount on a public repository, and only so
 * much of an answer is taken. `gh` reads every page of the comments for it, which takes its time.
 */
const WORDS = `def few: map(select(.authorAssociation | IN(${BELONGS.map((one) => JSON.stringify(one)).join(", ")})) | {author: {login: .author.login}, authorAssociation, createdAt, submittedAt}); {comments: (.comments | few), reviews: (.reviews | few)}`;
const WORDS_TIMEOUT_MS = 60_000;
const TITLE_MAX = 300;

/** What `gh pr view` answers of what is asked: untrusted, each field checked as it is read. */
type Answer = {
	readonly url?: unknown;
	readonly createdAt?: unknown;
	readonly closedAt?: unknown;
	readonly state?: unknown;
	readonly isDraft?: unknown;
	readonly title?: unknown;
	readonly statusCheckRollup?: unknown;
	readonly headRefOid?: unknown;
	readonly mergeable?: unknown;
	readonly author?: unknown;
};

/** Who is signed in to `gh`; none without it. */
async function signedIn(): Promise<string | undefined> {
	const login = (await gh(["api", "--hostname", "github.com", "user", "--jq", ".login"]))?.trim();
	return login === "" ? undefined : login;
}

/**
 * The states of the pull requests at `urls` (each one `PullUrl` takes); `unknown` for any the reader didn't write or can't
 * read, and none at all while nobody is signed in or GitHub is out of reach. With `words`, also who wrote on the open ones:
 * asked for by itself, so that all else is known when that fails.
 */
export async function readPulls(
	urls: readonly string[],
	{ words = false }: { readonly words?: boolean } = {},
): Promise<ReadonlyMap<string, PullNow>> {
	const reader = urls.length === 0 ? undefined : await signedIn();
	if (reader === undefined) return new Map();
	return new Map(
		await Promise.all(
			urls.map(async (url): Promise<[string, PullNow]> => {
				const answer = await gh(["pr", "view", url, "--json", FIELDS]);
				const now = answer === undefined ? UNKNOWN : pullNow(answer, reader);
				if (!words || !isOpen(now)) return [url, now];
				const wrote = await gh(["pr", "view", url, "--json", "comments,reviews", "--jq", WORDS], WORDS_TIMEOUT_MS);
				return [url, wrote === undefined ? now : { ...now, words: wordsIn(wrote, reader) }];
			}),
		),
	);
}

/** How many are asked for in one go: the others wait for the next. */
const ASKED_MAX = 50;

/** Those of `urls` to ask for next, the ones not asked for longest first; `at` is when each was asked. */
export function nextAsked(urls: readonly string[], at: (url: string) => number): readonly string[] {
	return urls.toSorted((a, b) => at(a) - at(b)).slice(0, ASKED_MAX);
}

const UNKNOWN: PullNow = {
	made: undefined,
	closed: undefined,
	address: undefined,
	is: { state: "unknown", checks: "none", title: "" },
	head: "",
	conflict: false,
	words: [],
};

/** `gh`'s answer, read for `reader`, who is signed in there: nothing of a pull request someone else wrote. */
export function pullNow(text: string, reader: string): PullNow {
	let answer: Answer;
	try {
		answer = JSON.parse(text) as Answer;
	} catch {
		return UNKNOWN;
	}
	const { state, isDraft, title, statusCheckRollup, headRefOid, mergeable, author } = answer;
	if (loginOf(author) !== reader) return UNKNOWN;
	const is: PullState = {
		state:
			state === "MERGED"
				? "merged"
				: state === "CLOSED"
					? "closed"
					: state !== "OPEN"
						? "unknown"
						: isDraft === true
							? "draft"
							: "open",
		checks: checksOf(Array.isArray(statusCheckRollup) ? statusCheckRollup : []),
		title: typeof title === "string" ? title.slice(0, TITLE_MAX) : "",
	};
	return {
		made: typeof answer.createdAt === "string" ? answer.createdAt : undefined,
		closed: typeof answer.closedAt === "string" ? answer.closedAt : undefined,
		address: typeof answer.url === "string" ? pullAddress(answer.url) : undefined,
		is,
		head: typeof headRefOid === "string" ? headRefOid : "",
		conflict: mergeable === "CONFLICTING",
		words: [],
	};
}

type Word = {
	readonly author?: unknown;
	readonly authorAssociation?: unknown;
	readonly createdAt?: unknown;
	readonly submittedAt?: unknown;
};

/**
 * The newest review or comment of each who belongs to the repository, the newest first; none of the pull request's
 * author: threads answer there as that author, and must not wake themselves.
 */
export function wordsIn(text: string, author: string): PullNow["words"] {
	let answer: { readonly comments?: unknown; readonly reviews?: unknown };
	try {
		answer = JSON.parse(text);
	} catch {
		return [];
	}
	const all = [...listOf(answer.comments), ...listOf(answer.reviews)]
		.flatMap((word) => {
			const by = loginOf(word.author);
			const at = word.submittedAt ?? word.createdAt;
			if (typeof at !== "string" || by === "" || by === author) return [];
			return BELONGS.includes(String(word.authorAssociation)) ? [{ at, by }] : [];
		})
		.sort((a, b) => b.at.localeCompare(a.at));
	return all.filter(({ by }, index) => all.findIndex((one) => one.by === by) === index);
}

/** How many of those who wrote one look asks GitHub about, and how long its answer holds. */
const WRITERS_ASKED = 5;
const MAY_WRITE_MS = 600_000;
const mayWrite = new Map<string, { readonly may: boolean; readonly at: number }>();

/**
 * The newest of `words` on the pull request at `url` by someone who can write to its repository. GitHub tells that only
 * someone who can write there too, so there is none in a repository where the reader can't. Who was never asked about, or
 * longest ago, comes first, and of those who wrote first: however many can't write, and however many more come, a later look
 * gets to who can.
 */
export async function wordOfWriter(
	url: string,
	words: PullNow["words"],
): Promise<PullNow["words"][number] | undefined> {
	const [owner, repository] = new URL(url).pathname.split("/").slice(1);
	const pathOf = (by: string) => `repos/${owner}/${repository}/collaborators/${encodeURIComponent(by)}/permission`;
	const askedAt = (by: string) => mayWrite.get(pathOf(by))?.at ?? 0;
	const due = words
		.filter(({ by }) => Date.now() - askedAt(by) >= MAY_WRITE_MS)
		.toSorted((a, b) => askedAt(a.by) - askedAt(b.by) || a.at.localeCompare(b.at))
		.slice(0, WRITERS_ASKED);
	for (const { by } of due) {
		const path = pathOf(by);
		const answer = await gh(["api", "--hostname", "github.com", path, "--jq", ".permission"]);
		mayWrite.delete(path);
		const may = ["admin", "write"].includes(answer?.trim() ?? "");
		mayWrite.set(path, { may, at: Date.now() });
		for (const oldest of mayWrite.keys()) {
			if (mayWrite.size <= 1_000) break;
			mayWrite.delete(oldest);
		}
	}
	// An answer too old to hold counts for nobody until GitHub gave it again.
	return words.find(({ by }) => mayWrite.get(pathOf(by))?.may === true && Date.now() - askedAt(by) < MAY_WRITE_MS);
}

function listOf(value: unknown): readonly Word[] {
	return Array.isArray(value) ? value : [];
}

function loginOf(author: unknown): string {
	const login = (author as { readonly login?: unknown } | null | undefined)?.login;
	return typeof login === "string" ? login.slice(0, 100) : "";
}

const FAILED = new Set(["FAILURE", "ERROR", "TIMED_OUT", "STARTUP_FAILURE", "ACTION_REQUIRED"]);
const PASSED = new Set(["SUCCESS", "NEUTRAL", "SKIPPED", "CANCELLED", "STALE"]);

/** A check run ends with a conclusion; a commit status has a state alone. One failure is a failure. */
function checksOf(checks: readonly { readonly conclusion?: unknown; readonly state?: unknown }[]): PullState["checks"] {
	const ends = checks.map(({ conclusion, state }) => String(conclusion || state || ""));
	if (ends.length === 0) return "none";
	if (ends.some((end) => FAILED.has(end))) return "failed";
	return ends.every((end) => PASSED.has(end)) ? "passed" : "running";
}

type Run = { readonly kind: "answered"; readonly text: string } | { readonly kind: "missing" | "failed" };

/** How many `gh` run at once, for all projects together: each is a program started and a request to GitHub. */
const AT_ONCE = 6;
let running = 0;
const waiting: (() => void)[] = [];

/** What `gh` prints for `args`; none where it is missing or fails. */
async function gh(args: readonly string[], timeout = TIMEOUT_MS): Promise<string | undefined> {
	if (running < AT_ONCE) running += 1;
	else await new Promise<void>((go) => waiting.push(go));
	try {
		for (const program of PLACES) {
			const answer = await run(program, args, timeout);
			if (answer.kind === "answered") return answer.text;
			if (answer.kind === "failed") return undefined;
		}
		return undefined;
	} finally {
		// Its place goes to the next in line.
		const next = waiting.shift();
		if (next === undefined) running -= 1;
		else next();
	}
}

function run(program: string, args: readonly string[], timeout: number): Promise<Run> {
	return new Promise((done) => {
		execFile(program, [...args], { timeout, maxBuffer: 4 * 1024 * 1024 }, (error, stdout) => {
			if (error === null) done({ kind: "answered", text: stdout });
			else done({ kind: error.code === "ENOENT" ? "missing" : "failed" });
		});
	});
}
