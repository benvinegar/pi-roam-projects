// What a person can do with a thread from its row, as it stands now.

import type { Thread, ThreadPull } from "./threads.ts";

/** What the reader can do in this session: resolve and reopen (Pi's Archive), stop, and copy an address. */
export type Rights = { readonly archive: boolean; readonly stop: boolean; readonly link: boolean };

/** One entry of a thread's menu. */
export type ThreadAct = "stop" | "resolve" | "reopen" | "unread" | "read" | "link";

/** Whether a thread does nothing now. Resolving stops a thread, so one at work is stopped first, by a press of its own. */
export const rests = ({ group, busy }: Pick<Thread, "group" | "busy">) => group !== "working" && !busy;

/** The entries for `thread`, in order: what moves it on, then what only concerns the reader. */
export function threadActs(
	thread: Pick<Thread, "group" | "busy" | "at">,
	isNew: boolean,
	rights: Rights,
): readonly (readonly ThreadAct[])[] {
	const { group, busy, at } = thread;
	const moves: ThreadAct[] = [];
	if (group === "resolved") {
		if (rights.archive) moves.push("reopen");
	} else if (rests(thread)) {
		if (rights.archive) moves.push("resolve");
	} else if (busy && rights.stop) moves.push("stop");
	// A dot shows on a thread at rest only, so only there can one be put back.
	const marks: ThreadAct[] = rests(thread) && group !== "resolved" && at > 0 ? [isNew ? "read" : "unread"] : [];
	if (rights.link) marks.push("link");
	return [moves, marks].filter((run) => run.length > 0);
}

/** A thread's pull requests that stay open when it is resolved. */
export const openPulls = (pulls: readonly ThreadPull[]) =>
	pulls.filter(({ is }) => is?.state === "open" || is?.state === "draft");
