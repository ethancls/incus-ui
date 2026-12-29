// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ReactNode } from "react";
import { useT } from "@/i18n";
import { Announcement, readableMessage } from "@/layout/announcement";
import { Info } from "@/layout/controls";
import { RefreshIcon } from "@/layout/icons";
import { ThemeSwitch } from "@/layout/theme-switch";
import { DitherLogo } from "./dither";

/** The full page around signing in, outside the app frame: the form, and the logo beside it. */
export function AuthScreen({
	server,
	children,
}: {
	/** The name the server gives itself to visitors. */
	server?: string;
	children: ReactNode;
}) {
	const t = useT();
	return (
		<div className="min-h-svh lg:grid lg:grid-cols-2">
			<div
				aria-hidden="true"
				className="relative h-40 overflow-hidden bg-(--stripe) lg:sticky lg:top-0 lg:order-last lg:h-svh"
			>
				<DitherLogo />
			</div>
			<main className="flex min-h-[calc(100svh-10rem)] min-w-0 flex-col items-center gap-8 px-4 py-6 lg:min-h-svh">
				<div className="my-auto flex w-full max-w-sm flex-col gap-6">
					<header className="min-w-0">
						<div className="flex items-center gap-2">
							<h1 className="font-heading text-2xl font-medium">
								{t("Sign in")}
							</h1>
							<Info about="sign-in methods" page="authentication/">
								<p>
									<strong>{t("Single sign-on")}</strong>
									{t(
										"Uses your usual account. Your groups decide what you can do.",
									)}
								</p>
								<p>
									<strong>{t("Certificate")}</strong>
									{t(
										"For administrators, and when single sign-on is not available.",
									)}
								</p>
							</Info>
						</div>
						{server && (
							<p className="mt-1 text-sm break-words text-muted-foreground">
								{server}
							</p>
						)}
					</header>
					{children}
				</div>
				<div className="w-full max-w-64">
					<ThemeSwitch />
				</div>
			</main>
		</div>
	);
}

export function Unreachable({ message }: { message: string }) {
	const t = useT();
	return (
		<Announcement
			tone="warning"
			title={t("Server unreachable")}
			message={readableMessage(message)}
			actions={
				<button
					type="button"
					className="control"
					onClick={() => location.reload()}
				>
					<RefreshIcon className="size-4" />
					{t("Try again")}
				</button>
			}
		/>
	);
}
