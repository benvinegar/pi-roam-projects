// The machines threads run on, in a project's settings and in the defaults of new ones: ticked or not, and under a ticked
// one the folder threads start in and whether their builds and tests go to a Boxery VM.

import { Button } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, type SessionId, type Static, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { MachineRow as Row } from "@earendil-works/pi-roam/v1/environments";
import { Files } from "@earendil-works/pi-roam/v1/files";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import {
	AddIcon,
	ErrorLine,
	FolderIcon,
	useHeld,
	useLinks,
	useMessages,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useMachines } from "@earendil-works/pi-roam/v1/web/environments";
import { FolderPicker } from "@earendil-works/pi-roam/v1/web/files";
import { useConversationLocation } from "@earendil-works/pi-roam/v1/web/sessions";
import { useId } from "react";
import type { Place } from "../../contract.ts";
import { messages } from "../../messages.ts";
import type { PlaceChange } from "../shared/changes-of-settings.ts";
import { folderName } from "../shared/folder-name.ts";
import styles from "../shared/projects.module.css";
import { Tick } from "./tick.tsx";

const INFO = ["info"] as const;

type Machine = Static<typeof Row>;

type Change = (changes: readonly PlaceChange[]) => void;

/** The machines of a project: `places` are those ticked, none while nobody changed any. */
export function ProjectMachines({
	session,
	places,
	change,
}: {
	readonly session: SessionId;
	readonly places: readonly Place[];
	/** Makes changes, one after the other. None: a reader who may only look. */
	readonly change: Change | undefined;
}) {
	const location = useConversationLocation(session, undefined);
	const own = location.kind === "ready" ? (location.chosen ?? undefined) : undefined;
	const machines = useMachines(session);
	// With none ticked, threads run where the project does: that machine shows ticked, and is kept as others join it.
	const at =
		places.length === 0 && machines.kind === "ready"
			? machines.rows.find(({ agentsWork, machine }) => agentsWork && machine === own?.machine)
			: undefined;
	const implied = at === undefined ? undefined : asPlace(at, own);
	return (
		<Machines
			change={
				change &&
				((changes) => {
					const first = changes.some(({ machine }) => machine === implied?.machine) ? undefined : implied;
					change(first === undefined ? changes : [{ machine: first.machine, place: first }, ...changes]);
				})
			}
			places={implied === undefined ? places : [implied]}
			workspace={session}
		/>
	);
}

/** The machines of new projects: first the one each project works on itself. */
export function DefaultMachines({
	workspace,
	own,
	places,
	change,
	changeOwn,
}: {
	readonly workspace: WorkspaceId;
	readonly own: boolean;
	readonly places: readonly Place[];
	readonly change: Change | undefined;
	readonly changeOwn: ((own: boolean) => void) | undefined;
}) {
	return <Machines change={change} own={{ ticked: own, change: changeOwn }} places={places} workspace={workspace} />;
}

function Machines({
	workspace,
	places,
	own,
	change,
}: {
	readonly workspace: WorkspaceId;
	readonly places: readonly Place[];
	/** For new projects, the line of a project's own machine, whichever that will be; folders are then not asked. */
	readonly own?: { readonly ticked: boolean; readonly change: ((ticked: boolean) => void) | undefined };
	readonly change: Change | undefined;
}) {
	const { t } = useMessages(messages);
	const title = useId();
	const machines = useMachines(workspace);
	const pi = useWorkspace(PI_WORKSPACE, INFO);
	const root = pi.kind === "ready" ? pi.held.data.info.workspace : undefined;
	const links = useLinks();
	const placeOf = ({ machine }: Machine) => places.find((place) => place.machine === machine);
	const rows =
		machines.kind === "ready" ? machines.rows.filter((row) => row.agentsWork || placeOf(row) !== undefined) : [];
	const gone =
		machines.kind === "ready" ? places.filter((place) => !rows.some(({ machine }) => machine === place.machine)) : [];
	// Threads can't start on a ticked machine that was removed from Pi, or that agents may not use.
	const usable = rows.filter((row) => row.agentsWork && placeOf(row) !== undefined);
	// Without any other, a new project's threads run on its own machine.
	const ownTicked = own !== undefined && (own.ticked || (machines.kind === "ready" && usable.length === 0));
	const count = usable.length + (ownTicked ? 1 : 0);
	const set = (machine: Place["machine"], place: Place | undefined) =>
		change?.([{ machine, ...(place === undefined ? {} : { place }) }]);
	return (
		<section aria-labelledby={title} className={styles.setting} data-projects-machines="">
			<h3 className={styles.settingTitle} id={title}>
				{t("machines")}
			</h3>
			{machines.kind === "failed" ? <ErrorLine text={machines.error} /> : null}
			<ul className={styles.places}>
				{own === undefined ? null : (
					<li data-projects-own-machine="">
						<Tick
							checked={ownTicked}
							disabled={own.change === undefined || machines.kind !== "ready" || (ownTicked && count === 1)}
							label={t("ownMachine")}
							onChange={(ticked) => own.change?.(ticked)}
						/>
					</li>
				)}
				{rows.map((row) => (
					<MachineLine
						alone={own === undefined && rows.length + gone.length === 1}
						asksFolder={own === undefined}
						key={row.machine}
						// One machine is always left to run on.
						last={count === 1 && usable[0] === row}
						onChange={change === undefined ? undefined : (place) => set(row.machine, place)}
						place={placeOf(row)}
						row={row}
						workspace={workspace}
					/>
				))}
				{gone.map((place) => (
					<li data-projects-place={place.name} key={place.machine}>
						<div className={styles.placeLine}>
							<Tick
								checked
								disabled={change === undefined}
								label={place.name}
								onChange={() => set(place.machine, undefined)}
							/>
							<span className={styles.placeAbout}>{t("placeGone")}</span>
						</div>
					</li>
				))}
			</ul>
			{root !== undefined ? (
				<Button
					className={styles.addMachine}
					data-projects-add-machine=""
					density="compact"
					hierarchy="tertiary"
					iconStart={<AddIcon />}
					onClick={() => links.open({ kind: "workspace", workspace: root }, { kind: "settings" })}
				>
					{t("addMachine")}
				</Button>
			) : null}
		</section>
	);
}

