// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useRef, useState } from "react";
import { useT } from "@/i18n";
import { ConfirmDialog } from "./controls";
import { UploadIcon } from "./icons";
import { Spinner } from "./spinner";
import { notifyFailures } from "./toast";

/** Takes files into a folder, and asks before one replaces a file already there. */
export function UploadArea({
	names,
	send,
	onDone,
}: {
	/** What the folder holds; nothing is taken until it is known. */
	names: string[] | undefined;
	send(file: File): Promise<unknown>;
	onDone(): void;
}) {
	const t = useT();
	const input = useRef<HTMLInputElement>(null);
	const [over, setOver] = useState(false);
	const [uploading, setUploading] = useState<string>();
	const [replacing, setReplacing] = useState<File[]>();
	const ready = !!names && !uploading;
	const upload = async (files: File[]) => {
		const failures: { name: string; cause: unknown }[] = [];
		for (const file of files) {
			setUploading(file.name);
			try {
				await send(file);
			} catch (cause) {
				failures.push({ name: file.name, cause });
			}
		}
		notifyFailures(
			"Could not send {name}",
			"Could not send {length} files",
			failures,
		);
		setUploading(undefined);
		onDone();
	};
	const receive = (files: File[]) => {
		if (!ready) return;
		if (files.some((file) => names.includes(file.name))) setReplacing(files);
		else if (files.length) void upload(files);
	};
	return (
		<>
			<button
				type="button"
				className="drop-area"
				data-over={over ? "" : undefined}
				disabled={!ready}
				aria-busy={!!uploading}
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
				{uploading ? (
					<Spinner size="sm" decorative />
				) : (
					<UploadIcon className="size-4" />
				)}
				{uploading ? (
					<span className="truncate">
						{t("Uploading")} {uploading}
					</span>
				) : (
					t("Drop files or browse")
				)}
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
