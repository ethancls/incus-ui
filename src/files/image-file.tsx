// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n";
import { Dialog, Field, Lines } from "@/instance/ui";
import { Checkbox, ConfirmDialog, Hint } from "@/layout/controls";
import {
	CopyIcon,
	CropIcon,
	FlipHorizontalIcon,
	FlipVerticalIcon,
	ResizeIcon,
	SaveIcon,
	TurnLeftIcon,
	TurnRightIcon,
	UndoIcon,
} from "@/layout/icons";
import { useReadOnly } from "@/layout/read-only";
import { SaveKey, useSaveShortcut } from "@/layout/shortcut";
import { track } from "@/layout/task";
import { notifyFailure } from "@/layout/toast";
import { UnsavedGuard } from "@/layout/unsaved";
import { useBlobUrl } from "./blob-url.ts";
import { ChangedDialog } from "./changed-dialog.tsx";
import { CropFrame } from "./crop-frame.tsx";
import { type FileAction, Frame, useFile } from "./frame.tsx";
import type { OpenedAs } from "./open.ts";
import {
	type Area,
	copyName,
	draw,
	type Edit,
	encodePicture,
	fits,
	MAX_SIDE,
	pictureSize,
	type Size,
} from "./picture.ts";
import { changedSince } from "./save.ts";
import { folderOf, join, Missing, nameOf, stat, write } from "./source.ts";
import { Stage } from "./stage.tsx";

const names: Record<string, string> = {
	"image/png": "PNG",
	"image/jpeg": "JPEG",
	"image/gif": "GIF",
	"image/webp": "WebP",
	"image/avif": "AVIF",
	"image/bmp": "BMP",
	"image/x-icon": "ICO",
};

function Canvas({ canvas }: { canvas: HTMLCanvasElement }) {
	const node = useRef<HTMLDivElement>(null);
	useEffect(() => node.current?.replaceChildren(canvas), [canvas]);
	return <div ref={node} className="contents" />;
}

