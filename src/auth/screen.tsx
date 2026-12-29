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
	back,
	children,
}: {
	/** The name the server gives itself to visitors. */
	server?: string;
	/** A quiet way back, shown above the title. */
	back?: ReactNode;
	children: ReactNode;
}) {
	const t = useT();
	return (
		<div className="auth-screen relative min-h-svh">
			<div
				aria-hidden="true"
				className="pointer-events-none relative h-52 overflow-hidden sm:h-64 md:h-80 lg:fixed lg:inset-0 lg:h-auto"
			>
				<DitherLogo />
			</div>
			<main className="relative flex min-h-[calc(100svh-13rem)] min-w-0 flex-col gap-6 px-4 py-5 sm:min-h-[calc(100svh-16rem)] md:min-h-[calc(100svh-20rem)] lg:min-h-svh lg:w-1/2 lg:px-14 lg:py-28">
				<div className="m-auto flex w-full max-w-sm flex-col gap-6">
					<div className="flex flex-col gap-3">
						{back}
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
					</div>
					{children}
				</div>
				<div className="w-full max-w-64 max-lg:mx-auto lg:absolute lg:top-12 lg:left-14">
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
