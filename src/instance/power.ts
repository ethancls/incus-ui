// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { StateAction } from "./api.ts";

/** What is said when the power of one instance, or of several, could not be changed. */
export const powerFailures: Record<StateAction, [one: string, many: string]> = {
	start: ["Could not start {name}", "Could not start {length} instances"],
	stop: ["Could not stop {name}", "Could not stop {length} instances"],
	restart: ["Could not restart {name}", "Could not restart {length} instances"],
	freeze: ["Could not freeze {name}", "Could not freeze {length} instances"],
	unfreeze: ["Could not resume {name}", "Could not resume {length} instances"],
};
