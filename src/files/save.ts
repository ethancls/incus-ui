// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type FileSource, Missing, type Stat, stat } from "./source.ts";

/** Whether the file is no longer the one that was opened: written to, or gone. */
export async function changedSince(
	source: FileSource,
	opened: Stat,
): Promise<boolean> {
	try {
		const now = await stat(source, opened.path);
		return now.modified !== opened.modified || now.size !== opened.size;
	} catch (cause) {
		if (cause instanceof Missing) return true;
		throw cause;
	}
}
