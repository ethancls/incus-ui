// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { Select } from "@/layout/controls";
import { DownloadIcon, LogsIcon } from "@/layout/icons";
import { Empty } from "@/monitoring/panels";
import { instancePath, lastSegment, list } from "./api.ts";
import { readText } from "./console.tsx";
import { useInstance } from "./context.ts";
import { Failure, Lines } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

/** The end of a log is what matters, and a huge one would freeze the page. */
const SHOWN = 500_000;

export function LogsView({
	instance,
}: {
	instance: { project: string; name: string };
}) {
	const index = instancePath(instance, "/logs");
	const logs = useLoad(`${index}:${instance.name}`, async (signal) => {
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
		<div className="space-y-3">
			<div className="flex items-center gap-2">
				<div className="min-w-0 max-w-md flex-1">
					<Select
						label="Log file"
						value={selected}
						onChange={setChosen}
						options={logs.data.map((log) => ({
							value: log,
							label: lastSegment(log),
						}))}
					/>
				</div>
				<a
					className="control ml-auto"
					href={path}
					download={lastSegment(selected)}
				>
					<DownloadIcon className="size-4 text-primary" />
					Download
				</a>
			</div>
			{content.error && <Failure>{content.error}</Failure>}
			{content.data === undefined && !content.error && <Lines />}
			{content.data === "" && <Empty icon={LogsIcon}>This log is empty</Empty>}
			{content.data && <pre className="log">{content.data.slice(-SHOWN)}</pre>}
		</div>
	);
}

export function InstanceLogs() {
	const { instance } = useInstance();
	return <LogsView instance={instance} />;
}
