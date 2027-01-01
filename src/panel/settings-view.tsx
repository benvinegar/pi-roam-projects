// The project's settings: the model its orchestrator answers with, the models its threads may run on, and whether
// threads follow up on their pull requests.

import { IconButton, Text } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, type SessionId } from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import {
	CloseIcon,
	ErrorLine,
	RowHeading,
	RowList,
	useAction,
	useHeld,
	useMessages,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { ModelPicker, shownChoice, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useMainConversation, useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { type PoolModel, THREAD_MODELS_MAX } from "../../contract.ts";
import { messages } from "../../messages.ts";
import { withModel, withoutModel } from "../agents/models.ts";
import { useProject } from "../shared/project-hold.ts";
import styles from "../shared/projects.module.css";
import { NotProject } from "./not-project.tsx";
import { Tick } from "./tick.tsx";

const READ = ["reacts", "threadModels"] as const;
const NO_READ = [] as const;
const CHOICE_READ = ["model"] as const;

export function SettingsView({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const project = useProject(session, READ);
	const held = project.kind === "ready" ? project.held : undefined;
	const action = useAction(held);
	// The models this session's agents may use, and who may choose the main conversation's.
	const offered = useSessionModels(session, "own");
	const models = offered.kind === "ready" ? offered.rows : undefined;
	const main = useMainConversation(session);
	const mainKey = main.kind === "ready" ? main.main : undefined;
	const gate = useSessionAgent(session, NO_READ);
	const configure = gate.kind === "ready" ? gate.held.can.configure : undefined;
	const choice = useHeld(
		ConversationChoice,
		mainKey === undefined ? undefined : { session, conversation: mainKey },
		CHOICE_READ,
	);
	const orchestrator = choice.kind === "ready" ? choice.held.data.model : undefined;
	const pickOrchestrator =
		configure === undefined || mainKey === undefined
			? undefined
			: (model: ModelChoice) => {
					void action.overlap((ctx) => configure.setModel({ conversation: mainKey, model }, ctx));
				};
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
	const setPool =
		edit === undefined
			? undefined
			: (models: readonly PoolModel[]) => {
					void action.overlap((ctx) => edit.setThreadModels({ models: [...models] }, ctx));
				};
	return (
		<div className={styles.context} data-projects-settings="">
			<div data-projects-models="">
				<RowHeading>{t("modelsOrchestrator")}</RowHeading>
				<Text className={styles.hint}>{t("modelsOrchestratorHint")}</Text>
				<RowList>
					<ModelPicker
						addProvidersAt={PI_WORKSPACE}
						models={orchestrator === undefined ? undefined : models}
						onChange={pickOrchestrator}
						value={orchestrator ?? null}
						variant="rows"
					/>
				</RowList>
				<RowHeading>{t("modelsThreads")}</RowHeading>
				<Text className={styles.hint}>{t("modelsThreadsHint")}</Text>
				{threadModels.length === 0 ? null : (
					<RowList>
						{threadModels.map((choice) => {
							const shown = shownChoice(models, {
								provider: choice.provider,
								model: choice.model,
								thinking: "medium",
							});
							return (
								<ValueRow
									data={{ "data-projects-thread-model": `${choice.provider}/${choice.model}` }}
									description={`${choice.provider}/${choice.model}`}
									key={`${choice.provider}/${choice.model}`}
									label={shown.name}
									control={
										setPool === undefined ? undefined : (
											<IconButton
												aria-label={t("modelsRemove", shown.name)}
												density="compact"
												hierarchy="tertiary"
												onClick={() => setPool(withoutModel(threadModels, choice))}
											>
												<CloseIcon />
											</IconButton>
										)
									}
								/>
							);
						})}
					</RowList>
				)}
				{setPool === undefined || threadModels.length >= THREAD_MODELS_MAX ? null : (
					<RowList>
						<ModelPicker
							models={models}
							onChange={(choice) => setPool(withModel(threadModels, choice))}
							value={null}
							variant="rows"
						/>
					</RowList>
				)}
				{offered.kind === "failed" || offered.kind === "unavailable" ? (
					<ErrorLine text={offered.kind === "failed" ? offered.error : offered.why} />
				) : null}
			</div>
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
