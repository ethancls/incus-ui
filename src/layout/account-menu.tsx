// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Menu } from "@base-ui/react/menu";
import { useSidebar } from "@hyecompany/vem-ui";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { roleNames } from "@/access/roles";
import { type Roles, useRoles } from "@/auth/rights";
import { useAccount } from "@/auth/session";
import { useSignOutEntry } from "@/auth/sign-out";
import { useT } from "@/i18n";
import { Avatar } from "./avatar";
import { Glyph } from "./controls";
import { DocsIcon, GithubIcon, KeyboardIcon, SignOutIcon } from "./icons";

const links = [
	{
		title: "Documentation",
		href: "https://linuxcontainers.org/incus/docs/main/",
		icon: DocsIcon,
		tone: "docs",
	},
	{
		title: "GitHub",
		href: "https://github.com/ethancls/incus-ui",
		icon: GithubIcon,
		tone: "github",
	},
];

/** Each role once, with the projects it is held on. */
function RoleLines({ roles }: { roles: Roles }) {
	const t = useT();
	const lines = (["operator", "user", "viewer"] as const).flatMap((role) => {
		const names = roles.projects
			.filter((project) => project.role === role)
			.map(({ name }) => name);
		return names.length ? [{ role, names }] : [];
	});
	return (
		<div className="px-2.5 py-1.5 text-xs text-muted-foreground">
			{roles.server && <p>{t(roleNames[roles.server])}</p>}
			{lines.map(({ role, names }) => (
				<p key={role} className="truncate" title={names.join(", ")}>
					{t(roleNames[role])} · {names.join(", ")}
				</p>
			))}
		</div>
	);
}

/** Who is signed in, with the links and the way out behind it. */
export function AccountMenu({
	collapsed,
}: {
	/** The narrow sidebar, where only the avatar shows. */
	collapsed: boolean;
}) {
	const t = useT();
	const account = useAccount();
	const roles = useRoles();
	const { isMobile, setOpenMobile } = useSidebar();
	const [open, setOpen] = useState(false);
	const signOut = useSignOutEntry();
	// Only single sign-on names a person; a certificate is named by its fingerprint.
	const person = account?.method === "oidc" ? account.name : undefined;
	const name =
		person || (account?.method === "tls" ? t("Certificate") : t("Account"));
	return (
		<Menu.Root modal={false} open={open} onOpenChange={setOpen}>
			<Menu.Trigger className="account-button" title={name}>
				<Avatar name={account?.name} certificate={account?.method === "tls"} />
				<span className={collapsed ? "sr-only" : "truncate"}>{name}</span>
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner
					side={collapsed ? "right" : "top"}
					align={collapsed ? "end" : "start"}
					sideOffset={collapsed ? 12 : 6}
					className="z-70 outline-none"
				>
					<Menu.Popup className="floating account-menu max-w-[min(18rem,var(--available-width))] min-w-[max(12rem,var(--anchor-width))]">
						{collapsed && (
							<p className="truncate px-2.5 py-1.5 text-xs text-muted-foreground">
								{name}
							</p>
						)}
						{roles && (roles.server || roles.projects.length > 0) && (
							<RoleLines roles={roles} />
						)}
						{links.map((link) => (
							<Menu.Item
								key={link.href}
								className="floating-item"
								data-link={link.tone}
								render={
									// biome-ignore lint/a11y/useAnchorContent: the menu item supplies the label.
									<a href={link.href} target="_blank" rel="noreferrer" />
								}
							>
								<link.icon className="size-[18px] shrink-0" />
								{t(link.title)}
								<Glyph name="open" className="ml-auto text-(--faint-text)" />
							</Menu.Item>
						))}
						<Menu.Separator className="mx-2 my-1 h-px bg-border" />
						<Menu.Item
							className="floating-item"
							render={<Link to="/shortcuts" />}
							onClick={() => {
								if (isMobile) setOpenMobile(false);
							}}
						>
							<KeyboardIcon className="size-[18px] shrink-0" />
							{t("Keyboard shortcuts")}
						</Menu.Item>
						{signOut && (
							<>
								<Menu.Separator className="mx-2 my-1 h-px bg-border" />
								<Menu.Item
									className="floating-item"
									data-leave=""
									closeOnClick={false}
									onClick={signOut.run}
								>
									<SignOutIcon className="size-[18px] shrink-0" />
									<span className="truncate">{signOut.label}</span>
								</Menu.Item>
							</>
						)}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
