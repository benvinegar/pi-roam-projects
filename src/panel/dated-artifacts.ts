// The project's artifacts with what the project knows beyond Pi's list: when an agent last changed each, and what of them
// is new to the reader.

import type { EpochMs, SessionId, ThingId } from "@earendil-works/pi-roam/v1";
import { useCallback, useMemo } from "react";
import type { Changed } from "../../contract.ts";
import { byLastChange, lastChange, type Mark, markOf } from "../shared/artifacts.ts";
import { useProject } from "../shared/project-hold.ts";
import { useSeenItems, useSeenSince } from "./seen.ts";
import { useArtifacts } from "./use-artifacts.ts";

const READ = ["changed"] as const;
const NONE: Changed = {};

type Rows = Extract<ReturnType<typeof useArtifacts>, { readonly kind: "ready" }>["rows"];
export type Artifact = Rows[number];

/** `useArtifacts`, the last made or changed first, and when that was (`at`). */
export function useDatedArtifacts(session: SessionId) {
	const items = useArtifacts(session);
	const project = useProject(session, READ);
	const changed = project.kind === "ready" ? project.held.data.changed : NONE;
	const waits = project.kind === "loading";
	return useMemo(() => {
		if (items.kind !== "ready") return items;
		if (waits) return LOADING;
		return {
			...items,
			rows: byLastChange(items.rows, changed),
			changed,
			at: (row: Artifact): EpochMs => lastChange(row, changed),
		};
	}, [items, waits, changed]);
}

const LOADING = { kind: "loading" } as const;

/** When artifact `thing` was made or last changed; none until it is known. */
export function useArtifactAt(session: SessionId, thing: ThingId): EpochMs | undefined {
	const items = useDatedArtifacts(session);
	const row = items.kind === "ready" ? items.rows.find((one) => one.row === thing) : undefined;
	return row === undefined || items.kind !== "ready" ? undefined : items.at(row);
}

/** What an artifact is to the reader, on this device, and the way to say that they opened it as it was at a time. */
export function useArtifactMarks(
	session: SessionId,
	changed: Changed = NONE,
): readonly [(row: Artifact) => Mark | undefined, (thing: ThingId, at: EpochMs) => void] {
	const [seen, see] = useSeenItems(session);
	const since = useSeenSince(session);
	return [useCallback((row) => markOf(row, changed, seen[row.row], since), [changed, seen, since]), see];
}
