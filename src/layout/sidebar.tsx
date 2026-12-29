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
import { Link, useLocation, useMatchRoute } from "@tanstack/react-router";
import { useState } from "react";
import { FailureBell } from "@/activity/parts";
import logo from "@/assets/logo.svg";
import { useClustered } from "@/cluster/api";
import { useNewCreate } from "@/create/button";
import { useT } from "@/i18n";
import { useMonitor } from "@/monitoring/monitor";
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
	DocsIcon,
	GithubIcon,
	ImagesIcon,
	InstancesIcon,
	IntegrationsIcon,
	MachineIcon,
	NetworksIcon,
	OverviewIcon,
	PlusIcon,
	ProfilesIcon,
	ProjectIcon,
	ServerIcon,
	SignInIcon,
	StorageIcon,
	VolumesIcon,
	ZonesIcon,
} from "./icons";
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
		label: "Infrastructure",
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
				title: "Storage Pools",
				route: "/storage-pools",
				icon: StorageIcon,
				subItems: [
					{ title: "Volumes", route: "/storage/volumes", icon: VolumesIcon },
					{ title: "Buckets", route: "/storage/buckets", icon: BucketsIcon },
					{ title: "ISOs", route: "/storage/isos", icon: DiscIcon },
				],
			},
			{ title: "Projects", route: "/projects", icon: ProjectIcon },
			{ title: "Cluster", route: "/cluster", icon: ClusterIcon },
			{ title: "Server", route: "/settings", icon: ServerIcon },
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
						title: "Sign-in settings",
						route: "/access/settings",
						icon: SignInIcon,
					},
				],
			},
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
									isActive={isCurrent(child)}
									aria-current={isCurrent(child) ? "page" : undefined}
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
	const { isMobile, setOpenMobile } = useSidebar();
	const active = pathname === "/new" || pathname.startsWith("/new/");
	const openNew = useNewCreate(() => {
		if (isMobile) setOpenMobile(false);
	});
	return (
		<SidebarMenuItem>
			<SidebarMenuButton
				role="link"
				className="primary new-entry w-full justify-start! gap-0! px-2.5! text-primary-foreground! group-data-[collapsible=icon]:size-9! group-data-[collapsible=icon]:justify-center! [&_svg]:text-primary-foreground!"
				isActive={active}
				aria-current={active ? "page" : undefined}
				aria-label={t("New")}
				tooltip={t("New")}
				render={
					<Link
						to="/new"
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
					/>
				}
			>
				<PlusIcon />
				<span className="group-data-[collapsible=icon]:hidden">{t("New")}</span>
				<kbd className="ml-auto grid size-5 place-items-center rounded-[5px] border border-white/35 font-sans text-[11px] leading-none group-data-[collapsible=icon]:hidden pointer-coarse:hidden">
					N
				</kbd>
			</SidebarMenuButton>
		</SidebarMenuItem>
	);
}

export function UiSidebar() {
	const t = useT();
	const { server } = useMonitor();
	const clustered = useClustered();
	return (
		<Sidebar collapsible="icon" variant="inset" className="app-sidebar">
			<SidebarHeader className="px-4 pt-4 pb-3 group-data-[collapsible=icon]:px-0">
				<div className="flex w-full items-center group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-4">
					<img
						src={logo}
						alt={t("Linux Containers logo")}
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
				</div>
			</SidebarHeader>
			<SidebarSearch />
			<SidebarContent>
				{groups.map(({ label, items }, index) => (
					<SidebarGroup key={label ?? "main"} className="not-first:pt-2">
						{label && (
							<SidebarGroupLabel className="font-normal">
								{t(label)}
							</SidebarGroupLabel>
						)}
						<nav aria-label={label ? t(label) : t("Main navigation")}>
							<SidebarMenu>
								{index === 0 && <NewEntry />}
								{items.map((item) => (
									<NavigationEntry
										key={item.route}
										item={item}
										quiet={item.route === "/cluster" && !clustered}
									/>
								))}
							</SidebarMenu>
						</nav>
					</SidebarGroup>
				))}
			</SidebarContent>
			<SidebarFooter className="p-0">
				<SidebarGroup>
					<SidebarNavigation
						aria-label={t("Resources")}
						items={links.map((link) => ({
							key: link.href,
							label: t(link.title),
							icon: <link.icon />,
							// biome-ignore lint/a11y/useAnchorContent: SidebarNavigation supplies the label.
							render: <a href={link.href} target="_blank" rel="noreferrer" />,
						}))}
					/>
					<ThemeSwitch />
				</SidebarGroup>
			</SidebarFooter>
		</Sidebar>
	);
}