/** A picture, and the few changes a canvas can make to it. */
export default function ImageFile({
	opened,
	onFail,
}: {
	opened: OpenedAs<"image">;
	onFail(): void;
}) {
	const t = useT();
	const { source, file, folder, onOpen, onReload, onWritten } = useFile();
	const readOnly = useReadOnly();
	const name = nameOf(file);
	/** What is changed here: a refresh leaves it alone until it is saved. */
	const [base, setBase] = useState(opened);
	const [picture, setPicture] = useState<HTMLImageElement>();
	const [edits, setEdits] = useState<Edit[]>([]);
	const [canvas, setCanvas] = useState<HTMLCanvasElement>();
	const [crop, setCrop] = useState<Area>();
	const [asking, setAsking] = useState<
		"resize" | "replace" | "changed" | "copy"
	>();
	const [copied, setCopied] = useState<string>();
	const modified = edits.length > 0;
	if (opened !== base && !modified) {
		setBase(opened);
		setPicture(undefined);
		setCrop(undefined);
	}
	const { stat: seen, as, blob } = base;
	const url = useBlobUrl(blob);
	const size = canvas ? pictureSize(canvas) : picture && pictureSize(picture);
	const editable = !readOnly && !!as && !!picture && fits(pictureSize(picture));

	const show = (next: Edit[], drawn: HTMLCanvasElement | undefined) => {
		setEdits(next);
		setCanvas(drawn);
		setCrop(undefined);
	};
	const change = (edit: Edit) => {
		const from = canvas ?? picture;
		if (!from) return;
		try {
			show([...edits, edit], draw(from, edit));
		} catch (cause) {
			notifyFailure(t("Could not change {name}", { name }), cause);
		}
	};
	// Drawn again from the start, rather than keeping every step in memory.
	const undo = () => {
		if (!picture || !modified) return;
		const left = edits.slice(0, -1);
		let drawn: HTMLCanvasElement | undefined;
		for (const edit of left) drawn = draw(drawn ?? picture, edit);
		show(left, drawn);
	};

	const store = async (path: string) => {
		if (!as) return;
		const bytes = canvas ? await encodePicture(canvas, as) : blob;
		if (!bytes)
			throw new Error(
				t("This browser cannot write a {format} image.", {
					format: names[as.type] ?? as.type,
				}),
			);
		const target = nameOf(path);
		await track(
			{
				icon: SaveIcon,
				title: t("Saving {name}", { name: target }),
				done: t("{name} saved", { name: target }),
				failed: t("Could not save {name}", { name: target }),
				inline: () => true,
			},
			() => write(source, path, bytes, seen),
		);
		onWritten();
	};
	const replace = async () => {
		await store(seen.path);
		show([], undefined);
		onReload();
	};
	const copy = async (target: string) => {
		const end = name.slice(name.lastIndexOf("."));
		if (!target) throw new Error(t("Give the file a name."));
		if (target.includes("/"))
			throw new Error(t("A file name cannot contain a slash."));
		if (name.lastIndexOf(".") > 0 && !target.endsWith(end))
			throw new Error(t("The name must end with {end}.", { end }));
		const path = join(folderOf(file), target);
		const free = await stat(source, path).then(
			() => false,
			(cause) => {
				if (cause instanceof Missing) return true;
				throw cause;
			},
		);
		if (!free)
			throw new Error(
				t('"{next}" already exists in this folder.', { next: target }),
			);
		await store(path);
		show([], undefined);
		setCopied(path);
	};
	// Once nothing is unsaved any more, or leaving would ask about it.
	useEffect(() => {
		if (copied && !modified) onOpen({ file: copied });
	}, [copied, modified, onOpen]);

	const save = async () => {
		try {
			setAsking((await changedSince(source, seen)) ? "changed" : "replace");
		} catch (cause) {
			notifyFailure(t("Could not save {name}", { name }), cause);
		}
	};
	useSaveShortcut(() => void save(), editable && modified && !asking);
	useEffect(() => {
		const pressed = (event: KeyboardEvent) => {
			if (
				event.key.toLowerCase() !== "z" ||
				!(event.ctrlKey || event.metaKey) ||
				event.shiftKey ||
				asking
			)
				return;
			event.preventDefault();
			undo();
		};
		if (!modified) return;
		window.addEventListener("keydown", pressed);
		return () => window.removeEventListener("keydown", pressed);
	});

	const tools: FileAction[] = [
		{
			label: "Turn left",
			icon: TurnLeftIcon,
			onSelect: () => change({ kind: "turn", right: false }),
		},
		{
			label: "Turn right",
			icon: TurnRightIcon,
			onSelect: () => change({ kind: "turn", right: true }),
		},
		{
			label: "Flip left to right",
			icon: FlipHorizontalIcon,
			onSelect: () => change({ kind: "flip", across: true }),
		},
		{
			label: "Flip top to bottom",
			icon: FlipVerticalIcon,
			onSelect: () => change({ kind: "flip", across: false }),
		},
		{
			label: "Crop",
			icon: CropIcon,
			onSelect: () => size && setCrop({ x: 0, y: 0, ...size }),
		},
		{
			label: "Resize",
			icon: ResizeIcon,
			onSelect: () => setAsking("resize"),
		},
		{
			label: "Undo",
			icon: UndoIcon,
			disabled: !modified,
			onSelect: undo,
		},
	];
	const bar: ReactNode = crop ? (
		<>
			<span className="text-[13px] text-muted-foreground tabular-nums">
				{crop.width} × {crop.height}
			</span>
			<button
				type="button"
				className="control ml-auto"
				onClick={() => setCrop(undefined)}
			>
				{t("Cancel")}
			</button>
			<button
				type="button"
				className="control tinted"
				disabled={crop.width === size?.width && crop.height === size?.height}
				onClick={() => change({ kind: "crop", area: crop })}
			>
				{t("Crop")}
			</button>
		</>
	) : (
		<div className="-ml-2 flex flex-wrap gap-2 max-sm:gap-1">
			{tools.map(({ label, icon: Icon, disabled, onSelect }) => (
				<Hint key={label} text={label}>
					<button
						type="button"
						className="icon-button pointer-coarse:size-11"
						aria-label={t(label)}
						disabled={disabled}
						onClick={onSelect}
					>
						<Icon className="size-4" />
					</button>
				</Hint>
			))}
		</div>
	);

	return (
		<Frame
			stat={seen}
			modified={modified}
			facts={[
				names[blob.type],
				size && `${size.width} × ${size.height}`,
				!!picture && !editable && t(readOnly ? "Read-only" : "View only"),
			]}
			actions={
				editable
					? [
							{
								label: "Save a copy",
								icon: CopyIcon,
								disabled: !!crop,
								onSelect: () => setAsking("copy"),
							},
						]
					: []
			}
			save={
				editable && (
					<button
						type="button"
						className="primary ml-1"
						disabled={!modified || !!crop}
						onClick={() => void save()}
					>
						{t("Save")}
						<SaveKey />
					</button>
				)
			}
			tools={
				editable && (
					<div className="file-tools min-h-9 pointer-coarse:min-h-11">
						{bar}
					</div>
				)
			}
		>
			<Stage label={name} size={size} busy={!!crop}>
				{(scale) => (
					<>
						{url && (
							<img
								src={url}
								alt={name}
								draggable={false}
								hidden={!!canvas}
								className={size ? undefined : "invisible"}
								onLoad={(event) => setPicture(event.currentTarget)}
								onError={onFail}
							/>
						)}
						{canvas && <Canvas canvas={canvas} />}
						{!size && (
							<div className="px-4">
								<Lines />
							</div>
						)}
						{crop && size && (
							<CropFrame
								area={crop}
								size={size}
								scale={scale}
								onChange={setCrop}
							/>
						)}
					</>
				)}
			</Stage>
			<UnsavedGuard dirty={modified} />
			{asking === "resize" && size && (
				<ResizeDialog
					size={size}
					onClose={() => setAsking(undefined)}
					onResize={(next) => change({ kind: "resize", size: next })}
				/>
			)}
			{asking === "replace" && (
				<ConfirmDialog
					title={t("Replace {name}?", { name })}
					submit="Replace"
					danger={false}
					onClose={() => setAsking(undefined)}
					onConfirm={replace}
				>
					<p className="text-muted-foreground">
						{t("The original is lost, with its metadata.")}
					</p>
				</ConfirmDialog>
			)}
			{asking === "changed" && (
				<ChangedDialog
					onKeep={() => setAsking(undefined)}
					onReload={() => {
						setAsking(undefined);
						show([], undefined);
						onReload();
					}}
					onOverwrite={() => {
						setAsking(undefined);
						void replace().catch((cause) =>
							notifyFailure(t("Could not save {name}", { name }), cause),
						);
					}}
				/>
			)}
			{asking === "copy" && (
				<Dialog
					title="Save a copy"
					submit={t("Save")}
					onClose={() => setAsking(undefined)}
					onSubmit={(form) => copy(String(form.get("name")).trim())}
				>
					<Field label="Name">
						<input
							name="name"
							required
							spellCheck={false}
							autoComplete="off"
							className="input"
							defaultValue={copyName(
								name,
								folder?.entries?.map((entry) => entry.name) ?? [],
							)}
						/>
					</Field>
				</Dialog>
			)}
		</Frame>
	);
}

