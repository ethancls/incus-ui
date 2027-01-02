// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useT } from "@/i18n";
import { DownloadIcon, FileIcon } from "@/layout/icons";
import { Empty } from "@/monitoring/panels";
import { useBlobUrl } from "./blob-url.ts";
import { Frame, useFile } from "./frame.tsx";
import type { OpenedAs } from "./open.ts";
import { nameOf } from "./source.ts";

/** A sound or a film, which the browser reads as it plays. */
export function MediaFile({
	opened: { stat, media },
	onFail,
}: {
	opened: OpenedAs<"media">;
	onFail(): void;
}) {
	const { source, file } = useFile();
	const Player = media;
	return (
		<Frame stat={stat}>
			<div className="grid size-full place-items-center p-4">
				<Player
					controls
					playsInline
					preload="metadata"
					aria-label={nameOf(file)}
					src={source.url(stat.path)}
					onError={onFail}
					className={
						media === "audio"
							? "w-full max-w-xl"
							: "max-h-full max-w-full rounded-lg"
					}
				/>
			</div>
		</Frame>
	);
}

/** A document, in the reader of the browser where it has one. */
export function PdfFile({
	opened: { stat, blob },
}: {
	opened: OpenedAs<"pdf">;
}) {
	const t = useT();
	const { source, file } = useFile();
	const url = useBlobUrl(blob);
	return (
		<Frame stat={stat} facts={["PDF"]}>
			{navigator.pdfViewerEnabled ? (
				url && (
					<iframe
						title={nameOf(file)}
						src={url}
						className="size-full border-0"
					/>
				)
			) : (
				<div className="grid size-full place-items-center">
					<Empty
						icon={FileIcon}
						action={
							<a
								className="control"
								href={source.url(stat.path)}
								download={nameOf(file)}
							>
								<DownloadIcon className="size-4 text-muted-foreground" />
								{t("Download")}
							</a>
						}
					>
						{t("This browser has no PDF reader")}
					</Empty>
				</div>
			)}
		</Frame>
	);
}
