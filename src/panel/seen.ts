// Which threads have something the person hasn't seen: each thread's last activity as it was when they last had it open,
// kept per session on this device.

import { type EpochMs, int, map, type SessionId, type ThingId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { usePaneShown } from "@earendil-works/pi-roam/v1/web/layout";
import { useCallback, useEffect } from "react";
import { projectsWeb } from "../../contract.web.ts";
import type { Thread } from "../shared/threads.ts";

type Seen = Readonly<Record<string, number>>;

const SeenThreads = projectsWeb.pageSlot<Seen>("threads-seen", {
	initial: {},
	stored: { version: 1, schema: map(int({ min: 0 })) },
});

const SeenItems = projectsWeb.pageSlot<Seen>("artifacts-seen", {
	initial: {},
	stored: { version: 1, schema: map(int({ min: 0 })) },
});

const DAY_MS = 86_400_000;
const SeenSince = projectsWeb.pageSlot<number>("artifacts-since", {
	initial: 0,
	stored: { version: 1, schema: int({ min: 0 }) },
});

/** Whether a thread came to rest after the person last had it open. A resolved one is dealt with. */
export function useIsNew(session: SessionId): (thread: Thread) => boolean {
	const [seen] = usePageSlot(SeenThreads, session);
	return useCallback(
		({ conversation, group, at }) =>
			group !== "working" && group !== "resolved" && at > 0 && at > (seen[conversation] ?? 0),
		[seen],
	);
}

/** Marks a thread seen as it is now, or (`unread`) as one the person never opened: its dot is back. */
export function useMarkSeen(
	session: SessionId,
): (thread: Pick<Thread, "conversation" | "at">, unread: boolean) => void {
	const [, setSeen] = usePageSlot(SeenThreads, session);
	return useCallback(
		({ conversation, at }, unread) => setSeen((seen) => ({ ...seen, [conversation]: unread ? 0 : at })),
		[setSeen],
	);
}

/** Marks a thread seen up to `at`, as long as it is open. */
export function useSee(session: SessionId, conversation: ConversationKey, at: EpochMs | undefined): void {
	const [seen, setSeen] = usePageSlot(SeenThreads, session);
	const due = at !== undefined && at > (seen[conversation] ?? 0);
	useEffect(() => {
		if (due) setSeen({ ...seen, [conversation]: at });
	}, [due, seen, setSeen, conversation, at]);
}

/** When the person last opened each of the session's artifacts as it was, and the mark that they did. */
export function useSeenItems(session: SessionId): readonly [Seen, (item: string, at: EpochMs) => void] {
	const [seen, setSeen] = usePageSlot(SeenItems, session);
	const see = useCallback((item: string, at: EpochMs) => setSeen((before) => ({ ...before, [item]: at })), [setSeen]);
	return [seen, see];
}

/** Marks an artifact seen as it was at `at` (none: not known yet), and again with each change, while a custom view shows it. */
export function useSeeShown(session: SessionId, thing: ThingId, at: EpochMs | undefined): void {
	const [seen, see] = useSeenItems(session);
	const shown = usePaneShown();
	const due = shown && at !== undefined && at > (seen[thing] ?? 0);
	useEffect(() => {
		if (due) see(thing, at);
	}, [due, see, thing, at]);
}

/**
 * Since when an artifact never opened is new on this device: a day before the project first showed here. A project full of
 * old ones, or the first look with a version that marks them, doesn't greet anyone with all of them.
 */
export function useSeenSince(session: SessionId): number {
	const [since, setSince] = usePageSlot(SeenSince, session);
	const first = since === 0;
	useEffect(() => {
		if (first) setSince((before) => before || Date.now() - DAY_MS);
	}, [first, setSince]);
	return first ? Date.now() - DAY_MS : since;
}
