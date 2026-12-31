// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ReactNode } from "react";
import { translate, useT } from "@/i18n";
import { Copy } from "@/layout/controls";
import { JsonText } from "@/layout/json";
import { Failure } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

/** Incus checks this header first, so this refusal says nothing about the connection itself. */
const UPGRADE_REFUSAL = "Missing or invalid upgrade header";

interface Answer {
	accepted: boolean;
	status: number;
	reason?: string;
}

/** Asks for a connection a browser cannot upgrade, and keeps what Incus says. */
export async function ask(
	url: string,
	body: unknown,
	signal: AbortSignal,
): Promise<Answer> {
	const response = await fetch(url, {
		credentials: "include",
		cache: "no-store",
		signal,
		...(body !== undefined && {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		}),
	});
	const { status } = response;
	if (response.ok) return { accepted: true, status };
	const reason = (await response.json().catch(() => undefined))?.error;
	if (reason === UPGRADE_REFUSAL) return { accepted: false, status, reason };
	throw new Error(
		reason
			? translate("Incus answered {status}: {reason}", { status, reason })
			: translate("Incus answered {status}.", { status }),
	);
}

export function Outcome({
	answer,
	error,
}: {
	answer?: Answer;
	error?: string;
}) {
	const t = useT();
	if (error) return <Failure>{error}</Failure>;
	if (!answer) return null;
	return (
		<output className="block text-[13px] break-words text-muted-foreground">
			{answer.accepted
				? t("Incus accepted the connection.")
				: t(
						"Not verified: a browser cannot open this connection. Incus answered {status}: {reason}",
						{ status: answer.status, reason: answer.reason },
					)}
		</output>
	);
}

export function Detail({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		<div>
			<p className="text-[13px] text-muted-foreground">{label}</p>
			<div className="mt-1 flex flex-wrap gap-2">{children}</div>
		</div>
	);
}

/** What a client needs to open the connection, in the order it is needed. */
export function ConnectionDetails({
	url,
	protocol,
	command,
	body,
	children,
}: {
	url: string;
	protocol: "nbd" | "tcp";
	command: string;
	body?: unknown;
	children?: ReactNode;
}) {
	const t = useT();
	return (
		<>
			<Detail label={t("Command")}>
				<Copy value={command} />
			</Detail>
			<Detail label={t("Connection")}>
				<Copy value={`${window.location.origin}${url}`} />
			</Detail>
			<Detail label={t("Required header")}>
				<Copy value={`Upgrade: ${protocol}`} />
			</Detail>
			{body !== undefined && (
				<Detail label={t("Request body")}>
					<Copy mono value={JSON.stringify(body)}>
						<JsonText text={JSON.stringify(body)} />
					</Copy>
				</Detail>
			)}
			{children}
		</>
	);
}

/** The details, with Incus's answer to a plain request for them. */
export function CheckedConnection(
	props: Omit<Parameters<typeof ConnectionDetails>[0], "body">,
) {
	const { data, error } = useLoad(props.url, (signal) =>
		ask(props.url, undefined, signal),
	);
	return (
		<div className="space-y-4 text-sm">
			<ConnectionDetails {...props} />
			<Outcome answer={data} error={error} />
		</div>
	);
}
