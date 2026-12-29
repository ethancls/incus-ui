// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import { useT } from "@/i18n";
import { Glyph, Segmented } from "@/layout/controls";
import { AuthScreen, Unreachable } from "./screen";
import {
	readSession,
	type Session,
	safeReturn,
	signInWithToken,
	supportsAccessToken,
	trustBrowser,
} from "./session";
import { Command, TokenForm } from "./token-form";

const createKey = `openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:secp384r1 -sha384 -days 365 -nodes -subj /CN=incus-ui -addext extendedKeyUsage=clientAuth -keyout incus-ui.key -out incus-ui.crt`;
const bundleKey =
	"openssl pkcs12 -export -inkey incus-ui.key -in incus-ui.crt -out incus-ui.pfx";

type Way = "token" | "certificate";

/** One thing to do, with its commands and remarks each on a line of their own. */
function Step({ title, children }: { title: string; children: ReactNode }) {
	return (
		<li>
			<div className="flex flex-col gap-2">
				<p>{title}</p>
				{children}
			</div>
		</li>
	);
}

export function CertificateSignIn({
	session,
	returnTo,
}: {
	session: Session;
	returnTo?: string;
}) {
	const t = useT();
	const [way, setWay] = useState<Way>("token");
	const [tokens, setTokens] = useState(true);
	const [untrusted, setUntrusted] = useState(false);
	useEffect(() => {
		void supportsAccessToken().then(setTokens);
	}, []);
	const back = (
		<Link
			to="/auth"
			search={returnTo ? { return: returnTo } : {}}
			className="control self-center"
		>
			<Glyph name="back" />
			{t("Sign-in methods")}
		</Link>
	);
	if (session.state !== "untrusted" || !session.methods.includes("tls"))
		return (
			<AuthScreen>
				{session.state === "unreachable" && (
					<Unreachable message={session.message} />
				)}
				{back}
			</AuthScreen>
		);
	const enter = () => location.assign(`/ui${safeReturn(returnTo)}`);
	const shown = tokens ? way : "certificate";
	const recheck = async () => {
		setUntrusted(false);
		if ((await readSession()).state === "trusted") enter();
		else setUntrusted(true);
	};
	return (
		<AuthScreen server={session.title}>
			{tokens && (
				<Segmented<Way>
					label={t("Sign-in method")}
					value={way}
					onChange={setWay}
					choices={[
						{ value: "token", label: t("Access token") },
						{ value: "certificate", label: t("Browser certificate") },
					]}
				/>
			)}
			{shown === "token" ? (
				<section className="flex flex-col gap-3 text-sm">
					<p>{t("On a computer that already has access, run:")}</p>
					<Command value="incus remote get-client-token 8h" />
					<TokenForm
						label={t("Access token")}
						action={t("Sign in")}
						busy={t("Signing in…")}
						submit={signInWithToken}
						done={enter}
					/>
					<p className="text-muted-foreground">
						{t("This browser stays signed in until the token expires.")}
					</p>
				</section>
			) : (
				<section className="flex flex-col gap-3 text-sm">
					<p className="text-muted-foreground">
						{t(
							"Only works when the browser connects straight to Incus, without a proxy that ends TLS.",
						)}
					</p>
					<ol className="flex list-decimal flex-col gap-6 pl-5 marker:text-muted-foreground">
						<Step title={t("Create a certificate on your computer.")}>
							<Command value={createKey} />
						</Step>
						<Step title={t("Bundle it for the browser.")}>
							<Command value={bundleKey} />
							<p className="text-muted-foreground">
								{t("On macOS, run this instead:")}
							</p>
							<Command
								value={bundleKey.replace("-export", "-export -legacy")}
							/>
						</Step>
						<Step title={t("Import incus-ui.pfx into the browser.")}>
							<p className="text-muted-foreground">
								{t("Then restart the browser.")}
							</p>
						</Step>
						<Step title={t("Trust it from the server:")}>
							<Command value="incus config trust add-certificate incus-ui.crt" />
							<p className="text-muted-foreground">
								{t("Or paste a trust token.")}
								<br />
								{t("It works once, even if this fails.")}
							</p>
							<TokenForm
								label={t("Trust token")}
								action={t("Trust this browser")}
								busy={t("Adding…")}
								submit={trustBrowser}
								done={enter}
							/>
						</Step>
					</ol>
					{untrusted && (
						<p role="alert" className="text-destructive">
							{t("This browser is not trusted yet.")}
						</p>
					)}
					<button
						type="button"
						className="control justify-center"
						onClick={recheck}
					>
						{t("Check again")}
					</button>
				</section>
			)}
			{back}
		</AuthScreen>
	);
}
