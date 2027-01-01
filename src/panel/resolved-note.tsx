// What a resolve from the list leaves behind: the thread goes into a folded group, so a line says that it did and what
// stays, with Undo. It goes by itself; Reopen in the thread's menu does the same later.

import { Button, Text } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef } from "react";
import { messages } from "../../messages.ts";
import styles from "../shared/projects.module.css";

/** How long the line stays. */
const SHOWN_MS = 15_000;

export function ResolvedNote({
	name,
	pulls,
	followed,
	onUndo,
	onGone,
}: {
	readonly name: string;
	/** How many pull requests it leaves open. */
	readonly pulls: number;
	/** Whether the thread heard of them until now. */
	readonly followed: boolean;
	readonly onUndo: () => void;
	readonly onGone: () => void;
}) {
	const { t } = useMessages(messages);
	const line = useRef<HTMLDivElement>(null);
	useEffect(() => {
		// The row took the focus with it: from here the keyboard goes on, or takes it back.
		if (document.activeElement === null || document.activeElement === document.body)
			line.current?.querySelector("button")?.focus({ preventScroll: true });
		const timer = setInterval(() => {
			if (line.current?.querySelector(":focus-visible") == null) onGone();
		}, SHOWN_MS);
		return () => clearInterval(timer);
	}, [onGone]);
	return (
		<div className={styles.resolvedNote} data-projects-resolved-note="" ref={line}>
			<Text className={styles.hint} role="status">
				{t("resolvedNote", name)}
				{pulls === 0 ? null : ` ${t(followed ? "pullsUnfollowed" : "pullsStay", pulls)}`}
			</Text>
			<Button data-projects-undo="" density="compact" hierarchy="tertiary" onClick={onUndo}>
				{t("undo")}
			</Button>
		</div>
	);
}
