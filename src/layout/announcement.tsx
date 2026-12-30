// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ComponentType, type ReactNode, useId, useState } from "react";
import { translate, useT } from "@/i18n";
import { Glyph } from "./controls";
import { DocsIcon, ErrorIcon, InfoIcon, WarningIcon } from "./icons";

interface AnnouncementProps {
	title: string;
	/** The detail, already made readable. */
	message?: string;
	/** Warning is softer, for a connection that only stopped answering. */
	tone?: "danger" | "warning" | "info";
	icon?: ComponentType<{ className?: string }>;
	/** A thin solid strip spanning the app, with everything but one line folded. */
	flush?: boolean;
	/** A short piece of advice shown under the message. */
	hint?: string;
	/** Raw connection details, folded behind a toggle. */
	details?: ReactNode;
	/** A failure from an action taken on the banner itself. */
	error?: ReactNode;
	/** Where Documentation opens when the message points at the Incus API or certificates. */
	docs?: string;
	actions?: ReactNode;
}

/** A coloured banner with its details and actions beside it. */
export function Announcement({ flush, ...props }: AnnouncementProps) {
	return flush ? <Strip {...props} /> : <Card {...props} />;
}

const stripIcons = {
	danger: ErrorIcon,
	warning: WarningIcon,
	info: InfoIcon,
} as const;

function Strip({
	title,
	message,
	tone = "danger",
	icon,
	hint,
	details,
	error,
	docs,
	actions,
}: Omit<AnnouncementProps, "flush">) {
	const t = useT();
	const Icon = icon ?? stripIcons[tone];
	const panel = useId();
	const [open, setOpen] = useState(false);
	const foldable = !!(message || hint || details || error);
	return (
		<div
			role="alert"
			data-tone={tone}
			data-foldable={foldable ? "" : undefined}
			data-open={open ? "" : undefined}
			className="announcement-strip"
		>
			<div className="announcement-line">
				<div className="announcement-message">
					<Icon className="size-4 shrink-0" />
					<p className="min-w-0 break-words max-sm:line-clamp-2 sm:truncate">
						<span className="font-semibold">{title}</span>
						{error ? (
							<span className="ml-2">{error}</span>
						) : (
							message && <span className="ml-2 max-sm:hidden">{message}</span>
						)}
					</p>
					{foldable && (
						<button
							type="button"
							aria-label={t("Details")}
							aria-expanded={open}
							aria-controls={panel}
							onClick={() => setOpen(!open)}
							className="announcement-toggle"
						>
							<Glyph
								name="down"
								className={`transition-transform duration-150 ${open ? "-rotate-90" : ""}`}
							/>
						</button>
					)}
				</div>
				{(actions || docs) && (
					<div className="announcement-actions">
						{docs && (
							<a
								href={docs}
								target="_blank"
								rel="noreferrer"
								className="control"
							>
								<DocsIcon className="size-4" />
								{t("Documentation")}
								<Glyph name="open" />
							</a>
						)}
						{actions}
					</div>
				)}
			</div>
			{foldable && (
				<div
					id={panel}
					hidden={!open}
					className="max-h-[40svh] overflow-y-auto break-words px-3 pb-2 text-center"
				>
					{message && <p>{message}</p>}
					{error && <p className="mt-1">{error}</p>}
					{hint && <p className="mt-1">{hint}</p>}
					{details && (
						<div className="mt-1">
							<p className="font-medium">{t("Connection details")}</p>
							{details}
						</div>
					)}
				</div>
			)}
		</div>
	);
}

