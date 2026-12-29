// SPDX-FileCopyrightText: © 2026 Joseph Maldjian <joseph.maldjian@hyecompany.com>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute } from "@tanstack/react-router";
import { InstanceList } from "@/monitoring/instance-list";

export const Route = createFileRoute("/_ui/instances/")({
	component: InstanceList,
});
