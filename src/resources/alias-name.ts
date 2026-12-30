// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

/** The longest name Incus takes for an alias. */
export const ALIAS_LENGTH = 64;

/** Incus refuses spaces and these characters in an alias: a space becomes a dash. */
export const aliasName = (value: string) =>
	value.replace(/\s+/g, "-").replace(/[$?&+"'`*]/g, "");

/** Corrects the field as it is typed, without moving the caret. */
export function typeAlias(input: HTMLInputElement): string {
	const next = aliasName(input.value);
	if (next !== input.value) {
		const caret = aliasName(
			input.value.slice(0, input.selectionStart ?? undefined),
		).length;
		input.value = next;
		input.setSelectionRange(caret, caret);
	}
	return next;
}

/** What is sent: a space typed last leaves no dash behind. */
export const finishAlias = (value: string) =>
	aliasName(value.trim()).replace(/^-+|-+$/g, "");
