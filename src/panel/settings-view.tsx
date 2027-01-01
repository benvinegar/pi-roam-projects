// The project's settings: which models threads run on, and whether they follow up on their pull requests.

import { Text } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { messages } from "../../messages.ts";
import { useProject } from "../shared/project-hold.ts";
import styles from "../shared/projects.module.css";
import { NotProject } from "./not-project.tsx";
import { ThreadModelsChoice } from "./thread-models.tsx";
import { Tick } from "./tick.tsx";

const READ = ["reacts", "threadModels"] as const;

export function SettingsView({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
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
	const { reacts, threadModels } = held.data;
	return (
		<div className={styles.context} data-projects-settings="">
			<ThreadModelsChoice
				change={
					edit === undefined
						? undefined
						: (change) => void action.overlap((ctx) => edit.setThreadModels(change, ctx))
				}
				session={session}
				value={threadModels}
			/>
			<div data-projects-reacts="">
				<div className={styles.machineLine}>
					<Tick
						checked={reacts}
						disabled={edit === undefined}
						label={t("reacts")}
						onChange={(on) => {
							if (edit !== undefined) void action.overlap((ctx) => edit.setReacts({ reacts: on }, ctx));
						}}
					/>
				</div>
				<Text className={styles.hint}>{t("reactsHint")}</Text>
			</div>
			<ErrorLine text={action.error} />
		</div>
	);
}
