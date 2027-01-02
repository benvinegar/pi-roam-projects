# Projects for Pi Roam

Adds projects to [Pi Roam](https://pi.dev/roam): one place for work that takes longer than a single session.

A project has its own instructions, memory, files and pull requests. You send it work as it comes up. Its agent answers, or starts a thread to do it, and every thread starts with the same context.

If you've used [projects in Claude Code](https://code.claude.com/docs/en/claude-projects), this is the same idea for Pi Roam.

![A project in Pi Roam: the chat on the left, and on the right a panel with its threads, one of them waiting for an answer and one ready for review.](docs/images/hero.png)

*Chat with the project's agent on the left. Its threads and artifacts are on the right.*

## Install

In Pi Roam, open **Coding**, press the gear at the bottom of the sidebar and choose **Plugins**. Press **Add plugin**, enter this, then **Look up** and **Install**:

```text
git:github.com/benvinegar/pi-roam-projects
```

You need Pi Roam 1.12 or newer, and `git` and `npm` on the machine it runs on. Pull requests also need [`gh`](https://cli.github.com), signed in.

It's on npm too, as `npm:@benvinegar/pi-roam-projects`, but the Mac app can't install from npm yet.

## Use

Press **+** next to **Projects** in the sidebar, name the project and pick a folder. Then tell it what you need:

> Checkout fails when a cart has a coupon but no address. Find out why and fix it. Also, move our tests from Jest to Vitest.

Make a project for something you'll come back to: a service you look after, a migration, a release. For a single task, a normal session is enough.

To turn a session into a project, open **Project** from its **+** menu.

## What's in a project

### Context

![The Context tab: the project's instructions, its memory, pinned files, and everything else added to it.](docs/images/context.png)

*Instructions come from you, memory from the agents.*

Write instructions once and every agent in the project gets them. Agents add what they learn to the project's memory, which you can edit. Pin the files they should read first.

### Threads

Each thread works on one thing, in its own conversation. You can open it and reply. If it has a question, the project gets an amber dot in the sidebar.

![Four threads in the chat, listed on a card: one is waiting for an answer and three are working, each with a line on how far it is.](docs/images/card.png)

*Point at the threads in the chat to see how each is doing.*

Threads that change code are told to use their own git worktree, in `~/.pi-projects`. Worktrees need git 2.31 or newer.

### Pull requests

Pull requests show up under the thread that opened them. If checks fail, there's a conflict, or someone with write access leaves a review, that thread picks it up again. Merging is up to you.

### Artifacts

Documents, widgets and boards made in the project are listed in the panel. Any of them can have its own tab, like a release dashboard.

![A release dashboard in its own tab: nine days left, the steps done for each piece of work, and a battery chart.](docs/images/dashboard.png)

*A widget the agent made, pinned as a tab called Progress.*

### Automations

With [Automation](https://github.com/badlogic/pi-roam-automation) installed, a project's panel also lists its automations: work its agent does on a timer, or once at a time.

### Machines

Threads run on the project's machine. Tick others behind the panel's gear to use those too.

![The project's settings with two machines ticked, beside a list of threads that shows which ones run on the second machine.](docs/images/machines.png)

*Threads on another machine show its name.*

## Before you use it

Threads run commands as you, and can reach whatever you can. Worktrees and the machine list keep work tidy. They aren't a sandbox. Several threads at once also use more tokens than one.

Removing the plugin leaves `~/.pi-projects` as it is.

## Problems

- `npm isn't available to this Pi`: install from the `git:` address instead.
- `installing its dependencies failed`: `npm` is probably missing. Install Node.js and restart Pi.
- Anything else: [open an issue](https://github.com/benvinegar/pi-roam-projects/issues). Security problems go [here](https://github.com/benvinegar/pi-roam-projects/security/advisories/new).

## Development

```sh
npm install --ignore-scripts
npm run check
npm test
```

Needs Node 26.15.1 or newer. The [reference](docs/reference.md) has the details, and the [changelog](CHANGELOG.md) has what's new.

[MIT](LICENSE)