/** The project's own machine as a place: threads start where the project works. */
function asPlace({ machine, name }: Machine, own: Location | undefined): Place | undefined {
	return own === undefined ? undefined : { machine, name: name.slice(0, 200), folder: own.folder, vms: false };
}

const HOME = ["home"] as const;
const SHEET = "place-folder";

/** One machine: ticked or not; ticked, the folder threads start in, and whether their builds go to a Boxery VM. */
function MachineLine({
	workspace,
	row,
	place,
	last,
	alone,
	asksFolder,
	onChange,
}: {
	readonly workspace: WorkspaceId;
	readonly row: Machine;
	readonly place: Place | undefined;
	/** Threads have no other machine, so it can't be unticked. */
	readonly last: boolean;
	/** It is the only one there is: nobody asks why it can't be unticked. */
	readonly alone: boolean;
	readonly asksFolder: boolean;
	readonly onChange: ((place: Place | undefined) => void) | undefined;
}) {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const files = useHeld(Files, { workspace, machine: row.machine }, HOME);
	const read = files.kind === "ready" ? files.held.data.home : undefined;
	const home = read?.kind === "found" ? read.home : undefined;
	// Pi's list learns of it at the next try to reach the machine; asking for its home is one.
	const offline = row.status === "unavailable" || (home === undefined && read !== undefined);
	return (
		<li data-projects-place={row.name}>
			<div className={styles.placeLine}>
				<Tick
					checked={place !== undefined}
					// Ticked at its home folder, so not before the machine answered.
					disabled={onChange === undefined || last || (place === undefined && home === undefined)}
					label={row.name}
					onChange={(on) => {
						if (!on) onChange?.(undefined);
						else if (home !== undefined)
							onChange?.({ machine: row.machine, name: row.name.slice(0, 200), folder: home, vms: false });
					}}
				/>
				{offline ? <span className={styles.placeAbout}>{t("offline")}</span> : null}
				{last && !alone && onChange !== undefined ? (
					<span className={styles.placeAbout} data-projects-last="">
						{t("placeLast")}
					</span>
				) : null}
			</div>
			{place === undefined ? null : (
				<div className={styles.placeMore}>
					{asksFolder ? (
						<button
							aria-label={t("placeFolder", folderName(place.folder, home))}
							className={styles.folder}
							disabled={onChange === undefined || home === undefined}
							onClick={() => sheet.open(SHEET)}
							title={t("placeFolder", place.folder)}
							type="button"
						>
							<FolderIcon />
							<span className={styles.itemName}>{folderName(place.folder, home)}</span>
						</button>
					) : null}
					<div data-projects-vms="">
						<Tick
							checked={place.vms}
							disabled={onChange === undefined}
							label={t("placeVms")}
							onChange={(vms) => onChange?.({ ...place, vms })}
						/>
					</div>
				</div>
			)}
			{sheet.isOpen(SHEET) && place !== undefined ? (
				<FolderPicker
					machine={row.machine}
					onClose={sheet.close}
					onPick={(folder) => {
						onChange?.({ ...place, folder });
						sheet.close();
					}}
					start={place.folder}
					workspace={workspace}
				/>
			) : null}
		</li>
	);
}
