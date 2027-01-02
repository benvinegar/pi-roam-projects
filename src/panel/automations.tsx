// The project's automations in the panel's list, where the Automation plugin is there: each with its next run, leading to
// its own page. Everything else about them is that plugin's.

import { matchesWords, type SessionId } from "@earendil-works/pi-roam/v1";
import { CalendarMonthIcon, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { messages } from "../../messages.ts";
import { type Automation, automationsIn, whenWords } from "../shared/automations.ts";
import styles from "../shared/projects.module.css";
import { Heading } from "./heading.tsx";
import { useAutomationRows } from "./use-artifacts.ts";

export function Automations({
	session,
	query,
	folded,
	onFold,
}: {
	readonly session: SessionId;
	/** What the list is searched for. */
	readonly query: string;
	readonly folded: boolean;
	readonly onFold: () => void;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const rows = useAutomationRows(session);
	const searching = query.trim() !== "";
	const shown = automationsIn(rows).filter(({ name }) => !searching || matchesWords(name, query));
	if (shown.length === 0) return null;
	const heading = t("automationsCount", shown.length);
	return (
		<section aria-label={heading} className={styles.group} data-projects-automations="">
			<Heading folded={folded && !searching} onFold={onFold}>
				{heading}
			</Heading>
			{folded && !searching
				? null
				: shown.map((automation) => (
						<div className={styles.threadHead} key={automation.thing}>
							<button
								className={styles.thread}
								data-projects-automation={automation.thing}
								onClick={() => links.open({ kind: "thing", workspace: session, thing: automation.thing })}
								type="button"
							>
								<span className={`${styles.threadMark} ${styles.automationMark}`}>
									<CalendarMonthIcon />
								</span>
								<span className={styles.threadName}>{automation.name}</span>
								<Stand automation={automation} />
							</button>
						</div>
					))}
		</section>
	);
}

/** Its next run, or that it is paused or done, and whether its last run failed; nothing where none of it is known. */
function Stand({ automation: { phase, next, failed } }: { readonly automation: Automation }) {
	const { t, locale } = useMessages(messages);
	const words = [
		...(failed ? [t("automationFailed")] : []),
		...(next !== undefined ? [t("automationNext", whenWords(next, Date.now(), locale))] : []),
		...(phase === "paused" ? [t("automationPaused")] : []),
		...(phase === "done" && !failed ? [t("automationDone")] : []),
	];
	return words.length === 0 ? null : <span className={styles.threadLine}>{words.join(" · ")}</span>;
}
