// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { StreamLanguage, type StreamParser } from "@codemirror/language";
import type { Extension } from "@codemirror/state";

interface Language {
	name: string;
	/** Tested on the whole path. */
	files: RegExp;
	/** Tested on a first line such as "#!/bin/sh". */
	program?: RegExp;
	load(): Promise<Extension>;
}

const mode = <State>(parser: StreamParser<State>) =>
	StreamLanguage.define(parser);
const properties = async () =>
	mode((await import("@codemirror/legacy-modes/mode/properties")).properties);

/** The first that matches wins, so a narrow rule goes before a wide one. */
const languages: Language[] = [
	{
		name: "Shell",
		files:
			/\.(?:sh|bash|zsh|ksh|ash|bats)$|\/\.?(?:bashrc|bash_profile|bash_aliases|bash_logout|profile|zshrc|zprofile|zshenv|kshrc)$|\/bash\.bashrc$/,
		program: /\b(?:ba|z|k|da|a)?sh\b/,
		load: async () =>
			mode((await import("@codemirror/legacy-modes/mode/shell")).shell),
	},
	{
		name: "YAML",
		files: /\.ya?ml$/,
		load: async () => (await import("@codemirror/lang-yaml")).yaml(),
	},
	{
		name: "JSON",
		files: /\.(?:json|jsonc|json5|webmanifest|map)$|\/flake\.lock$/,
		load: async () => (await import("@codemirror/lang-json")).json(),
	},
	{
		name: "TOML",
		files: /\.toml$|\/(?:Cargo|poetry|uv)\.lock$/,
		load: async () =>
			mode((await import("@codemirror/legacy-modes/mode/toml")).toml),
	},
	{
		name: "Nix",
		files: /\.nix$/,
		load: async () => mode((await import("./nix.ts")).nix),
	},
	{
		name: "TypeScript",
		files: /\.[cm]?tsx?$/,
		load: async () =>
			(await import("@codemirror/lang-javascript")).javascript({
				typescript: true,
				jsx: true,
			}),
	},
	{
		name: "JavaScript",
		files: /\.[cm]?jsx?$/,
		program: /\b(?:node|deno|bun)\b/,
		load: async () =>
			(await import("@codemirror/lang-javascript")).javascript({ jsx: true }),
	},
	{
		name: "Python",
		files: /\.pyw?$/,
		program: /\bpython[\d.]*\b/,
		load: async () => (await import("@codemirror/lang-python")).python(),
	},
	{
		name: "HTML",
		files: /\.(?:html?|xhtml|vue|svelte)$/,
		load: async () => (await import("@codemirror/lang-html")).html(),
	},
	{
		name: "CSS",
		files: /\.(?:css|scss|less)$/,
		load: async () => (await import("@codemirror/lang-css")).css(),
	},
	{
		name: "Markdown",
		files: /\.(?:md|markdown|mdx)$/i,
		load: async () => {
			const { markdown, markdownLanguage } = await import(
				"@codemirror/lang-markdown"
			);
			return markdown({ base: markdownLanguage });
		},
	},
	{
		name: "XML",
		files: /\.(?:xml|svg|xsl|xsd|rss|plist)$/,
		load: async () => (await import("@codemirror/lang-xml")).xml(),
	},
	{
		name: "Dockerfile",
		files:
			/\/(?:Docker|Container)file(?:\.[^/]+)?$|\.(?:docker|container)file$/i,
		load: async () =>
			mode(
				(await import("@codemirror/legacy-modes/mode/dockerfile")).dockerFile,
			),
	},
	{
		name: "nginx",
		files: /\/nginx(?:\/[^/]+)*\/[^/]+$|\/nginx\.conf$|\.nginx$/,
		load: async () =>
			mode((await import("@codemirror/legacy-modes/mode/nginx")).nginx),
	},
	{
		name: "systemd",
		files:
			/\.(?:service|socket|timer|mount|automount|swap|target|path|slice|scope|network|netdev|link|nspawn)$|\/systemd\/.+\.conf$/,
		load: properties,
	},
	{
		name: "INI",
		files:
			/\.(?:ini|conf|cfg|cnf|properties|env|desktop|repo|sources)$|\/\.(?:env(?:\.[^/]+)?|editorconfig|gitconfig|npmrc)$|\/(?:os-release|sysctl\.d\/[^/]+)$/,
		load: properties,
	},
];

/** The language of a file, by its name or else by the program its first line calls. */
export function languageOf(
	path: string,
	text: string,
): Pick<Language, "name" | "load"> | undefined {
	const program = /^#!.*/.exec(text)?.[0];
	return (
		languages.find(({ files }) => files.test(path)) ??
		(program
			? languages.find((language) => language.program?.test(program))
			: undefined)
	);
}

/** The indentation a text already uses. */
export const indentOf = (text: string) =>
	/^(\t| {2}| {4}| {8})(?=\S)/m.exec(text)?.[1] ?? "  ";
