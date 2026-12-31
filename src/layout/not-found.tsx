// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link, useLocation } from "@tanstack/react-router";
import { useT } from "@/i18n";
import { PageHeader } from "./page-header";
import { shortcutLabel } from "./shortcut";

const planned = new Set<string>();

export function NotFound() {
	const t = useT();
	const { pathname } = useLocation();
	const title = planned.has(pathname.replace(/\/$/, ""))
		? "Not built yet"
		: "Page not found";
	return (
		<>
			<PageHeader title={title} />
			<div className="grid min-h-[60vh] place-items-center text-center">
				<div className="min-w-0 max-w-full">
					{title === "Page not found" && (
						<p
							aria-hidden="true"
							className="text-7xl leading-none font-medium tracking-tight text-(--faint-text)"
						>
							404
						</p>
					)}
					<p className="mt-2 text-base">{t(title)}</p>
					<p className="mt-1 mb-6 truncate text-sm text-muted-foreground">
						{pathname}
					</p>
					<Link to="/" className="control">
						{t("Back to overview")}
					</Link>
					<p className="mt-4 flex items-center justify-center gap-2 text-[13px] text-muted-foreground pointer-coarse:hidden">
						<kbd className="rounded-[4px] border px-1.5 font-sans text-xs leading-4">
							{shortcutLabel("mod+k")}
						</kbd>
						{t("Search everywhere")}
					</p>
				</div>
			</div>
		</>
	);
}
