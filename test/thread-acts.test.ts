// What a thread's menu offers, by how the thread stands and what the reader may do.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { EpochMs } from "@earendil-works/pi-roam/v1";
import { openPulls, threadActs } from "../src/shared/thread-acts.ts";
import type { Group } from "../src/shared/threads.ts";

const ALL = { archive: true, stop: true, link: true };
const thread = (group: Group, busy = false, at = 5) => ({ group, busy, at: at as EpochMs });

it("offers Resolve at rest, Stop at work, Reopen once resolved", () => {
	for (const group of ["needs", "ready", "failed", "waiting", "idle"] as const)
		assert.deepEqual(threadActs(thread(group), false, ALL), [["resolve"], ["unread", "link"]], group);
	assert.deepEqual(threadActs(thread("ready"), true, ALL), [["resolve"], ["read", "link"]]);
	assert.deepEqual(threadActs(thread("working", true), false, ALL), [["stop"], ["link"]]);
	assert.deepEqual(threadActs(thread("resolved"), false, ALL), [["reopen"], ["link"]]);
});

it("never resolves what is under way", () => {
	// A question of a run that waits for it, and a thread that only starts, with no run to stop yet.
	assert.deepEqual(threadActs(thread("needs", true), false, ALL), [["stop"], ["link"]]);
	assert.deepEqual(threadActs(thread("working", false, 0), false, ALL), [["link"]]);
});

it("leaves out what the reader can't do", () => {
	const none = { archive: false, stop: false, link: false };
	assert.deepEqual(threadActs(thread("ready"), false, none), [["unread"]]);
	assert.deepEqual(threadActs(thread("working", true), false, none), []);
	assert.deepEqual(threadActs(thread("resolved"), false, none), []);
});

it("counts the pull requests a resolve leaves open", () => {
	const pull = (state: "open" | "draft" | "merged" | "closed") => ({
		url: "",
		number: "1",
		is: { state, checks: "none" as const, title: "" },
	});
	assert.equal(openPulls([pull("open"), pull("draft"), pull("merged"), pull("closed")]).length, 2);
});
