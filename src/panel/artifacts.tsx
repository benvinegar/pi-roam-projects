// What the project published (documents, widgets, boards: the things living in the session that people open), as cards
// above its threads: the pinned and the last made or changed, in two rows at most, and the way to all of them.

import { Button } from "@earendil-works/elanor-react";
import type { SessionId, ThingId } from "@earendil-works/pi-roam/v1";
import { KeepIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import type { Pin } from "../../contract.ts";
import { messages } from "../../messages.ts";
import { firstArtifacts, type Mark } from "../shared/artifacts.ts";
import styles from "../shared/projects.module.css";
import { ArtifactPreview } from "./artifact-preview.tsx";
import { useCalmOrder } from "./calm-order.ts";
import { useArtifactMarks, useDatedArtifacts } from "./dated-artifacts.ts";
import { Heading } from "./heading.tsx";

const NONE: readonly never[] = [];

export function Artifacts({
	session,
	pins,
	folded,
	onFold,
	onAll,
	takesFocus,
}: {
	readonly session: SessionId;
	readonly pins: readonly Pin[];
	readonly folded: boolean;
	readonly onFold: () => void;
	/** Shows them all. */
	readonly onAll: () => void;
	/** Whether the reader comes back from there: the focus goes to where they left. */
	readonly takesFocus: () => boolean;
}) {
	const { t } = useMessages(messages);
	const items = useDatedArtifacts(session);
	const side = useSessionSide();
	const ready = items.kind === "ready";
	const [markOf, see] = useArtifactMarks(session, ready ? items.changed : undefined);
	const [columns, measured] = useColumns();
	const [rows, held] = useCalmOrder(ready ? items.rows : NONE, ready && items.whole);
	const grid = useMemo(
		() => (element: HTMLElement | null) => {
			measured(element);
			held(element);
		},
		[measured, held],
	);
	const all = useCallback(
		(button: HTMLButtonElement | null) => {
			if (button !== null && takesFocus()) button.focus({ preventScroll: true });
		},
		[takesFocus],
	);
	if (!ready || side === undefined) return null;
	const { whole, at } = items;
	if (rows.length === 0) return null;
	const shown = firstArtifacts(rows, pins, columns);
	return (
		<section aria-label={t("artifacts")} className={styles.group} data-projects-artifacts="">
			<div className={styles.artifactsHead}>
				<Heading folded={folded} onFold={onFold}>
					{t("artifacts")}
				</Heading>
				{whole && rows.length <= shown.length ? null : (
					<Button
						className={styles.viewAll}
						data-projects-all-artifacts=""
						density="compact"
						hierarchy="tertiary"
						onClick={onAll}
						ref={all}
					>
						{whole ? t("viewAllCount", rows.length) : t("viewAll")}
					</Button>
				)}
			</div>
			{folded ? null : (
				<div className={styles.artifacts} ref={grid}>
					{shown.map((row) => {
						// Every row of this list has a thing's page, so it is a thing.
						const thing = row.row as ThingId;
						return (
							<button
								className={styles.artifact}
								data-projects-artifact=""
								key={thing}
								onClick={() => {
									see(thing, at(row));
									side.open(thing);
								}}
								title={row.name}
								type="button"
							>
								<ArtifactPreview kind={row.kind} session={session} thing={thing} />
								<ArtifactMark mark={markOf(row)} />
								<span className={styles.artifactFoot}>
									{pins.some((pin) => pin.kind === "thing" && pin.thing === thing) ? <PinMark /> : null}
									<span className={styles.artifactName}>{row.name}</span>
									<TimeAgo at={at(row)} className={styles.threadTime} />
								</span>
							</button>
						);
					})}
				</div>
			)}
		</section>
	);
}

/** Says that an artifact is new to the reader, or changed since they opened it. */
export function ArtifactMark({ mark }: { readonly mark: Mark | undefined }) {
	const { t } = useMessages(messages);
	return mark === undefined ? null : (
		<span className={styles.artifactMark} data-projects-artifact-mark={mark}>
			{t(mark)}
		</span>
	);
}

/** Says that an artifact is pinned. */
export function PinMark() {
	const { t } = useMessages(messages);
	return (
		<span aria-label={t("pinned")} className={styles.pinMark} data-projects-pinned-mark="" role="img">
			<KeepIcon />
		</span>
	);
}

/** How many columns the style sheet gives the grid at its width now, and what goes on the grid to know it. */
function useColumns(): readonly [number, (grid: HTMLElement | null) => void] {
	const [columns, setColumns] = useState(1);
	const [grid, setGrid] = useState<HTMLElement | null>(null);
	useLayoutEffect(() => {
		if (grid === null) return;
		const measure = () => setColumns(getComputedStyle(grid).gridTemplateColumns.split(" ").length);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(grid);
		return () => observer.disconnect();
	}, [grid]);
	return [columns, setGrid];
}