function Card({
	title,
	message,
	tone = "danger",
	icon: Icon = WarningIcon,
	hint,
	details,
	error,
	docs,
	actions,
}: Omit<AnnouncementProps, "flush">) {
	const t = useT();
	const palette = tones[tone];
	return (
		<div
			role="alert"
			data-tone={tone}
			className={`flex w-full flex-wrap items-start gap-x-3 gap-y-2 rounded-xl border px-4 py-3 text-sm ${palette.box}`}
		>
			<Icon className={`mt-0.5 size-4 shrink-0 ${palette.icon}`} />
			<div className="min-w-0 flex-1 basis-64">
				<p className="font-medium text-foreground">{title}</p>
				{message && (
					<p className="mt-0.5 break-words text-muted-foreground">{message}</p>
				)}
				{hint && (
					<p className={`mt-1 break-words text-[13px] ${palette.hint}`}>
						{hint}
					</p>
				)}
				{error && (
					<p className="mt-1 break-words text-[13px] text-destructive">
						{error}
					</p>
				)}
				{details && (
					<details className="group mt-1.5 text-[13px] text-muted-foreground">
						<summary className="flex w-fit cursor-pointer list-none items-center gap-1 rounded-sm outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
							<Glyph
								name="next"
								className="transition-transform duration-150 group-open:rotate-90"
							/>
							{t("Connection details")}
						</summary>
						<div className="mt-1 break-words">{details}</div>
					</details>
				)}
				{docs && (
					<a
						href={docs}
						target="_blank"
						rel="noreferrer"
						className="mt-2 inline-flex items-center gap-1 rounded-sm text-[13px] font-medium text-(--primary-text) outline-none transition-colors duration-150 hover:underline focus-visible:ring-2 focus-visible:ring-ring/60"
					>
						{t("Documentation")}
						<Glyph name="open" />
					</a>
				)}
			</div>
			{actions && (
				<div className="flex shrink-0 flex-wrap items-center justify-end gap-2 max-sm:w-full">
					{actions}
				</div>
			)}
		</div>
	);
}

const tones = {
	danger: {
		box: "border-[color-mix(in_oklab,var(--destructive)_35%,transparent)] bg-[color-mix(in_oklab,var(--destructive)_8%,var(--background))]",
		icon: "text-destructive",
		hint: "text-destructive",
	},
	warning: {
		box: "border-[color-mix(in_oklab,var(--warning)_30%,transparent)] bg-[color-mix(in_oklab,var(--warning)_10%,var(--background))]",
		icon: "text-(--warning)",
		hint: "text-(--warning)",
	},
	info: {
		box: "border-[color-mix(in_oklab,var(--series-2)_35%,transparent)] bg-[color-mix(in_oklab,var(--series-2)_8%,var(--background))]",
		icon: "text-(--series-2-text)",
		hint: "text-(--series-2-text)",
	},
} as const;

/** Turns an Incus or proxy failure into text a person can read at a glance. */
export function readableMessage(message: string): string {
	const text = message.trim();
	if (!text) return "";
	if (/^(?:failed to fetch|load failed|networkerror|fetch failed)$/i.test(text))
		return translate("The server could not be reached.");
	if (/^[[{]/.test(text)) {
		try {
			const parsed: unknown = JSON.parse(text);
			const record =
				parsed && typeof parsed === "object"
					? (parsed as Record<string, unknown>)
					: undefined;
			for (const key of ["error", "message", "detail"]) {
				const value = record?.[key];
				if (typeof value === "string" && value.trim()) return value.trim();
			}
			if (record) return translate("Incus returned an unexpected response.");
		} catch {
			// Not JSON after all, so keep the original message.
		}
	}
	if (/^<(?:!doctype|html)/i.test(text)) {
		const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(text)?.[1]?.trim();
		return title || translate("The server returned an unexpected response.");
	}
	if (
		/\b(?:failed to fetch|load failed|networkerror|network request failed|network connection was lost)\b/i.test(
			text,
		)
	)
		return translate("Server unreachable");
	return text;
}

const certificatePattern =
	/certificate|\bcert\b|\btls\b|\bssl\b|x\.?509|handshake|self[- ]signed|\bpin(?:ned|ning)?\b|unauthori[sz]ed|authenticat|forbidden|permission denied|access denied|\b(?:401|403)\b/i;

const connectionPattern =
	/connection|connections|connecting|\bconnect(?:ed|ing|s)?\b|socket|remote|timeout|timed out|unreachable|refused|resolve|\bdns\b|network|dial|proxy|gateway|\b(?:502|503|504)\b|failed to fetch|load failed/i;

export const documentation = {
	certificates: "https://linuxcontainers.org/incus/docs/main/authentication/",
	api: "https://linuxcontainers.org/incus/docs/main/rest-api/",
} as const;

/** Whether a read failure points at certificates, TLS, authentication or a dead connection. */
export function readErrorHelp(message: string): {
	hint?: string;
	docs?: string;
} {
	if (certificatePattern.test(message)) {
		const hint = /check[^.]*certificate/i.test(message)
			? undefined
			: translate(
					"Check the server certificate and client certificate configuration.",
				);
		return { hint, docs: documentation.certificates };
	}
	if (connectionPattern.test(message)) return { docs: documentation.api };
	return {};
}
