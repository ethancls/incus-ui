// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type FormEvent, Fragment, type ReactNode, useState } from "react";
import { useT } from "@/i18n";
import { Copy, Segmented } from "@/layout/controls";
import { BusyLabel } from "@/layout/spinner";

/** How long the access token printed by `incus remote get-client-token` stays valid. */
type TokenLifetime = "1h" | "8h" | "24h" | "168h";

const lifetimes: readonly { value: TokenLifetime; label: string }[] = [
	{ value: "1h", label: "1 h" },
	{ value: "8h", label: "8 h" },
	{ value: "24h", label: "24 h" },
	{ value: "168h", label: "7 days" },
];

/** A command to run elsewhere, copied by pressing it, with its settings underneath. */
export function Command({
	value,
	children,
}: {
	value: string;
	children?: ReactNode;
}) {
	return (
		<div className="auth-command">
			<div className="auth-command-text [&_span]:break-normal! [&_span]:wrap-anywhere">
				<Copy value={value} mono>
					{/* Lines break between words only, never inside an option such as -out. */}
					{value.split(" ").map((word, index) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: Words keep their place.
						<Fragment key={index}>
							{index > 0 && " "}
							<span className="inline-block">{word}</span>
						</Fragment>
					))}
				</Copy>
			</div>
			{children}
		</div>
	);
}

/** A pasted token and the button that spends it. */
export function TokenForm({
	label,
	action,
	submit,
	done,
}: {
	label: string;
	action: string;
	submit(token: string): Promise<void>;
	done(): void;
}) {
	const [token, setToken] = useState("");
	const [sending, setSending] = useState(false);
	const [error, setError] = useState<string>();
	const send = async (event: FormEvent) => {
		event.preventDefault();
		setSending(true);
		setError(undefined);
		try {
			await submit(token);
			done();
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : String(reason));
			setSending(false);
		}
	};
	return (
		<form className="flex flex-col gap-3" onSubmit={send}>
			<input
				type="password"
				autoComplete="off"
				spellCheck={false}
				className="field-input font-mono"
				aria-label={label}
				placeholder={label}
				value={token}
				onChange={(event) => setToken(event.target.value)}
			/>
			{error && (
				<p
					role="alert"
					className="text-[13px] leading-5 break-words text-destructive"
				>
					{error}
				</p>
			)}
			<button
				type="submit"
				className="primary w-full"
				disabled={sending || !token.trim()}
				aria-busy={sending}
			>
				<BusyLabel busy={sending}>{action}</BusyLabel>
			</button>
		</form>
	);
}

/** Signing in with an access token: run a command, then paste what it prints. */
export function TokenSteps({
	setup = false,
	submit,
	done,
}: {
	/** The first sign-in of a server, which also trusts the command line certificate. */
	setup?: boolean;
	submit(token: string): Promise<void>;
	done(): void;
}) {
	const t = useT();
	const [lifetime, setLifetime] = useState<TokenLifetime>("8h");
	const command = `incus remote get-client-token ${lifetime}`;
	return (
		<ol className="flex flex-col gap-7">
			<li className="flex flex-col gap-3">
				<h2 className="auth-task">
					<span aria-hidden="true" className="auth-number">
						1
					</span>
					{setup
						? t("Run this on the server, as an administrator")
						: t("Run this on a computer that manages the server")}
				</h2>
				<Command
					value={
						setup
							? `${command} && incus config trust add-certificate ~/.config/incus/client.crt`
							: command
					}
				>
					<div className="auth-command-setting">
						<span>{t("Token valid for")}</span>
						<Segmented<TokenLifetime>
							label={t("Token valid for")}
							value={lifetime}
							onChange={setLifetime}
							choices={lifetimes.map(({ value, label }) => ({
								value,
								label: t(label),
							}))}
							className="auth-lifetime"
						/>
					</div>
				</Command>
				{setup && (
					<p className="auth-help">
						{t("This gives that command line full access to the server.")}
					</p>
				)}
			</li>
			<li className="flex flex-col gap-3">
				<h2 className="auth-task">
					<span aria-hidden="true" className="auth-number">
						2
					</span>
					{t("Paste the token it prints")}
				</h2>
				<TokenForm
					label={t("Access token")}
					action={t("Sign in")}
					submit={submit}
					done={done}
				/>
			</li>
		</ol>
	);
}
