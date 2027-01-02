// SPDX-FileCopyrightText: © 2026 Joseph Maldjian <joseph.maldjian@hyecompany.com>
// SPDX-License-Identifier: Apache-2.0

import { SidebarInset, SidebarProvider } from "@hyecompany/vem-ui";
import {
	ActivityToasts,
	type ActivityToastsProps,
} from "@hyecompany/vem-ui/data";
import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useAnswer } from "@/auth/rights";
import { SessionWatch } from "@/auth/watch";
import { I18nProvider, useT } from "@/i18n";
import { ConnectionStatus } from "@/layout/connection-status";
import { usePreference } from "@/layout/preferences";
import { reach } from "@/layout/reach";
import { Reserved } from "@/layout/reserved";
import { UiSidebar } from "@/layout/sidebar";
import { Toaster } from "@/layout/toaster";
import { View } from "@/layout/view";
import { ProjectScope } from "@/projects/scope";

export const Route = createFileRoute("/_ui")({ component: RouteComponent });
const activityLabel: ActivityToastsProps["label"] = (action) =>
	`${action.resource}: ${action.name}`;
function RouteComponent() {
	return (
		<I18nProvider>
			<AppFrame />
		</I18nProvider>
	);
}

/** Between a phone and a desktop there is room for one bar, not two. */
const query = "(min-width: 48rem) and (max-width: 63.99rem)";
const watchTablet = (listener: () => void) => {
	const list = window.matchMedia(query);
	list.addEventListener("change", listener);
	return () => list.removeEventListener("change", listener);
};
const isTablet = () => window.matchMedia(query).matches;

/** The sidebar as last left on a desktop; on a tablet it starts as a rail of icons. */
function useSidebarOpen(): [boolean, (open: boolean) => void] {
	const [saved, save] = usePreference("sidebar", "open", ["open", "closed"]);
	const narrow = useSyncExternalStore(watchTablet, isTablet);
	const [unfolded, setUnfolded] = useState(false);
	if (!narrow && unfolded) setUnfolded(false);
	return narrow
		? [unfolded, setUnfolded]
		: [saved === "open", (open) => save(open ? "open" : "closed")];
}

function AppFrame() {
	const t = useT();
	const { pathname, search } = useLocation();
	const opens = reach(useAnswer(), pathname, search);
	// The box that scrolls outlives the page in it, so each page starts at its top.
	// biome-ignore lint/correctness/useExhaustiveDependencies: the path is the trigger.
	useEffect(() => {
		document.querySelector("#main-content .view-body")?.scrollTo(0, 0);
	}, [pathname]);
	const [open, setOpen] = useSidebarOpen();
	return (
		<ProjectScope>
			<Toaster>
				<ActivityToasts label={activityLabel} />
				<SessionWatch />
				<ConnectionStatus />
				<div className="flex min-h-svh w-full flex-col pt-(--safe-top)">
					<SidebarProvider
						open={open}
						onOpenChange={setOpen}
						style={
							{
								"--header-height": "calc(var(--spacing) * 13)",
								"--sidebar-width": "15rem",
								minHeight: "calc(100svh - var(--safe-top))",
							} as React.CSSProperties
						}
					>
						<a
							href="#main-content"
							tabIndex={0}
							className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-100 focus:rounded-lg focus:bg-background focus:px-4 focus:py-3 focus:text-foreground focus:outline-2 focus:outline-ring"
						>
							{t("Skip to main content")}
						</a>
						<UiSidebar />
						<SidebarInset
							id="main-content"
							tabIndex={-1}
							className="min-w-0 bg-transparent p-0 outline-none md:shadow-none!"
						>
							<View pathname={pathname}>
								{opens === false ? <Reserved /> : opens && <Outlet />}
							</View>
						</SidebarInset>
					</SidebarProvider>
				</div>
			</Toaster>
		</ProjectScope>
	);
}
