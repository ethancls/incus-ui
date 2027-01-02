// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { useSidebar } from "@hyecompany/vem-ui";
import { useNavigate } from "@tanstack/react-router";
import {
	type KeyboardEvent,
	type ReactNode,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { useAnswer } from "@/auth/rights";
import { statusLabel, useT } from "@/i18n";
import { Spinner } from "@/layout/spinner";
import { Empty } from "@/monitoring/panels";
import { useProjectScope } from "../../shared/state/src/index.ts";
import { Glyph, Hint } from "./controls";
import {
	AccessIcon,
	AclIcon,
	ActivityIcon,
	AddressSetsIcon,
	AllocationsIcon,
	BucketsIcon,
	ClusterIcon,
	ContainersIcon,
	DiscIcon,
	ImagesIcon,
	InstancesIcon,
	IntegrationsIcon,
	MachineIcon,
	NetworksIcon,
	OverviewIcon,
	ProfilesIcon,
	ProjectIcon,
	SearchIcon,
	ServerIcon,
	StorageHomeIcon,
	StorageIcon,
	VolumesIcon,
	ZonesIcon,
} from "./icons";
import { reach } from "./reach";
import {
	filterGroups,
	type IconName,
	loadSearchEntries,
	PAGES,
	readRecent,
	rememberRecent,
	type SearchEntry,
	type SearchGroup,
} from "./search-api";
import "./search.css";
import { ShortcutHint, shortcutLabel, useShortcut } from "./shortcut";

const icons: Record<IconName, typeof SearchIcon> = {
	access: AccessIcon,
	acl: AclIcon,
	activity: ActivityIcon,
	addressSets: AddressSetsIcon,
	allocations: AllocationsIcon,
	buckets: BucketsIcon,
	cluster: ClusterIcon,
	container: ContainersIcon,
	disc: DiscIcon,
	images: ImagesIcon,
	instances: InstancesIcon,
	integrations: IntegrationsIcon,
	machine: MachineIcon,
	networks: NetworksIcon,
	overview: OverviewIcon,
	profiles: ProfilesIcon,
	project: ProjectIcon,
	server: ServerIcon,
	storage: StorageIcon,
	storageHome: StorageHomeIcon,
	volumes: VolumesIcon,
	zones: ZonesIcon,
};

function SearchPanel({
	scopeAll,
	scopeProject,
	onChoose,
	onClose,
}: {
	scopeAll: boolean;
	scopeProject: string | undefined;
	onChoose(entry: SearchEntry): void;
	onClose(): void;
}) {
	const t = useT();
	const [query, setQuery] = useState("");
	const [active, setActive] = useState(0);
	const [recent] = useState<SearchEntry[]>(readRecent);
	const [resources, setResources] = useState<SearchEntry[] | null>(null);
	const [failed, setFailed] = useState(false);
	const inputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		inputRef.current?.focus();
	}, []);

	useEffect(() => {
		const controller = new AbortController();
		setResources(null);
		setFailed(false);
		const scope = scopeAll
			? ({ allProjects: true } as const)
			: ({ project: scopeProject as string } as const);
		const timer = window.setTimeout(() => {
			loadSearchEntries(scope, controller.signal).then(
				(result) => {
					if (controller.signal.aborted) return;
					setResources(result.entries);
					setFailed(result.failed);
				},
				() => {
					if (controller.signal.aborted) return;
					setResources([]);
					setFailed(true);
				},
			);
		}, 120);
		return () => {
			window.clearTimeout(timer);
			controller.abort();
		};
	}, [scopeAll, scopeProject]);

	const term = query.trim();
	const ask = useAnswer();
	const open = ({ to, search }: SearchEntry) => reach(ask, to, search) === true;
	const pages = PAGES.filter(open);
	const visited = recent.filter(open);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the names stand for lists made again on each render.
	const groups = useMemo<SearchGroup[]>(() => {
		if (!term)
			return visited.length ? [{ label: "Recent", items: visited }] : [];
		return filterGroups([...pages, ...(resources ?? [])], term);
	}, [term, visited.length, pages.length, resources]);
	const flat = useMemo(() => groups.flatMap((group) => group.items), [groups]);
	const offsets = useMemo(() => {
		let count = 0;
		return groups.map((group) => {
			const start = count;
			count += group.items.length;
			return start;
		});
	}, [groups]);
	const bounded = flat.length ? Math.min(active, flat.length - 1) : -1;
	const current = bounded >= 0 ? flat[bounded] : undefined;
	const loading = !!term && resources === null;

	const choose = (entry: SearchEntry) => {
		rememberRecent(entry);
		onChoose(entry);
	};

	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "ArrowDown") {
			event.preventDefault();
			if (flat.length) setActive((bounded + 1) % flat.length);
		} else if (event.key === "ArrowUp") {
			event.preventDefault();
			if (flat.length) setActive((bounded - 1 + flat.length) % flat.length);
		} else if (event.key === "Enter") {
			event.preventDefault();
			if (current) choose(current);
		} else if (event.key === "Escape") {
			event.preventDefault();
			onClose();
		}
	};

	return (
		<BaseDialog.Root open onOpenChange={(next) => !next && onClose()}>
			<BaseDialog.Portal>
				<BaseDialog.Backdrop className="search-backdrop" />
				<BaseDialog.Popup
					className="search-panel"
					aria-label={t("Search")}
					initialFocus={inputRef}
				>
					<BaseDialog.Title className="sr-only">{t("Search")}</BaseDialog.Title>
					<div className="search-field">
						<SearchIcon className="size-[18px]" />
						<input
							ref={inputRef}
							type="search"
							role="combobox"
							aria-label={t("Search")}
							aria-expanded="true"
							aria-controls="search-results"
							aria-autocomplete="list"
							aria-activedescendant={
								current ? `search-option-${bounded}` : undefined
							}
							autoComplete="off"
							spellCheck={false}
							placeholder={t("Search")}
							className="search-input"
							value={query}
							onChange={(event) => {
								setQuery(event.target.value);
								setActive(0);
							}}
							onKeyDown={onKeyDown}
						/>
					</div>
					{(groups.length > 0 || loading || term) && (
						<div
							id="search-results"
							role="listbox"
							aria-label={t("Results")}
							className="search-results"
						>
							{groups.map((group, groupIndex) => (
								<div key={group.label} className="search-group">
									<div className="search-group-label" aria-hidden="true">
										{t(group.label)}
									</div>
									{group.items.map((entry, itemIndex) => {
										const index = offsets[groupIndex] + itemIndex;
										const Icon = icons[entry.icon] ?? SearchIcon;
										const meta = [
											t(entry.kind),
											entry.detail && statusLabel(entry.detail),
										]
											.filter(Boolean)
											.join(" · ");
										return (
											<button
												key={entry.id}
												type="button"
												id={`search-option-${index}`}
												role="option"
												aria-selected={index === bounded}
												data-active={index === bounded ? "" : undefined}
												className="search-row"
												onMouseEnter={() => setActive(index)}
												onClick={() => choose(entry)}
											>
												<Icon className="size-[18px]" />
												<span className="search-row-name">{entry.name}</span>
												<span className="search-row-meta">{meta}</span>
											</button>
										);
									})}
								</div>
							))}
							{loading && !flat.length && (
								<p className="search-status">
									<Spinner size="xs" decorative className="mr-2 align-[-2px]" />
									{t("Searching")}
								</p>
							)}
							{!loading && term && !flat.length && (
								<Empty icon={SearchIcon}>
									{failed ? t("Incus could not be read") : t("Nothing matches")}
								</Empty>
							)}
						</div>
					)}
					<div className="search-footer" aria-hidden="true">
						<span>
							<kbd>
								<Glyph name="up" />
							</kbd>
							<kbd>
								<Glyph name="falling" />
							</kbd>
							{t("Navigate")}
						</span>
						<span>
							<kbd>{t("Enter")}</kbd>
							{t("Open")}
						</span>
						<span>
							<kbd>{t("Esc")}</kbd>
							{t("Close")}
						</span>
					</div>
				</BaseDialog.Popup>
			</BaseDialog.Portal>
		</BaseDialog.Root>
	);
}

