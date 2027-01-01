// An artifact as a small picture: its own view, shrunk, while it is in sight. Showing it is not opening the artifact, so
// nothing in it acts for the reader: what may (`isPlain`) shows its icon alone.

import type { KindName, SessionId, ThingId } from "@earendil-works/pi-roam/v1";
import { HostedView, useKindIcon, useNames } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useState } from "react";
import styles from "../shared/projects.module.css";
import { BOARD, isPlain } from "./artifact-kinds.ts";

/** How long it must stay in sight before it is drawn: what a long list scrolls past loads nothing. */
const STAYS_MS = 150;

const NO_PIECE: readonly string[] = [];
const STAY = () => {};

/** The picture, or the icon and, on a card, what it is: nothing in it takes a press, the keyboard or a screen reader's attention. */
export function ArtifactPreview({
	session,
	thing,
	kind,
	small = false,
}: {
	readonly session: SessionId;
	readonly thing: ThingId;
	readonly kind: KindName;
	/** A list row's, whose words say what it is. */
	readonly small?: boolean;
}) {
	const box = useRef<HTMLSpanElement>(null);
	const names = useNames();
	const Icon = useKindIcon()(kind);
	const plain = isPlain(kind);
	const [drawn, setDrawn] = useState(false);
	useEffect(() => {
		if (box.current === null || !plain) return;
		let waits: ReturnType<typeof setTimeout> | undefined;
		let inSight = false;
		const draw = () => {
			clearTimeout(waits);
			if (inSight) waits = setTimeout(() => setDrawn(true), STAYS_MS);
			else setDrawn(false);
		};
		const sight = new IntersectionObserver((entries) => {
			inSight = entries.at(-1)?.isIntersecting === true;
			draw();
		});
		sight.observe(box.current);
		// A board fits into its room once, as it is drawn: in another width it is drawn anew.
		let width: number | undefined;
		const room = new ResizeObserver(([entry]) => {
			const now = Math.round(entry!.contentRect.width);
			if (width !== undefined && width !== now) {
				setDrawn(false);
				draw();
			}
			width = now;
		});
		if (kind === BOARD) room.observe(box.current);
		return () => {
			clearTimeout(waits);
			sight.disconnect();
			room.disconnect();
		};
	}, [plain, kind]);
	return (
		<span
			aria-hidden
			className={small ? `${styles.artifactView} ${styles.artifactSmall}` : styles.artifactView}
			data-projects-preview={drawn ? "drawn" : "icon"}
			ref={box}
		>
			<span className={styles.artifactKind}>
				<Icon />
				{plain || small ? null : <span>{names.kind(kind)}</span>}
			</span>
			{drawn ? (
				<span className={styles.artifactPage} inert>
					<HostedView onPiece={STAY} piece={NO_PIECE} target={{ kind: "thing", workspace: session, thing }} />
				</span>
			) : null}
		</span>
	);
}
