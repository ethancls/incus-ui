// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate } from "@/i18n";

/** Why Incus would refuse to delete something still in use; nothing when it is free. */
export const inUse = (users: readonly string[] | null | undefined) =>
	!users?.length
		? undefined
		: users.length === 1
			? translate("Used by 1 item")
			: translate("Used by {count} items", { count: users.length });

/** Why the object Incus creates itself stays, whatever uses it. */
export const builtIn = (name: string) =>
	name === "default" ? translate("Incus always keeps this one") : undefined;
