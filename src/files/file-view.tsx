// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { lazy, type ReactNode, Suspense, useState } from "react";
import { Failure, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { FileIcon } from "@/layout/icons";
import { Empty } from "@/monitoring/panels";
import { BinaryFile } from "./binary-file.tsx";
import type { Folder, Folders } from "./folders.ts";
import { FileContext, Frame } from "./frame.tsx";
import { MediaFile, PdfFile } from "./media-file.tsx";
import { type Opened, openFile } from "./open.ts";
import type { FileSource, Place } from "./source.ts";

// The editor weighs as much as the rest of a page, so it waits for a text.
const TextFile = lazy(() => import("./text-file.tsx"));
const LongFile = lazy(() => import("./long-file.tsx"));
const ImageFile = lazy(() => import("./image-file.tsx"));

function Shown({ opened }: { opened: Opened }) {
	// What the browser turns out not to read is shown by its bytes.
	const [unread, setUnread] = useState<Opened>();
	const onFail = () => setUnread(opened);
	if (unread === opened && "start" in opened)
		return <BinaryFile opened={opened} />;
	switch (opened.kind) {
		case "text":
			return <TextFile opened={opened} />;
		case "long":
			return <LongFile opened={opened} />;
		case "image":
			return <ImageFile opened={opened} onFail={onFail} />;
		case "media":
			return <MediaFile opened={opened} onFail={onFail} />;
		case "pdf":
			return <PdfFile opened={opened} />;
		case "binary":
			return <BinaryFile opened={opened} />;
		default:
			return null;
	}
}

/** One file over the whole page, shown by what it holds. */
export function FileView({
	source,
	file,
	folder,
	owners,
	stopped,
	onOpen,
	onWritten,
}: {
	source: FileSource;
	file: string;
	folder?: Folder;
	owners: Folders["state"]["owners"];
	stopped?: ReactNode;
	onOpen(place: Place, replace?: boolean): void;
	onWritten(): void;
}) {
	const [turn, setTurn] = useState(0);
	const { data, error } = useLoad(
		`${source.key}:${file}#${turn}`,
		async (signal) => {
			const opened = await openFile(source, file, signal);
			if (opened.kind === "directory") onOpen({ path: opened.stat.path }, true);
			return opened;
		},
	);
	const loading = (
		<Frame>
			<div className="px-4">
				<Lines />
			</div>
		</Frame>
	);
	return (
		<FileContext
			value={{
				source,
				file,
				folder,
				owners,
				onOpen,
				onReload: () => setTurn(turn + 1),
				onWritten,
			}}
		>
			{error && !data ? (
				<Frame>
					<div className="p-4">
						{stopped ? (
							<Empty icon={FileIcon} action={stopped}>
								{error}
							</Empty>
						) : (
							<Failure>{error}</Failure>
						)}
					</div>
				</Frame>
			) : data && data.kind !== "directory" ? (
				<Suspense fallback={loading}>
					<Shown key={turn} opened={data} />
				</Suspense>
			) : (
				loading
			)}
		</FileContext>
	);
}
