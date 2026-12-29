// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { DownloadIcon, LogsIcon } from "@/layout/icons";
import { Empty } from "@/monitoring/panels";
import { instancePath, lastSegment, list } from "./api.ts";
import { readText } from "./console.tsx";
import { useInstance } from "./context.ts";
import { Failure, Lines } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

/** The end of a log is what matters, and a huge one would freeze the page. */
const SHOWN = 500_000;

export function InstanceLogs() {
	const { instance } = useInstance();
	const index = instancePath(instance, "/logs");
	const logs = useLoad(index, async (signal) => {
		const [files, outputs] = await Promise.all([
			list<string>(index, signal),
			// Incus answers "not found" when no command output was ever recorded.
			list<string>(instancePath(instance, "/logs/exec-output"), signal).catch(
				() => [] as string[],
			),
		]);
		return [
			...files
				.map(lastSegment)
				.filter((name) => name !== "exec-output")
				.map((name) => `/logs/${encodeURIComponent(name)}`),
			...outputs.map(
				(url) => `/logs/exec-output/${encodeURIComponent(lastSegment(url))}`,
			),
		];
	});
	const [chosen, setChosen] = useState<string>();
	const selected = chosen ?? logs.data?.[0];
	const path = selected ? instancePath(instance, selected) : "";
	const content = useLoad(path, (signal) =>
		path ? readText(path, signal) : Promise.resolve(""),
	);

	if (logs.error) return <Failure>{logs.error}</Failure>;
	if (!logs.data) return <Lines />;
	if (!selected) return <Empty icon={LogsIcon}>No logs yet</Empty>;
	return (
		<div className="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
			<ul className="flex gap-1 overflow-x-auto text-sm md:flex-col">
				{logs.data.map((log) => (
					<li key={log} className="shrink-0">
						<button
							type="button"
							aria-current={log === selected}
							onClick={() => setChosen(log)}
							className="row flex h-8 w-full items-center px-3 text-left text-muted-foreground aria-[current=true]:bg-muted aria-[current=true]:text-foreground"
						>
							<span className="max-w-64 truncate">{lastSegment(log)}</span>
						</button>
					</li>
				))}
			</ul>
			<div className="min-w-0 space-y-3">
				<div className="flex justify-end gap-2">
					<button
						type="button"
						className="control"
						onClick={() => {
							logs.refresh();
							content.refresh();
						}}
					>
						Reload
					</button>
					<a className="control" href={path} download={lastSegment(selected)}>
						<DownloadIcon className="size-4 text-primary" />
						Download
					</a>
				</div>
				{content.error && <Failure>{content.error}</Failure>}
				{content.data === undefined && !content.error && <Lines />}
				{content.data === "" && (
					<Empty icon={LogsIcon}>This log is empty</Empty>
				)}
				{content.data && (
					<pre className="log">{content.data.slice(-SHOWN)}</pre>
				)}
			</div>
		</div>
	);
}
