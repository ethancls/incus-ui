// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute, redirect } from "@tanstack/react-router";
import { InstanceLogs, logViews } from "@/instance/logs";

/** The console log had a place here before it joined the console. */
const views = [...logViews, "console"] as const;

export const Route = createFileRoute("/_ui/instances/$project/$name/logs")({
	validateSearch: (search): { view?: (typeof views)[number] } => ({
		view: views.find((view) => view === search.view),
	}),
	beforeLoad: ({ search, params }) => {
		if (search.view === "console")
			throw redirect({
				to: "/instances/$project/$name/terminal",
				params,
				search: { view: "console" },
				replace: true,
			});
	},
	component: RouteComponent,
});

function RouteComponent() {
	const navigate = Route.useNavigate();
	const { view } = Route.useSearch();
	return (
		<InstanceLogs
			view={view === "console" ? undefined : view}
			onView={(view) => void navigate({ search: { view }, replace: true })}
		/>
	);
}
