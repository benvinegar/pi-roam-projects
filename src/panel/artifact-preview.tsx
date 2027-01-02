// An artifact as a small picture, while it is in sight: a document's beginning, a board's drawing. Both are drawn here from
// what is in them, never by Pi's own view of the artifact: that is a tool, which works also where nobody can press it. Of
// anything else only the icon shows.

import type { KindName, SessionId, ThingId } from "@earendil-works/pi-roam/v1";
import { useKindIcon, useNames } from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, useEffect, useRef, useState } from "react";
import styles from "../shared/projects.module.css";
import { BOARD, DOCUMENT } from "./artifact-kinds.ts";
import { BoardPicture } from "./board-picture.tsx";
import { DocumentPicture } from "./document-picture.tsx";

const PICTURES: ReadonlyMap<string, ComponentType<{ readonly session: SessionId; readonly thing: ThingId }>> = new Map([
	[DOCUMENT, DocumentPicture],
	[BOARD, BoardPicture],
]);

/** How long it must stay in sight before it is drawn: what a long list scrolls past loads nothing. */
const STAYS_MS = 150;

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
	const Picture = PICTURES.get(kind);
	const hasPicture = Picture !== undefined;
	const [drawn, setDrawn] = useState(false);
	useEffect(() => {
		if (box.current === null || !hasPicture) return;
		let waits: ReturnType<typeof setTimeout> | undefined;
		const sight = new IntersectionObserver((entries) => {
			clearTimeout(waits);
			if (entries.at(-1)?.isIntersecting === true) waits = setTimeout(() => setDrawn(true), STAYS_MS);
			else setDrawn(false);
		});
		sight.observe(box.current);
		return () => {
			clearTimeout(waits);
			sight.disconnect();
		};
	}, [hasPicture]);
	return (
		<span
			aria-hidden
			className={small ? `${styles.artifactView} ${styles.artifactSmall}` : styles.artifactView}
			data-projects-preview={drawn ? "drawn" : "icon"}
			ref={box}
		>
			<span className={styles.artifactKind}>
				<Icon />
				{hasPicture || small ? null : <span>{names.kind(kind)}</span>}
			</span>
			{drawn && Picture !== undefined ? (
				<span className={styles.artifactPage} inert>
					<Picture session={session} thing={thing} />
				</span>
			) : null}
		</span>
	);
}
