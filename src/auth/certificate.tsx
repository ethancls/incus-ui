// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import { useT } from "@/i18n";
import { Glyph, Info, Segmented } from "@/layout/controls";
import { CheckMarkIcon } from "@/layout/icons";
import { AuthScreen, Unreachable } from "./screen";
import {
	readSession,
	type Session,
	safeReturn,
	signInWithToken,
	supportsAccessToken,
	trustBrowser,
} from "./session";
import {
	Command,
	TokenForm,
	type TokenLifetime,
	TokenLifetimeSelect,
} from "./token-form";

const createKey = `openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:secp384r1 -sha384 -days 365 -nodes -subj /CN=incus-ui -addext extendedKeyUsage=clientAuth -keyout incus-ui.key -out incus-ui.crt`;
const bundleKey =
	"openssl pkcs12 -export -inkey incus-ui.key -in incus-ui.crt -out incus-ui.pfx";

type Way = "token" | "certificate";

interface WizardStep {
	title: string;
	body: ReactNode;
	info?: ReactNode;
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
	const [lifetime, setLifetime] = useState<TokenLifetime>("8h");
	const [step, setStep] = useState(0);
	const [untrusted, setUntrusted] = useState(false);
	useEffect(() => {
		void supportsAccessToken().then(setTokens);
	}, []);
	const back = (
		<Link
			to="/auth"
			search={returnTo ? { return: returnTo } : {}}
			className="auth-back"
		>
			<Glyph name="back" />
			{t("Back")}
		</Link>
	);
	if (session.state !== "untrusted" || !session.methods.includes("tls"))
		return (
			<AuthScreen back={back}>
				{session.state === "unreachable" && (
					<Unreachable message={session.message} />
				)}
			</AuthScreen>
		);
	const enter = () => location.assign(`/ui${safeReturn(returnTo)}`);
	const shown = tokens ? way : "certificate";
	const recheck = async () => {
		setUntrusted(false);
		if ((await readSession()).state === "trusted") enter();
		else setUntrusted(true);
	};
	const move = (next: number) => {
		setUntrusted(false);
		setStep(next);
	};
	const steps: WizardStep[] = [
		{
			title: t("Create a certificate on your computer."),
			body: <Command value={createKey} />,
		},
		{
			title: t("Bundle it for the browser."),
			body: (
				<>
					<Command value={bundleKey} />
					<p className="text-muted-foreground">
						{t("On macOS, run this instead:")}
					</p>
					<Command value={bundleKey.replace("-export", "-export -legacy")} />
				</>
			),
		},
		{
			title: t("Import incus-ui.pfx into the browser."),
			info: (
				<Info about="importing a browser certificate" page="authentication/">
					<p>
						{t(
							"Chrome and Edge: Settings → Privacy and security → Security → Manage certificates → Import.",
						)}
					</p>
					<p>
						{t(
							"Firefox: Settings → Privacy & Security → Certificates → View Certificates → Import.",
						)}
					</p>
					<p>
						{t(
							"The password is the one chosen when bundling the file, empty if none.",
						)}
					</p>
				</Info>
			),
			body: (
				<p className="text-muted-foreground">
					{t("Then restart the browser.")}
				</p>
			),
		},
		{
			title: t("Trust it from the server."),
			body: (
				<>
					<Command value="incus config trust add-certificate incus-ui.crt" />
					<p className="text-muted-foreground">
						{t("Or paste a trust token.")}
					</p>
					<p className="text-muted-foreground">
						{t("It works once, even if this fails.")}
					</p>
					<TokenForm
						label={t("Trust token")}
						action={t("Trust this browser")}
						busy={t("Adding…")}
						submit={trustBrowser}
						done={enter}
					/>
					{untrusted && (
						<div role="alert" className="flex flex-col gap-1">
							<p className="text-destructive">
								{t("This browser is not trusted yet.")}
							</p>
							<p className="text-xs text-muted-foreground">
								{t(
									"Only works when the browser connects straight to Incus, without a proxy that ends TLS.",
								)}
							</p>
						</div>
					)}
				</>
			),
		},
	];
	const active = Math.min(step, steps.length - 1);
	const current = steps[active];
	const last = active === steps.length - 1;
	return (
		<AuthScreen server={session.title} back={back}>
			<div className="flex flex-col gap-4">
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
						<div className="flex flex-col gap-3">
							<p>{t("On the Incus server, run:")}</p>
							<TokenLifetimeSelect value={lifetime} onChange={setLifetime} />
							<Command value={`incus remote get-client-token ${lifetime}`} />
						</div>
						<TokenForm
							label={t("Access token")}
							action={t("Sign in")}
							busy={t("Signing in…")}
							submit={signInWithToken}
							done={enter}
						/>
					</section>
				) : (
					<section className="flex flex-col gap-3 text-sm">
						<div className="flex flex-col gap-3">
							<ol className="auth-steps" aria-label={t("Steps")}>
								{steps.map((item, index) => (
									<li
										key={item.title}
										className="auth-step"
										data-state={
											index < active
												? "done"
												: index === active
													? "current"
													: "upcoming"
										}
									>
										<button
											type="button"
											className="auth-step-button"
											aria-current={index === active ? "step" : undefined}
											aria-label={`${t("Step {step} of {total}", {
												step: index + 1,
												total: steps.length,
											})}: ${item.title}`}
											onClick={() => move(index)}
										>
											<span className="auth-step-dot" aria-hidden="true">
												{index < active ? (
													<CheckMarkIcon className="size-3.5" />
												) : (
													index + 1
												)}
											</span>
										</button>
										{index < steps.length - 1 && (
											<span className="auth-step-line" aria-hidden="true" />
										)}
									</li>
								))}
							</ol>
							<div className="flex flex-col gap-2">
								<div className="flex items-center gap-1.5">
									<h2 className="text-sm font-medium text-foreground">
										{current.title}
									</h2>
									{current.info}
								</div>
								{current.body}
							</div>
						</div>
						<div className="flex items-center justify-between gap-3">
							{active > 0 ? (
								<button
									type="button"
									className="control justify-center"
									onClick={() => move(active - 1)}
								>
									<Glyph name="back" />
									{t("Previous")}
								</button>
							) : (
								<span />
							)}
							{last ? (
								<button
									type="button"
									className="control justify-center"
									onClick={() => void recheck()}
								>
									{t("Check again")}
								</button>
							) : (
								<button
									type="button"
									className="primary"
									onClick={() => move(active + 1)}
								>
									{t("Next")}
									<Glyph name="next" />
								</button>
							)}
						</div>
					</section>
				)}
			</div>
		</AuthScreen>
	);
}
