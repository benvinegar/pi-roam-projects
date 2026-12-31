// Another language's texts are those of the English, with the same values in them. One it lacks is listed and passes.
import assert from "node:assert/strict";
import { it } from "node:test";
import { messages } from "../messages.ts";

type Message = string | ((...values: unknown[]) => string);
const [english, ...others] = messages.translations.map(({ locale, messages: texts }) => ({
	locale,
	texts: texts as Readonly<Record<string, Message>>,
}));

/** What a text has in every language: its values, one of each at 0 and at 1 too, and the spaces round it. */
function shapeOf(message: Message) {
	const spaces = (text: string) => [/^\s/.test(text), /\s$/.test(text)];
	if (typeof message === "string") return { spaces: spaces(message) };
	const marks = Array.from({ length: message.length }, (_, at) => `<${at}>`);
	const says = (values: readonly unknown[]) => {
		const text = message(...values);
		assert.doesNotMatch(text, /undefined|NaN|\[object/);
		return { spaces: spaces(text), values: values.filter((value) => text.includes(String(value))) };
	};
	return [marks, ...marks.flatMap((_, at) => [0, 1].map((count) => marks.with(at, String(count))))].map((values) =>
		// A count is compared as a number, as the page gives it.
		says(values.map((value) => (/^\d$/.test(value) ? Number(value) : value))),
	);
}

it("has English first and German beside it", () => {
	assert.equal(english!.locale, "en");
	assert.ok(others.some(({ locale }) => locale === "de"));
});

for (const { locale, texts } of others)
	it(`says in ${locale} what the English does, with its values`, (t) => {
		for (const [key, message] of Object.entries(texts)) {
			const source = english!.texts[key];
			assert.ok(source !== undefined, `${locale}: ${key} is no text of the English`);
			assert.equal(typeof message, typeof source, `${locale}: ${key}`);
			assert.notEqual(typeof message === "string" ? message.trim() : message, "", `${locale}: ${key}`);
			assert.deepEqual(shapeOf(message), shapeOf(source), `${locale}: ${key}`);
		}
		// Pi shows the English for these.
		const missing = Object.keys(english!.texts).filter((key) => !Object.hasOwn(texts, key));
		if (missing.length > 0) t.diagnostic(`not in ${locale} yet: ${missing.join(", ")}`);
	});
