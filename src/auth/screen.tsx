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
	title,
	lead,
	other,
	children,
}: {
	/** The name the server gives itself to visitors. */
	server?: string;
	/** The task of this screen; "Sign in to Incus" by default. */
	title?: string;
	lead?: string;
	/** The way to the other method, set apart under the form. */
	other?: ReactNode;
	children: ReactNode;
}) {
	const t = useT();
	return (
		<div className="auth-screen relative min-h-svh">
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 overflow-hidden lg:fixed lg:inset-0"
			>
				<DitherLogo />
			</div>
			<main className="relative flex min-h-svh min-w-0 flex-col gap-4 px-4 pt-52 pb-4 sm:pt-60 md:pt-80 lg:w-1/2 lg:px-14 lg:pt-24 lg:pb-8">
				<div className="m-auto flex w-full max-w-sm flex-col gap-6 max-lg:mt-0">
					<header className="min-w-0">
						{server && (
							<p className="mb-1 text-sm break-words text-muted-foreground">
								{server}
							</p>
						)}
						<div className="flex items-center gap-2 text-2xl">
							<h1 className="font-heading text-2xl font-medium text-balance">
								{title ?? t("Sign in to Incus")}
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
								<p>
									{t(
										"Token refused? Trust that computer's certificate on the server with incus config trust add-certificate.",
									)}
								</p>
							</Info>
						</div>
						{lead && (
							<p className="mt-1.5 text-sm leading-6 text-muted-foreground">
								{lead}
							</p>
						)}
					</header>
					{children}
					{other && <div className="auth-other">{other}</div>}
				</div>
				<div className="w-full max-w-64 max-lg:mx-auto lg:absolute lg:top-8 lg:left-14">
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
