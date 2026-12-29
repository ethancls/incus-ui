// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useInstance } from "@/instance/context";
import { LowLevel } from "./low-level.tsx";

export function InstanceLowLevel() {
	return <LowLevel instance={useInstance().instance} />;
}
