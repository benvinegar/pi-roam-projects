// The threads list as data: a project's threads by what they need from the person.

import { type EpochMs, matchesWords } from "@earendil-works/pi-roam/v1";
import type { ConversationKey, ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import type { SubagentRow } from "@earendil-works/pi-roam/v1/sessions";
import type { Notes, Outputs, Plan, Plans, ProjectFile, PullState, Pulls, Settled } from "../../contract.ts";
import type { ThreadState } from "../../contract.web.ts";
import { activeAt, type Clock, isUnheard, NO_CLOCK, quietMinutes } from "./quiet.ts";

export type Group = ThreadState | "resolved";

/** The groups in the order the panel shows them. */
export const GROUPS: readonly Group[] = ["needs", "ready", "failed", "working", "waiting", "idle", "resolved"];

/** One thread as the panel lists it. */
export type Thread = {
	readonly conversation: ConversationKey;
	readonly name: string;
	readonly group: Group;
	/** Whether a run of it is under way. */
	readonly busy: boolean;
	/** What it waits for, else its own note. */
	readonly line: string | undefined;
	/** Its steps, when it gave any. */
	readonly plan: Plan | undefined;
	/** Durable's code of a failed run. */
	readonly reason: string | undefined;
	readonly at: EpochMs;
	/** When it last did something: `at`, or later where it wrote its line or steps from inside a long step. */
	readonly active: EpochMs;
	/** For how many minutes it has been quiet at work; `unheard`: it never said anything, long after it began. */
	readonly quiet: number | "unheard" | undefined;
	/** The machine it works on; none: nowhere. */
	readonly machine: string | undefined;
	/** The model it runs on; none: not reported yet (or no choice: its orchestrator's). */
	readonly model: ModelChoice | null;
	/** What it made, the newest first. */
	readonly files: readonly ProjectFile[];
	readonly pulls: readonly ThreadPull[];
};

/** A pull request as a thread shows it. */
export type ThreadPull = { readonly url: string; readonly number: string; readonly is: PullState | undefined };

/** What the list is made of. */
export type ThreadSource = {
	readonly open: readonly SubagentRow[];
	readonly archived: readonly SubagentRow[];
	readonly notes: Notes;
	readonly plans?: Plans;
	readonly outputs: Outputs;
	readonly pulls: Pulls;
	readonly settled?: Settled;
	/** The question each conversation waits on a person for. */
	readonly questions: ReadonlyMap<string, string>;
	/** The time quiet threads are told by; none: none is. */
	readonly clock?: Clock;
};

/** Every thread by group, the newest activity first; only those matching `query` when it says something. */
export function threadGroups(source: ThreadSource, query = ""): ReadonlyMap<Group, readonly Thread[]> {
	const threads = [
		...source.open.map((row) => threadOf(row, source, false)),
		...source.archived.map((row) => threadOf(row, source, true)),
	]
		.filter(
			({ name, line, pulls }) =>
				query.trim() === "" ||
				matchesWords(
					`${name} ${line ?? ""} ${pulls.map(({ number, is }) => `#${number} ${is?.title ?? ""}`).join(" ")}`,
					query,
				),
		)
		.sort((a, b) => b.at - a.at);
	return new Map(GROUPS.map((group) => [group, threads.filter((thread) => thread.group === group)]));
}

/** One thread, resolved or not; none where the session has no such thread. */
export function threadIn(source: ThreadSource, conversation: ConversationKey): Thread | undefined {
	const is = (row: SubagentRow) => row.conversation === conversation;
	const open = source.open.find(is);
	const archived = open === undefined ? source.archived.find(is) : undefined;
	return open !== undefined ? threadOf(open, source, false) : archived && threadOf(archived, source, true);
}

function threadOf(
	row: SubagentRow,
	{ notes, plans, outputs, pulls, settled, questions, clock = NO_CLOCK }: ThreadSource,
	archived: boolean,
): Thread {
	const question = questions.get(row.conversation);
	const output = outputs[row.conversation];
	const own = (output?.pulls ?? []).map((url) => ({ url, number: url.split("/").at(-1) ?? "", is: pulls[url]?.is }));
	const isOpenForReview = settled?.[row.conversation] === undefined && own.some(({ is }) => is?.state === "open");
	const group = archived
		? "resolved"
		: question !== undefined
			? "needs"
			: restGroup(row, output?.status, isOpenForReview, clock);
	const unheard = group === "idle" && isUnheard(row, clock);
	return {
		files: (output?.files ?? []).toReversed(),
		pulls: own.toReversed(),
		conversation: row.conversation,
		name: row.name,
		group,
		busy: row.run.kind === "busy",
		quiet: unheard ? "unheard" : group === "working" ? quietMinutes(row, clock) : undefined,
		line: (archived ? undefined : question) ?? notes[row.conversation]?.line,
		plan: plans?.[row.conversation],
		reason: row.run.kind === "failed" ? row.run.reason : undefined,
		at: row.lastActivityAt,
		// Nothing heard of it by Pi: it is starting, or lost.
		active: row.lastActivityAt === 0 ? row.lastActivityAt : activeAt(row, { notes }),
		machine: row.location?.machine,
		model: row.model ?? null,
	};
}

/**
 * A resting thread's group: what was said of it, else ready while a pull request of its own is open for review, unless
 * the orchestrator said that there is nothing in it for a person. What its run came to goes first.
 */
function restGroup(row: SubagentRow, status: Outputs[string]["status"], isOpenForReview: boolean, clock: Clock): Group {
	const group = runGroup(row, clock);
	if (group !== "idle") return group;
	return status ?? (isOpenForReview ? "ready" : "idle");
}

/** Whether a thread is at work now. */
export const isWorking = (row: SubagentRow, clock: Clock = NO_CLOCK) => runGroup(row, clock) === "working";

/** A thread its worker has not reported yet is starting, for a while: it works. */
function runGroup(row: SubagentRow, clock: Clock): Group {
	if (isUnheard(row, clock)) return "idle";
	if (row.run.kind === "failed") return "failed";
	return row.run.kind === "busy" || row.lastActivityAt === 0 ? "working" : "idle";
}

/** A thread's pull requests of one state. */
export type PullGroup = { readonly state: PullState["state"]; readonly pulls: readonly ThreadPull[] };

const PULL_STATES: readonly PullState["state"][] = ["open", "draft", "closed", "merged", "unknown"];

/** How many pull requests of one state show each by its number; more show as a count. */
const PULLS_NAMED = 2;

/** `pulls` by state, what is open first: a group of its own for each that shows by its number. */
export function pullGroups(pulls: readonly ThreadPull[]): readonly PullGroup[] {
	return PULL_STATES.flatMap((state): PullGroup[] => {
		const those = pulls.filter(({ is }) => (is?.state ?? "unknown") === state);
		if (those.length === 0) return [];
		return those.length <= PULLS_NAMED ? those.map((pull) => ({ state, pulls: [pull] })) : [{ state, pulls: those }];
	});
}

/** The machine a thread runs on where that isn't the project's `own`, and whether Pi, whose list `known` is, finds it offline. */
export function elsewhere(
	{ machine }: Pick<Thread, "machine">,
	own: string | undefined,
	known: readonly { readonly machine: string; readonly name: string; readonly status: "ready" | "unavailable" }[],
): { readonly name: string; readonly offline: boolean } | undefined {
	const row = machine === own ? undefined : known.find((each) => each.machine === machine);
	return row === undefined ? undefined : { name: row.name, offline: row.status === "unavailable" };
}
