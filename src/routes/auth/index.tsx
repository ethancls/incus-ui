// SPDX-FileCopyrightText: © 2026 Joseph Maldjian <joseph.maldjian@hyecompany.com>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute } from "@tanstack/react-router";
import { SignInMethods } from "@/auth/methods";

export const Route = createFileRoute("/auth/")({
	component: SelectAuthMethod,
});

function SelectAuthMethod() {
	const { session } = Route.useRouteContext();
	const { return: returnTo, refused } = Route.useSearch();
	return (
		<SignInMethods session={session} returnTo={returnTo} refused={refused} />
	);
}
