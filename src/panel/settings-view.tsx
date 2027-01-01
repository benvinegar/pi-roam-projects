// The project's settings: which models and machines threads run on, and whether they follow up on their pull requests.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId } from "react";
import type { ThreadModels, ThreadModelsChange } from "../../contract.ts";
import { messages } from "../../messages.ts";
import { useProject } from "../shared/project-hold.ts";
import styles from "../shared/projects.module.css";
import { NotProject } from "./not-project.tsx";
import { ProjectMachines } from "./project-machines.tsx";
import { type ModelsAt, ThreadModelsChoice } from "./thread-models.tsx";
import { Tick } from "./tick.tsx";

const READ = ["reacts", "threadModels", "places"] as const;

export function SettingsView({ session }: { readonly session: SessionId }) {
	const project = useProject(session, READ);
	const held = project.kind === "ready" ? project.held : undefined;
	const action = useAction(held);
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
		<SettingsSections
			changeModels={edit && ((change) => void action.overlap((ctx) => edit.setThreadModels(change, ctx)))}
			changeReacts={edit && ((on) => void action.overlap((ctx) => edit.setReacts({ reacts: on }, ctx)))}
			error={action.error}
			modelsAt={{ workspace: session, agents: "own" }}
			reacts={reacts}
			threadModels={threadModels}
		>
			<ProjectMachines
				change={
					edit &&
					((changes) =>
						void action.overlap(async (ctx) => {
							for (const each of changes) await edit.setPlace(each, ctx);
						}))
				}
				places={places}
				session={session}
			/>
		</SettingsSections>
	);
}

/** The sections, of a project or of the defaults of new ones; `children` is that of the machines. */
export function SettingsSections({
	modelsAt,
	threadModels,
	reacts,
	changeModels,
	changeReacts,
	error,
	children,
}: {
	readonly modelsAt: ModelsAt;
	readonly threadModels: ThreadModels;
	readonly reacts: boolean;
	/** None, both of them: a reader who may only look. */
	readonly changeModels: ((change: ThreadModelsChange) => void) | undefined;
	readonly changeReacts: ((reacts: boolean) => void) | undefined;
	readonly error: string | undefined;
	readonly children: ReactNode;
}) {
	const { t } = useMessages(messages);
	const pulls = useId();
	return (
		<div className={styles.settings} data-projects-settings="">
			<ThreadModelsChoice at={modelsAt} change={changeModels} value={threadModels} />
			{children}
			<section aria-labelledby={pulls} className={styles.setting} data-projects-reacts="">
				<h3 className={styles.settingTitle} id={pulls}>
					{t("pullRequests")}
				</h3>
				<Tick
					checked={reacts}
					disabled={changeReacts === undefined}
					label={t("reacts")}
					onChange={(on) => changeReacts?.(on)}
				/>
			</section>
			<ErrorLine text={error} />
		</div>
	);
}
