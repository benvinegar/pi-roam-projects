# Changelog

A project is a session whose agent, the orchestrator, gives work to threads: agents of their own that you can read and
write to.

## [Unreleased]

### Added

- **Artifacts say when an agent changed them.** One that changed since you opened it says **Updated** and comes to the
  front, after the pinned ones, and its time counts from that change. **View all** shows **New** and **Updated** too.
  Cards and rows never move while your pointer is on the list. Changes made before this version aren't known, nor are
  those people make.
- The **Threads** tab lists a project's automations when
  [Automation](https://github.com/badlogic/pi-roam-automation) is installed: each with its next run, or that it is paused,
  done or failed. A press opens its page.

### Changed

- **New** is for what came in the last day before you first open a project on a device, and since. A project full of old
  artifacts no longer greets you with all of them as new.

## [0.11.0]

Undo in the Project panel could remove your strokes from a board you didn't have open: that is fixed, so update if you draw
on boards. **View all** lists every artifact of a project, with a search. And other plugins can show your projects on their
own pages.

### Added

- Other plugins can show your projects on their pages, live, with their threads, pull requests and artifacts, and start a
  new one. They get only what you may see. [For other plugins](docs/for-plugins.md) says how.

### Changed

- **Artifacts no longer pile up in one endless row above the threads.** Two rows of them show, pinned ones first, then the
  newest. **View all** opens the rest: a list with a search by name or kind, where each row opens its artifact and its menu
  pins it or copies its link.

### Fixed

- **Undo no longer takes strokes off a board you don't have open.** With a board among the artifacts in the Project panel,
  Ctrl+Z or ⌘Z pressed in the panel removed what you had drawn there last, and nothing said so. Now only an open board
  takes it.
- Space presses buttons again while a board shows in the panel. It did nothing on any button in Pi.
- **Copy link**, **Share…** and **Copy invite link…** in the command menu no longer act on an artifact that only shows as a
  small picture in the panel.
- You are no longer listed as looking at a board whose card is merely in sight.
- A document's card keeps showing its text while you edit the document, and a board's card always shows the whole drawing.
- A thread that opened another pull request could stay under **Idle** after the orchestrator had said there was nothing in it
  for you. A new pull request now brings it back to **Ready for review**.
- The orchestrator wasn't told of an open pull request when a thread reported right after opening it. Now it is.
- Artifacts beyond the newest fifty or so were missing from **Artifacts** and from **Files** in Context. All are there now.
- Stopping a thread while it cloned a repository for the first time left that repository unusable for all later threads on
  that machine. The next thread now clones it again, also where this has happened before.
- Of several threads started at once on a repository that wasn't on the machine yet, some could fail. Each now gets its
  worktree.
- Threads use the ssh command you set for git (`core.sshCommand` or `GIT_SSH_COMMAND`), such as one with a key for work.
  They ignored it, and then started from code that wasn't up to date.
- With a git older than 2.31, worktrees were made but could never be removed. Threads are now told that it is too old.

## [0.10.0]

### Added

- A menu on each thread in the panel, by right click or its **⋯**: **Resolve**, **Reopen** or **Stop**, whichever fits,
  **Mark as unread** and **Copy link**. Threads under **Ready for review** also have **Resolve** right on the row.
- **Projects has a page in Pi's settings.** It lists your projects, each opening the settings behind its gear, and has the
  defaults for new ones: thread models, machines and pull requests. A project copies them when it is made, so changing them
  changes no project you have. Where a new project starts stays with Pi's own **Session defaults**.
- Choose which models threads run on, behind the gear under **Thread models**: the same as the orchestrator, as before;
  any the orchestrator picks for each thread; or only those you list. Thanks to @ArthurFranckPat (#2).
- A thread's card shows its model and thinking level.
- **Projects speaks German.** Its texts follow the language you chose in Pi. What agents are told stays English. Thanks to
  @dplush (#6).

### Changed

- Machines has moved from a tab of its own to the settings, behind the gear, which now have three short sections: **Thread
  models**, **Machines** and **Pull requests**.
- A thread on another machine says so when that machine is offline.

### Fixed

- **Ready for review holds only what you have to look at or decide.** Threads stayed there after every finished run, also
  when the orchestrator had dealt with the result. Now it says where a thread stands when it reports, and takes it off the
  list when there is nothing for you. A thread also leaves it by itself when it gets new work, and when its last open pull
  request is merged or closed. Questions, failures and threads at work show as before.
- A thread that updates its line or ticks off a step while one long script runs no longer shows as quiet. Its own updates
  count as news now, in the list, above the composer and on its card.
- A thread's worktree is kept, and the thread told why, also while it holds commits that are on no branch, tag or remote, or
  changes in files git was told to overlook (`skip-worktree`, `assume-unchanged`).
- A review or comment by someone who can write to the repository reaches the thread also when many others wrote after them.
- Very many or very long comments no longer keep a thread from hearing of failed checks and conflicts on its pull request.
- A thread follows only the pull requests its command opened just then. An older one that the same command listed no longer
  wakes it. Those followed already stay.
- Characters nobody sees, or that turn text round, are dropped from memory, notes and steps, and written out (`\u202e`) in
  the names of files and artifacts. Emoji and right-to-left writing stay as they are. Agents can correct older lines of the
  memory that hold some.
- An age of two words ("37 Min." in German) stays on one line on artifact cards and in the lists.

## [0.9.1]

### Fixed

- **A change of the project no longer makes the provider read every agent's whole conversation again at full price (#4).**
  One new line of shared memory, an added or pinned file, or one more open thread did that to all agents of the project,
  the more costly the longer they had worked. Now an agent keeps what the provider has stored of its conversation (the
  prompt cache), and gets just what changed with its next request. Conversations you have already are read in full one
  last time, at their next request after this update.
- Agents are told which machine each file and pinned file is on. The same path on two machines read as one file twice.
- A pull request keeps its last known state while GitHub can't be read. It turned to "status unknown", and its thread could
  drop from **Ready for review** to **Idle** until the next good read.
- Pull requests are followed in every project. Beyond 50 projects, those quiet the longest were left out.
- The last ticked machine threads can start on can't be unticked any more when another ticked one was removed from Pi.
- Threads on branches such as `a/b` and `a-b` each get a worktree. Both wanted the same folder, so the second failed.

## [0.9.0]

### Security

- **This release closes security problems in every version before it. Everyone should update.** Some of what changed below
  is part of that.

### Added

- Answer a thread's question right in the list, under **Waiting on you**, without opening the thread. A long question or
  many choices are cut, with **Show more**, and an answer goes only once all of it was shown.
- A thread at work that did nothing for ten minutes says so: "Working, quiet for 38 min". **Stop** beside it ends the run,
  as in the thread. The line above the composer and a thread's card say it too.

### Changed

- **A widget runs only once you opened it.** Its card shows its icon in place of a live preview, as cards of other
  plugins' artifacts do. A custom view shows a widget after a press on its tab or on **Open**, and asks again when it was
  changed since you last had it open. Documents and boards still show.
- A pull request shows its title, state and checks only if the account signed in to `gh` where Pi runs wrote it. Any other
  that a thread names is a link with its number. Threads follow only that account's pull requests, too.
- Reviews and comments wake a thread only when they come from someone who can write to the repository. GitHub tells that
  only to accounts that can write there themselves. Elsewhere, look at reviews yourself. Failed checks and conflicts still
  reach the thread everywhere.
- Reviews and comments on one pull request wake its thread at most twenty times. A pull request counts once, however its
  address is written.
- What you or GitHub said to a thread reaches the orchestrator as a message of its own, just before the thread's report.
  Your words come first and nearly always whole. Where some are left out, the message says so, and the orchestrator asks
  you instead of taking them for a permission.
- Agents are told that the shared memory is notes by agents, which never override your instructions or give your permission.
  New lines of memory, notes and steps keep to one line each.
- Agents can no longer delete or move the project they work in.
- Agents make and remove worktrees only while they have Bash.
- A custom view whose artifact is gone, or that you can't see, is called "Custom view" unless someone named the tab.

### Fixed

- **The orchestrator now hears of everything its threads finish.** When you wrote in a thread, answered its question, or
  GitHub had news of its pull request, the thread did the work and the orchestrator never learned of it. Each finished
  run now reaches it once, with the start of what you or the news said, also after a restart of Pi. This holds for the
  threads you have already, from their next run on; what went unheard before stays so.
- A thread that was never heard of after its start no longer shows as working for ever. After two minutes it says "No news
  since it started".
- The Projects section no longer disappears for a moment each time you open another session or page.
- New pull requests are followed also in a project that opened two hundred before. The oldest make room, and merged and
  closed ones no longer count. One that can't be read for about two hours is followed no more.
- Removing a thread's worktree takes only worktrees made for threads, and is refused while one holds ignored files, such as
  `.env`, that an install or a build wouldn't make again. Files you haven't committed count also where your git settings
  hide them.
- Each repository given by its GitHub address has a clone of its own.
- A board's card shows what is drawn on it across the whole card, not small in a corner under its tools.

## [0.8.0]

### Changed

- **Threads run only on the machines ticked in the Machines tab, from the start.** A new project has just its own machine
  ticked, so tick the others you want used. Before, threads could start on any machine until you changed a tick.
  Projects whose ticks you set keep them, and threads already running elsewhere carry on.
- Agents can't move a thread to a machine that isn't ticked, and a thread can't move itself there.
- A session holds one project: a second can't be made in it. In a session that already has two, the panel and the agents
  now both use the first, where the agents used the last and missed your instructions, memory and ticks. Nothing is
  deleted.
- Pi's **New** lists call a project "Project with threads", to tell it from Pi's own Project, and offer it only in a
  session.

### Added

- The conversation shows where work goes to a thread and which thread's report led to a reply: a line with the thread's
  name, which opens it. Point at it for the thread's steps and state. Threads started or written to together share a line.
- A line above the composer names the threads at work now.
- Threads can list their steps and tick them off as they go.
- **Add to Projects**, in the ⋯ of a project you removed from the sidebar's list, puts it back with everything in it.
- Agents can name the machine a thread starts on, instead of giving its id.
- The only ticked machine says why it can't be unticked: threads need at least one.

### Fixed

- A project made with Pi's **New here** in a session shows under Projects at once.
- An artifact is no longer marked New once you saw it in a custom view.
- A thread's picture whose file is gone shows its name instead of an empty box.
- On a phone, the dot of a project that needs you no longer touches its name.

## [0.7.0]

- The panel beside the conversation is called Project, as it holds more than the threads.
- The machines threads run on have their own tab, Machines, beside Threads and Context. The gear keeps the other settings.
- Custom views: **+** after the tabs adds a tab that shows one artifact, whole. Pin one yourself or ask Pi to make it.
- Context and Machines show everything again: Instructions, Memory, the place to pin and each machine's settings are open,
  and only a long text is cut, with **Show more**.
- A tall picture's thumbnail shows its top, not its middle, which on a phone's screenshot was often empty.

## [0.6.0]

- A quieter Context: Instructions and Memory are a line each until opened, and pinned files show once.
- The project's settings moved behind a gear, with one line per machine.

## [0.5.1]

- The ways to begin a project show in the empty conversation instead of under the composer.

## [0.5.0]

- Choose which machines threads run on, and have their builds and tests run in Boxery VMs there. Threads show the machine
  they run on.
- Threads make their own worktree, on any machine, from a folder or a GitHub address.
- Files and pictures made on any machine show in the project.

## [0.4.0]

- Threads follow up on the pull requests they open: failed checks, conflicts and reviews wake them. Switch it off in
  Context.
- Projects have a shared memory that agents and people add to.
- Threads that change code get a git worktree and branch of their own.

## [0.3.0]

- Threads are grouped by what they need: Ready for review, Waiting on you, Working, On hold, Idle. Groups fold.
- Threads show their pull requests with live state and checks, their files and pictures, and a dot for new activity.
- Artifacts show as previews.
- New projects suggest ways to begin, and the empty Threads list says what will show there.

## [0.2.0]

- Context lists the project's files and artifacts, with picture thumbnails, search and sorting. Add files by upload, drop
  or from the machine, and pin what threads should read first.
- Agents add files they make to the project.
- The goal is now called Instructions and saves as you type.
- The Threads tab counts the threads that need you.

## [0.1.0]

- Projects in the sidebar, the Threads panel, and instructions for a project's orchestrator and threads.
- An orchestrator never waits for a thread, so your messages reach it while threads run.
