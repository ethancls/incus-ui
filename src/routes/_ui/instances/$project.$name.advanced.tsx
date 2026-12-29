// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute } from "@tanstack/react-router";
import { InstanceLowLevel } from "@/cluster/low-level/tab";

export const Route = createFileRoute("/_ui/instances/$project/$name/advanced")({
	component: InstanceLowLevel,
});
