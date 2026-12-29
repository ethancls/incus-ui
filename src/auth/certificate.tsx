// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import { useT } from "@/i18n";
import { Glyph, Info, Segmented } from "@/layout/controls";
import { CheckMarkIcon, SignInIcon } from "@/layout/icons";
import { SsoButton } from "./methods";
import { AuthScreen, Unreachable } from "./screen";
import {
	readSession,
	type Session,
	safeReturn,
	signInWithToken,
	supportsAccessToken,
	trustBrowser,
} from "./session";
import { Command, TokenForm, TokenSteps } from "./token-form";

const createKey = `openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:secp384r1 -sha384 -days 365 -nodes -subj /CN=incus-ui -addext extendedKeyUsage=clientAuth -keyout incus-ui.key -out incus-ui.crt`;
const bundleKey =
	"openssl pkcs12 -export -inkey incus-ui.key -in incus-ui.crt -out incus-ui.pfx";

type Way = "token" | "certificate";
type System = "other" | "mac";

interface WizardStep {
	title: string;
	text: string;
	body?: ReactNode;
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
	const [system, setSystem] = useState<System>(() =>
		navigator.userAgent.includes("Mac") ? "mac" : "other",
	);
	const [step, setStep] = useState(0);
	const [withToken, setWithToken] = useState(false);
	const [untrusted, setUntrusted] = useState(false);
	useEffect(() => {
		void supportsAccessToken().then(setTokens);
	}, []);
	if (session.state !== "untrusted" || !session.methods.includes("tls"))
		return (
			<AuthScreen>
				{session.state === "unreachable" && (
					<Unreachable message={session.message} />
				)}
				<Link
					to="/auth"
					search={returnTo ? { return: returnTo } : {}}
					className="primary w-full"
				>
					<SignInIcon className="size-4" />
					{t("Sign in")}
				</Link>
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
			title: t("Create a certificate"),
			text: t("Run this on your computer."),
			body: <Command value={createKey} />,
		},
		{
			title: t("Package it for the browser"),
			text: t("Run this in the same folder. The password can stay empty."),
			body: (
				<Command
					value={
						system === "mac"
							? bundleKey.replace("-export", "-export -legacy")
							: bundleKey
					}
				>
					<div className="auth-command-setting">
						<span>{t("Your system")}</span>
						<Segmented<System>
							label={t("Your system")}
							value={system}
							onChange={setSystem}
							choices={[
								{ value: "other", label: "Linux, Windows" },
								{ value: "mac", label: "macOS" },
							]}
							className="auth-lifetime"
						/>
					</div>
				</Command>
			),
		},
		{
			title: t("Import it into the browser"),
			text: t("Import incus-ui.pfx, then restart the browser."),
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
		},
		{
			title: t("Trust it on the server"),
			text: withToken
				? t("Get a trust token on the server, then paste it. It works once.")
				: t("Run this on the server, in the folder holding incus-ui.crt."),
			body: (
				<>
					{withToken ? (
						<>
							<Command value="incus config trust add incus-ui" />
							<TokenForm
								label={t("Trust token")}
								action={t("Trust this browser")}
								submit={trustBrowser}
								done={enter}
							/>
						</>
					) : (
						<Command value="incus config trust add-certificate incus-ui.crt" />
					)}
					<button
						type="button"
						className="auth-switch"
						onClick={() => {
							setUntrusted(false);
							setWithToken(!withToken);
						}}
					>
						{withToken
							? t("Use the certificate file instead")
							: t("Use a trust token instead")}
					</button>
					{untrusted && (
						<p role="alert" className="text-sm leading-6 text-destructive">
							{t("This browser is not trusted yet.")}
						</p>
					)}
				</>
			),
		},
	];
	const active = Math.min(step, steps.length - 1);
	const current = steps[active];
	const last = active === steps.length - 1;
	const sso = session.methods.includes("oidc");
	return (
		<AuthScreen
			server={session.title}
			title={t("Sign in with a certificate")}
			lead={t("For administrators who use the incus command.")}
			other={
				sso ? (
					<SsoButton returnTo={returnTo} className="auth-method" />
				) : (
					tokens && (
						<Link
							to="/auth"
							search={returnTo ? { return: returnTo } : {}}
							className="auth-method"
						>
							<SignInIcon className="size-4" />
							{t("Set up single sign-on")}
						</Link>
					)
				)
			}
		>
			<div className="auth-ways">
				{tokens && (
					<Segmented<Way>
						label={t("Sign-in method")}
						value={way}
						onChange={setWay}
						choices={[
							{ value: "token", label: t("Access token") },
							{ value: "certificate", label: t("Browser certificate") },
						]}
						className="mt-0"
					/>
				)}
				{shown === "token" ? (
					<TokenSteps submit={signInWithToken} done={enter} />
				) : (
					<section className="flex flex-1 flex-col gap-5">
						{active === 0 && (
							<p className="auth-note">
								{t(
									"Works only if the browser connects straight to Incus, without a proxy.",
								)}
								{tokens && (
									<button
										type="button"
										className="auth-switch"
										onClick={() => setWay("token")}
									>
										{t("An access token works everywhere")}
									</button>
								)}
							</p>
						)}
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
						<div className="flex flex-col gap-3">
							<div>
								<div className="flex items-center gap-2">
									<h2 className="auth-title">{current.title}</h2>
									{current.info}
								</div>
								<p className="auth-help">{current.text}</p>
							</div>
							{current.body}
						</div>
						<div className="auth-footer">
							{active > 0 ? (
								<button
									type="button"
									className="control"
									onClick={() => move(active - 1)}
								>
									<Glyph name="back" />
									{t("Previous")}
								</button>
							) : (
								<span />
							)}
							{!last ? (
								<button
									type="button"
									className="primary"
									onClick={() => move(active + 1)}
								>
									{t("Next")}
									<Glyph name="next" />
								</button>
							) : (
								!withToken && (
									<button
										type="button"
										className="primary"
										onClick={() => void recheck()}
									>
										{t("Check and sign in")}
									</button>
								)
							)}
						</div>
					</section>
				)}
			</div>
		</AuthScreen>
	);
}
