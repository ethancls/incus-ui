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
	{ prefix: "/storage/", title: "Storage", to: "/storage" },
	{ prefix: "/storage-pools", title: "Storage", to: "/storage" },
];

export function PageHeader({
	title,
	parent: given,
	trail = [],
	status,
	detail = false,
	children,
}: {
	title: string;
	/** Pages between the parent and this one. */
	trail?: { title: string; to: string }[];
	/** The state of what the page shows, beside its name. */
	status?: ReactNode;
	/** One object of a project: on a phone its name takes the place of the project selector. */
	detail?: boolean;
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
	const heading = (
		<h1
			title={t(title)}
			className="page-title min-w-0 line-clamp-2 wrap-anywhere sm:line-clamp-1"
		>
			{t(title)}
		</h1>
	);
	return (
		<ViewHeader>
			<div
				data-detail={detail ? "" : undefined}
				className="flex min-w-0 w-full items-center gap-1 sm:gap-2"
			>
				{back && (
					<Link
						to={back.to}
						search={back.search as never}
						aria-label={t("Back to {value}", { value: t(back.title) })}
						title={t("Back to {value}", { value: t(back.title) })}
						className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 pointer-coarse:size-11 sm:hidden"
					>
						<Glyph name="back" className="text-lg" />
					</Link>
				)}
				{back ? (
					<div className="flex min-w-0 items-baseline gap-1 sm:gap-2">
						<nav
							aria-label={t("Breadcrumb")}
							className="hidden shrink-0 items-center gap-2 text-sm sm:flex"
						>
							{above.map((page) => (
								// Only the nearest page stays where room is short.
								<span
									key={page.to}
									className={`flex items-center gap-2 ${page === back ? "" : "max-xl:hidden"}`}
								>
									<Link
										to={page.to}
										search={page.search as never}
										className="whitespace-nowrap rounded-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
									>
										{t(page.title)}
									</Link>
									<span aria-hidden="true" className="text-(--faint)">
										/
									</span>
								</span>
							))}
						</nav>
						{heading}
					</div>
				) : (
					heading
				)}
				{status}
				<div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
					{children}
				</div>
			</div>
		</ViewHeader>
	);
}
