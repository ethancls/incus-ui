// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link, useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useT } from "@/i18n";
import { Glyph } from "./controls";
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
	const t = useT();
	const { pathname } = useLocation();
	const parent =
		given ?? parents.find(({ prefix }) => pathname.startsWith(prefix));
	return (
		<ViewHeader>
			<div className="flex min-w-0 items-center gap-1 sm:gap-2">
				{parent && (
					<>
						<Link
							to={parent.to}
							aria-label={t("Back to {value}", { value: t(parent.title) })}
							className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 pointer-coarse:size-11 sm:hidden"
						>
							<Glyph name="back" className="text-lg" />
						</Link>
						<nav
							aria-label={t("Breadcrumb")}
							className="hidden shrink-0 items-center gap-2 text-[15px] sm:flex"
						>
							<Link
								to={parent.to}
								className="rounded-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
							>
								{t(parent.title)}
							</Link>
							<span aria-hidden="true" className="text-(--faint)">
								/
							</span>
						</nav>
					</>
				)}
				<h1 className="min-w-0 truncate text-[15px] font-medium">{t(title)}</h1>
				<div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
					{children}
				</div>
			</div>
		</ViewHeader>
	);
}
