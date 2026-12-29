// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { useSignOut } from "./session";

/** The sign-out entry of the account menu, for the sessions that can end. */
export function useSignOutEntry(onFailure: () => void) {
	const t = useT();
	const signOut = useSignOut();
	const [failed, setFailed] = useState(false);
	if (!signOut) return;
	return {
		label: failed ? t("Sign-out failed, try again") : t("Sign out"),
		run() {
			setFailed(false);
			signOut().catch(() => {
				setFailed(true);
				onFailure();
			});
		},
	};
}
