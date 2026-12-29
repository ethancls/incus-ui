// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link, useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ViewHeader } from "./view";

/** Pages grouped under another one in the sidebar. */
const parents = [
	{ prefix: "/access/", title: "Access", to: "/access" },
	{ prefix: "/instances/", title: "Instances", to: "/instances" },
	{ prefix: "/networks/", title: "Networks", to: "/networks" },
	{ prefix: "/storage/", title: "Storage Pools", to: "/storage-pools" },
];

export function PageHeader({
	title,
	parent: given,
	children,
}: {
	title: string;
	/** For a page opened by a search parameter, which the path cannot name. */
	parent?: { title: string; to: string };
	children?: ReactNode;
}) {
	const { pathname } = useLocation();
	const parent =
		given ?? parents.find(({ prefix }) => pathname.startsWith(prefix));
	return (
		<ViewHeader>
			<div className="flex items-center gap-2">
				{parent && (
					<nav
						aria-label="Breadcrumb"
						className="flex shrink-0 items-center gap-2 text-[15px]"
					>
						<Link
							to={parent.to}
							className="rounded-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
						>
							{parent.title}
						</Link>
						<span aria-hidden="true" className="text-(--faint)">
							/
						</span>
					</nav>
				)}
				<h1 className="truncate text-[15px] font-medium">{title}</h1>
				<div className="ml-auto flex shrink-0 items-center">{children}</div>
			</div>
		</ViewHeader>
	);
}
