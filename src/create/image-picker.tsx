// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { useEffect, useState } from "react";
import { SearchIcon } from "@/layout/icons";
import {
	type InstanceType,
	type RemoteImage,
	readRemoteImages,
} from "./remote-images.ts";

export interface ImageOption {
	id: string;
	name: string;
	note: string;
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
			name: `${image.os} ${image.release}`,
			note: image.variant === "default" ? "" : image.variant,
		}));

export function ImagePicker({
	options,
	error,
	value,
	onChange,
}: {
	options: ImageOption[] | undefined;
	error?: string;
	value: string;
	onChange(id: string): void;
}) {
	const [search, setSearch] = useState("");
	const terms = search.trim().toLowerCase().split(/\s+/);
	const shown = options?.filter(
		({ id, name, note }) =>
			id === value ||
			terms.every((term) =>
				`${id} ${name} ${note}`.toLowerCase().includes(term),
			),
	);
	return (
		<fieldset className="min-w-0 overflow-hidden rounded-lg border focus-within:border-ring">
			<legend className="sr-only">Image</legend>
			<label className="flex h-9 cursor-text items-center gap-2 border-b px-3">
				<SearchIcon className="size-4 shrink-0 text-muted-foreground" />
				<input
					type="search"
					aria-label="Search images"
					placeholder="Search images"
					value={search}
					onChange={(event) => setSearch(event.target.value)}
					// Enter would submit the whole form.
					onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
					className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
				/>
			</label>
			<div className="h-48 overflow-y-auto p-1">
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
						{options?.length ? "No match" : "No images"}
					</p>
				) : (
					shown.map(({ id, name, note }) => (
						<label
							key={id}
							className="row flex min-h-8 cursor-pointer items-center justify-between gap-3 px-2 py-1 has-checked:bg-primary/10 has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-ring/60 pointer-coarse:min-h-11"
						>
							<input
								type="radio"
								name="image"
								required
								className="sr-only"
								checked={value === id}
								onChange={() => onChange(id)}
							/>
							<span className="truncate">{name}</span>
							<span className="shrink-0 text-[13px] text-muted-foreground">
								{note}
							</span>
						</label>
					))
				)}
			</div>
		</fieldset>
	);
}
