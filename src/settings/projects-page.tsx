// The plugin's page in Pi's settings: the defaults of new projects, and every project the reader may see. Each opens in a
// sheet over the page, a project with the same settings as behind its gear.

import {
	idOf,
	PI_WORKSPACE,
	type SessionId,
	sessionOf,
	type ThingId,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { Files } from "@earendil-works/pi-roam/v1/files";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ActionRow,
	ErrorLine,
	RowHeading,
	RowList,
	RowNote,
	RowSheet,
	type ThingSettingsProps,
	useAction,
	useHeld,
	useHeldEach,
	useLinks,
	useMessages,
	useSelection,
	useThing,
	useThings,
	ValueRow,
	ViewAgendaIcon,
} from "@earendil-works/pi-roam/v1/web";
import { useMachines } from "@earendil-works/pi-roam/v1/web/environments";
import { useConversationLocation, useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { useState } from "react";
import { type Defaults, type DefaultsKind, type ProjectId, ProjectKind, ProjectList } from "../../contract.ts";
import { messages } from "../../messages.ts";
import { DefaultMachines } from "../panel/project-machines.tsx";
import { SettingsSections, SettingsView } from "../panel/settings-view.tsx";
import { folderName } from "../shared/folder-name.ts";
import { firstProject } from "../shared/one-project.ts";

export const DEFAULTS_READ = ["defaults"] as const;
type Props = ThingSettingsProps<typeof DefaultsKind, typeof DEFAULTS_READ>;

const INFO = ["info"] as const;
const SETTINGS = { kind: "settings" } as const;

export function ProjectsSettings({ held, workspace, readOnly }: Props) {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState(false);
	const { defaults } = held.data;
	const changed = useChanged();
	return (
		<>
			<RowHeading>{t("newProjects")}</RowHeading>
			<RowList>
				<ValueRow
					data={{ "data-projects-defaults": "" }}
					label={t("defaults")}
					onChoose={() => setOpen(true)}
					value={changed(defaults, defaults.own ? OWN : undefined)}
				/>
			</RowList>
			{open ? (
				<DefaultsSheet held={held} onClose={() => setOpen(false)} readOnly={readOnly} workspace={workspace} />
			) : null}
			{/* Seen from a place below, this is only what comes down to it. */}
			{readOnly ? null : <Projects root={workspace} />}
		</>
	);
}

/** Stands for the machine a new project will work on. */
const OWN = "own";

function DefaultsSheet({
	held,
	workspace,
	readOnly,
	onClose,
}: Pick<Props, "held" | "workspace" | "readOnly"> & { readonly onClose: () => void }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const action = useAction(held);
	const edit = readOnly ? undefined : held.can.edit;
	const { own, places, threadModels, reacts } = held.data.defaults;
	const change =
		edit && ((next: Parameters<typeof edit.change>[0]) => void action.overlap((ctx) => edit.change(next, ctx)));
	// Where a new project starts, and on which model, is Pi's to say.
	const nearest = useNearestDefaults(workspace);
	const starts = nearest.kind === "ready" ? nearest : undefined;
	return (
		<RowSheet
			data={{ "data-projects-sheet": "defaults" }}
			Icon={ViewAgendaIcon}
			line={edit === undefined ? t("readOnly") : t("defaultsLine")}
			onClose={onClose}
			title={t("defaultsTitle")}
		>
			{() => (
				<>
					{starts?.thing === undefined || starts.home === undefined ? null : (
						<RowList>
							<ValueRow
								data={{ "data-projects-session-defaults": "" }}
								href={links.href({ kind: "thing", workspace: starts.home, thing: starts.thing }, SETTINGS)}
								label={t("folderAndModel")}
								value={t("sessionDefaults")}
							/>
						</RowList>
					)}
					<SettingsSections
						changeModels={change && ((models) => change({ threadModels: models }))}
						changeReacts={change && ((on) => change({ reacts: on }))}
						error={action.error}
						modelsAt={{ workspace, agents: "new" }}
						reacts={reacts}
						threadModels={threadModels}
					>
						<DefaultMachines
							change={change && ((changes) => change({ places: [...changes] }))}
							changeOwn={change && ((ticked) => change({ own: ticked }))}
							own={own}
							places={places}
							workspace={workspace}
						/>
					</SettingsSections>
				</>
			)}
		</RowSheet>
	);
}

type Listed = { readonly session: SessionId; readonly project: ProjectId; readonly name: string };

function Projects({ root }: { readonly root: WorkspaceId }) {
	const { t } = useMessages(messages);
	const list = useSelection(ProjectList, { workspace: root });
	const more = useAction();
	const rows = list.kind === "ready" ? list.rows : [];
	const places = [...new Set(rows.map(({ parent }) => parent))];
	const sessions = useHeldEach(
		Workspace,
		places.map((workspace) => ({ workspace })),
		INFO,
	);
	const [open, setOpen] = useState<SessionId>();
	if (list.kind === "failed") return <ErrorLine text={list.error} />;
	// All names at once, so that none moves another.
	if (list.kind !== "ready" || sessions.some(({ kind }) => kind === "loading")) return null;
	const projects = places
		.flatMap((place, at): Listed[] => {
			const session = sessions[at];
			// One in a session the reader can't open is not theirs to set up.
			if (session?.kind !== "ready") return [];
			const { kind, name } = session.held.data.info;
			const first = firstProject(
				rows.flatMap(({ row, parent, kind: of }) =>
					parent === place ? [{ thing: row as ThingId, kind: of }] : [],
				),
			);
			const project = first === undefined ? undefined : idOf(ProjectKind, first);
			return kind !== SessionWorkspace.name || project === undefined
				? []
				: [{ session: sessionOf(place), project, name }];
		})
		.sort((a, b) => a.name.localeCompare(b.name));
	const shown = projects.find(({ session }) => session === open);
	return (
		<>
			<RowHeading>{t("projects")}</RowHeading>
			{projects.length === 0 && !list.moreAfter ? (
				<RowNote>{t("none")}</RowNote>
			) : (
				<RowList data={{ "data-projects-list": "" }}>
					{projects.map((project) => (
						<ProjectLine key={project.session} {...project} onOpen={() => setOpen(project.session)} root={root} />
					))}
					{list.moreAfter ? (
						<ActionRow
							disabled={more.pending}
							label={t("more")}
							onChoose={() => void more.run((ctx) => list.more(ctx))}
						/>
					) : null}
				</RowList>
			)}
			<ErrorLine text={more.error} />
			{shown === undefined ? null : <ProjectSheet {...shown} onClose={() => setOpen(undefined)} root={root} />}
		</>
	);
}

const SETTINGS_READ = ["places", "threadModels", "reacts"] as const;
const HOME = ["home"] as const;
const NO_READ = [] as const;

/** Where a session works: its machine, and the folder in words. */
function useFolder(root: WorkspaceId, session: SessionId) {
	const { t } = useMessages(messages);
	const location = useConversationLocation(session, undefined);
	const own = location.kind === "ready" ? (location.chosen ?? undefined) : undefined;
	const machines = useMachines(root);
	const devices = useThings(PI_WORKSPACE, { kind: ThisDevice });
	const files = useHeld(Files, own === undefined ? undefined : { workspace: root, machine: own.machine }, HOME);
	if (own === undefined) return { machine: undefined, words: undefined };
	const home = files.kind === "ready" ? files.held.data.home : undefined;
	const folder = folderName(own.folder, home?.kind === "found" ? home.home : undefined);
	const here = devices.kind === "ready" && devices.rows.some(({ thing }) => thing === own.machine);
	const name =
		machines.kind === "ready" ? machines.rows.find(({ machine }) => machine === own.machine)?.name : undefined;
	return { machine: own.machine, words: here || name === undefined ? folder : t("folderAt", folder, name) };
}

function ProjectLine({
	root,
	session,
	project,
	name,
	onOpen,
}: Listed & { readonly root: WorkspaceId; readonly onOpen: () => void }) {
	const { machine, words } = useFolder(root, session);
	const hold = useThing(ProjectKind, session, project, SETTINGS_READ);
	const changed = useChanged();
	return (
		<ValueRow
			data={{ "data-projects-project": name }}
			description={words}
			label={name}
			onChoose={onOpen}
			value={hold.kind === "ready" ? changed(hold.held.data, machine) : undefined}
		/>
	);
}

function ProjectSheet({
	root,
	session,
	project,
	name,
	onClose,
}: Listed & { readonly root: WorkspaceId; readonly onClose: () => void }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const { words } = useFolder(root, session);
	const hold = useThing(ProjectKind, session, project, NO_READ);
	const looks = hold.kind === "ready" && hold.held.can.edit === undefined;
	return (
		<RowSheet
			data={{ "data-projects-sheet": "project" }}
			Icon={ViewAgendaIcon}
			line={[words, looks ? t("readOnly") : undefined].filter((each) => each !== undefined).join(" · ")}
			onClose={onClose}
			title={name}
		>
			{() => (
				<>
					<SettingsView session={session} />
					<RowList>
						<ValueRow
							data={{ "data-projects-open": "" }}
							href={links.href({ kind: "workspace", workspace: session })}
							label={t("openProject")}
						/>
					</RowList>
				</>
			)}
		</RowSheet>
	);
}

/**
 * Says in a few words what was set that a project doesn't start with by itself, whatever the defaults are now. `own` is
 * the project's own machine, `OWN` for those of new ones.
 */
function useChanged() {
	const { t } = useMessages(messages);
	return ({ places, threadModels, reacts }: Omit<Defaults, "own">, own: string | undefined): string | undefined => {
		const count = places.length + (own === OWN ? 1 : 0);
		const only = count === 1 ? places[0] : undefined;
		const words = [
			count > 1 ? t("changedMachines", count) : only !== undefined && only.machine !== own ? only.name : undefined,
			threadModels.choose === "any"
				? t("changedAnyModel")
				: threadModels.choose === "only"
					? t("changedModels", threadModels.only.length)
					: undefined,
			reacts ? undefined : t("changedReacts"),
		].filter((each) => each !== undefined);
		return words.length === 0 ? undefined : words.join(" · ");
	};
}
