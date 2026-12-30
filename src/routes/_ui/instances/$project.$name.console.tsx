// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_ui/instances/$project/$name/console")({
	beforeLoad: ({ params }) => {
		throw redirect({
			to: "/instances/$project/$name/terminal",
			params,
			search: { view: "console" },
			replace: true,
		});
	},
});
