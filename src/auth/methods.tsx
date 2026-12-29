// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useT } from "@/i18n";
import { Announcement, readableMessage } from "@/layout/announcement";
import { CertificateIcon, SignInIcon } from "@/layout/icons";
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
import {
	Command,
	TokenForm,
	type TokenLifetime,
	TokenLifetimeSelect,
} from "./token-form";

/** Prints a token signed by the command line certificate, then trusts that certificate. */
const firstToken = (lifetime: TokenLifetime) =>
	`incus remote get-client-token ${lifetime} && incus config trust add-certificate ~/.config/incus/client.crt`;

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
	const [opening, setOpening] = useState(false);
	const [error, setError] = useState<string>();
	const [tokens, setTokens] = useState(false);
	const [lifetime, setLifetime] = useState<TokenLifetime>("8h");
	const withoutSso =
		session.state === "untrusted" && !session.methods.includes("oidc");
	useEffect(() => {
		if (withoutSso) void supportsAccessToken().then(setTokens);
	}, [withoutSso]);
	useEffect(() => {
		// Coming back with the browser's Back button restores the page as it was left.
		const reset = () => setOpening(false);
		window.addEventListener("pageshow", reset);
		return () => window.removeEventListener("pageshow", reset);
	}, []);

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
	return (
		<AuthScreen
			server={session.state === "untrusted" ? session.title : undefined}
		>
			<div className="flex flex-col gap-6">
				{error ? (
					<Announcement
						title={t("Sign-in failed")}
						message={readableMessage(error)}
					/>
				) : (
					refused && (
						<Announcement
							title={t("Access refused")}
							message={t("Signing in did not give access to this server.")}
						/>
					)
				)}
				{!sso && !certificate && (
					<Announcement
						tone="warning"
						title={t("No sign-in method")}
						message={t("This server offers no method this page can use.")}
					/>
				)}
				{setup && (
					<section className="flex flex-col gap-7">
						<div className="flex flex-col gap-4">
							<div className="flex flex-col gap-2">
								<h2 className="auth-title">
									{t("Single sign-on is not set up.")}
								</h2>
								<p className="auth-prose">
									{t("On the Incus server, as an administrator, run:")}
								</p>
							</div>
							<div className="flex flex-col gap-3">
								<TokenLifetimeSelect value={lifetime} onChange={setLifetime} />
								<Command value={firstToken(lifetime)} />
								<p className="auth-help">
									{t(
										"This gives your command line full access. If its certificate is already trusted, the token still works.",
									)}
								</p>
							</div>
						</div>
						<div className="flex flex-col gap-3">
							<p className="auth-prose">{t("Paste the token it prints:")}</p>
							<TokenForm
								label={t("Access token")}
								action={t("Sign in")}
								submit={signInWithToken}
								done={() =>
									location.assign(
										`/ui${after === "/" ? "/access/settings" : after}`,
									)
								}
							/>
						</div>
					</section>
				)}
				<div className="flex flex-col gap-3">
					{sso && (
						<button
							type="button"
							className="primary w-full"
							disabled={opening}
							aria-busy={opening}
							onClick={() => {
								setOpening(true);
								setError(undefined);
								startSingleSignOn(safeReturn(returnTo)).catch(
									(reason: Error) => {
										setOpening(false);
										setError(reason.message);
									},
								);
							}}
						>
							{opening ? (
								<Spinner size="sm" decorative />
							) : (
								<SignInIcon className="size-4" />
							)}
							{t("Continue with SSO")}
						</button>
					)}
					{certificate && (
						<Link
							to="/auth/tls"
							search={returnTo ? { return: returnTo } : {}}
							className={sso || setup ? "auth-method" : "primary w-full"}
						>
							<CertificateIcon className="size-4" />
							{t("Use a certificate")}
						</Link>
					)}
				</div>
			</div>
		</AuthScreen>
	);
}
