// SPDX-FileCopyrightText: © 2026 Joseph Maldjian <joseph.maldjian@hyecompany.com>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute, Outlet } from "@tanstack/react-router";
import { I18nProvider } from "@/i18n";

export const Route = createFileRoute("/auth")({
	validateSearch: (
		search: Record<string, unknown>,
	): { return?: string; refused?: boolean } => ({
		...(typeof search.return === "string" && { return: search.return }),
		...(search.refused === true && { refused: true }),
	}),
	component: () => (
		<I18nProvider>
			<Outlet />
		</I18nProvider>
	),
});
