// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute } from "@tanstack/react-router";
import { ServerPage, serverTabs } from "@/resources/server";

export const Route = createFileRoute("/_ui/settings")({
	validateSearch: (search): { tab?: (typeof serverTabs)[number] } => ({
		tab: serverTabs.find((name) => name === search.tab),
	}),
	component: () => <ServerPage tab={Route.useSearch().tab} />,
});
