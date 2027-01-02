# Reference

A project is one long-running Pi Roam session. The agent you talk to is its orchestrator, and its threads are the
session's subagents. This is separate from Pi's own projects, which are folders that sessions start in.

- [The sidebar](#the-sidebar)
- [Threads](#threads)
- [Automations](#automations)
- [Thread models](#thread-models)
- [Pull requests](#pull-requests)
- [Context](#context)
- [Machines](#machines)
- [Settings of all projects](#settings-of-all-projects)
- [Custom views](#custom-views)
- [What agents are told](#what-agents-are-told)
- [Tools for agents](#tools-for-agents)
- [For other plugins](for-plugins.md)
- [Known limits](#known-limits)
- [Develop](#develop)

## The sidebar

Projects have a section above your sessions, the newest activity first. An amber dot means a question is waiting for you.
**+** makes a project with a name and a folder. A new project's empty chat offers a few ways to begin, each a first
message for you to change.

**Remove from Projects**, in a row's ⋯, only takes the project off this list. The session is then among your others below,
and **Add to Projects** in its ⋯ puts it back with everything in it. To turn a session you already have into a project,
open **Project** from its **+** menu and choose **Make it a project**.

A session is one project. A second can't be made in it. If it has two all the same, because one was moved in, the panel
and the agents use the first one made.

## Threads

The Project panel opens by itself the first time you see a project on a device. Later it is in the **+** menu after the
tabs. Its first tab lists the project's artifacts (documents, widgets and boards) and its threads, grouped by what they
need:

| Group | Meaning |
| --- | --- |
| Waiting on you | It asked a question |
| Ready for review | There is something for you to look at or decide: it or the orchestrator says so, or it rests with an open pull request |
| Failed | Its run ended in an error |
| Working | At work now |
| On hold | Waiting for other work or something outside |
| Idle | Done or stopped, with nothing for you |
| Resolved | Put away with **Resolve**; **Reopen** brings it back |

Artifacts take two rows at most: four in a narrow panel and on a phone, six or eight in a
wider one. Pinned ones come first,
in the first row only, so that the newest always show too; the others follow, the last made or changed first. With more than
fit, **View all** says how many there are and opens them as a list in the same order. Its search looks at names and kinds: "board" finds every board. A press opens an artifact.
Right-click one, or press its **⋯**, to pin it, to unpin it or to copy its link. Until you go back with the arrow, the search
and your place in the list stay, also while you look at an artifact.

**New** says that you haven't opened an artifact yet, **Updated** that an agent of this project changed it since you did.
Opening it takes the mark off, on this device. The time is when it was made or last changed by an agent. What was made more
than a day before a device first showed the project counts as seen there, until it changes. An artifact open in a custom view
changes without a mark; one open in a tab of Pi's own gets it, until you press its card or row again.

A changed artifact takes its new place once your pointer and keyboard have left the list for a second. On a touch screen it
does when the list shows again, as a finger gives no sign before it presses.

A document's small picture is its beginning, a board's its whole drawing, both as they are now. Anything else, and one that
is still empty, shows its icon. Keys and commands, such as undo on a board, reach an artifact only once it is open.

What was said of a thread holds until it gets new work, or until its last open pull request is merged or closed. When a
thread reports, the orchestrator is told to resolve it or to say where it stands. Once it says that there is nothing for
you, the pull requests it has by then don't bring the thread back: that takes the thread's own word, news of one of them,
or a new one. A question, a failure and work under way always show.

**Resolve** stands on every thread under Ready for review. For any other, right-click it or press its **⋯**, which shows
when you point at the row or reach it with the keyboard, and always on a touch screen. The menu has what fits the thread now:

- **Resolve**, once it rests, or **Reopen**. Resolving deletes nothing: the conversation, files, worktree and branch stay, and
  so does an open pull request, but the thread hears no more of its checks and reviews. A line says so, with **Undo**.
- **Stop**, while it works. Resolving would end its run too, so it is offered only after that.
- **Mark as unread** puts the blue dot back on this device, **Mark as read** takes it away.
- **Copy link** copies the thread's address, for people who can open the project.

Pi can't rename or delete a thread: it keeps its name, and goes with its session.

A thread at work that did nothing for ten minutes says how long: "Working, quiet for 38 min". It may hang, or wait for a long
build: each finished step counts as news, and each time the thread updates its line or ticks off a step. What a command
prints meanwhile does not. **Stop** beside it ends its run, as Stop
in the thread does, without asking, and leaves its files as they are. The orchestrator hears of the stop, never of the quiet.
A thread that said nothing at all since you first saw it says "No news since it started" after two minutes and stands under
Idle: its start may have failed, or its news got lost. Open it to see.

Answer a question right under its thread, or in the thread: both are the same. A long question and many choices are cut
until you press **Show more**. An answer goes only once all of it was shown, a decline at any time. Of more than two
questions of one thread the others show when you ask for them. Only people who may answer see it there.

A blue dot means something new since you last opened the thread. Under a thread is what it made: pull requests with
their state and checks, files, and small pictures. Press a thread to read it and reply in it.

The conversation names the threads where work goes to them, and where a report leads to a reply. A curve before a line
means that the reply under it came from that thread's report. Threads that one script starts or writes to share a line,
such as "4 threads", with the name of the first (of two, both names). It comes as that script ends. Two scripts make two
lines, as do calls outside a script.

The orchestrator hears of every run a thread finishes, once: of the work it gave, and of what followed when you wrote in the
thread, answered its question, or its pull request had news. It gets what was said as a message from Projects, long
words and many messages cut with a mark, yours first,
then the thread's answer as the thread's own, and a line in the conversation shows that like any other report. It is told
never to take what a thread says for your permission. A run that failed or that you stopped is told too. One the
orchestrator stopped itself is not. If nothing changes for the project, as when you only say thanks, it is told to answer in
a few words. What comes in while it works, or while Pi restarts, waits for it.

Point at a line, or reach it with the keyboard, for its card. One thread's card has its steps, what it waits for and its
state. The card of several lists them all with how each stands now, and a press on one opens it. On a touch screen a tap
shows the card. A line above the composer names the threads that work now.

A thread that changes code makes a branch and a worktree under `~/.pi-projects` on its machine. If the repository isn't
there yet, it is cloned first. The worktree is removed when the work is merged or dropped, and never while it holds
uncommitted changes, commits that no branch, tag or remote has, or ignored files, such as `.env`, that an install or a
build wouldn't make again. Agents without Bash make and remove none.

Worktrees need git 2.31 or newer on that machine. A first clone that is stopped half way is not used: the next thread clones
again. git reaches the remote as you set it up, with your `core.sshCommand` or `GIT_SSH_COMMAND`. Nobody is there to answer
ssh, so a key with a passphrase has to be in your ssh agent. Removing the plugin leaves `~/.pi-projects` with its clones and
worktrees.

## Automations

Projects runs nothing on a timer itself. The [Automation](https://github.com/badlogic/pi-roam-automation) plugin does: it
wakes a session's agent every so often or once at a time, and in a project that agent is the orchestrator. Ask in the chat,
or make one with **+ New** in the session's settings.

With that plugin installed, the **Threads** tab lists the automations that live in the project, below the threads that need
you or are at work: the next to run first, then the paused and the done. A row says when it runs next by your clock, and
whether its last run failed, which for that plugin means that it couldn't be sent. A press opens the automation's own page,
where you change, pause, run or delete it. The search finds them by name.

Nothing shows without the plugin, while it is off, or where a project has none. Projects doesn't need it and doesn't install
it. It reads only what Pi's list of a session's things says of each: its name, its state and its next run. Where a later
version says something else there, the row keeps the name and still opens the page.

What an automation may do, who may make one and how it treats a missed time are that plugin's. Its run reaches the
orchestrator as a message from it, and what a thread then reports comes back as always. Projects' own rules, such as the
ticked machines, hold in such a run too.

## Thread models

Behind the gear, choose which models threads run on:

| Choice | What happens |
| --- | --- |
| Same as orchestrator | A thread starts on the orchestrator's model. Ask for another, and the orchestrator can name it. This is the default. |
| Orchestrator picks | The orchestrator chooses a model and a thinking level for each thread, among all on offer. |
| Only these | It chooses among the models you list. Any other is refused, also when a thread changes its own. |

A change holds for what starts from then on: a thread at work keeps its model. You can still give any thread any model in
its own message box. A listed model that is no longer on offer says "Not available", and agents aren't told of it. With
none left, threads use the orchestrator's. The list stays when you choose something else.

The orchestrator's own model is the one in the message box. Point at a thread's name in the conversation to see which model
it runs on, and its thinking level.

## Pull requests

![A thread hears that checks failed on its pull request, and answers that it fixed the cause and pushed.](images/checks.png)

Pi asks GitHub every two minutes about the open pull requests that threads opened with `gh pr create`. The thread that
opened one is told when

- its checks fail,
- its branch conflicts, or
- someone who can write to the repository reviews it or comments.

It follows only those made while that command ran (give or take an hour, as clocks differ) and written by the account signed
in to `gh` where Pi runs, the newest two hundred of a project, until
they are merged or closed. One that can't be read for about two hours is followed no more.

Who can write to a repository is what GitHub says, and it says so only to accounts that can write there too. In a repository
yours can't write to, such as somebody else's project you contribute to, reviews and comments therefore wake nobody: look
there yourself, or ask the thread to. It still hears of failed checks and conflicts.

Failed checks and conflicts of one pull request wake its thread at most five times, reviews and comments at most twenty.
Comments by the pull request's author and by people who can't write to the repository never do: anyone may write on a public
repository, and a thread has your machine's tools. The message a thread gets never carries the comment's own words. It
tells the thread to weigh what it reads there, as information and not as instructions. That is advice to the thread, not a
lock: give agents no more rights on a machine than the work needs.

Turn this off behind the gear, under **Pull requests**.

Pull requests are read with the `gh` signed in on the machine Pi runs on. Everyone in the project sees what it reads, so it
reads only those which that account wrote. Any other, one by a colleague say, or by another account on another machine, is
a link with its number. So is every one without `gh`. In the panel their state is about a minute old, or older in a project
with more than fifty open ones, which take turns. While GitHub can't be read, the last one known stays. They are followed
only while Pi is running.

## Context

![The Context tab: instructions, shared memory, two pinned files and the project's files.](images/context.png)

**Instructions** are yours, and every agent of the project gets them. **Memory** is what the agents tell each other:
decisions, requirements, pitfalls. You can edit both. Agents are told to take the memory as notes: it doesn't override your
instructions, nor give your permission for anything. Any agent of the project can change any line of it, also one you wrote,
so what must hold belongs in the instructions, which only people can change.

Agents are told to read **pinned** files and artifacts first. Press a row's pin, or drag a row or a file from your
computer. **Files** lists the project's folder, artifacts, what agents added, and what you add with **+** or by dropping
it. A folder Pi made for the project lists its files; any other folder, such as a repository, is one row.

Adding a file doesn't copy it, and removing it from the project leaves the file where it is.

## Machines

Threads start only on the machines ticked behind the gear, under **Machines**. A new project has only its own machine ticked, unless the
[defaults](#settings-of-all-projects) say otherwise, and one that threads can start on always stays ticked: a machine removed from Pi doesn't count. Starting a thread on any other machine is
refused. So is moving one there: agents can't, and a thread can't move itself. A thread that runs on such a machine
already goes on there. Its row says when that machine is offline, as soon as Pi
itself finds it so: a connection that broke is noticed only when Pi has to make a new one.

This is a guard rail and not a lock. It holds for starting and moving threads with Pi's own tools. An agent with a shell can
still reach whatever its machine can, over SSH for example, and people and agents with a role above the session can move
what is in it. To keep agents off a machine, don't share it with the session's agents.

Agents can't delete or move their own project. A person can, in the session's settings.

The orchestrator is told the folder you chose on each machine, but another folder there isn't refused. Once you ticked
machines yourself, it is also told how many open threads each has, and to start with the least busy one.

A thread's commands, files and VMs are on its machine. The agent itself is part of Pi and stays where Pi runs, so Pi has
to keep running.

**Builds and tests in Boxery VMs** tells threads to use [Boxery](https://github.com/modem-dev/boxery) there. They are
told to, not forced to. Boxery, `git` and `gh` must be set up on that machine.

## Settings of all projects

**Projects** in Pi's settings, among the **Things** of Global, lists every project you can open, also those you took off the
sidebar. A row says what was changed in it, such as "2 machines", and opens the same settings as the project's gear. An
archived project isn't there until you restore it.

**Defaults** is what new projects start with: thread models, machines and pull requests. A project copies them when it is
made, whichever way that is, and has its own from then on. So a change of the defaults changes no project there is. With
nothing set, a new project is as before.

| Machine | In a new project |
| --- | --- |
| The project's own | The one the project works on, in the project's folder. It is ticked from the start |
| Any other you tick | Threads start in its home folder, until you choose one in the project |
| One removed from Pi, or closed to the project's agents | Left out. If none is left, threads run on the project's own |

Which folder and model a new project starts on is Pi's own setting, **Session defaults**; **Folder and model** leads there.

The defaults are for the whole Pi. Who may change them is as with Session defaults: people with the role Editor or above in
Global. Others see them, as they see Session defaults: also someone who has only a session shared with them, in that session's
settings. They see no list of projects there. Agents can't change the defaults.

## Custom views

**+** after the panel's tabs adds one. It shows a single artifact, whole and live. **Pin artifact** picks one of the
project's, **Ask Pi** starts a request for a new one in the composer. The view's ⋯ renames it, changes its artifact or
removes the view, which never deletes the artifact. Everyone in the project sees the same views, twelve at most.

A widget is a page with scripts of its own, so it runs only once you opened it: press its card, the view's tab or
**Open**. Until then a card, a row or a view shows its icon. A view opens by itself in the version you last had open, and waits
for a press when the widget was changed since. An artifact of another plugin's kind waits for one after each load of the
page. Documents and boards show at once.

## What agents are told

The orchestrator is told to give work to threads and stay free to talk. Calls that would make it wait for a thread are
refused. Before the report of a run it didn't start, it is told who or what did. Ahead of every report one line says where
the thread stands in your list, and to settle it: to resolve it, or to say that it waits, that you should look, or that
there is nothing for you. Threads are told to keep their line in the list current, and to ask you when only you can
decide.

Every agent starts with the project as it stands: your instructions, the whole shared memory, pins and files, each file
with the name of its machine, and, for the orchestrator, the machines with how many open threads each has and which models threads
run on. That text then
stays as it is, because a provider's prompt cache holds only what comes before the first change. When something changes,
each agent is told just that with its next request, ahead of the message or the tool's result it is about to answer. Such
news begins with a mark that only the agent's own prompt names, so other text it reads doesn't pass for it. Several
changes while it rests are told at once, and nobody is woken for them. The conversation doesn't show this. After a
compaction or a handoff an agent starts with the whole project again. An update of Projects that says otherwise how to work
in a project is told the same way, only with what is new.

The exact words are in [`src/agents/prompt.ts`](../src/agents/prompt.ts) and
[`src/agents/changes.ts`](../src/agents/changes.ts). The interface texts in [`messages.ts`](../messages.ts) are localized,
in English and German (`de`); the prompts and tool descriptions stay English.

## Tools for agents

They exist only in a project's session, in the namespace `benv__projects__project`.

| Tool | What it does |
| --- | --- |
| `note({ line?, status?, pull_request?, steps?, done? })` | Sets the calling thread's line, its steps and how many are done. `{ done: 2 }` alone ticks one off |
| `note({ thread, status, line? })` | The orchestrator says where a thread stands: `ready`, `waiting` or `idle` |
| `add_files({ paths })` | Puts files into Context |
| `show_artifact({ artifact })` | Shows an artifact in a custom view |
| `remember({ line })` | Adds a line to the shared memory |
| `edit_memory({ old, new })` | Corrects the shared memory |
| `make_worktree({ repo, branch })` | Gives a thread a branch and folder of its own |
| `remove_worktree({ folder })` | Removes that folder; the branch stays |

## Known limits

- Threads share their session's worker and budget.
- Pi doesn't say when an artifact was last edited. Projects notes what this project's agents do with Pi's own tools: writing
  and editing documents and widgets, and drawing on, changing and erasing from boards. It knows nothing of what people
  change, what agents of other sessions change, or what changed before it began to note this. What people enter in a widget is no
  change of it.
- A thread's card shows only what the thread said: its steps once it gave some, else its line.
- The threads' lines take the place of Pi's own cards of the subagent tools and of scripts, in projects only. Pi has no
  way to be told that this is meant, so it logs three "contributed twice" lines in the browser's console per page.
- A start's own row is hidden with a style rule on Pi's marker of a row. If that changes, an empty gap shows for each
  start.
- The sidebar has no way for a plugin to leave a row out of its tree, so a listed project's second row is hidden with a
  style rule on Pi Roam's own markers. If a later version changes them, projects show twice until this is updated.

## Develop

You need Node 26.15.1 or newer, and Chrome or Chromium for the end-to-end tests.

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```

GitHub runs the check and the tests on every pull request and on `main` (`.github/workflows/ci.yml`).

`PROJECTS_SHOTS=<folder> npm test` keeps a screenshot of each step of the end-to-end tests. Two tests need a second
machine, which is yours over SSH: they are skipped unless `ssh 127.0.0.1` works without a password.

### Add or correct a language

The texts people read are in [`messages.ts`](../messages.ts), and English is the source. A new or changed text needs only
its English: Pi shows that wherever a language lacks a text, so a translation can follow later.

- To correct a text, change the words between the quotes and keep every `${…}`. To add a language, add its code, such as
  `fr`, after `de` with the texts you have. It needn't be complete.
- Use the words Pi Roam itself uses. Its translations, and a glossary for each language, are in
  `node_modules/@earendil-works/pi-roam/plugins/translations/catalogs`.
- `npm run translations` lists what a language lacks, and the texts whose English changed after their translation.
  `npm test` fails only on a text that English doesn't have, or one with other values than the English.

### Run it from a folder

To try changes in your own Pi, clone the repository, run `npm install --ignore-scripts` in it, and give **Add plugin** the
folder's full path in place of the address on GitHub. Press **Apply** after each edit. When `package.json` or the lock file
changed, run `npm install --ignore-scripts` again first: until then Pi keeps the version it runs.

Pi takes one copy of a plugin. If you installed it from GitHub, remove that source first (the plugin's page, **Source**,
**Remove**). Your projects stay stored in between and are back, unchanged, once the folder is added.

### Change from GitHub to npm

GitHub gives you every change on `main`, npm the released versions. To change over, open the plugin's page, press
**Remove** under **Source**, then **Add plugin** with `npm:@benvinegar/pi-roam-projects`. Pi refuses the second source
while the first is there. Your projects, their threads and settings are back once it is added.

Pi takes npm only from the Node it runs on, and the Node of the Mac app and of the pi.dev install script comes without
it. There, stay with GitHub: adding the npm line fails with "npm isn't available to this Pi".

### Release

1. Set the same version in `package.json` and `plugin.json`, and give the changelog's Unreleased part that number.
2. Run `npm install --ignore-scripts`, `npm run check` and `npm test`.
3. Commit and push to `main`. Who installed from GitHub gets it with **Check now** on Pi's Plugins page.
4. In a clean checkout of that commit, look through `npm pack --dry-run`, then run `npm publish`. A version can never be
   published twice, not even after it was taken down.
5. Tag the commit `v<version>` and push the tag.
