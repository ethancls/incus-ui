// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useT } from "@/i18n";
import { Announcement, readableMessage } from "@/layout/announcement";
import { CertificateIcon, SignInIcon } from "@/layout/icons";
import { getPreference } from "@/layout/preferences";
import { Spinner } from "@/layout/spinner";
import { AuthScreen, Unreachable } from "./screen";
import {
	type Session,
	safeReturn,
	signInWithToken,
	signOut,
	startSingleSignOn,
	supportsAccessToken,
} from "./session";
import { TokenSteps } from "./token-form";

/** Marks the way this browser last got in. */
function LastUsed({ method }: { method: "oidc" | "tls" }) {
	const t = useT();
	if (getPreference("signIn") !== method) return null;
	return (
		<span className="absolute right-2 rounded-full bg-[color-mix(in_srgb,var(--primary)_16%,transparent)] px-2 py-0.5 text-[11px] leading-4 font-medium text-(--primary)">
			{t("Last used")}
		</span>
	);
}

/** Starts single sign-on, spinning until the provider's page replaces this one. */
export function SsoButton({
	returnTo,
	className,
}: {
	returnTo?: string;
	className: string;
}) {
	const t = useT();
	const [opening, setOpening] = useState(false);
	const [error, setError] = useState<string>();
	useEffect(() => {
		// Coming back with the browser's Back button restores the page as it was left.
		const reset = () => setOpening(false);
		window.addEventListener("pageshow", reset);
		return () => window.removeEventListener("pageshow", reset);
	}, []);
	return (
		<>
			{error && (
				<Announcement
					title={t("Sign-in failed")}
					message={readableMessage(error)}
				/>
			)}
			<button
				type="button"
				className={`relative ${className}`}
				disabled={opening}
				aria-busy={opening}
				onClick={() => {
					setOpening(true);
					setError(undefined);
					startSingleSignOn(safeReturn(returnTo)).catch((reason: Error) => {
						setOpening(false);
						setError(reason.message);
					});
				}}
			>
				{opening ? (
					<Spinner size="sm" decorative />
				) : (
					<SignInIcon className="size-4" />
				)}
				{t("Continue with SSO")}
				<LastUsed method="oidc" />
			</button>
		</>
	);
}

export function SignInMethods({
	session,
	returnTo,
	refused,
}: {
	session: Session;
	returnTo?: string;
	refused?: boolean;
}) {
	const t = useT();
	const [error, setError] = useState<string>();
	const [tokens, setTokens] = useState(false);
	const withoutSso =
		session.state === "untrusted" && !session.methods.includes("oidc");
	useEffect(() => {
		if (withoutSso) void supportsAccessToken().then(setTokens);
	}, [withoutSso]);

	if (session.state === "unreachable")
		return (
			<AuthScreen>
				<Unreachable message={session.message} />
			</AuthScreen>
		);
	if (session.state === "refused")
		return (
			<AuthScreen>
				<Announcement
					title={t("Access refused")}
					message={t("You are signed in, but this server gives you no access.")}
					hint={t(
						"Your account may be in no group this server knows, or the provider leaves groups out of the access token.",
					)}
					error={error}
					actions={
						<button
							type="button"
							className="control"
							onClick={() =>
								signOut().catch((reason: Error) => setError(reason.message))
							}
						>
							{t("Sign out")}
						</button>
					}
				/>
			</AuthScreen>
		);
	const methods = session.state === "untrusted" ? session.methods : [];
	const sso = methods.includes("oidc");
	const certificate = methods.includes("tls");
	// Without single sign-on an administrator starts here, and goes on to set it up.
	const setup = certificate && !sso && tokens;
	const after = safeReturn(returnTo);
	const certificateLink = (className: string) => (
		<Link
			to="/auth/tls"
			search={returnTo ? { return: returnTo } : {}}
			className={`relative ${className}`}
		>
			<CertificateIcon className="size-4" />
			{t("Use a certificate")}
			<LastUsed method="tls" />
		</Link>
	);
	return (
		<AuthScreen
			server={session.state === "untrusted" ? session.title : undefined}
			title={setup ? t("Set up single sign-on") : undefined}
			lead={setup ? t("First sign in as an administrator.") : undefined}
			other={certificate && (sso || setup) && certificateLink("auth-method")}
		>
			<div className="flex flex-col gap-4">
				{refused && (
					<Announcement
						title={t("Access refused")}
						message={t("Signing in did not give access to this server.")}
					/>
				)}
				{!sso && !certificate && (
					<Announcement
						tone="warning"
						title={t("No sign-in method")}
						message={t("This server offers no method this page can use.")}
					/>
				)}
				{setup && (
					<TokenSteps
						setup
						done={() =>
							location.assign(
								`/ui${after === "/" ? "/access/settings" : after}`,
							)
						}
						submit={signInWithToken}
					/>
				)}
				{sso && <SsoButton returnTo={returnTo} className="primary w-full" />}
				{certificate && !sso && !setup && certificateLink("primary w-full")}
			</div>
		</AuthScreen>
	);
}
