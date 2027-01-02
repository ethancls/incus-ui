// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import {
	type CSSProperties,
	type KeyboardEvent,
	type PointerEvent,
	type ReactNode,
	useEffect,
	useState,
} from "react";
import { translate, useT } from "@/i18n";
import { Glyph } from "@/layout/controls";
import { ErrorIcon, SearchIcon } from "@/layout/icons";
import { SearchKey, useSearchKey } from "@/layout/shortcut";
import { Empty } from "@/monitoring/panels";
import { distribution, previews, rank } from "./distributions.ts";
import { Label } from "./form.tsx";
import { useGallery } from "./gallery.ts";
import { OsLogo, osColor } from "./os-logo.tsx";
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
	const [attempt, setAttempt] = useState(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: another attempt reads again.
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
	}, [architecture, attempt]);
	return {
		...state,
		retry: () => {
			setState({});
			setAttempt((count) => count + 1);
		},
	};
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

/** The build a card stands for: of its current release, as it comes. */
function usual(os: string, images: ImageOption[]) {
	const releases = byRelease(images);
	const [, builds] = releases[previews(os)] ?? releases[0];
	return plain(builds);
}

const plain = (builds: ImageOption[], variant?: string) =>
	builds.find((build) => build.variant === variant) ??
	builds.find((build) => build.variant?.startsWith("default")) ??
	builds[0];

const releaseName = ({ release, name }: ImageOption) =>
	[release?.title, release?.code].filter(Boolean).join(" ") || name;

/** What the chosen image is called, for a summary of the form. */
export const describeImage = (image: ImageOption | undefined) => ({
	name: image?.name,
	variant: image?.variant && variantLabel(image.variant),
});

/** One choice inside an open card. */
function Choice({
	name,
	checked,
	onPick,
	children,
}: {
	name: string;
	checked: boolean;
	onPick(): void;
	children: ReactNode;
}) {
	return (
		<label className="image-choice">
			<input
				type="radio"
				name={name}
				className="sr-only"
				checked={checked}
				onChange={onPick}
			/>
			{children}
		</label>
	);
}

/** The releases of the open distribution, then the variants of the chosen one. */
function Builds({
	images,
	chosen,
	onPick,
}: {
	images: ImageOption[];
	chosen: ImageOption;
	onPick(image: ImageOption): void;
}) {
	const t = useT();
	const releases = byRelease(images);
	const builds =
		releases.find(([title]) => title === chosen.release?.title)?.[1] ?? [];
	const variants = [...builds].sort(
		(a, b) =>
			Number(!!b.variant?.startsWith("default")) -
			Number(!!a.variant?.startsWith("default")),
	);
	return (
		<div className="image-detail" data-detail>
			<div role="radiogroup" aria-label={t("Version")}>
				<Label>{t("Version")}</Label>
				<div className="image-releases">
					{releases.map(([title, builds]) => (
						<Choice
							key={title}
							name="image-release"
							checked={title === chosen.release?.title}
							onPick={() => onPick(plain(builds, chosen.variant))}
						>
							<span className="truncate text-base font-medium tabular-nums">
								{title}
							</span>
							{builds[0].release?.code && (
								<span className="truncate text-xs text-muted-foreground">
									{builds[0].release.code}
								</span>
							)}
						</Choice>
					))}
				</div>
			</div>
			{variants.length > 1 && (
				<div role="radiogroup" aria-label={t("Variant")}>
					<Label>{t("Variant")}</Label>
					<div className="flex flex-wrap gap-2">
						{variants.map((image) => (
							<Choice
								key={image.id}
								name="image-variant"
								checked={image.id === chosen.id}
								onPick={() => onPick(image)}
							>
								{variantLabel(image.variant)}
							</Choice>
						))}
					</div>
				</div>
			)}
		</div>
	);
}

interface Card {
	key: string;
	os?: string;
	title: string;
	note: string;
	/** What a click on the card chooses. */
	pick: ImageOption;
	/** Every build of a distribution; an image of the server stands alone. */
	images?: ImageOption[];
}

function Gallery({
	label,
	cards,
	chosen,
	onPick,
	small = false,
}: {
	label: string;
	cards: Card[];
	chosen: ImageOption | undefined;
	onPick(image: ImageOption): void;
	small?: boolean;
}) {
	const { grid, glow, columns, place, before } = useGallery(small ? 13 : 9);
	const follow = (event: PointerEvent) => {
		const card =
			event.pointerType === "mouse" &&
			(event.target as HTMLElement).closest<HTMLElement>(
				".image-card:not([data-open])",
			);
		const mark = glow.current;
		if (!mark) return;
		if (!card) {
			delete mark.dataset.shown;
			return;
		}
		// The first card is lit where it is; from there on the light travels.
		const fresh = mark.dataset.shown === undefined;
		if (fresh) mark.style.transition = "none";
		mark.style.setProperty("--brand", card.style.getPropertyValue("--brand"));
		mark.style.translate = `${card.offsetLeft}px ${card.offsetTop}px`;
		mark.style.width = `${card.offsetWidth}px`;
		mark.style.height = `${card.offsetHeight}px`;
		if (fresh) {
			mark.getBoundingClientRect();
			mark.style.transition = "";
		}
		mark.dataset.shown = "";
	};
	const hide = () => {
		if (glow.current) delete glow.current.dataset.shown;
	};
	return (
		<div
			ref={grid}
			role="radiogroup"
			aria-label={label}
			className="image-grid"
			data-small={small ? "" : undefined}
			style={{ "--columns": columns } as CSSProperties}
			onPointerOver={follow}
			onPointerLeave={hide}
		>
			<div ref={glow} aria-hidden="true" className="image-glow" />
			{cards.map(({ key, os, title, note, pick, images }, index) => {
				const on = images
					? !!chosen && images.some(({ id }) => id === chosen.id)
					: chosen?.id === pick.id;
				const open = on && !!images;
				return (
					<div
						key={key}
						data-card={key}
						data-open={open ? "" : undefined}
						className="image-card"
						style={
							{
								"--brand": osColor(os),
								...(open && place(index)),
							} as CSSProperties
						}
					>
						<span aria-hidden="true" className="image-surface" />
						<label className="image-pick">
							<input
								type="radio"
								name="image"
								value={key}
								className="sr-only"
								aria-label={`${title} ${note}`.trim()}
								checked={on}
								onChange={() => {
									before(key);
									hide();
									onPick(pick);
								}}
							/>
							<OsLogo os={os} className={small ? "size-7" : "image-logo"} />
							<span className="min-w-0" data-words>
								<span
									className={`block truncate font-medium ${open ? "text-xl leading-7" : small ? "text-sm" : "text-[15px]"}`}
								>
									{open && chosen ? chosen.name : title}
								</span>
								<span className="block truncate text-[13px] text-muted-foreground tabular-nums">
									{open && chosen ? variantLabel(chosen.variant) : note}
								</span>
							</span>
						</label>
						{open && chosen && (
							<Builds images={images} chosen={chosen} onPick={onPick} />
						)}
					</div>
				);
			})}
		</div>
	);
}

