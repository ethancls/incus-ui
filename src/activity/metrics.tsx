// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { formatDateTime, useT } from "@/i18n";
import { Drawer } from "@/layout/controls";
import { tones } from "@/layout/json";
import { BusyLabel } from "@/layout/spinner";
import { MetricsForbidden, readMetrics } from "./history-api.ts";
import { message } from "./job.ts";

const sample = /^([a-zA-Z_:][\w:]*)(?:(\{)(.*)(\}))?(\s+)(\S.*)$/;
const pair = /([a-zA-Z_]\w*)(=)("(?:\\.|[^"\\])*")|([^a-zA-Z_]+)/g;

/** One line of the Prometheus text format, in the colours of JSON. */
function MetricLine({ line }: { line: string }) {
	if (line.startsWith("#")) return <span className={tones.mark}>{line}</span>;
	const match = line.match(sample);
	if (!match) return <>{line}</>;
	const [, name, open, labels = "", close, space, value] = match;
	return (
		<>
			<span className={tones.key}>{name}</span>
			{open && <span className={tones.bracket}>{open}</span>}
			{[...labels.matchAll(pair)].map(([text, key, equals, word]) =>
				key ? (
					<span key={key}>
						<span className={tones.literal}>{key}</span>
						<span className={tones.mark}>{equals}</span>
						<span className={tones.string}>{word}</span>
					</span>
				) : (
					text
				),
			)}
			{close && <span className={tones.bracket}>{close}</span>}
			{space}
			<span className={tones.number}>{value}</span>
		</>
	);
}

export function MetricsText({ text }: { text: string }) {
	return (
		<pre className="font-mono text-[13px] leading-5 whitespace-pre-wrap [overflow-wrap:anywhere]">
			{text
				.trimEnd()
				.split("\n")
				.map((line, index) => (
					<span
						// biome-ignore lint/suspicious/noArrayIndexKey: a line has no other name.
						key={index}
						className={`block pl-[2ch] -indent-[2ch] ${
							line.startsWith("# HELP") && index ? "mt-4" : ""
						}`}
					>
						<MetricLine line={line} />
					</span>
				))}
		</pre>
	);
}

/** Reads what Incus measures once, on demand. */
export function CurrentMetrics() {
	const t = useT();
	const [read, setRead] = useState<{ text: string; at: number }>();
	const [open, setOpen] = useState(false);
	const [busy, setBusy] = useState(false);
	const [failure, setFailure] = useState<{ text: string; alert: boolean }>();
	const load = async () => {
		setBusy(true);
		setFailure(undefined);
		try {
			setRead({ text: await readMetrics(), at: Date.now() });
			setOpen(true);
		} catch (cause) {
			setFailure(
				cause instanceof MetricsForbidden
					? {
							text: t(
								"This session's certificate is not a metrics certificate. Create one under Access to read the metrics.",
							),
							alert: false,
						}
					: { text: message(cause), alert: true },
			);
		}
		setBusy(false);
	};
	return (
		<section className="card flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
			<div className="min-w-0 flex-[1_1_20rem]">
				<h2 className="leading-5 font-medium">{t("Metrics")}</h2>
				<p className="mt-1 text-muted-foreground">
					{t(
						"One reading of /1.0/metrics when you press, not a live view. Prometheus takes the same one every 15 seconds.",
					)}
				</p>
				{failure && (
					<p
						role={failure.alert ? "alert" : undefined}
						className={`mt-2 break-words ${failure.alert ? "text-destructive" : ""}`}
					>
						{failure.text}
					</p>
				)}
			</div>
			<button
				type="button"
				className="control tinted"
				disabled={busy}
				aria-busy={busy}
				onClick={() => void load()}
			>
				<BusyLabel busy={busy}>{t("See current metrics")}</BusyLabel>
			</button>
			<Drawer
				title="Current metrics"
				open={open}
				onClose={() => setOpen(false)}
			>
				{read && (
					<div className="space-y-4">
						<p className="text-[13px] leading-5 text-muted-foreground">
							{t("Read at {time}", {
								time: formatDateTime(read.at, { timeStyle: "medium" }),
							})}
						</p>
						<MetricsText text={read.text} />
					</div>
				)}
			</Drawer>
		</section>
	);
}
