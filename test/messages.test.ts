// Every language says what the English does: the same texts, with the same values in them.
import assert from "node:assert/strict";
import { it } from "node:test";
import { messages } from "../messages.ts";

type Message = string | ((...values: unknown[]) => string);
const [english, ...others] = messages.translations.map(({ locale, messages: texts }) => ({
	locale,
	texts: texts as Readonly<Record<string, Message>>,
}));

/** What a text must have in every language: its values, one of each at 0 and at 1 too, and the spaces round it. */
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
	it(`has every text in ${locale}, with its values`, () => {
		assert.deepEqual(Object.keys(texts).sort(), Object.keys(english!.texts).sort());
		for (const [key, message] of Object.entries(english!.texts)) {
			const other = texts[key]!;
			assert.notEqual(typeof other === "string" ? other.trim() : other, "", key);
			assert.equal(typeof other, typeof message, key);
			assert.deepEqual(shapeOf(other), shapeOf(message), `${locale}: ${key}`);
		}
	});
