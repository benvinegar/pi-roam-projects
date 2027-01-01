// The session's artifacts: the things living in it that people open (documents, widgets, boards), the newest first.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useAction, useRegistry, useSelection } from "@earendil-works/pi-roam/v1/web";
import { ThingPages } from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect, useEffectEvent, useMemo, useRef } from "react";
import { SessionItems } from "../../contract.ts";

/**
 * The artifacts' list. Pi gives it a page at a time: the rest is asked for here, one page after the other, as a search,
 * a count and the pinned ones need all of it. `whole` once all are in; `retry` only after a page was refused.
 * `all: false` asks for no more than the first page: for a list of every project at once.
 */
export function useArtifacts(session: SessionId, all = true) {
	const items = useSelection(SessionItems, { workspace: session });
	const pages = useRegistry(ThingPages);
	const { run, pending, error } = useAction();
	const loaded = items.kind === "ready" ? items.rows : undefined;
	const unread = all && items.kind === "ready" && items.moreAfter;
	// The rows the next ones were last asked after: a refused page isn't asked for again by itself.
	const askedAfter = useRef<typeof loaded>(undefined);
	const ask = useEffectEvent(() => {
		if (items.kind === "ready") void run((ctx) => items.more(ctx));
	});
	useEffect(() => {
		if (!unread || pending || askedAfter.current === loaded) return;
		askedAfter.current = loaded;
		ask();
	}, [unread, pending, loaded]);
	return useMemo(() => {
		if (items.kind !== "ready") return items;
		const rows = items.rows.filter(({ kind }) => {
			const page = pages?.get(kind)?.value;
			return page !== undefined && page.views.length > 0 && page.configuration !== true;
		});
		const refused = items.moreAfter && error !== undefined && !pending;
		return {
			kind: items.kind,
			rows,
			whole: !items.moreAfter,
			error: refused ? error : undefined,
			retry: refused ? () => void run((ctx) => items.more(ctx)) : undefined,
		};
	}, [items, pages, error, pending, run]);
}
