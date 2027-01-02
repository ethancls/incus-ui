// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { openSearchPanel } from "@codemirror/search";
import type { EditorView } from "@codemirror/view";
import { useRef, useState } from "react";
import { useT } from "@/i18n";
import { Failure, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { Segmented } from "@/layout/controls";
import { SearchIcon, WrapIcon } from "@/layout/icons";
import { formatBytes } from "@/monitoring/format";
import { CodeEditor, useWrap } from "./code-editor.tsx";
import { Frame, useFile } from "./frame.tsx";
import { languageOf } from "./languages.ts";
import { type OpenedAs, PART } from "./open.ts";
import { nameOf, readBytes } from "./source.ts";

/** A text too long to hold: one part at a time, from its start or its end. */
export default function LongFile({ opened }: { opened: OpenedAs<"long"> }) {
	const t = useT();
	const { source, file } = useFile();
	const { stat, format } = opened;
	const [from, setFrom] = useState(0);
	const [wrap, toggleWrap] = useWrap();
	const view = useRef<EditorView>(undefined);
	// Whole pairs of bytes, for the encodings that write a letter on two.
	const last = Math.floor((stat.size - PART) / 2) * 2;
	const { data, error } = useLoad(
		`${source.key}:${stat.path}@${from}`,
		async (signal) => {
			const { bytes } = await readBytes(source, stat.path, from, PART, signal);
			const text = new TextDecoder(format.encoding).decode(bytes, {
				stream: true,
			});
			// A part that starts inside a line starts at the next one.
			return from ? text.slice(text.indexOf("\n") + 1) : text;
		},
	);
	return (
		<Frame
			stat={stat}
			facts={[languageOf(file, "")?.name, t("Read-only")]}
			actions={[
				{
					label: "Search",
					icon: SearchIcon,
					onSelect: () => view.current && openSearchPanel(view.current),
				},
				{
					label: "Wrap lines",
					icon: WrapIcon,
					pressed: wrap,
					onSelect: toggleWrap,
				},
			]}
			tools={
				<div className="file-tools">
					<Segmented
						label={t("Part of the file")}
						value={from === 0 ? "start" : from === last ? "end" : ""}
						onChange={(next) => setFrom(next === "start" ? 0 : last)}
						choices={[
							{ value: "start", label: t("Beginning") },
							{ value: "end", label: t("End") },
						]}
						className="mt-0! w-36 shrink-0"
					/>
					<button
						type="button"
						className="control"
						disabled={from === 0}
						onClick={() => setFrom(Math.max(0, from - PART))}
					>
						{t("Previous")}
					</button>
					<button
						type="button"
						className="control"
						disabled={from === last}
						onClick={() => setFrom(Math.min(last, from + PART))}
					>
						{t("Next")}
					</button>
					<span className="text-[13px] text-muted-foreground tabular-nums">
						{t("{from} to {to}", {
							from: formatBytes(from),
							to: formatBytes(from + PART),
						})}
					</span>
				</div>
			}
		>
			{error ? (
				<div className="p-4">
					<Failure>{error}</Failure>
				</div>
			) : data === undefined ? (
				<div className="px-4">
					<Lines />
				</div>
			) : (
				<CodeEditor
					key={from}
					path={file}
					text={data}
					label={t("Content of {name}", { name: nameOf(file) })}
					readOnly
					wrap={wrap}
					onReady={(editor) => {
						view.current = editor;
					}}
				/>
			)}
		</Frame>
	);
}
