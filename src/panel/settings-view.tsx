// The project's settings: which models and machines threads run on, and whether they follow up on their pull requests.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useId } from "react";
import { messages } from "../../messages.ts";
import { useProject } from "../shared/project-hold.ts";
import styles from "../shared/projects.module.css";
import { NotProject } from "./not-project.tsx";
import { ProjectMachines } from "./project-machines.tsx";
import { ThreadModelsChoice } from "./thread-models.tsx";
import { Tick } from "./tick.tsx";

const READ = ["reacts", "threadModels", "places"] as const;

export function SettingsView({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const project = useProject(session, READ);
	const held = project.kind === "ready" ? project.held : undefined;
	const action = useAction(held);
	const pulls = useId();
	if (project.kind === "none")
		return (
			<div className={styles.context}>
				<NotProject session={session} />
			</div>
		);
	if (project.kind === "failed") return <ErrorLine text={project.error} />;
	if (held === undefined) return null;
	const edit = held.can.edit;
	const { reacts, threadModels, places } = held.data;
	return (
		<div className={styles.settings} data-projects-settings="">
			<ThreadModelsChoice
				change={
					edit === undefined
						? undefined
						: (change) => void action.overlap((ctx) => edit.setThreadModels(change, ctx))
				}
				session={session}
				value={threadModels}
			/>
			<ProjectMachines
				change={
					edit === undefined
						? undefined
						: (changes) =>
								void action.overlap(async (ctx) => {
									for (const each of changes) await edit.setPlace(each, ctx);
								})
				}
				places={places}
				session={session}
			/>
			<section aria-labelledby={pulls} className={styles.setting} data-projects-reacts="">
				<h3 className={styles.settingTitle} id={pulls}>
					{t("pullRequests")}
				</h3>
				<Tick
					checked={reacts}
					disabled={edit === undefined}
					label={t("reacts")}
					onChange={(on) => {
						if (edit !== undefined) void action.overlap((ctx) => edit.setReacts({ reacts: on }, ctx));
					}}
				/>
			</section>
			<ErrorLine text={action.error} />
		</div>
	);
}
