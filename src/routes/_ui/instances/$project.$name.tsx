// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute } from "@tanstack/react-router";
import { InstancePage } from "@/instance/page";

export const Route = createFileRoute("/_ui/instances/$project/$name")({
	component: RouteComponent,
});

function RouteComponent() {
	const { project, name } = Route.useParams();
	return <InstancePage project={project} name={name} />;
}
