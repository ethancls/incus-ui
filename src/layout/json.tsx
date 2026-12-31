// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ComponentProps, type ReactNode, useState } from "react";

/** The colour of each kind of word, for any text a program wrote. */
export const tones = {
	key: "text-(--series-2-text)",
	string: "text-(--positive-text)",
	number: "text-(--warning)",
	literal: "text-(--series-3-text)",
	bracket: "text-(--primary-text)",
	mark: "text-muted-foreground",
};

const tokens =
	/("(?:\\.|[^"\\\n])*")(?=(\s*:)?)|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\]])|([,:])/g;

/** JSON text with one colour for each kind of word; what is not JSON stays plain. */
export function JsonText({ text }: { text: string }) {
	const parts: ReactNode[] = [];
	let end = 0;
	for (const match of text.matchAll(tokens)) {
		const [word, string, colon, number, literal, bracket] = match;
		if (match.index > end) parts.push(text.slice(end, match.index));
		end = match.index + word.length;
		const kind = string
			? colon
				? "key"
				: "string"
			: number
				? "number"
				: literal
					? "literal"
					: bracket
						? "bracket"
						: "mark";
		parts.push(
			<span key={match.index} data-json={kind} className={tones[kind]}>
				{word}
			</span>,
		);
	}
	parts.push(text.slice(end));
	return <>{parts}</>;
}

/** Any value as indented JSON; a long line continues under its own start. */
export function Json({ value }: { value: unknown }) {
	const lines = (JSON.stringify(value, null, 2) ?? "").split("\n");
	return (
		<pre className="max-h-[70svh] overflow-auto rounded-xl border p-3 font-mono text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">
			{lines.map((line, index) => {
				const hang = `${line.search(/\S|$/) + 2}ch`;
				// A long item of a list would otherwise leave its first line empty.
				const long = /^\s*"(?:\\.|[^"\\]){30}/.test(line);
				return (
					<span
						// biome-ignore lint/suspicious/noArrayIndexKey: a line has no other name.
						key={index}
						className={`block ${long ? "break-all" : ""}`}
						style={{ paddingLeft: hang, textIndent: `-${hang}` }}
					>
						<JsonText text={line} />
					</span>
				);
			})}
		</pre>
	);
}

/** The field and its coloured copy wrap alike, so each letter lies on its twin. */
const layer =
	"col-start-1 row-start-1 min-w-0 px-3 py-[7px] font-mono text-sm whitespace-pre-wrap [overflow-wrap:anywhere] pointer-coarse:text-base";

/** A text field for JSON, coloured as it is typed. */
export function JsonInput({
	value,
	defaultValue = "",
	onChange,
	...props
}: Omit<ComponentProps<"textarea">, "value" | "defaultValue"> & {
	value?: string;
	defaultValue?: string;
}) {
	const [typed, setTyped] = useState(defaultValue);
	return (
		<div className="grid max-h-[60svh] overflow-y-auto rounded-md border border-(--border-control) bg-card focus-within:ring-2 focus-within:ring-ring/60">
			<pre aria-hidden="true" className={layer}>
				<JsonText text={value ?? typed} />
				{"\n"}
			</pre>
			<textarea
				spellCheck={false}
				{...props}
				value={value ?? typed}
				onChange={(event) => {
					setTyped(event.target.value);
					onChange?.(event);
				}}
				className={`${layer} block h-full w-full resize-none overflow-hidden bg-transparent text-transparent caret-foreground outline-none`}
			/>
		</div>
	);
}
