// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute } from "@tanstack/react-router";
import { InstanceSnapshots } from "@/instance/snapshots";

export const Route = createFileRoute("/_ui/instances/$project/$name/snapshots")(
	{
		component: InstanceSnapshots,
	},
);
