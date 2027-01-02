import assert from "node:assert/strict";
import { it } from "node:test";
import { lineOf, pictureBox, strokeOf } from "../src/shared/board-drawing.ts";

const near = (is: number, wanted: number) => assert.ok(Math.abs(is - wanted) < 0.01, `${is}, not ${wanted}`);

it("holds all that is on a board, with a margin, in the middle", () => {
	const box = pictureBox([
		{ x: -450, y: 0, w: 100, h: 100, rotation: 0 },
		{ x: 350, y: 350, w: 100, h: 100, rotation: 0 },
	]);
	near(box.w, 1000);
	near(box.h, 500);
	near(box.x, -500);
	near(box.y, -25);
});

it("leaves room for what is turned", () => {
	const { h } = pictureBox([{ x: 0, y: 0, w: 900, h: 10, rotation: Math.PI / 2 }]);
	near(h, 1000);
});

it("doesn't blow up a small drawing", () => {
	assert.deepEqual(pictureBox([{ x: 10, y: 10, w: 0, h: 0, rotation: 0 }]), { x: -70, y: -29, w: 160, h: 78 });
});

it("places strokes and lines in their box", () => {
	const box = { x: 100, y: 50, w: 200, h: 100 };
	assert.equal(strokeOf([0, 0, 1, 1], box), "M100 50L300 150");
	assert.equal(strokeOf([0, 0, 0.5, 1, 1, 0.5], box), "M100 50Q200 150 250 125L300 100");
	const line = { kind: "line", x1: 0, y1: 0, x2: 1, y2: 0 } as const;
	assert.equal(lineOf({ ...line, arrow: "none" }, box, 10), "M100 50L300 50");
	assert.match(lineOf({ ...line, arrow: "end" }, box, 10), /^M100 50L300 50M290\.99\S* \S+L300 50L290\.99\S* \S+$/);
	assert.equal(lineOf({ ...line, arrow: "both" }, box, 10).split("M").length, 4);
});
