// SPDX-FileCopyrightText: © 2026 Joseph Maldjian <joseph.maldjian@hyecompany.com>
// SPDX-License-Identifier: Apache-2.0

import "./view.css";
import { useSidebar } from "@hyecompany/vem-ui";
import { createContext, type ReactNode, useContext, useState } from "react";
import { createPortal } from "react-dom";
import { useLocale, useT } from "@/i18n";
import {
	ProjectSelector,
	type ProjectSelectorMessages,
} from "../../shared/components/src/index.ts";
import { useProjectScope } from "../../shared/state/src/index.ts";
import { SidebarIcon } from "./icons";
import { ShortcutButton } from "./shortcut";
import { Spinner } from "./spinner";

const HeaderContext = createContext<HTMLDivElement | null | undefined>(
	undefined,
);

export function View({ children }: { children: ReactNode }) {
	const t = useT();
	const locale = useLocale();
	const messages = {
		label: t("Project"),
		popupLabel: t("Choose project"),
		listLabel: t("Projects"),
		showSuggestions: t("Show suggestions"),
		searchPlaceholder: t("Search projects…"),
		allProjects: t("All projects"),
		loading: t("Loading projects"),
		loadFailed: t("Could not load projects"),
		listIncomplete: t("Project list incomplete"),
		detailsUnavailable: t("Some details unavailable"),
		retry: t("Retry"),
		retryLabel: t("Retry loading projects"),
		noMatches: t("No projects match your search."),
		loadingDescription: t("Loading description."),
		updatingDescription: t("Updating description."),
		selectionUnavailable: t("{project} is no longer available."),
		selectionDenied: t(
			"{project} is not accessible with your current permissions.",
		),
		selectionUnverified: t(
			"{project} could not be verified. Select it again to continue.",
		),
	} satisfies ProjectSelectorMessages;
	const [headerTarget, setHeaderTarget] = useState<HTMLDivElement | null>(null);
	const { toggleSidebar } = useSidebar();
	const { scope, projectIncarnation, selectedProject, setScope } =
		useProjectScope();
	return (
		<HeaderContext.Provider value={headerTarget}>
			<header className="view-header flex h-(--header-height) shrink-0 items-center gap-2">
				<div className="flex min-w-0 w-full items-center gap-1 px-2">
					<ShortcutButton
						label={t("Toggle navigation")}
						shortcut="mod+b"
						onPress={toggleSidebar}
						className="pointer-coarse:size-11"
					>
						<SidebarIcon className="size-[18px]" />
					</ShortcutButton>
					<div
						ref={setHeaderTarget}
						className="flex min-w-0 flex-1 items-center gap-2"
					/>
					<ProjectSelector
						scope={scope}
						projectIncarnation={projectIncarnation}
						selectedProject={selectedProject}
						onScopeChange={setScope}
						messages={messages}
						locale={locale}
						spinner={<Spinner size="sm" />}
						className="incus-app-project-selector"
						popupClassName="incus-app-project-selector-popup"
					/>
				</div>
			</header>
			<div className="view-body mx-2 mb-2 min-w-0 flex-1 rounded-2xl border bg-background p-3 sm:p-6 md:mx-0 md:mb-0">
				{children}
			</div>
		</HeaderContext.Provider>
	);
}

/** Adds route-owned content to the nearest View; mounted headers compose. */
export function ViewHeader({ children }: { children: ReactNode }) {
	const target = useContext(HeaderContext);
	if (target === undefined)
		throw new Error("ViewHeader must be rendered within View");
	return target
		? createPortal(<div className="min-w-0 flex-1">{children}</div>, target)
		: null;
}
