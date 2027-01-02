// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute } from "@tanstack/react-router";
import { I18nProvider } from "@/i18n";
import { SessionWindow } from "@/instance/session-window";
import { Toaster } from "@/layout/toaster";

export const Route = createFileRoute("/session/terminal/$project/$name")({
	component: RouteComponent,
});

function RouteComponent() {
	const { project, name } = Route.useParams();
	return (
		<I18nProvider>
			<Toaster>
				<SessionWindow kind="terminal" project={project} name={name} />
			</Toaster>
		</I18nProvider>
	);
}
