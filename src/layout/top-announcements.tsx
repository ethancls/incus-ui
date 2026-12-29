// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { ConnectionStatus } from "./connection-status";
import { ReadErrorBanner } from "./read-error-banner";

/** The appointment bar at the top of the layout, above the header and page content. */
export function TopAnnouncements() {
	return (
		<div className="sticky top-2 z-40 mb-2 flex flex-col gap-2 empty:hidden">
			<ConnectionStatus />
			<ReadErrorBanner />
		</div>
	);
}
