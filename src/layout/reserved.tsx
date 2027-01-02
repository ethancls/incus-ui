// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { useT } from "@/i18n";
import { AccessIcon } from "./icons";
import { PageHeader } from "./page-header";

/** In place of a page that the role of this person does not open. */
export function Reserved() {
	const t = useT();
	return (
		<>
			<PageHeader title={t("Restricted access")} />
			<div className="grid min-h-[60vh] place-items-center text-center">
				<div className="min-w-0 max-w-sm">
					<AccessIcon className="mx-auto size-8 text-(--faint-text)" />
					<p className="mt-4 text-base">
						{t("Your role does not open this page.")}
					</p>
					<p className="mt-1 mb-6 text-sm text-muted-foreground">
						{t("An administrator of the server can change it.")}
					</p>
					<Link to="/" className="control">
						{t("Back to overview")}
					</Link>
				</div>
			</div>
		</>
	);
}
