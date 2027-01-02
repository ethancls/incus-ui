// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useRef, useState } from "react";
import { useT } from "@/i18n";
import type { Transfer } from "@/monitoring/api";
import { ConfirmDialog } from "./controls";
import { UploadIcon } from "./icons";
import { Several, sentOf, track } from "./task";
import type { Failed } from "./toast";

/** Takes files into a folder, and asks before one replaces a file already there. */
export function UploadArea({
	names,
	send,
	onDone,
}: {
	/** What the folder holds; nothing is taken until it is known. */
	names: string[] | undefined;
	send(file: File, transfer: Transfer): Promise<unknown>;
	onDone(): void;
}) {
	const t = useT();
	const input = useRef<HTMLInputElement>(null);
	const [over, setOver] = useState(false);
	const [replacing, setReplacing] = useState<File[]>();
	const upload = async (files: File[]) => {
		const total = files.reduce((sum, { size }) => sum + size, 0);
		const one = files.length === 1;
		let broken: File[] = [];
		await track(
			{
				icon: UploadIcon,
				title: one
					? t("Sending {name}", { name: files[0]?.name })
					: t("Sending {length} files", { length: files.length }),
				done: one
					? t("{name} sent", { name: files[0]?.name })
					: t("{length} files sent", { length: files.length }),
				failed: "",
				retry: () => void upload(broken),
			},
			async (report, signal) => {
				const failures: Failed[] = [];
				broken = [];
				let before = 0;
				for (const [index, file] of files.entries()) {
					const show = (sent: number) => {
						const sentAll = sent === file.size && index === files.length - 1;
						report({
							label: [
								!one &&
									t("{value} of {total}", {
										value: index + 1,
										total: files.length,
									}),
								sentAll
									? t("The server is finishing")
									: sentOf(before + sent, total),
							]
								.filter(Boolean)
								.join(" · "),
							percent:
								before + sent < total
									? Math.floor(((before + sent) / total) * 100)
									: undefined,
							// Once everything left, giving up the request would not undo it.
							cancel: !sentAll || undefined,
						});
					};
					show(0);
					try {
						// The request weighs a little more than its file.
						await send(file, {
							signal,
							onProgress: (sent) => show(Math.min(sent, file.size)),
						});
					} catch (cause) {
						signal.throwIfAborted();
						broken.push(file);
						failures.push({ name: file.name, cause });
					}
					before += file.size;
				}
				if (failures.length)
					throw new Several(
						"Could not send {name}",
						"Could not send {length} files",
						failures,
					);
			},
		).catch(() => {});
		onDone();
	};
	const receive = (files: File[]) => {
		if (!names) return;
		if (files.some((file) => names.includes(file.name))) setReplacing(files);
		else if (files.length) void upload(files);
	};
	return (
		<>
			<button
				type="button"
				className="drop-area"
				data-over={over ? "" : undefined}
				disabled={!names}
				onClick={() => input.current?.click()}
				onDragOver={(event) => {
					event.preventDefault();
					setOver(true);
				}}
				onDragLeave={() => setOver(false)}
				onDrop={(event) => {
					event.preventDefault();
					setOver(false);
					receive([...event.dataTransfer.files]);
				}}
			>
				<UploadIcon className="size-4" />
				{t("Drop files or browse")}
			</button>
			<input
				ref={input}
				type="file"
				aria-label={t("Files to upload")}
				multiple
				hidden
				onChange={(event) => {
					const files = [...(event.target.files ?? [])];
					event.target.value = "";
					receive(files);
				}}
			/>
			{replacing && (
				<ConfirmDialog
					title={t("Replace existing files?")}
					submit={t("Replace")}
					onClose={() => setReplacing(undefined)}
					onConfirm={() => void upload(replacing)}
				>
					<p className="break-all text-muted-foreground">
						{replacing
							.filter((file) => names?.includes(file.name))
							.map((file) => file.name)
							.join(", ")}
					</p>
				</ConfirmDialog>
			)}
		</>
	);
}
