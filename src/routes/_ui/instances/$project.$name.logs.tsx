// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute } from "@tanstack/react-router";
import { InstanceLogs, type LogView, logViews } from "@/instance/logs";

export const Route = createFileRoute("/_ui/instances/$project/$name/logs")({
	validateSearch: (search): { view?: LogView } => ({
		view: logViews.find((view) => view === search.view),
	}),
	component: RouteComponent,
});

function RouteComponent() {
	const navigate = Route.useNavigate();
	return (
		<InstanceLogs
			view={Route.useSearch().view}
			onView={(view) => void navigate({ search: { view }, replace: true })}
		/>
	);
}
