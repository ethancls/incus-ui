// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type FormEvent, Fragment, useState } from "react";
import { useT } from "@/i18n";
import { Copy, Info, Segmented } from "@/layout/controls";
import { BusyLabel } from "@/layout/spinner";

/** How long the access token printed by `incus remote get-client-token` stays valid. */
export type TokenLifetime = "1h" | "8h" | "24h" | "168h";

const lifetimes: readonly { value: TokenLifetime; label: string }[] = [
	{ value: "1h", label: "1 h" },
	{ value: "8h", label: "8 h" },
	{ value: "24h", label: "24 h" },
	{ value: "168h", label: "7 days" },
];

/** Picks the lifetime passed to `get-client-token`, so the token carries it. */
export function TokenLifetimeSelect({
	value,
	onChange,
}: {
	value: TokenLifetime;
	onChange(value: TokenLifetime): void;
}) {
	const t = useT();
	return (
		<div className="flex flex-col gap-2">
			<div className="flex items-center gap-1.5">
				<span className="text-[13px] leading-5 font-medium text-muted-foreground">
					{t("Token lifetime")}
				</span>
				<Info
					about="token lifetime"
					page="authentication/#authentication-tls-jwt"
				>
					<p>
						{t(
							"The command prints a token valid for this time. The browser must sign in again once it expires.",
						)}
					</p>
				</Info>
			</div>
			<Segmented<TokenLifetime>
				label={t("Token lifetime")}
				value={value}
				onChange={onChange}
				choices={lifetimes.map(({ value, label }) => ({
					value,
					label: t(label),
				}))}
				className="auth-duration"
			/>
		</div>
	);
}

/** A command to run elsewhere, copied by pressing it. */
export function Command({ value }: { value: string }) {
	return (
		<div className="auth-command [&_span]:break-normal! [&_span]:wrap-anywhere">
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
