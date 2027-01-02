// SPDX-FileCopyrightText: © 2026 Joseph Maldjian <joseph.maldjian@hyecompany.com>
// SPDX-License-Identifier: Apache-2.0

import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuBranch,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarMenuSub,
	SidebarMenuSubButton,
	SidebarMenuSubItem,
	useSidebar,
} from "@hyecompany/vem-ui";
import { Link, useLocation, useMatchRoute } from "@tanstack/react-router";
import { useState } from "react";
import { FailureBell } from "@/activity/parts";
import logo from "@/assets/logo.svg";
import { useAnswer, useCan } from "@/auth/rights";
import { useClustered } from "@/cluster/api";
import { useNewCreate } from "@/create/button";
import { useT } from "@/i18n";
import { Hint } from "@/layout/controls";
import { ShortcutHint } from "@/layout/shortcut";
import { useMonitor } from "@/monitoring/monitor";
import { AccountMenu } from "./account-menu";
import {
	AccessIcon,
	AclIcon,
	ActivityIcon,
	AddressSetsIcon,
	AllocationsIcon,
	BucketsIcon,
	CertificateIcon,
	ClusterIcon,
	ContainersIcon,
	DiscIcon,
	ImagesIcon,
	InstancesIcon,
	IntegrationsIcon,
	MachineIcon,
	NetworksIcon,
	NewIcon,
	OverviewIcon,
	ProfilesIcon,
	ProjectIcon,
	ServerIcon,
	SettingsIcon,
	StorageHomeIcon,
	StorageIcon,
	VolumesIcon,
	ZonesIcon,
} from "./icons";
import { reach } from "./reach";
import { SidebarSearch } from "./search";
import { ThemeSwitch } from "./theme-switch";

type NavigationItem = {
	title: string;
	route: string;
	icon: typeof ServerIcon;
	subItems?: NavigationItem[];
};

// TODO: Display servers and rename Server to Cluster when clustered (#5)
const groups: { label?: string; items: NavigationItem[] }[] = [
	{
		items: [
			{ title: "Overview", route: "/", icon: OverviewIcon },
			{ title: "Activity", route: "/activity", icon: ActivityIcon },
		],
	},
	{
		label: "Compute",
		items: [
			{
				title: "Instances",
				route: "/instances",
				icon: InstancesIcon,
				subItems: [
					{
						title: "Containers",
						route: "/instances/containers",
						icon: ContainersIcon,
					},
					{
						title: "Virtual machines",
						route: "/instances/virtual-machines",
						icon: MachineIcon,
					},
				],
			},
			{ title: "Images", route: "/images", icon: ImagesIcon },
			{ title: "Profiles", route: "/profiles", icon: ProfilesIcon },
		],
	},
	{
		label: "Resources",
		items: [
			{
				title: "Networks",
				route: "/networks",
				icon: NetworksIcon,
				subItems: [
					{ title: "ACLs", route: "/networks/acls", icon: AclIcon },
					{
						title: "Address sets",
						route: "/networks/address-sets",
						icon: AddressSetsIcon,
					},
					{ title: "Zones", route: "/networks/zones", icon: ZonesIcon },
					{
						title: "Allocations",
						route: "/networks/allocations",
						icon: AllocationsIcon,
					},
					{
						title: "Integrations",
						route: "/networks/integrations",
						icon: IntegrationsIcon,
					},
				],
			},
			{
				title: "Storage",
				route: "/storage",
				icon: StorageHomeIcon,
				subItems: [
					{ title: "Pools", route: "/storage-pools", icon: StorageIcon },
					{ title: "Volumes", route: "/storage/volumes", icon: VolumesIcon },
					{ title: "Buckets", route: "/storage/buckets", icon: BucketsIcon },
					{ title: "ISOs", route: "/storage/isos", icon: DiscIcon },
				],
			},
		],
	},
	{
		label: "Administration",
		items: [
			{ title: "Projects", route: "/projects", icon: ProjectIcon },
			{
				title: "Access",
				route: "/access",
				icon: AccessIcon,
				subItems: [
					{
						title: "Certificates",
						route: "/access",
						icon: CertificateIcon,
					},
					{
						title: "Settings",
						route: "/access/settings",
						icon: SettingsIcon,
					},
				],
			},
			{ title: "Cluster", route: "/cluster", icon: ClusterIcon },
			{ title: "Server", route: "/settings", icon: ServerIcon },
		],
	},
];

