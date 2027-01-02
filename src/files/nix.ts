// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { StreamParser } from "@codemirror/language";

/** What is open at the cursor: a string of either kind, a comment, or code inside a string. */
type Inside = '"' | "''" | "/*" | "{";

const keywords =
	/^(?:let|in|if|then|else|assert|with|rec|inherit|or)(?![\w'-])/;
const atoms = /^(?:true|false|null)(?![\w'-])/;
const functions =
	/^(?:import|throw|abort|builtins|map|toString|derivation|fetchTarball|fetchGit|removeAttrs|baseNameOf|dirOf|isNull)(?![\w'-])/;

/** The Nix language, which CodeMirror has no mode for. */
export const nix: StreamParser<{ inside: Inside[] }> = {
	name: "nix",
	startState: () => ({ inside: [] }),
	copyState: ({ inside }) => ({ inside: [...inside] }),
	token(stream, { inside }) {
		const now = inside.at(-1);
		if (now === "/*") {
			if (stream.skipTo("*/")) {
				stream.match("*/");
				inside.pop();
			} else stream.skipToEnd();
			return "comment";
		}
		if (now === '"' || now === "''") {
			if (stream.match(/^\$\{/)) {
				inside.push("{");
				return "punctuation";
			}
			if (stream.match(now === '"' ? /^\\./ : /^''(?:\$|'|\\.)/))
				return "string.special";
			if (stream.match(now)) {
				inside.pop();
				return "string";
			}
			stream.next();
			stream.eatWhile(now === '"' ? /[^"\\$]/ : /[^'$]/);
			return "string";
		}
		if (stream.eatSpace()) return null;
		if (stream.match("#")) {
			stream.skipToEnd();
			return "comment";
		}
		if (stream.match("/*")) {
			inside.push("/*");
			return "comment";
		}
		if (stream.match("''")) {
			inside.push("''");
			return "string";
		}
		if (stream.match('"')) {
			inside.push('"');
			return "string";
		}
		if (stream.match(/^\$?\{/)) {
			inside.push("{");
			return "brace";
		}
		if (stream.match("}")) {
			if (now === "{") inside.pop();
			return "brace";
		}
		if (stream.match(/^(?:<[\w./+-]+>|(?:\.{1,2}|~)?\/[\w.+-][\w./+-]*)/))
			return "string.special";
		if (stream.match(/^\d+(?:\.\d+)?(?:e[+-]?\d+)?/i)) return "number";
		if (stream.match(keywords)) return "keyword";
		if (stream.match(atoms)) return "atom";
		if (stream.match(functions)) return "variableName.function";
		if (stream.match(/^[A-Za-z_][\w'-]*(?:\.[A-Za-z_][\w'-]*)*(?=\s*=(?!=))/))
			return "propertyName";
		if (stream.match(/^[A-Za-z_][\w'-]*(?=\s*[:@])/))
			return "variableName.definition";
		if (stream.match(/^[A-Za-z_][\w'-]*/)) return "variableName";
		stream.next();
		return "operator";
	},
	languageData: {
		commentTokens: { line: "#", block: { open: "/*", close: "*/" } },
	},
};
