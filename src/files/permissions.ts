// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate } from "@/i18n";

const triad = (
	bits: number,
	special: number,
	setChar: string,
	clearChar: string,
) => {
	const read = bits & 4 ? "r" : "-";
	const write = bits & 2 ? "w" : "-";
	const execute = special
		? bits & 1
			? setChar
			: clearChar
		: bits & 1
			? "x"
			: "-";
	return `${read}${write}${execute}`;
};

export function permissionBits(mode?: string) {
	if (!mode || !/^[0-7]+$/.test(mode.trim())) return undefined;
	const bits = Number.parseInt(mode.trim(), 8) & 0o7777;
	const owner = (bits >> 6) & 7;
	const group = (bits >> 3) & 7;
	const other = bits & 7;
	return {
		owner,
		group,
		other,
		symbolic: [
			triad(owner, bits & 0o4000, "s", "S"),
			triad(group, bits & 0o2000, "s", "S"),
			triad(other, bits & 0o1000, "t", "T"),
		].join(" "),
	};
}

const words = (bits: number) =>
	[
		bits & 4 && translate("read"),
		bits & 2 && translate("write"),
		bits & 1 && translate("execute"),
	]
		.filter(Boolean)
		.join(", ") || translate("no access");

export function permissionWords(mode?: string) {
	const parsed = permissionBits(mode);
	if (!parsed) return undefined;
	return translate("Owner: {owner}. Group: {group}. Others: {other}.", {
		owner: words(parsed.owner),
		group: words(parsed.group),
		other: words(parsed.other),
	});
}
