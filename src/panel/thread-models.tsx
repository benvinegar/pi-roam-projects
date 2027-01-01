// Which models threads run on: the orchestrator's, any it picks, or only those a person lists here.

import { IconButton, Radio, SearchableDropdown, SelectionControlAndLabel, Text } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import { AddIcon, CloseIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useId } from "react";
import { LISTED_MODELS_MAX, type ListedModel, type ThreadModels, type ThreadModelsChange } from "../../contract.ts";
import { messages } from "../../messages.ts";
import { sameModel } from "../agents/models.ts";
import styles from "../shared/projects.module.css";

const CHOICES = { same: "modelsSame", any: "modelsAny", only: "modelsOnly" } as const;
type Choose = ThreadModels["choose"];

/** Whose models are on offer: a session's own agents', or those of a new session at a place. */
export type ModelsAt = { readonly workspace: WorkspaceId; readonly agents: "own" | "new" };

/** A model on offer, with what its provider is called. */
type Offer = ListedModel & { readonly from: string };

export function ThreadModelsChoice({
	at,
	value,
	change,
}: {
	readonly at: ModelsAt;
	readonly value: ThreadModels;
	/** None: a reader who may only look. */
	readonly change: ((edit: ThreadModelsChange) => void) | undefined;
}) {
	const { t } = useMessages(messages);
	const title = useId();
	return (
		<section aria-labelledby={title} className={styles.setting} data-projects-models={value.choose}>
			<h3 className={styles.settingTitle} id={title}>
				{t("modelsThreads")}
			</h3>
			<Radio.Group
				aria-labelledby={title}
				className={styles.modelChoices}
				disabled={change === undefined}
				onValueChange={(choose) => change?.({ choose: choose as Choose })}
				value={value.choose}
			>
				{(Object.keys(CHOICES) as Choose[]).map((choose) => (
					<SelectionControlAndLabel
						control={
							<Radio.Root data-projects-models-choice={choose} value={choose}>
								<Radio.Indicator />
							</Radio.Root>
						}
						key={choose}
					>
						{t(CHOICES[choose])}
					</SelectionControlAndLabel>
				))}
			</Radio.Group>
			{value.choose === "only" ? <Listed at={at} change={change} only={value.only} /> : null}
		</section>
	);
}

function Listed({
	at,
	only,
	change,
}: {
	readonly at: ModelsAt;
	readonly only: ThreadModels["only"];
	readonly change: ((edit: ThreadModelsChange) => void) | undefined;
}) {
	const { t } = useMessages(messages);
	const hold = useSessionModels(at.workspace, at.agents);
	const offers = hold.kind === "ready" ? offersOf(hold.rows) : undefined;
	const rows = only.map((model) => ({ model, offer: offers?.find((offer) => sameModel(offer, model)) }));
	const none = offers !== undefined && rows.every(({ offer }) => offer === undefined);
	const twice = (name: string) => offers !== undefined && offers.filter((offer) => offer.name === name).length > 1;
	return (
		<div className={styles.modelList}>
			{rows.map(({ model, offer }) => {
				const name = offer?.name ?? model.name;
				const about =
					offers === undefined
						? undefined
						: offer === undefined
							? t("modelsGone")
							: twice(name)
								? offer.from
								: undefined;
				return (
					<div
						className={styles.modelRow}
						data-projects-listed-model={model.model}
						key={`${model.provider}/${model.model}`}
					>
						<span className={styles.modelName}>{name}</span>
						{about === undefined ? null : <span className={styles.modelAbout}>{about}</span>}
						{change === undefined ? null : (
							<IconButton
								aria-label={t("modelsRemove", name)}
								density="compact"
								hierarchy="tertiary"
								onClick={() => change({ remove: { provider: model.provider, model: model.model } })}
							>
								<CloseIcon />
							</IconButton>
						)}
					</div>
				);
			})}
			{none ? (
				<Text className={styles.hint} data-projects-models-none="">
					{t("modelsNone")}
				</Text>
			) : null}
			{change === undefined || offers === undefined || only.length >= LISTED_MODELS_MAX ? null : (
				<AddModel
					offers={offers.filter((offer) => !only.some((model) => sameModel(offer, model)))}
					onAdd={({ provider, model, name }) => change({ add: { provider, model, name } })}
				/>
			)}
		</div>
	);
}

function AddModel({ offers, onAdd }: { readonly offers: readonly Offer[]; readonly onAdd: (offer: Offer) => void }) {
	const { t } = useMessages(messages);
	return (
		<SearchableDropdown.Root
			autoHighlight
			isItemEqualToValue={sameModel}
			items={offers}
			itemToStringLabel={({ name, from }: Offer) => `${name} ${from}`}
			onValueChange={(offer: Offer | null) => {
				if (offer !== null) onAdd(offer);
			}}
			value={null}
		>
			<SearchableDropdown.Trigger className={styles.settingAdd} data-projects-add-model="" variant="ghost">
				<AddIcon />
				{t("modelsAdd")}
			</SearchableDropdown.Trigger>
			<SearchableDropdown.Portal>
				<SearchableDropdown.Positioner>
					<SearchableDropdown.Popup aria-label={t("modelsAdd")}>
						<SearchableDropdown.InputGroup>
							<SearchableDropdown.Input aria-label={t("modelsSearch")} placeholder={t("modelsSearch")} />
						</SearchableDropdown.InputGroup>
						<SearchableDropdown.Empty>{t("modelsNoMatch")}</SearchableDropdown.Empty>
						<SearchableDropdown.List aria-label={t("modelsAdd")}>
							{(offer: Offer) => (
								<SearchableDropdown.Item
									data-projects-offer={offer.model}
									key={`${offer.provider}/${offer.model}`}
									value={offer}
								>
									{offer.name} <span className={styles.modelAbout}>{offer.from}</span>
								</SearchableDropdown.Item>
							)}
						</SearchableDropdown.List>
					</SearchableDropdown.Popup>
				</SearchableDropdown.Positioner>
			</SearchableDropdown.Portal>
		</SearchableDropdown.Root>
	);
}

const offersOf = (rows: readonly ProviderRows[]): Offer[] =>
	rows.flatMap(({ provider, name: from, models }) =>
		models.map(({ model, name }) => ({ provider, model, name: name.slice(0, 200), from })),
	);
