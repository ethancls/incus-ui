// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useSyncExternalStore } from "react";
import { useT } from "@/i18n";
import { DownloadIcon } from "@/layout/icons";
import { formatBytes } from "@/monitoring/format";
import { hexRows } from "./content.ts";
import { Frame, useFile } from "./frame.tsx";
import type { OpenedAs } from "./open.ts";
import { nameOf } from "./source.ts";

const SHOWN = 4096;

const narrow = () => window.matchMedia("(max-width: 39.99rem)");

const watchNarrow = (listener: () => void) => {
	const query = narrow();
	query.addEventListener("change", listener);
	return () => query.removeEventListener("change", listener);
};

/** A file nothing here can read: the start of its bytes, and a way to take it. */
export function BinaryFile({ opened }: { opened: OpenedAs<"binary"> }) {
	const t = useT();
	const { source, file } = useFile();
	const { stat, start } = opened;
	const width = useSyncExternalStore(watchNarrow, () => narrow().matches)
		? 8
		: 16;
	const shown = start.subarray(0, SHOWN);
	return (
		<Frame stat={stat} facts={[t("Binary file")]}>
			<div className="h-full overflow-auto p-3 font-mono text-[13px] leading-5">
				<div className="mb-3 flex flex-wrap items-center justify-between gap-3 font-sans text-sm">
					<p className="text-muted-foreground">
						{stat.size > shown.length
							? t("The first {size} of this file", {
									size: formatBytes(shown.length),
								})
							: t("The bytes of this file")}
					</p>
					<a
						className="control"
						href={source.url(stat.path)}
						download={nameOf(file)}
					>
						<DownloadIcon className="size-4 text-muted-foreground" />
						{t("Download")}
					</a>
				</div>
				<table aria-label={t("Hexadecimal view")} className="hex">
					<tbody>
						{hexRows(shown, width).map(({ offset, hex, text }) => (
							<tr key={offset}>
								<th scope="row">{offset}</th>
								<td>{hex}</td>
								<td>{text}</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</Frame>
	);
}
