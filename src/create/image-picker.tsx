// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Tabs } from "@base-ui/react/tabs";
import { Skeleton } from "@hyecompany/vem-ui";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { translate, useT } from "@/i18n";
import { Glyph, Segmented } from "@/layout/controls";
import { CheckMarkIcon, SearchIcon } from "@/layout/icons";
import { SearchKey, useSearchKey } from "@/layout/shortcut";
import { distribution, rank } from "./distributions.ts";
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
	/** The release and its variant, which sort the image under its distribution. */
	release?: Release;
	variant?: string;
}

interface Release {
	/** A number such as 13, or the name of a release without one. */
	title: string;
	/** The name beside the number, such as Trixie. */
	code?: string;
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

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

function readRelease({ aliases, release }: RemoteImage): Release {
	// Debian and Ubuntu name a release by its code, and number it in an alias.
	const number = aliases
		.map((alias) => alias.split("/")[1] ?? "")
		.find((part) => part !== release && /^\d/.test(part));
	const name =
		release === "current"
			? translate("Latest")
			: capital(release).replace("-", " ");
	return number ? { title: number, code: name } : { title: name };
}

export const remoteOptions = (
	images: RemoteImage[] | undefined,
	type: InstanceType,
): ImageOption[] | undefined =>
	images
		?.filter((image) => image.types.includes(type))
		.map((image) => {
			const release = readRelease(image);
			return {
				id: image.alias,
				aliases: image.aliases,
				os: image.os,
				release,
				variant: image.variant,
				name: [distribution(image.os), release.title, release.code]
					.filter(Boolean)
					.join(" "),
				note: image.variant === "default" ? "" : image.variant,
			};
		});

/** What sets one build of a release apart, such as Cloud or Default UFS. */
function variantLabel(variant = "") {
	const [name = "", disk] = variant.split("+");
	const label =
		name === "default"
			? translate("Default")
			: name === "desktop"
				? translate("Desktop")
				: capital(name);
	return disk ? `${label} ${disk.toUpperCase()}` : label;
}

/** Numbers first and the newest of each on top, then the releases with a name. */
const newestFirst = (a: string, b: string) =>
	Number(/^\d/.test(b)) - Number(/^\d/.test(a)) ||
	b.localeCompare(a, undefined, { numeric: true });

function groupBy(options: ImageOption[], key: (option: ImageOption) => string) {
	const groups = new Map<string, ImageOption[]>();
	for (const option of options) {
		const name = key(option);
		groups.set(name, [...(groups.get(name) ?? []), option]);
	}
	return [...groups];
}

/** The images of each distribution, the most used first. */
const byDistribution = (options: ImageOption[]) =>
	groupBy(options, ({ os = "" }) => os).sort(
		([a], [b]) => rank(a) - rank(b) || a.localeCompare(b),
	);

const byRelease = (options: ImageOption[]) =>
	groupBy(options, ({ release }) => release?.title ?? "").sort(([a], [b]) =>
		newestFirst(a, b),
	);

function Pick({
	checked,
	onPick,
	children,
}: {
	checked: boolean;
	onPick(): void;
	children: ReactNode;
}) {
	return (
		<label className="group/image row flex min-h-11 min-w-0 cursor-pointer items-center gap-3 px-2.5 py-1.5 has-checked:bg-primary/10 has-focus-visible:ring-2 has-focus-visible:ring-ring/60">
			<input
				type="radio"
				name="image"
				className="sr-only"
				checked={checked}
				onChange={onPick}
			/>
			{children}
			<CheckMarkIcon className="ml-auto size-4 shrink-0 text-primary opacity-0 transition-opacity duration-150 group-has-checked/image:opacity-100" />
		</label>
	);
}

/** One tab for each distribution; a mouse gets arrows, a finger swipes. */
function DistributionTabs({ names }: { names: string[] }) {
	const list = useRef<HTMLDivElement>(null);
	const [more, setMore] = useState({ before: false, after: false });
	const measure = useCallback(() => {
		const node = list.current;
		if (!node) return;
		const left = Math.round(node.scrollLeft);
		const before = left > 0;
		const after = left + node.clientWidth < node.scrollWidth - 1;
		setMore((known) =>
			known.before === before && known.after === after
				? known
				: { before, after },
		);
	}, []);
	const shown = names.join();
	// biome-ignore lint/correctness/useExhaustiveDependencies: Other tabs take another width.
	useEffect(() => {
		measure();
		window.addEventListener("resize", measure);
		return () => window.removeEventListener("resize", measure);
	}, [measure, shown]);
	const arrow = (name: "back" | "next", enabled: boolean, way: number) =>
		(more.before || more.after) && (
			<button
				type="button"
				// The arrow keys already walk the tabs.
				tabIndex={-1}
				aria-hidden="true"
				disabled={!enabled}
				className="icon-button hidden disabled:opacity-30 pointer-fine:grid"
				onClick={() =>
					list.current?.scrollBy({
						left: way * list.current.clientWidth * 0.8,
						behavior: "smooth",
					})
				}
			>
				<Glyph
					name="next"
					className={name === "back" ? "rotate-180" : undefined}
				/>
			</button>
		);
	return (
		<div className="flex items-center gap-1 border-b p-2">
			{arrow("back", more.before, -1)}
			<Tabs.List
				ref={list}
				activateOnFocus
				className="tabs min-w-0"
				onScroll={measure}
			>
				{names.map((os) => (
					<Tabs.Tab
						key={os}
						value={os}
						className={({ active }) => `tab gap-2 ${active ? "active" : ""}`}
						onClick={(event) =>
							event.currentTarget.scrollIntoView?.({
								block: "nearest",
								inline: "nearest",
							})
						}
					>
						<OsLogo os={os} className="size-4" />
						{distribution(os)}
					</Tabs.Tab>
				))}
			</Tabs.List>
			{arrow("next", more.after, 1)}
		</div>
	);
}

/** A tab for each distribution, its releases inside, then the variant of the chosen one. */
function Distributions({
	options,
	shown,
	value,
	onChange,
}: {
	options: ImageOption[];
	/** The options the search leaves. */
	shown: ImageOption[];
	value: string;
	onChange(id: string): void;
}) {
	const t = useT();
	const chosen = options.find(({ id }) => id === value);
	const [tab, setTab] = useState(chosen?.os);
	const groups = byDistribution(shown);
	const [os, images] = groups.find(([name]) => name === tab) ?? groups[0] ?? [];
	if (!os || !images) return null;
	const variants =
		chosen && chosen.os === os
			? options.filter(
					(option) =>
						option.os === os && option.release?.title === chosen.release?.title,
				)
			: [];
	return (
		<Tabs.Root value={os} onValueChange={setTab}>
			<DistributionTabs names={groups.map(([name]) => name)} />
			<Tabs.Panel value={os} className="flex h-60 flex-col outline-none">
				<div className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-1 overflow-y-auto p-1 sm:grid-cols-3">
					{byRelease(images).map(([title, builds]) => (
						<Pick
							key={title}
							checked={chosen?.os === os && chosen.release?.title === title}
							onPick={() => {
								// Kept on this tab once the search is cleared.
								setTab(os);
								const build =
									builds.find(({ variant }) => variant === chosen?.variant) ??
									builds.find(({ variant }) =>
										variant?.startsWith("default"),
									) ??
									builds[0];
								if (build) onChange(build.id);
							}}
						>
							<span className="flex min-w-0 flex-wrap gap-x-2">
								<span className="tabular-nums">{title}</span>
								<span className="truncate text-muted-foreground">
									{builds[0]?.release?.code}
								</span>
							</span>
						</Pick>
					))}
				</div>
				{variants.length > 1 && (
					<div className="shrink-0 border-t p-2">
						<Segmented
							label={t("Variant")}
							value={value}
							onChange={onChange}
							choices={variants
								.map(({ id, variant }) => ({
									value: id,
									label: variantLabel(variant),
									first: variant?.startsWith("default"),
								}))
								.sort((a, b) => Number(!!b.first) - Number(!!a.first))}
							className="mt-0!"
						/>
					</div>
				)}
			</Tabs.Panel>
		</Tabs.Root>
	);
}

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
			(!remote && id === value) ||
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
		<fieldset className="field min-w-0 overflow-hidden rounded-xl border focus-within:border-ring">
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
			{remote && !error && options && shown?.length ? (
				<Distributions
					options={options}
					shown={shown}
					value={value}
					onChange={onChange}
				/>
			) : (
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
								<Pick
									key={id}
									checked={value === id}
									onPick={() => onChange(id)}
								>
									<OsLogo os={os} />
									<span className="min-w-0 leading-tight">
										<span className="block truncate">{name}</span>
										{note && (
											<span className="block truncate text-xs text-muted-foreground">
												{note}
											</span>
										)}
									</span>
								</Pick>
							))}
						</div>
					)}
				</div>
			)}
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
