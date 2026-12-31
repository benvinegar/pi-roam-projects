// How long a thread at work has been quiet: Pi knows when each last finished a step, which a run that hangs leaves behind,
// and the project when each last wrote its line or its steps, which it may do from inside one long step.
// A long build is as quiet, so the words say only that. No page code; `use-quiet.ts` has the clock.

import type { EpochMs, SessionId } from "@earendil-works/pi-roam/v1";
import type { SubagentRow } from "@earendil-works/pi-roam/v1/sessions";
import type { Notes } from "../../contract.ts";

/** From when on a thread at work is called quiet, and one that was never heard of no longer starting. */
export const QUIET_MS = 10 * 60_000;
export const UNHEARD_MS = 2 * 60_000;

/**
 * What is known of the time: now, when the page first saw each thread nothing was heard of yet, and the threads' notes,
 * each with when it was written.
 */
export type Clock = { readonly now: number; readonly seen: ReadonlyMap<string, number>; readonly notes: Notes };

/** A clock nothing is quiet by. */
export const NO_CLOCK: Clock = { now: 0, seen: new Map(), notes: {} };

/** Whether nothing was heard of a thread though it should have started long ago: its worker's news was lost, or it hangs. */
export function isUnheard(row: SubagentRow, clock: Clock): boolean {
	const since = Math.max(clock.seen.get(row.conversation) ?? clock.now, activeAt(row, clock));
	return row.lastActivityAt === 0 && clock.now - since >= UNHEARD_MS;
}

/** When a thread last did something: finished a step, or wrote its line or steps; `0` for one that did neither. */
export function activeAt({ conversation, lastActivityAt }: SubagentRow, { notes }: Pick<Clock, "notes">): EpochMs {
	const written = notes[conversation]?.at;
	return written !== undefined && written > lastActivityAt ? written : lastActivityAt;
}

/** For how many minutes a thread at work did nothing; none while that is short. */
export function quietMinutes(row: SubagentRow, clock: Clock): number | undefined {
	const quiet = clock.now - activeAt(row, clock);
	if (row.run.kind !== "busy" || row.lastActivityAt === 0 || quiet < QUIET_MS) return undefined;
	return Math.floor(quiet / 60_000);
}

/** When this page first saw a thread nothing was heard of, by session: every place that shows it goes by the same. */
const first = new Map<SessionId, ReadonlyMap<string, number>>();
const NOTHING: ReadonlyMap<string, number> = new Map();

/** Those of session `session`. */
export const seenIn = (session: SessionId): ReadonlyMap<string, number> => first.get(session) ?? NOTHING;

/** Notes the threads of `rows` nothing was heard of yet, and forgets those that said something. */
export function noteUnheard(session: SessionId, rows: readonly SubagentRow[], now: number): void {
	const seen = new Map(seenIn(session));
	for (const { conversation, lastActivityAt } of rows)
		if (lastActivityAt !== 0) seen.delete(conversation);
		else if (!seen.has(conversation)) seen.set(conversation, now);
	first.set(session, seen);
}
