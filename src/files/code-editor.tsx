// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	defaultKeymap,
	history,
	historyKeymap,
	indentWithTab,
} from "@codemirror/commands";
import {
	bracketMatching,
	HighlightStyle,
	indentOnInput,
	indentUnit,
	syntaxHighlighting,
} from "@codemirror/language";
import { search, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import {
	drawSelection,
	EditorView,
	highlightActiveLine,
	highlightActiveLineGutter,
	highlightSpecialChars,
	keymap,
	lineNumbers,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePreference } from "@/layout/preferences";
import { indentOf, languageOf } from "./languages.ts";
import { SearchPanel } from "./search-panel.tsx";

/** Every color is one of ours, so the editor follows the theme as it changes. */
const highlighting = HighlightStyle.define([
	{
		tag: [tags.comment, tags.meta, tags.processingInstruction],
		color: "var(--muted-foreground)",
	},
	{
		tag: [
			tags.keyword,
			tags.operatorKeyword,
			tags.modifier,
			tags.controlKeyword,
		],
		color: "var(--series-3-text)",
	},
	{
		tag: [tags.string, tags.special(tags.string), tags.quote, tags.regexp],
		color: "var(--positive-text)",
	},
	{
		tag: [tags.number, tags.bool, tags.null, tags.atom, tags.unit, tags.color],
		color: "var(--warning)",
	},
	{
		tag: [
			tags.propertyName,
			tags.attributeName,
			tags.definition(tags.variableName),
			tags.definition(tags.propertyName),
		],
		color: "var(--series-2-text)",
	},
	{
		tag: [
			tags.typeName,
			tags.className,
			tags.namespace,
			tags.function(tags.variableName),
			tags.function(tags.propertyName),
			tags.standard(tags.variableName),
			tags.labelName,
		],
		color: "var(--terminal-cyan)",
	},
	{ tag: tags.tagName, color: "var(--primary-text)" },
	{ tag: tags.heading, color: "var(--primary-text)", fontWeight: "600" },
	{ tag: [tags.link, tags.url], color: "var(--series-2-text)" },
	{ tag: tags.strong, fontWeight: "600" },
	{ tag: tags.emphasis, fontStyle: "italic" },
	{ tag: tags.strikethrough, textDecoration: "line-through" },
	{ tag: tags.invalid, color: "var(--destructive)" },
]);

const theme = EditorView.theme({
	"&": {
		height: "100%",
		backgroundColor: "transparent",
		color: "var(--foreground)",
		fontSize: "0.8125rem",
	},
	"&.cm-focused": { outline: "none" },
	".cm-scroller": {
		fontFamily: "var(--font-mono)",
		lineHeight: "1.25rem",
		overscrollBehavior: "contain",
	},
	".cm-content": { padding: "0.5rem 0", caretColor: "var(--terminal-cursor)" },
	".cm-line": { padding: "0 0.75rem 0 0.5rem" },
	".cm-gutters": {
		backgroundColor: "var(--terminal)",
		color: "var(--faint-text)",
		border: "none",
	},
	".cm-lineNumbers .cm-gutterElement": { padding: "0 0.25rem 0 0.75rem" },
	".cm-activeLine": {
		backgroundColor: "color-mix(in srgb, var(--foreground) 4%, transparent)",
	},
	".cm-activeLineGutter": {
		backgroundColor: "transparent",
		color: "var(--foreground)",
	},
	"&.cm-focused .cm-cursor, .cm-cursor": {
		borderLeftColor: "var(--terminal-cursor)",
		borderLeftWidth: "2px",
	},
	"&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
		{ backgroundColor: "var(--terminal-selection)" },
	".cm-matchingBracket, &.cm-focused .cm-matchingBracket": {
		backgroundColor: "color-mix(in srgb, var(--foreground) 12%, transparent)",
	},
	".cm-nonmatchingBracket, &.cm-focused .cm-nonmatchingBracket": {
		backgroundColor: "transparent",
		color: "var(--destructive)",
	},
	".cm-searchMatch": {
		backgroundColor: "color-mix(in srgb, var(--warning) 28%, transparent)",
		borderRadius: "2px",
	},
	".cm-searchMatch-selected": {
		backgroundColor: "color-mix(in srgb, var(--primary) 45%, transparent)",
	},
	".cm-specialChar": { color: "var(--destructive)" },
	".cm-panels": {
		backgroundColor: "var(--terminal)",
		color: "var(--foreground)",
		zIndex: "5",
	},
	".cm-panels-top": { borderBottom: "1px solid var(--border)" },
	// iOS zooms into smaller text as soon as it is edited.
	"@media (pointer: coarse)": {
		"&": { fontSize: "1rem" },
		".cm-scroller": { lineHeight: "1.5rem" },
	},
});

/** Long lines continue on the next one unless the person prefers to scroll. */
export function useWrap() {
	const [wrap, setWrap] = usePreference<"on" | "off">("wrap", "on", [
		"on",
		"off",
	]);
	return [wrap === "on", () => setWrap(wrap === "on" ? "off" : "on")] as const;
}

/** Code with its colors, line numbers and search. It is mounted again for another file. */
export function CodeEditor({
	path,
	text,
	label,
	readOnly = false,
	wrap,
	separator,
	onReady,
	onChange,
}: {
	path: string;
	/** What it opens with. */
	text: string;
	label: string;
	readOnly?: boolean;
	wrap: boolean;
	/** The only line end, where a file mixes several and each must stay. */
	separator?: string;
	onReady(view: EditorView): void;
	onChange?(view: EditorView): void;
}) {
	const place = useRef<HTMLDivElement>(null);
	const changed = useRef(onChange);
	const [view, setView] = useState<EditorView>();
	const [panel, setPanel] = useState<HTMLElement>();
	const [parts] = useState(() => ({
		wrap: new Compartment(),
		lock: new Compartment(),
		label: new Compartment(),
		language: new Compartment(),
	}));
	useEffect(() => {
		changed.current = onChange;
	});
	const wrapping: Extension = wrap ? EditorView.lineWrapping : [];
	const lock: Extension = readOnly
		? [EditorState.readOnly.of(true), EditorView.editable.of(false)]
		: [];
	// Without editing the text still takes the focus, to scroll it from the keyboard.
	const naming = EditorView.contentAttributes.of({
		"aria-label": label,
		...(readOnly && { tabindex: "0" }),
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: what changes later goes through the compartments.
	useEffect(() => {
		if (!place.current) return;
		const created = new EditorView({
			parent: place.current,
			state: EditorState.create({
				doc: text,
				extensions: [
					separator ? EditorState.lineSeparator.of(separator) : [],
					lineNumbers(),
					highlightActiveLineGutter(),
					highlightSpecialChars(),
					history(),
					drawSelection(),
					indentOnInput(),
					indentUnit.of(indentOf(text)),
					bracketMatching(),
					highlightActiveLine(),
					syntaxHighlighting(highlighting),
					search({
						top: true,
						createPanel: () => {
							const dom = document.createElement("div");
							return {
								dom,
								top: true,
								mount: () => setPanel(dom),
								destroy: () => setPanel(undefined),
							};
						},
					}),
					keymap.of([
						...searchKeymap,
						...defaultKeymap,
						...historyKeymap,
						indentWithTab,
					]),
					theme,
					parts.wrap.of(wrapping),
					parts.lock.of(lock),
					parts.label.of(naming),
					parts.language.of([]),
					EditorView.updateListener.of((update) => {
						if (update.docChanged) changed.current?.(update.view);
					}),
				],
			}),
		});
		let active = true;
		languageOf(path, text)
			?.load()
			.then(
				(language) => {
					if (active)
						created.dispatch({
							effects: parts.language.reconfigure(language),
						});
				},
				// Without its colors a text is still a text.
				() => {},
			);
		setView(created);
		onReady(created);
		return () => {
			active = false;
			created.destroy();
			setView(undefined);
			setPanel(undefined);
		};
	}, []);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the extensions are made again at each render.
	useEffect(() => {
		view?.dispatch({
			effects: [
				parts.wrap.reconfigure(wrapping),
				parts.lock.reconfigure(lock),
				parts.label.reconfigure(naming),
			],
		});
	}, [view, wrap, readOnly, label]);
	return (
		<>
			<div ref={place} className="size-full" />
			{view &&
				panel &&
				createPortal(<SearchPanel view={view} readOnly={readOnly} />, panel)}
		</>
	);
}
