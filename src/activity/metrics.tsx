// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { formatDateTime, useT } from "@/i18n";
import { Drawer } from "@/layout/controls";
import { tones } from "@/layout/json";
import { BusyLabel } from "@/layout/spinner";
import { notifyFailure } from "@/layout/toast";
import { readMetrics } from "./history-api.ts";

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
	const load = async () => {
		setBusy(true);
		try {
			setRead({ text: await readMetrics(), at: Date.now() });
			setOpen(true);
		} catch (cause) {
			notifyFailure(t("Could not read the metrics"), cause);
		}
		setBusy(false);
	};
	return (
		<section className="card flex items-center gap-4 p-4">
			<h2 className="min-w-0 flex-1 leading-5 font-medium">{t("Metrics")}</h2>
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
