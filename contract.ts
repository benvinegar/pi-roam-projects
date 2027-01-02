// The project kind (`benv.projects.project`): one lives in a session and makes that session a project's orchestrator.
// It holds the instructions a person writes (`goal`, their name in 0.1.0), a one-line note per thread, the files added
// to the project from anywhere on a machine, and what is pinned. Threads are the session's subagents, so nothing
// about them but the note is kept here: running, failed and resolved (archived) are the sessions plugin's.
// Data only: every facet imports it.

import {
	arr,
	bool,
	type EpochMs,
	editor,
	type IdOf,
	int,
	lit,
	map,
	marked,
	method,
	nul,
	obj,
	oneOf,
	opt,
	participant,
	type Static,
	str,
	ThingId,
	union,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { FilePath } from "@earendil-works/pi-roam/v1/files";
import { ConversationKey, MODEL_CHOICE_FIELDS } from "@earendil-works/pi-roam/v1/harness";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { messages } from "./messages.ts";
import { projectsPlugin } from "./plugin.ts";

export { messages } from "./messages.ts";

/** The longest note: one line in the panel. */
export const NOTE_MAX = 160;

/** The longest goal. It is in every request of the orchestrator and its threads. */
export const GOAL_MAX = 4_000;

/** How many models a person can list for threads. */
export const LISTED_MODELS_MAX = 20;

/** A model a person listed for threads, with its name then: shown while the model isn't on offer. */
export const ListedModel = obj({
	provider: MODEL_CHOICE_FIELDS.provider,
	model: MODEL_CHOICE_FIELDS.model,
	name: str({ max: 200 }),
});
export type ListedModel = Static<typeof ListedModel>;

/**
 * Who chooses the model of a thread: nobody, it starts on the orchestrator's (`same`); the orchestrator, among all on
 * offer (`any`); or the orchestrator among those listed (`only`). The list stays while another is chosen.
 */
export const ThreadModels = obj({
	choose: oneOf("same", "any", "only"),
	only: arr(ListedModel, { max: LISTED_MODELS_MAX }),
});
export type ThreadModels = Static<typeof ThreadModels>;

/** A change of `ThreadModels`: who chooses, a model put on the list, one taken off it; what isn't given stays. */
export const ThreadModelsChange = obj({
	choose: opt(oneOf("same", "any", "only")),
	add: opt(ListedModel),
	remove: opt(obj({ provider: MODEL_CHOICE_FIELDS.provider, model: MODEL_CHOICE_FIELDS.model })),
});
export type ThreadModelsChange = Static<typeof ThreadModelsChange>;

/** Each thread's note by its conversation, and when the thread last wrote it or its plan. */
export const Notes = map(obj({ line: str({ max: NOTE_MAX }), at: int<EpochMs>({ min: 0 }) }));

/** Each thread's note (see `Notes`). */
export type Notes = Static<typeof Notes>;

/** The longest step of a thread's work and the most steps: a few words each, a card's worth. */
export const STEP_MAX = 80;
export const STEPS_MAX = 10;

/** What a thread says it will do, in order, and how many of those it has done: the first `done` of them. */
export const Steps = arr(str({ min: 1, max: STEP_MAX }), { min: 1, max: STEPS_MAX });
export const Plan = obj({ steps: Steps, done: int({ min: 0, max: STEPS_MAX }) });
export type Plan = Static<typeof Plan>;

/** Each thread's plan by its conversation; none until it gave one. */
export const Plans = map(Plan);
export type Plans = Static<typeof Plans>;

/** A pull request on GitHub, by its address: nothing after its number. */
export const PULL_PATTERN = "https://github\\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/pull/[0-9]+";
export const PullUrl = str({ max: 300, pattern: `^${PULL_PATTERN}$` });

/** How many files and pull requests are kept per thread, the newest. */
export const OUTPUTS_KEPT = 12;
export const PULLS_KEPT = 60;

/**
 * What a thread says of its work once it rests: `ready` for a person to look at, or `waiting` for something that is
 * neither a person's answer nor its own work (another thread, a build).
 */
export const ThreadStatus = oneOf("ready", "waiting");

/**
 * The threads the orchestrator said have nothing for a person, by conversation, and when: the pull requests they have by
 * then don't make those ready for review. Until the thread says it is, gets a new one, or has news of one.
 */
export const Settled = map(int<EpochMs>({ min: 0 }));
export type Settled = Static<typeof Settled>;

/** When an agent of the project last changed each of its artifacts, by the artifact's id. */
export const Changed = map(int<EpochMs>({ min: 0 }));
export type Changed = Static<typeof Changed>;

/** What a thread made, and how it says its work stands. */
export const Output = obj({
	status: opt(ThreadStatus),
	files: arr(obj({ machine: MachineId, path: FilePath })),
	pulls: arr(PullUrl),
});

/** Each thread's outputs by its conversation. */
export const Outputs = map(Output);
export type Outputs = Static<typeof Outputs>;

/** A pull request as GitHub last said it. */
export const PullState = obj({
	state: oneOf("open", "draft", "merged", "closed", "unknown"),
	checks: oneOf("none", "running", "passed", "failed"),
	title: str({ max: 300 }),
});
export type PullState = Static<typeof PullState>;

/** Each pull request's state by its address, and when it was asked. */
export const Pulls = map(obj({ is: PullState, at: int<EpochMs>({ min: 0 }) }));
export type Pulls = Static<typeof Pulls>;

/** A machine threads may run on: where they start on it, and whether builds and tests go to a Boxery VM there. */
export const Place = obj({ machine: MachineId, name: str({ max: 200 }), folder: FilePath, vms: bool() });
export type Place = Static<typeof Place>;

/** How many custom views a project keeps: each is a tab of the panel. */
export const VIEWS_KEPT = 12;

/** A custom view's id: also its piece of the panel's address. */
export const ViewId = str({ max: 8, pattern: "^[0-9a-f]{8}$" });

/** The artifact a custom view shows. Read, `name` is the artifact's own, and empty for a reader who can't see it. */
export const ViewArtifact = obj({ thing: ThingId, name: str({ max: 200 }) });
export type ViewArtifact = Static<typeof ViewArtifact>;

/** A custom view: a tab of the panel showing one artifact (none: still empty), under a person's name for it or its own. */
export const View = obj({ id: ViewId, name: opt(str({ max: 200 })), artifact: opt(ViewArtifact) });
export type View = Static<typeof View>;

/** The longest shared memory: all of it is in every request of the project's agents. */
export const MEMORY_MAX = 12_000;

/** What the thread that opened a pull request was last told of it: the commit of each, the time of the newest word. */
export const Watched = obj({
	conversation: ConversationKey,
	failed: str(),
	conflict: str(),
	said: str(),
	/** How often failed checks and conflicts woke the thread; how often words did is the server's own value. */
	wakes: int({ min: 0 }),
});
export type Watched = Static<typeof Watched>;

/** The pull requests threads opened, by address. */
export const Watch = map(Watched);
export type Watch = Static<typeof Watch>;

/** One piece of news for a thread; `mark` says which, so it is told once: a commit, or a time. */
export const News = obj({
	url: PullUrl,
	conversation: ConversationKey,
	kind: oneOf("failed", "conflict", "said"),
	mark: str(),
	by: str({ max: 200 }),
	wake: opt(int({ min: 1 })),
});
export type News = Static<typeof News>;

/** How many files a project keeps, the newest, and how many one call adds. */
export const FILES_KEPT = 200;
export const FILES_AT_ONCE = 50;

/** How many pins a project keeps, the newest: each is in every request of its agents. */
export const PINS_KEPT = 30;

/** A file or a folder added to the project: where it is. What it is, its size and its time are read from the machine. */
export const ProjectFile = obj({ machine: MachineId, path: FilePath });

/** A file or a folder added to the project (see `ProjectFile`). */
export type ProjectFile = Static<typeof ProjectFile>;

/** What is pinned: a file or folder, or a thing of the session, whose `name` reads as a `ViewArtifact`'s. */
export const Pin = union([
	obj({ kind: lit("file"), file: ProjectFile }),
	obj({ kind: lit("thing"), thing: ThingId, name: str({ max: 200 }) }),
]);

/** What is pinned (see `Pin`). */
export type Pin = Static<typeof Pin>;

/** A project: its instructions, its threads' notes, its added files and its pins. */
const ProjectKindV1 = projectsPlugin.thing("project", {
	version: 1,
	make: { atLeast: editor },
	state: {
		goal: str({ max: GOAL_MAX }),
		notes: Notes,
		plans: Plans,
		files: arr(ProjectFile),
		pins: arr(Pin),
		outputs: Outputs,
		pulls: Pulls,
		memory: str({ max: MEMORY_MAX }),
		reacts: bool(),
		places: arr(Place),
		views: arr(View),
	},
	methods: {
		setGoal: method(obj({ goal: str({ max: GOAL_MAX }) })),
		/** Sets one thread's note and status (none given: none); the others stay. */
		setNote: method(
			obj({ conversation: ConversationKey, line: str({ min: 1, max: NOTE_MAX }), status: opt(ThreadStatus) }),
		),
		/** Sets one thread's steps, how many are done, or both; new steps start with none done. */
		setPlan: method(
			obj({
				conversation: ConversationKey,
				steps: opt(Steps),
				done: opt(int({ min: 0, max: STEPS_MAX })),
			}),
		),
		/** Adds files or folders, as what thread `conversation` made when given; one there already moves to the end. */
		addFiles: method(obj({ files: arr(ProjectFile, { max: FILES_AT_ONCE }), conversation: opt(ConversationKey) })),
		/**
		 * Adds pull requests a thread works on; of those it `opened` it hears (`Watch`). `since`: when the command that
		 * opened them began, so one made long before is none of them.
		 */
		addPulls: method(
			obj({
				conversation: ConversationKey,
				pulls: arr(PullUrl, { max: PULLS_KEPT }),
				opened: opt(bool()),
				since: opt(int({ min: 0 })),
			}),
		),
		/** Adds a line to the shared memory. */
		remember: method(obj({ line: str({ min: 1, max: 1_000 }) })),
		/** Replaces the one place `old` occurs in the shared memory. */
		editMemory: method(obj({ old: str({ min: 1 }), new: str() })),
		/** Writes the memory a person edited from `was`; lines added meanwhile stay, any other change refuses it. */
		setMemory: method(obj({ memory: str({ max: MEMORY_MAX }), was: str({ max: MEMORY_MAX }) })),
		/** Lets threads run on a machine, changes how, or (none given) no longer lets them. */
		setPlace: method(obj({ machine: MachineId, place: opt(Place) })),
		/** Whether threads hear of their pull requests. */
		setReacts: method(obj({ reacts: bool() })),
		/** What is new on GitHub for the threads that opened pull requests, and that a thread was told of it. */
		pullNews: method(obj({}), arr(News)),
		newsTold: method(obj({ news: News })),
		/** Asks GitHub again for the pull requests not asked for in the last minute; merged ones stay as they are. */
		refreshPulls: method(obj({})),
		/** Takes a file off the project (and off its pins); the file itself stays. */
		removeFile: method(obj({ file: ProjectFile })),
		/** Pins something, or takes its pin off. */
		setPin: method(obj({ pin: Pin, pinned: bool() })),
		/** Adds an empty custom view, the last tab. */
		addView: method(obj({}), obj({ view: ViewId })),
		/** Changes what is given of a custom view: its name (empty: its artifact's again), the artifact it shows. */
		setView: method(obj({ view: ViewId, name: opt(str({ max: 200 })), artifact: opt(ViewArtifact) })),
		/** Removes a custom view; its artifact stays. */
		removeView: method(obj({ view: ViewId })),
		/** Shows an artifact in the first empty custom view, else in a new one; one shown already stays where it is. */
		showArtifact: method(obj({ artifact: ViewArtifact })),
	},
	ticks: {
		read: {
			label: messages.message("tickRead"),
			gives: [
				"goal",
				"notes",
				"plans",
				"files",
				"pins",
				"outputs",
				"pulls",
				"refreshPulls",
				"memory",
				"reacts",
				"places",
				"views",
			],
			atLeast: viewer,
		},
		write: {
			label: messages.message("tickNote"),
			for: "agents",
			gives: [
				"read",
				"setNote",
				"setPlan",
				"addFiles",
				"addPulls",
				"remember",
				"editMemory",
				"pullNews",
				"newsTold",
				"showArtifact",
			],
			atLeast: participant,
		},
		edit: {
			label: messages.message("tickEdit"),
			for: "people",
			gives: [
				"read",
				"setGoal",
				"addFiles",
				"removeFile",
				"setPin",
				"setMemory",
				"setReacts",
				"setPlace",
				"addView",
				"setView",
				"removeView",
			],
			atLeast: editor,
		},
	},
});

/** Version 2: the models threads run on. */
const ProjectKindV2 = ProjectKindV1.evolve((e) =>
	e
		.addState("threadModels", ThreadModels)
		/** Chooses who chooses, puts a model on the list, or takes one off it; what isn't given stays. */
		.addMethod("setThreadModels", ThreadModelsChange, nul())
		.changeTick("read", {
			gives: [
				"goal",
				"notes",
				"plans",
				"files",
				"pins",
				"outputs",
				"pulls",
				"refreshPulls",
				"memory",
				"reacts",
				"places",
				"views",
				"threadModels",
			],
		})
		.changeTick("edit", {
			gives: [
				"read",
				"setGoal",
				"addFiles",
				"removeFile",
				"setPin",
				"setMemory",
				"setReacts",
				"setPlace",
				"addView",
				"setView",
				"removeView",
				"setThreadModels",
			],
		}),
);

/** Version 3: where a thread stands is the orchestrator's to say too. */
const ProjectKindV3 = ProjectKindV2.evolve((e) =>
	e
		.addState("settled", Settled)
		/** Says where a thread stands, with a new line if given; `idle`: there is nothing in it for a person. */
		.addMethod(
			"setStanding",
			obj({
				conversation: ConversationKey,
				status: oneOf("ready", "waiting", "idle"),
				line: opt(str({ min: 1, max: NOTE_MAX })),
			}),
			nul(),
		)
		/** A thread got new work: what it said of the work before holds no more. */
		.addMethod("workBegan", obj({ conversation: ConversationKey }), nul())
		.changeTick("read", {
			gives: [
				"goal",
				"notes",
				"plans",
				"files",
				"pins",
				"outputs",
				"pulls",
				"refreshPulls",
				"memory",
				"reacts",
				"places",
				"views",
				"threadModels",
				"settled",
			],
		})
		.changeTick("write", {
			gives: [
				"read",
				"setNote",
				"setPlan",
				"addFiles",
				"addPulls",
				"remember",
				"editMemory",
				"pullNews",
				"newsTold",
				"showArtifact",
				"setStanding",
				"workBegan",
			],
		}),
);

/** Version 4: when agents last changed the artifacts. */
export const ProjectKind = ProjectKindV3.evolve((e) =>
	e
		/** Only those the reader may see. */
		.addState("changed", Changed)
		/** An agent's call changed an artifact: the worker says so (`src/agents/changed-artifacts.ts`), no tool does. */
		.addMethod("artifactChanged", obj({ thing: ThingId }), nul())
		.changeTick("read", {
			gives: [
				"goal",
				"notes",
				"plans",
				"files",
				"pins",
				"outputs",
				"pulls",
				"refreshPulls",
				"memory",
				"reacts",
				"places",
				"views",
				"threadModels",
				"settled",
				"changed",
			],
		})
		.changeTick("write", {
			gives: [
				"read",
				"setNote",
				"setPlan",
				"addFiles",
				"addPulls",
				"remember",
				"editMemory",
				"pullNews",
				"newsTold",
				"showArtifact",
				"setStanding",
				"workBegan",
				"artifactChanged",
			],
		}),
);

/** What new projects start with (`DefaultsKind`). */
export const Defaults = obj({
	/** Whether threads run on the machine the project itself works on. */
	own: bool(),
	/** The other machines, each with its home folder as it was when ticked. */
	places: arr(Place),
	threadModels: ThreadModels,
	reacts: bool(),
});
export type Defaults = Static<typeof Defaults>;

/** As a project starts while nobody set anything. */
export const FIRST_DEFAULTS: Defaults = {
	own: true,
	places: [],
	threadModels: { choose: "same", only: [] },
	reacts: true,
};

/**
 * The plugin's page in Pi's settings: the defaults of new projects, and a list of those there are. One per Pi, made by
 * the plugin. Making a project copies the defaults, so changing them changes no project. Who may edit them is as with
 * Pi's own session defaults, but never an agent.
 */
export const DefaultsKind = projectsPlugin.thing("defaults", {
	version: 1,
	appliesOnlyBelow: true,
	state: { defaults: Defaults },
	methods: {
		/** Changes what is given; the rest stays. */
		change: method(
			obj({
				own: opt(bool()),
				places: opt(arr(obj({ machine: MachineId, place: opt(Place) }), { max: 20 })),
				threadModels: opt(ThreadModelsChange),
				reacts: opt(bool()),
			}),
		),
	},
	ticks: {
		read: { label: messages.message("tickDefaultsRead"), for: "people", gives: ["defaults"], atLeast: viewer },
		edit: {
			label: messages.message("tickDefaultsEdit"),
			for: "people",
			gives: ["read", "change"],
			atLeast: editor,
		},
	},
	seed: { name: "Projects", input: {} },
});

/** A project's id. */
export type ProjectId = IdOf<typeof ProjectKind>;

/** Whether a person lists a session under Projects in their sidebar. */
export const Listed = projectsPlugin.mark("listed", bool(), false);

/** The sessions a person lists as projects, the newest activity first. */
export const ProjectSessions = projectsPlugin.selection("sessions", {
	kinds: [SessionWorkspace],
	depth: "below",
	where: marked(Listed, true),
	sort: [{ by: "touchedAt", dir: "desc" }],
});

/** Every project of the Pi: what the server's watch of pull requests goes through. */
export const Projects = projectsPlugin.selection("projects", {
	kinds: [ProjectKind],
	depth: "everything",
	sort: [{ by: "touchedAt", dir: "desc" }],
});

/** Every project below a place, by name: what the page in Pi's settings lists. */
export const ProjectList = projectsPlugin.selection("list", {
	kinds: [ProjectKind],
	depth: "everything",
	sort: [{ by: "name", dir: "asc" }],
});

/** Everything living in a session, the newest first: the page picks what people open (documents, widgets, boards). */
export const SessionItems = projectsPlugin.selection("session-items", {
	kinds: "all",
	depth: "here",
	sort: [{ by: "touchedAt", dir: "desc" }],
});

/**
 * What came into a thread's run beside the orchestrator's own words, written into its conversation just before the run's
 * report. The page shows nothing for it: the report's line leads to the thread, where it was said.
 */
export const HeardEntry = projectsPlugin.entry<{ readonly thread: string }>("heard");

/**
 * Has the model read what changed in the project ahead of entry `before`, the newest one it hasn't answered yet
 * (`src/agents/told.ts`); none where it takes such news out again. The page shows nothing for it: people see the project
 * itself in the panel.
 */
export const ChangesEntry = projectsPlugin.entry<{ readonly before?: number }>("changes");
