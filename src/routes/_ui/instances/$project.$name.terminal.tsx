// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute } from "@tanstack/react-router";
import {
	InstanceTerminal,
	type TerminalViewName,
	terminalViews,
} from "@/instance/terminal";

export const Route = createFileRoute("/_ui/instances/$project/$name/terminal")({
	validateSearch: (search): { view?: TerminalViewName } => ({
		view: terminalViews.find((view) => view === search.view),
	}),
	component: () => <InstanceTerminal view={Route.useSearch().view} />,
});
