// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { useEffect, useState } from "react";
import { translate, useT } from "@/i18n";
import { Glyph } from "@/layout/controls";
import { CheckMarkIcon, SearchIcon } from "@/layout/icons";
import { SearchKey, useSearchKey } from "@/layout/shortcut";
import { OsLogo } from "./os-logo.tsx";
import {
	IMAGE_SERVER,
	type InstanceType,
	type RemoteImage,
	readRemoteImages,
} from "./remote-images.ts";

export interface ImageOption {
	id: string;
	name: string;
	note: string;
	/** The distribution, for its logo. */
	os?: string;
	/** Other names the image answers to, such as debian/13. */
	aliases?: string[];
}

export function useRemoteImages(architecture: string | undefined) {
	const [state, setState] = useState<{
		data?: RemoteImage[];
		error?: string;
	}>({});
	useEffect(() => {
		if (!architecture) return;
		let stale = false;
		readRemoteImages(architecture).then(
			(data) => !stale && setState({ data }),
			(cause: Error) => !stale && setState({ error: cause.message }),
		);
		return () => {
			stale = true;
		};
	}, [architecture]);
	return state;
}

export const remoteOptions = (
	images: RemoteImage[] | undefined,
	type: InstanceType,
): ImageOption[] | undefined =>
	images
		?.filter((image) => image.types.includes(type))
		.map((image) => ({
			id: image.alias,
			aliases: image.aliases,
			os: image.os,
			name: translate("{os} {release}", {
				os: image.os,
				release: image.release,
			}),
			note: image.variant === "default" ? "" : image.variant,
		}));

export function ImagePicker({
	options,
	error,
	remote = false,
	value,
	onChange,
}: {
	options: ImageOption[] | undefined;
	error?: string;
	/** The options come from the public image server, which is then named. */
	remote?: boolean;
	value: string;
	onChange(id: string): void;
}) {
	const t = useT();
	const [search, setSearch] = useState("");
	const input = useSearchKey();
	const terms = search.trim().toLowerCase().split(/\s+/);
	const shown = options?.filter(
		({ id, name, note, aliases = [] }) =>
			id === value ||
			terms.every((term) =>
				t("{value} {name} {note}", {
					value: [id, ...aliases].join(" "),
					name: name,
					note: note,
				})
					.toLowerCase()
					.includes(term),
			),
	);
	return (
		<fieldset className="min-w-0 overflow-hidden rounded-xl border focus-within:border-ring">
			<legend className="sr-only">{t("Image")}</legend>
			<label className="flex h-10 cursor-text items-center gap-2 border-b px-3 pointer-coarse:h-11">
				<SearchIcon className="size-4 shrink-0 text-muted-foreground" />
				<input
					ref={input}
					type="search"
					aria-keyshortcuts="/"
					aria-label={t("Search images")}
					placeholder={t("Search images")}
					value={search}
					onChange={(event) => setSearch(event.target.value)}
					// Enter would submit the whole form.
					onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
					className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground pointer-coarse:text-base"
				/>
				{!search && <SearchKey />}
			</label>
			<div className="relative h-56 overflow-y-auto p-1">
				{error ? (
					<p role="alert" className="p-2 text-destructive">
						{error}
					</p>
				) : !shown ? (
					<div className="space-y-4 p-2">
						{["w-40", "w-52", "w-32", "w-48"].map((width) => (
							<Skeleton key={width} className={`h-3.5 ${width}`} />
						))}
					</div>
				) : shown.length === 0 ? (
					<p className="p-2 text-muted-foreground">
						{options?.length ? t("No match") : t("No images")}
					</p>
				) : (
					<div className="grid gap-1 sm:grid-cols-2">
						{shown.map(({ id, name, note, os }) => (
							<label
								key={id}
								className="group/image row flex min-h-11 min-w-0 cursor-pointer items-center gap-3 px-2.5 py-1.5 has-checked:bg-primary/10 has-focus-visible:ring-2 has-focus-visible:ring-ring/60"
							>
								<input
									type="radio"
									name="image"
									className="sr-only"
									checked={value === id}
									onChange={() => onChange(id)}
								/>
								<OsLogo os={os} />
								<span className="min-w-0 leading-tight">
									<span className="block truncate">{name}</span>
									{note && (
										<span className="block truncate text-xs text-muted-foreground">
											{note}
										</span>
									)}
								</span>
								<CheckMarkIcon className="ml-auto size-4 shrink-0 text-primary opacity-0 transition-opacity duration-150 group-has-checked/image:opacity-100" />
							</label>
						))}
					</div>
				)}
			</div>
			{remote && (
				<p className="flex h-9 items-center gap-1.5 border-t px-3 text-[13px] text-muted-foreground">
					{t("Source")}
					<a
						href={IMAGE_SERVER}
						target="_blank"
						rel="noreferrer"
						className="flex min-w-0 items-center gap-1 rounded-sm text-foreground outline-none hover:text-(--primary-text) focus-visible:ring-2 focus-visible:ring-ring/60"
					>
						<span className="truncate">{new URL(IMAGE_SERVER).host}</span>
						<Glyph name="open" />
					</a>
				</p>
			)}
		</fieldset>
	);
}
