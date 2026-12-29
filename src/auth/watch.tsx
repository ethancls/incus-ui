// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useSyncExternalStore } from "react";
import { getReadErrors, subscribeReadErrors } from "@/layout/read-errors";
import { useMonitor } from "@/monitoring/monitor";
import { checkSession } from "./session";

/** A failing read may mean the session ended, so ask Incus again. */
export function SessionWatch() {
	const reports = useSyncExternalStore(
		subscribeReadErrors,
		getReadErrors,
		getReadErrors,
	);
	const { error } = useMonitor();
	const failures = [error, ...reports.map((report) => report.message)]
		.filter(Boolean)
		.join("\n");
	useEffect(() => {
		if (failures) void checkSession();
	}, [failures]);
	return null;
}
