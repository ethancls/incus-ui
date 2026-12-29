// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_ui/new/")({
	component: () => (
		<Navigate to="/new/$kind" params={{ kind: "instance" }} replace />
	),
});
