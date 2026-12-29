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
	SidebarNavigation,
	useSidebar,
} from "@hyecompany/vem-ui";
import { Link, useMatchRoute } from "@tanstack/react-router";
import { useState } from "react";
import { FailureCount } from "@/activity/parts";
import logo from "@/assets/logo.svg";
import { useClustered } from "@/cluster/api";
import { NewMenu } from "@/create/button";
import { CreatePanel } from "@/create/panel";
import { useMonitor } from "@/monitoring/monitor";
import {
	ActivityIcon,
	BucketsIcon,
	ClusterIcon,
	ContainersIcon,
	DiscIcon,
	DocsIcon,
	GithubIcon,
	ImagesIcon,
	InstancesIcon,
	MachineIcon,
	NetworksIcon,
	OverviewIcon,
	ProfilesIcon,
	ServerIcon,
	StorageIcon,
	VolumesIcon,
} from "./icons";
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
		label: "Infrastructure",
		items: [
			{ title: "Networks", route: "/networks", icon: NetworksIcon },
			{
				title: "Storage Pools",
				route: "/storage-pools",
				icon: StorageIcon,
				subItems: [
					{ title: "Volumes", route: "/storage/volumes", icon: VolumesIcon },
					{ title: "Buckets", route: "/storage/buckets", icon: BucketsIcon },
					{ title: "ISOs", route: "/storage/isos", icon: DiscIcon },
				],
			},
			{ title: "Cluster", route: "/cluster", icon: ClusterIcon },
			{ title: "Server", route: "/settings", icon: ServerIcon },
		],
	},
];

const links = [
	{
		title: "Documentation",
		href: "https://linuxcontainers.org/incus/docs/main/",
		icon: DocsIcon,
	},
	{
		title: "GitHub",
		href: "https://github.com/ethancls/incus-ui",
		icon: GithubIcon,
	},
];

function NavigationEntry({ item }: { item: NavigationItem }) {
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
			tooltip={item.subItems ? undefined : item.title}
			render={<Link to={item.route} />}
			onClick={closeMobile}
		>
			<item.icon />
			<span>{item.title}</span>
			{item.route === "/activity" && <FailureCount />}
		</SidebarMenuButton>
	);
	return (
		<SidebarMenuItem>
			{item.subItems ? (
				<SidebarMenuBranch
					label={item.title}
					trigger={trigger}
					open={open}
					onOpenChange={setOpen}
				>
					<SidebarMenuSub>
						{item.subItems.map((child) => (
							<SidebarMenuSubItem key={child.route}>
								<SidebarMenuSubButton
									isActive={isCurrent(child)}
									aria-current={isCurrent(child) ? "page" : undefined}
									render={<Link to={child.route} />}
									onClick={closeMobile}
								>
									<child.icon />
									<span>{child.title}</span>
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

export function UiSidebar() {
	const { server } = useMonitor();
	const clustered = useClustered();
	const { isMobile, setOpenMobile } = useSidebar();
	return (
		<>
			{/* Outside the sidebar, which unmounts when closed on a phone. */}
			<CreatePanel />
			<Sidebar collapsible="icon" variant="inset" className="app-sidebar">
				<SidebarHeader className="px-4 pt-5 pb-6 group-data-[collapsible=icon]:px-0">
					<div className="flex w-full items-center group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-4">
						<img
							src={logo}
							alt="Linux Containers logo"
							className="w-10 shrink-0 transition-[width] duration-200 group-data-[collapsible=icon]:w-8"
						/>
						{server && (
							<Link
								to="/settings"
								className="my-auto ml-3 min-w-0 rounded-sm leading-tight outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 group-data-[collapsible=icon]:hidden"
							>
								<span className="block truncate text-sm font-medium text-foreground">
									{server.name}
								</span>
								<span className="block text-xs">Incus {server.version}</span>
							</Link>
						)}
						<div className="ml-auto pl-2 group-data-[collapsible=icon]:m-0 group-data-[collapsible=icon]:p-0">
							<NewMenu
								side={isMobile ? "bottom" : "right"}
								onPick={() => isMobile && setOpenMobile(false)}
							/>
						</div>
					</div>
				</SidebarHeader>
				<SidebarContent>
					{groups.map(({ label, items }) => (
						<SidebarGroup key={label ?? "main"} className="not-first:pt-4">
							{label && (
								<SidebarGroupLabel className="font-normal">
									{label}
								</SidebarGroupLabel>
							)}
							<nav aria-label={label ?? "Main navigation"}>
								<SidebarMenu>
									{items
										.filter((item) => clustered || item.route !== "/cluster")
										.map((item) => (
											<NavigationEntry key={item.route} item={item} />
										))}
								</SidebarMenu>
							</nav>
						</SidebarGroup>
					))}
				</SidebarContent>
				<SidebarFooter className="p-0">
					<SidebarGroup>
						<SidebarNavigation
							aria-label="Resources"
							items={links.map((link) => ({
								key: link.href,
								label: link.title,
								icon: <link.icon />,
								// biome-ignore lint/a11y/useAnchorContent: SidebarNavigation supplies the label.
								render: <a href={link.href} target="_blank" rel="noreferrer" />,
							}))}
						/>
						<ThemeSwitch />
					</SidebarGroup>
				</SidebarFooter>
			</Sidebar>
		</>
	);
}
