// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute } from "@tanstack/react-router";
import { Activity, type ActivityTab, activityTabs } from "@/activity/activity";

export const Route = createFileRoute("/_ui/activity")({
	validateSearch: (search): { tab?: ActivityTab } => ({
		tab: activityTabs.find((name) => name === search.tab),
	}),
	component: () => <Activity tab={Route.useSearch().tab ?? "operations"} />,
});