const Waiting = () => {
	const { grid, columns } = useGallery(9);
	return (
		<div
			ref={grid}
			aria-busy="true"
			className="image-grid"
			style={{ "--columns": columns } as CSSProperties}
		>
			{Array.from({ length: 12 }, (_, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: The places never change.
				<Skeleton key={index} className="h-full rounded-xl" />
			))}
		</div>
	);
};

const Failure = ({ children }: { children: ReactNode }) => (
	<p role="alert" className="text-destructive">
		{children}
	</p>
);

/** Every system that can be installed, as cards in the page; those of this server come apart. */
export function ImagePicker({
	options,
	error,
	onRetry,
	local = [],
	localError,
	value,
	onChange,
}: {
	/** The builds of the public image server. */
	options: ImageOption[] | undefined;
	error?: string;
	onRetry?(): void;
	local?: ImageOption[];
	localError?: string;
	value: string;
	onChange(id: string): void;
}) {
	const t = useT();
	const [search, setSearch] = useState("");
	const input = useSearchKey();
	const terms = search.trim().toLowerCase().split(/\s+/);
	const matches = ({ id, name, note, aliases = [] }: ImageOption) => {
		const words = [id, ...aliases, name, note].join(" ").toLowerCase();
		return terms.every((term) => words.includes(term));
	};
	const own = local.filter(matches);
	const systems = byDistribution(options ?? []).flatMap(([os, images]) => {
		const found = images.filter(matches);
		if (!found.length) return [];
		const pick = usual(os, found.length < images.length ? found : images);
		return {
			key: os,
			os,
			title: distribution(os),
			note: [
				releaseName(pick),
				search.trim() && pick.variant !== "default" && pick.note
					? variantLabel(pick.variant)
					: "",
			]
				.filter(Boolean)
				.join(" · "),
			pick,
			images,
		};
	});
	const chosen = [...local, ...(options ?? [])].find(({ id }) => id === value);
	const pick = ({ id }: ImageOption) => onChange(id);
	// Enter would submit the whole form; here it takes the first answer.
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key !== "Enter") return;
		event.preventDefault();
		const first = own[0] ?? systems[0]?.pick;
		if (search.trim() && first) pick(first);
	};
	return (
		<fieldset className="min-w-0" data-span="full">
			<legend className="sr-only">{t("Image")}</legend>
			<label className="image-search">
				<SearchIcon className="size-5 shrink-0 text-muted-foreground" />
				<input
					ref={input}
					type="search"
					aria-keyshortcuts="/"
					aria-label={t("Search images")}
					placeholder={t("Search images")}
					value={search}
					onChange={(event) => setSearch(event.target.value)}
					onKeyDown={onKeyDown}
					className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
				/>
				{!search && <SearchKey />}
			</label>
			{localError && <Failure>{localError}</Failure>}
			{own.length > 0 && (
				<div className="mt-4">
					<Label>{t("Local images")}</Label>
					<Gallery
						small
						label={t("Local images")}
						cards={own.map((image) => ({
							key: image.id,
							os: image.os,
							title: image.name,
							note: image.note,
							pick: image,
						}))}
						chosen={chosen}
						onPick={pick}
					/>
				</div>
			)}
			<div className="mt-4">
				<div className="flex items-center justify-between gap-3">
					<Label>{t("Public images")}</Label>
					<a
						href={IMAGE_SERVER}
						target="_blank"
						rel="noreferrer"
						className="item-link -my-2 mb-[-0.25rem] min-w-0 text-[13px] text-muted-foreground"
					>
						<span className="truncate">{new URL(IMAGE_SERVER).host}</span>
						<Glyph name="open" />
					</a>
				</div>
				{error ? (
					<div role="alert">
						<Empty
							icon={ErrorIcon}
							action={
								<button type="button" className="control" onClick={onRetry}>
									{t("Try again")}
								</button>
							}
						>
							{t("The image server cannot be reached")}
							<span className="block text-[13px]">{error}</span>
						</Empty>
					</div>
				) : !options ? (
					<Waiting />
				) : systems.length ? (
					<Gallery
						label={t("Public images")}
						cards={systems}
						chosen={chosen}
						onPick={pick}
					/>
				) : (
					<p className="py-6 text-center text-muted-foreground">
						{options.length ? t("No match") : t("No images")}
					</p>
				)}
			</div>
		</fieldset>
	);
}
