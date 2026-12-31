// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Menu } from "@base-ui/react/menu";
import { useState } from "react";
import { useAccount } from "@/auth/session";
import { useSignOutEntry } from "@/auth/sign-out";
import { useT } from "@/i18n";
import { Avatar } from "./avatar";
import { Glyph } from "./controls";
import { CheckMarkIcon, DocsIcon, GithubIcon, SignOutIcon } from "./icons";
import { usePreference } from "./preferences";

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
	const [shortcuts, setShortcuts] = usePreference<"on" | "off">(
		"shortcuts",
		"on",
		["on", "off"],
	);
	const enabled = shortcuts !== "off";
	const mac =
		typeof navigator !== "undefined" &&
		/Mac|iPhone|iPad/.test(navigator.platform);
	const mod = mac ? "⌘" : "Ctrl";
	const keys = [
		...(enabled
			? [
					{ label: "New", key: "N" },
					{ label: "Refresh", key: "R" },
					{ label: "Search this page", key: "/" },
				]
			: []),
		{ label: "Toggle navigation", key: `${mod} B` },
		{ label: "Search everywhere", key: `${mod} K` },
		{ label: "Save", key: `${mod} S` },
	];
	// Only single sign-on names a person; a certificate is named by its fingerprint.
	const person = account?.method === "oidc" ? account.name : undefined;
	const name =
		person || (account?.method === "tls" ? t("Certificate") : t("Account"));
	return (
		<Menu.Root modal={false} open={open} onOpenChange={setOpen}>
			<Menu.Trigger className="account-button" title={name}>
				<Avatar seed={account?.name || name} email={person} />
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
								<Glyph name="open" className="ml-auto text-(--faint-text)" />
							</Menu.Item>
						))}
						<Menu.Separator className="mx-2 my-1 h-px bg-border" />
						<p className="px-2.5 pt-1.5 pb-1 text-xs text-muted-foreground">
							{t("Keyboard shortcuts")}
						</p>
						{keys.map(({ label, key }) => (
							<div
								key={label}
								className="flex items-center justify-between gap-4 px-2.5 py-1 text-xs text-muted-foreground"
							>
								<span>{t(label)}</span>
								<kbd className="rounded border px-1 font-sans text-[11px]">
									{key}
								</kbd>
							</div>
						))}
						<Menu.Item
							className="floating-item"
							onClick={() => setShortcuts(enabled ? "off" : "on")}
						>
							<span className="flex size-4 shrink-0 items-center justify-center">
								{enabled && <CheckMarkIcon className="size-4" />}
							</span>
							{t(
								enabled
									? "Disable single-key shortcuts"
									: "Enable single-key shortcuts",
							)}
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