function ResizeDialog({
	size,
	onClose,
	onResize,
}: {
	size: Size;
	onClose(): void;
	onResize(size: Size): void;
}) {
	const t = useT();
	const [next, setNext] = useState({
		width: String(size.width),
		height: String(size.height),
	});
	const [kept, setKept] = useState(true);
	const type = (side: keyof Size, value: string) => {
		const other = side === "width" ? "height" : "width";
		const scaled = Math.round((Number(value) * size[other]) / size[side]);
		setNext((current) => ({
			...current,
			[side]: value,
			...(kept &&
				Number(value) > 0 && { [other]: String(Math.max(1, scaled)) }),
		}));
	};
	const field = (side: keyof Size, label: string) => (
		<Field label={label}>
			<input
				type="number"
				inputMode="numeric"
				min={1}
				max={MAX_SIDE}
				step={1}
				required
				className="input"
				value={next[side]}
				onChange={(event) => type(side, event.target.value)}
			/>
		</Field>
	);
	return (
		<Dialog
			title="Resize"
			submit={t("Resize")}
			onClose={onClose}
			onSubmit={async () => {
				const wanted = {
					width: Number(next.width),
					height: Number(next.height),
				};
				if (!fits(wanted)) throw new Error(t("This size is too large."));
				onResize(wanted);
			}}
		>
			<div className="grid grid-cols-2 gap-3">
				{field("width", "Width")}
				{field("height", "Height")}
			</div>
			<Checkbox label="Keep proportions" checked={kept} onChange={setKept} />
		</Dialog>
	);
}
