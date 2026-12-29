// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

/** The fields Incus merges entry by entry; it replaces any other field, even one left out. */
const MERGED = ["config", "devices"];

type Fields = Record<string, unknown>;

const isEmpty = (value: unknown) =>
	value === undefined ||
	value === null ||
	value === "" ||
	(typeof value === "string" && value.startsWith("0001-01-01")) ||
	(typeof value === "object" && Object.keys(value).length === 0);

const emptied = (before: Fields, after: Fields) =>
	Object.keys(before).some(
		(key) => !isEmpty(before[key]) && isEmpty(after[key]),
	);

/** The body of a PATCH, or nothing when a removal makes this a PUT. */
export function partial(before: Fields, after: Fields): Fields | undefined {
	if (emptied(before, after)) return undefined;
	const body: Fields = {};
	for (const [field, value] of Object.entries(after)) {
		if (!MERGED.includes(field)) {
			body[field] = value;
			continue;
		}
		const old = (before[field] ?? {}) as Fields;
		const next = (value ?? {}) as Fields;
		if (emptied(old, next)) return undefined;
		body[field] = Object.fromEntries(
			Object.entries(next).filter(
				([key, entry]) => JSON.stringify(entry) !== JSON.stringify(old[key]),
			),
		);
	}
	return body;
}
