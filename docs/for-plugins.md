# For other plugins

Another plugin's page can show the person's projects: their names, threads, pull requests and artifacts, as they are now,
with a way to open each and to start a new one. `ProjectsFeed` gives them, a component you look up by its name.

- **Live.** It calls your function again whenever something changes. You ask for nothing twice.
- **As the person.** It runs in their page and reads as them, so it gives only what they may see.
- **Safe without Projects.** While Projects isn't installed, or is off, `useComponent(ProjectsFeed)` is `undefined`.
  Your plugin needs no `requires`.

## Get the contract

The names and types are in [`contract.web.ts`](../contract.web.ts). Either

- depend on the npm package `@benvinegar/pi-roam-projects` and import `@benvinegar/pi-roam-projects/contract.web`, or
- copy the file into your plugin. It imports only Pi Roam. Do this if your plugin must install where there is no npm, as
  with Pi's Mac app. Pi pairs the two by name, so a copy works as well.

Use it in your `web.tsx` and what that imports. Agents and server code have no such feed.

## Show the projects

```tsx
import { type Project, ProjectsFeed } from "@benvinegar/pi-roam-projects/contract.web";
import { Button, Link } from "@earendil-works/elanor-react";
import { ErrorLine, useComponent } from "@earendil-works/pi-roam/v1/web";

export function YourProjects() {
	if (useComponent(ProjectsFeed) === undefined) return null; // Projects isn't here
	return (
		<ProjectsFeed>
			{(now) => {
				if (now.kind === "loading") return null;
				if (now.kind === "failed") return <ErrorLine text={now.error} />;
				return (
					<>
						{now.projects.map((project) => (
							<ProjectCard key={project.session} project={project} />
						))}
						{now.newProject && <Button onClick={now.newProject}>New project</Button>}
					</>
				);
			}}
		</ProjectsFeed>
	);
}

function ProjectCard({ project }: { readonly project: Project }) {
	return (
		<div>
			<Link href={project.href}>{project.name}</Link>
			{project.waiting > 0 && <span>{project.waiting} waiting on you</span>}
			{project.threads?.map((thread) => (
				<p key={thread.conversation}>
					<Link href={thread.href}>{thread.name}</Link> {thread.line}
				</p>
			))}
		</div>
	);
}
```

[`test/consumer`](../test/consumer) is a whole plugin that does this, and the tests run it.

The function runs while the feed draws, so call no hooks in it: give what it gets to a component of yours, as above. A
search keeps one feed mounted while it is open and filters `now.projects`.

## What it gives

| Of a project | |
| --- | --- |
| `session`, `name`, `lastActivityAt` | The session it is, its name, when something last happened in it |
| `waiting` | How many of its conversations wait for an answer this person may give |
| `threads` | Those not resolved, in the panel's order: what needs the person first |
| `artifacts` | Documents, widgets and boards, the newest first |
| `href` | Its address. Threads and artifacts have their own. Each opens in the coding app, wherever your link is |

A thread has its `name`, `state`, `line`, `lastActivityAt` and `pullRequests`. `line` is the question it waits on, or else
what it last said of its work.

- **Which projects.** Those in the person's sidebar. One they took off with **Remove from Projects**, or that someone else
  shared and they never added, isn't among them.
- **Not read yet.** A project comes with its name first. `threads` and `artifacts` are `undefined` until they are read, and
  stay so where the person may not read them.
- **Long lists.** Projects come a page at a time: `now.more` reads the next, and is `undefined` once all are here. Of
  artifacts there is only the first page.
- **Pull requests.** Their state is asked of GitHub when the feed shows, and of those a thread opened every two minutes
  after that. One that somebody else wrote is `unknown`, with its address and number only.
- **Cost.** The feed follows every project it gives. Mount it where projects show, not on every page.

## What may change

Later versions add fields, and may add a `state`: treat one you don't know as `idle`. What is there now keeps its name and
meaning. If that ever can't be, the feed gets a new name, and yours finds nothing instead of something wrong.