function NavigationEntry({
	item,
	quiet = false,
}: {
	item: NavigationItem;
	/** An entry that exists but is not active yet: greyed until hovered. */
	quiet?: boolean;
}) {
	const t = useT();
	const matchRoute = useMatchRoute();
	const { isMobile, setOpenMobile, state } = useSidebar();
	const isCurrent = ({ route }: NavigationItem) =>
		!!matchRoute({ to: route, fuzzy: false });
	const current = isCurrent(item);
	const childCurrent = !!item.subItems?.some(isCurrent);
	const inside = current || childCurrent;
	const [open, setOpen] = useState(inside);
	const [wasInside, setWasInside] = useState(inside);
	if (inside !== wasInside) {
		setWasInside(inside);
		if (inside) setOpen(true);
	}
	const closeMobile = () => {
		if (isMobile) setOpenMobile(false);
	};
	// The collapsed sidebar hides children, so their parent stands in for them.
	const active =
		current || (childCurrent && !isMobile && state === "collapsed");
	const trigger = (
		<SidebarMenuButton
			role="link"
			isActive={active}
			aria-current={current ? "page" : undefined}
			tooltip={item.subItems ? undefined : t(item.title)}
			render={<Link to={item.route} />}
			onClick={closeMobile}
			{...(quiet && { className: "cluster-quiet" })}
		>
			<item.icon />
			<span className="group-data-[collapsible=icon]:opacity-0">
				{t(item.title)}
			</span>
			{item.route === "/activity" && <FailureBell />}
		</SidebarMenuButton>
	);
	return (
		<SidebarMenuItem>
			{item.subItems ? (
				<SidebarMenuBranch
					label={t(item.title)}
					trigger={trigger}
					open={open}
					onOpenChange={setOpen}
				>
					<SidebarMenuSub>
						{item.subItems.map((child) => (
							<SidebarMenuSubItem key={child.route}>
								<SidebarMenuSubButton
									isActive={
										isCurrent(child) && !(current && child.route === item.route)
									}
									aria-current={
										isCurrent(child) && !(current && child.route === item.route)
											? "page"
											: undefined
									}
									title={t(child.title)}
									render={<Link to={child.route} />}
									onClick={closeMobile}
								>
									<child.icon />
									<span>{t(child.title)}</span>
								</SidebarMenuSubButton>
							</SidebarMenuSubItem>
						))}
					</SidebarMenuSub>
				</SidebarMenuBranch>
			) : (
				trigger
			)}
		</SidebarMenuItem>
	);
}

function NewEntry() {
	const t = useT();
	const { pathname } = useLocation();
	const { isMobile, setOpenMobile, state } = useSidebar();
	const active = pathname === "/new" || pathname.startsWith("/new/");
	const openNew = useNewCreate(() => {
		if (isMobile) setOpenMobile(false);
	});
	if (!openNew) return null;
	return (
		<Hint
			text={<ShortcutHint label={t("New")} shortcut="n" />}
			side={state === "collapsed" && !isMobile ? "right" : "bottom"}
		>
			<Link
				to="/new"
				aria-label={t("New")}
				aria-current={active ? "page" : undefined}
				className="primary new-entry"
				onClick={(event) => {
					if (
						event.metaKey ||
						event.ctrlKey ||
						event.shiftKey ||
						event.altKey ||
						event.button !== 0
					)
						return;
					event.preventDefault();
					openNew();
				}}
			>
				<NewIcon className="size-[18px]" />
			</Link>
		</Hint>
	);
}

export function UiSidebar() {
	const t = useT();
	const { server } = useMonitor();
	const clustered = useClustered();
	const ask = useAnswer();
	const can = useCan();
	// Turning a server into a cluster is for its administrators.
	const shown = ({ route }: NavigationItem) =>
		reach(ask, route) === true &&
		(route !== "/cluster" || clustered || can("server.edit"));
	const { isMobile, setOpenMobile, state } = useSidebar();
	const collapsed = !isMobile && state === "collapsed";
	const closeMobile = () => {
		if (isMobile) setOpenMobile(false);
	};
	return (
		<Sidebar collapsible="icon" variant="inset" className="app-sidebar">
			<SidebarHeader className="px-4 pt-5 pb-5 group-data-[collapsible=icon]:px-0">
				<div className="flex w-full items-center group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-4">
					<Link
						to="/"
						aria-label={t("Overview")}
						title={t("Overview")}
						className="sidebar-home -m-1 shrink-0 p-1 group-data-[collapsible=icon]:-m-0.5 group-data-[collapsible=icon]:p-0.5"
						onClick={closeMobile}
					>
						<img
							src={logo}
							alt=""
							className="w-10 transition-[width] duration-200 group-data-[collapsible=icon]:w-8"
						/>
					</Link>
					{server && (
						<Link
							to="/settings"
							className="sidebar-home my-auto ml-2 min-w-0 px-2 py-0.5 leading-tight group-data-[collapsible=icon]:hidden"
							onClick={closeMobile}
						>
							<span className="block truncate text-sm font-medium text-foreground">
								{server.name}
							</span>
							<span className="block text-xs">Incus {server.version}</span>
						</Link>
					)}
				</div>
			</SidebarHeader>
			<SidebarSearch>
				<NewEntry />
			</SidebarSearch>
			<SidebarContent>
				{groups.map(({ label, items }) => (
					<SidebarGroup key={label ?? "main"}>
						{label && (
							<SidebarGroupLabel className="font-normal">
								{t(label)}
							</SidebarGroupLabel>
						)}
						<nav aria-label={label ? t(label) : t("Main navigation")}>
							<SidebarMenu>
								{items.filter(shown).map((item) => (
									<NavigationEntry
										key={item.route}
										item={{ ...item, subItems: item.subItems?.filter(shown) }}
										quiet={item.route === "/cluster" && !clustered}
									/>
								))}
							</SidebarMenu>
						</nav>
					</SidebarGroup>
				))}
			</SidebarContent>
			<SidebarFooter data-keep-clear className="p-0">
				<SidebarGroup>
					<AccountMenu collapsed={collapsed} />
					<ThemeSwitch collapsed={collapsed} />
				</SidebarGroup>
			</SidebarFooter>
		</Sidebar>
	);
}