export function SidebarSearch({ children }: { children?: ReactNode }) {
	const t = useT();
	const [open, setOpen] = useState(false);
	const { isMobile, setOpenMobile, state } = useSidebar();
	const { scope } = useProjectScope();
	const navigate = useNavigate();

	useShortcut("mod+k", () => setOpen((value) => !value));

	const collapsed = state === "collapsed" && !isMobile;
	const trigger = (
		<button
			type="button"
			className={collapsed ? "icon-button" : "search-trigger"}
			aria-label={t("Search")}
			aria-haspopup="dialog"
			aria-expanded={open}
			onClick={() => setOpen(true)}
		>
			<SearchIcon className="size-[18px]" />
			{!collapsed && (
				<span className="search-trigger-label">{t("Search")}</span>
			)}
			{!collapsed && (
				<kbd className="search-trigger-key">{shortcutLabel("mod+k")}</kbd>
			)}
		</button>
	);

	const onChoose = (entry: SearchEntry) => {
		setOpen(false);
		if (isMobile) setOpenMobile(false);
		const options: Record<string, unknown> = {
			to: entry.to,
			search: entry.search ?? {},
		};
		if (entry.params) options.params = entry.params;
		void navigate(options as never);
	};

	return (
		<>
			<div className="sidebar-search">
				{collapsed ? (
					<Hint
						text={<ShortcutHint label={t("Search")} shortcut="mod+k" />}
						side="right"
					>
						{trigger}
					</Hint>
				) : (
					trigger
				)}
				{children}
			</div>
			{open && (
				<SearchPanel
					scopeAll={!!scope.allProjects}
					scopeProject={scope.project}
					onChoose={onChoose}
					onClose={() => setOpen(false)}
				/>
			)}
		</>
	);
}
