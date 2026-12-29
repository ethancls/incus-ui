// SPDX-FileCopyrightText: © 2026 Joseph Maldjian <joseph.maldjian@hyecompany.com>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute } from "@tanstack/react-router";
import { CertificateSignIn } from "@/auth/certificate";

export const Route = createFileRoute("/auth/tls/")({
	component: TlsSignIn,
});

function TlsSignIn() {
	const { session } = Route.useRouteContext();
	const { return: returnTo } = Route.useSearch();
	return <CertificateSignIn session={session} returnTo={returnTo} />;
}
