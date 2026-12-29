// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
} from "@hyecompany/vem-ui";
import { useState } from "react";
import { useT } from "@/i18n";
import { SignOutIcon } from "@/layout/icons";
import { useSignOut } from "./session";

export function SignOutEntry() {
	const t = useT();
	const signOut = useSignOut();
	const [failed, setFailed] = useState(false);
	if (!signOut) return null;
	const label = failed ? t("Sign-out failed, try again") : t("Sign out");
	return (
		<SidebarMenu>
			<SidebarMenuItem>
				<SidebarMenuButton
					tooltip={label}
					data-leave=""
					onClick={() => {
						setFailed(false);
						signOut().catch(() => setFailed(true));
					}}
				>
					<SignOutIcon />
					<span>{label}</span>
				</SidebarMenuButton>
			</SidebarMenuItem>
		</SidebarMenu>
	);
}
