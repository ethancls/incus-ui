// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link, useLocation } from "@tanstack/react-router";
import { type ReactNode, useEffect } from "react";
import { useT } from "@/i18n";
import { Glyph } from "./controls";
import { visited } from "./origin.ts";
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
	trail = [],
	status,
	children,
}: {
	title: string;
	/** Pages between the parent and this one. */
	trail?: { title: string; to: string }[];
	/** The state of what the page shows, beside its name. */
	status?: ReactNode;
	/** For a page opened by a search parameter, which the path cannot name. */
	parent?: { title: string; to: string; search?: Record<string, unknown> };
	children?: ReactNode;
}) {
	const t = useT();
	const { pathname, search } = useLocation();
	useEffect(() => {
		visited({ title, to: pathname, search });
	}, [title, pathname, search]);
	const parent =
		given ?? parents.find(({ prefix }) => pathname.startsWith(prefix));
	const above: NonNullable<typeof given>[] = parent
		? [parent, ...trail]
		: trail;
	const back = above.at(-1);
	return (
		<ViewHeader>
			<div className="flex min-w-0 w-full items-center gap-2">
				<div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
					{back && (
						<nav
							aria-label={t("Breadcrumb")}
							className="hidden min-w-0 items-center gap-2 text-sm leading-5 sm:flex"
						>
							{above.map((page) => (
								// Only the nearest page stays where room is short.
								<span
									key={page.to}
									className={`flex min-w-0 items-center gap-2 ${page === back ? "" : "max-xl:hidden"}`}
								>
									<Link
										to={page.to}
										search={page.search as never}
										className="truncate rounded-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
									>
										{t(page.title)}
									</Link>
									<span aria-hidden="true" className="text-(--faint)">
										/
									</span>
								</span>
							))}
						</nav>
					)}
					<div className="flex min-w-0 items-center gap-2">
						<h1
							title={t(title)}
							className="page-title min-w-0 line-clamp-2 sm:line-clamp-1"
						>
							{t(title)}
						</h1>
						{status}
					</div>
				</div>
				<div className="flex shrink-0 items-center gap-1 sm:gap-2">
					{children}
					{back && (
						<Link
							to={back.to}
							search={back.search as never}
							aria-label={t("Back to {value}", { value: t(back.title) })}
							title={t("Back to {value}", { value: t(back.title) })}
							className="grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 sm:hidden"
						>
							<Glyph name="back" className="text-lg" />
						</Link>
					)}
				</div>
			</div>
		</ViewHeader>
	);
}
