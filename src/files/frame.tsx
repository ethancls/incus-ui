// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ComponentType, createContext, type ReactNode, use } from "react";
import { useT } from "@/i18n";
import { ActionMenu, Glyph, Hint } from "@/layout/controls";
import { DownloadIcon, NextIcon, PreviousIcon } from "@/layout/icons";
import { PathTrail } from "@/layout/path-trail";
import { formatBytes } from "@/monitoring/format";
import { type Folder, type Folders, neighbours, ownerOf } from "./folders.ts";
import { permissionBits, permissionWords } from "./permissions.ts";
import {
	type FileSource,
	folderOf,
	nameOf,
	type Place,
	type Stat,
} from "./source.ts";

export interface FileContextValue {
	source: FileSource;
	/** The address of the file, which may be a link to it. */
	file: string;
	folder?: Folder;
	owners: Folders["state"]["owners"];
	onOpen(place: Place): void;
	/** Reads the file again. */
	onReload(): void;
	/** Something was written beside the file, or in it. */
	onWritten(): void;
}

export const FileContext = createContext<FileContextValue | undefined>(
	undefined,
);

export function useFile(): FileContextValue {
	const value = use(FileContext);
	if (!value) throw new Error("useFile must be used within a file");
	return value;
}

export interface FileAction {
	label: string;
	icon: ComponentType<{ className?: string }>;
	onSelect?(): void;
	href?: string;
	/** For what stays on until it is pressed again. */
	pressed?: boolean;
	disabled?: boolean;
}

function Beside({
	file,
	label,
	icon: Icon,
}: {
	file?: string;
	label: string;
	icon: FileAction["icon"];
}) {
	const t = useT();
	const { onOpen } = useFile();
	const button = (
		<button
			type="button"
			className="icon-button pointer-coarse:size-11"
			aria-label={t(label)}
			disabled={!file}
			onClick={() => file && onOpen({ file })}
		>
			<Icon className="size-5" />
		</button>
	);
	return file ? <Hint text={nameOf(file)}>{button}</Hint> : button;
}

/** What every open file has around it: its path, what can be done, and what it is. */
export function Frame({
	stat,
	facts = [],
	modified = false,
	actions = [],
	save,
	tools,
	children,
}: {
	stat?: Stat;
	/** What is worth knowing of this kind of file, before its size. */
	facts?: (string | false | undefined)[];
	modified?: boolean;
	actions?: FileAction[];
	/** The main action, always in view. */
	save?: ReactNode;
	/** A second row, for a kind with its own tools. */
	tools?: ReactNode;
	children?: ReactNode;
}) {
	const t = useT();
	const { source, file, folder, owners, onOpen, onReload } = useFile();
	const name = nameOf(file);
	const back = folderOf(file);
	const { previous, next } = neighbours(folder, file);
	const bits = permissionBits(stat?.mode);
	const all: FileAction[] = [
		...actions,
		{
			label: "Download",
			icon: DownloadIcon,
			href: source.url(stat?.path ?? file),
		},
	];
	return (
		<section aria-label={name} className="file-view">
			<div className="file-bar">
				<button
					type="button"
					className="icon-button -ml-2 pointer-coarse:size-11 lg:hidden"
					aria-label={t("Back to the folder")}
					onClick={() => onOpen({ path: back })}
				>
					<Glyph name="back" className="text-lg" />
				</button>
				<h2 className="min-w-0 truncate text-sm font-medium lg:hidden">
					{name}
				</h2>
				<div className="min-w-0 max-lg:hidden">
					<PathTrail
						path={file}
						onOpen={(target) =>
							target === file
								? !modified && onReload()
								: onOpen({ path: target })
						}
					/>
				</div>
				{modified && (
					<span className="shrink-0 text-[13px] text-primary">
						{t("Modified")}
					</span>
				)}
				<div className="ml-auto flex shrink-0 items-center gap-1">
					<div className="flex items-center gap-1 max-sm:hidden">
						{all.map(
							({ label, icon: Icon, onSelect, href, pressed, disabled }) => (
								<Hint key={label} text={label}>
									{href ? (
										<a
											className="icon-button pointer-coarse:size-11"
											aria-label={t(label)}
											href={href}
											download={name}
										>
											<Icon className="size-4" />
										</a>
									) : (
										<button
											type="button"
											className="icon-button pointer-coarse:size-11"
											aria-label={t(label)}
											aria-pressed={pressed}
											disabled={disabled}
											onClick={onSelect}
										>
											<Icon className="size-4" />
										</button>
									)}
								</Hint>
							),
						)}
					</div>
					<div className="sm:hidden">
						<ActionMenu
							label="More actions"
							entries={all.map(({ href, pressed: _, ...entry }) => ({
								...entry,
								link: href ? (
									// biome-ignore lint/a11y/useAnchorContent: the menu gives it its label.
									<a href={href} download={name} />
								) : undefined,
							}))}
						/>
					</div>
					{save}
				</div>
			</div>
			{tools}
			<div className="file-body">{children}</div>
			{/* On the left, where no toast covers it on a wide screen. */}
			<div className="file-foot" data-keep-clear>
				<div className="-ml-2 flex shrink-0">
					<Beside file={previous} label="Previous file" icon={PreviousIcon} />
					<Beside file={next} label="Next file" icon={NextIcon} />
				</div>
				<p className="min-w-0 truncate">
					{stat && (
						<>
							{[...facts, formatBytes(stat.size)].filter(Boolean).join(" · ")}
							<span className="max-sm:hidden">
								{ownerOf(owners, stat) && ` · ${ownerOf(owners, stat)}`}
								{bits && (
									<>
										{" · "}
										<Hint text={permissionWords(stat.mode)}>
											<span className="cursor-default">{bits.symbolic}</span>
										</Hint>
									</>
								)}
								{stat.path !== file && ` · → ${stat.path}`}
							</span>
						</>
					)}
				</p>
			</div>
		</section>
	);
}
