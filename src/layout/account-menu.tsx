// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Menu } from "@base-ui/react/menu";
import { useState } from "react";
import { useAccount } from "@/auth/session";
import { useSignOutEntry } from "@/auth/sign-out";
import { useT } from "@/i18n";
import { DocsIcon, GithubIcon, SignOutIcon, UserIcon } from "./icons";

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

const opaque = /^[\da-f]{8}-[\da-f-]{27,}$|^[\da-f]{32,}$|^\d+$/i;

/** Up to two letters from a name or an email address; none for a bare identifier. */
export function initials(name: string): string {
	if (opaque.test(name)) return "";
	return (name.split("@")[0] ?? "")
		.split(/[\s._+-]+/)
		.map((word) => /\p{L}/u.exec(word)?.[0] ?? "")
		.join("")
		.slice(0, 2)
		.toUpperCase();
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
	const [open, setOpen] = useState(false);
	const signOut = useSignOutEntry(() => setOpen(true));
	// Only single sign-on names a person; a certificate is named by its fingerprint.
	const person = account?.method === "oidc" ? account.name : undefined;
	const name =
		person || (account?.method === "tls" ? t("Certificate") : t("Account"));
	const letters = person ? initials(person) : "";
	return (
		<Menu.Root modal={false} open={open} onOpenChange={setOpen}>
			<Menu.Trigger className="account-button" title={name}>
				<span aria-hidden="true" className="account-avatar">
					{letters || <UserIcon className="size-4" />}
				</span>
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
							</Menu.Item>
						))}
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
