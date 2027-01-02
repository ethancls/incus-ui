// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useT } from "@/i18n";
import { notifyFailure } from "@/layout/toast";
import { useSignOut } from "./session";

/** The sign-out entry of the account menu, for the sessions that can end. */
export function useSignOutEntry() {
	const t = useT();
	const signOut = useSignOut();
	if (!signOut) return;
	const run = () =>
		signOut().catch((cause) =>
			notifyFailure(t("Could not sign out"), cause, [
				{ label: t("Try again"), run },
			]),
		);
	return {
		label: t("Sign out"),
		run: () => void run(),
	};
}
