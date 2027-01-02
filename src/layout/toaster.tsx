// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Toast } from "@base-ui/react/toast";
import { Link } from "@tanstack/react-router";
import {
	type ComponentType,
	type ReactNode,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { formatNumber, useT } from "@/i18n";
import { Glyph } from "./controls";
import {
	ActivityIcon,
	CheckIcon,
	ErrorIcon,
	InfoIcon,
	WarningIcon,
} from "./icons";
import { BusyLabel } from "./spinner";
import { type ToastAction, type ToastData, type Tone, toasts } from "./toast";
import { useToastRoom } from "./toast-room";

/** Where toasts stack: change it here, the motion and the swipe follow. */
const PLACEMENT: Record<
	"desktop" | "phone",
	["top" | "bottom", "left" | "center" | "right"]
> = {
	desktop: ["bottom", "right"],
	phone: ["bottom", "center"],
};

/** More than this is a wall; the older ones come back as room is made. */
const ROOM = 3;
const GAP = 8;

const phoneQuery = "(max-width: 47.99rem)";
const watchPhone = (listener: () => void) => {
	const list = window.matchMedia?.(phoneQuery);
	list?.addEventListener("change", listener);
	return () => list?.removeEventListener("change", listener);
};
const isPhone = () => !!window.matchMedia?.(phoneQuery).matches;

const icons: Record<
	Exclude<Tone, "loading">,
	ComponentType<{ className?: string }>
> = {
	error: ErrorIcon,
	warning: WarningIcon,
	info: InfoIcon,
	success: CheckIcon,
};

type Item = Toast.Root.ToastObject<ToastData>;

/** Work under way and lasting trouble always stay in sight, whatever else arrives. */
const stays = ({ type, data }: Item) => type === "loading" || !!data?.lasting;

/** Where each toast stands from the edge, and which ones wait for room. */
export function arrange(
	items: readonly Item[],
	room = Number.POSITIVE_INFINITY,
): {
	offsets: Map<string, number>;
	waiting: Set<string>;
	/** The height the stack cannot do without: what stays, and the first of the news. */
	need: number;
} {
	const live = items.filter((item) => item.transitionStatus !== "ending");
	const tall = (item: Item) => (item.height ?? 0) + GAP;
	const kept = live.filter(stays);
	const news = live.filter((item) => !stays(item));
	let used = kept.reduce((sum, item) => sum + tall(item), 0);
	const need = Math.max(0, used + (news[0] ? tall(news[0]) : 0) - GAP);
	let places = Math.max(1, ROOM - kept.length);
	const waiting = new Set<string>();
	for (const [index, item] of news.entries()) {
		used += tall(item);
		// The first is shown however short the screen is: it scrolls.
		if (places > 0 && (index === 0 || used - GAP <= room)) places--;
		else {
			places = 0;
			waiting.add(item.id);
		}
	}
	// Lasting trouble keeps its place at the edge, and the news stack past it.
	const ordered = [...items].sort(
		(a, b) => Number(!!b.data?.lasting) - Number(!!a.data?.lasting),
	);
	const offsets = new Map<string, number>();
	let offset = 0;
	for (const item of ordered) {
		offsets.set(item.id, offset);
		if (item.transitionStatus !== "ending" && !waiting.has(item.id))
			offset += (item.height ?? 0) + GAP;
	}
	return { offsets, waiting, need };
}

/** Holds the app and, above it, everything it has to say. */
export function Toaster({ children }: { children?: ReactNode }) {
	const t = useT();
	return (
		<Toast.Provider toastManager={toasts} limit={Number.MAX_SAFE_INTEGER}>
			{children}
			<Toast.Portal>
				<Stack label={t("Notifications")} />
			</Toast.Portal>
		</Toast.Provider>
	);
}

function Stack({ label }: { label: string }) {
	const { toasts: items } = Toast.useToastManager<ToastData>();
	const phone = useSyncExternalStore(watchPhone, isPhone, () => false);
	const [edge, side] = phone ? PLACEMENT.phone : PLACEMENT.desktop;
	const stack = useRef<HTMLDivElement>(null);
	const place = useToastRoom(stack, arrange(items).need, items.length > 0);
	const { offsets, waiting } = arrange(items, place?.room);
	return (
		<Toast.Viewport
			ref={stack}
			className="toasts"
			data-measured={place ? true : undefined}
			style={
				place &&
				({
					bottom: place.bottom,
					"--room": `${place.room}px`,
				} as React.CSSProperties)
			}
			data-edge={edge}
			data-side={side}
			aria-label={label}
			// A drawer under the toasts would take Escape for itself.
			onKeyDown={(event) => {
				if (event.key === "Escape") event.stopPropagation();
			}}
		>
			{items.map((item) => (
				<Card
					key={item.id}
					item={item}
					offset={offsets.get(item.id) ?? 0}
					waiting={waiting.has(item.id)}
					swipe={
						side === "left"
							? ["left", edge === "top" ? "up" : "down"]
							: ["right", edge === "top" ? "up" : "down"]
					}
				/>
			))}
		</Toast.Viewport>
	);
}

function Card({
	item,
	offset,
	waiting,
	swipe,
}: {
	item: Item;
	offset: number;
	waiting: boolean;
	swipe: ("up" | "down" | "left" | "right")[];
}) {
	const t = useT();
	const tone = (item.type ?? "info") as Tone;
	const { actions = [], count = 1, lasting, raw, progress } = item.data ?? {};
	const plain = !item.description && !raw && !progress;
	return (
		<Toast.Root
			toast={item}
			// Not a window: as a dialog it would hold back the shortcuts of the page.
			role="group"
			className="toast"
			data-tone={tone}
			data-waiting={waiting || undefined}
			inert={waiting || item.transitionStatus === "ending"}
			swipeDirection={lasting ? [] : swipe}
			style={{ "--offset": `${offset}px` } as React.CSSProperties}
			onKeyDown={(event) => {
				if (lasting && event.key === "Escape") event.preventBaseUIHandler();
			}}
		>
			<Toast.Content className="toast-content">
				<Badge tone={tone} icon={item.data?.icon} />
				<div className="toast-body" data-plain={plain || undefined}>
					<div className="toast-text">
						<div className="toast-heading">
							<Toast.Title render={<div />} className="toast-title" />
							{count > 1 && (
								<span
									className="toast-count"
									title={t("{count} times", { count })}
								>
									{formatNumber(count)}
								</span>
							)}
							{progress && <Percent progress={progress} />}
						</div>
						<Toast.Description className="toast-detail" />
						{progress && <Step progress={progress} />}
						{raw && (
							<details className="toast-raw">
								<summary>
									<Glyph name="next" />
									{t("Details")}
								</summary>
								<p>{raw}</p>
							</details>
						)}
					</div>
					{actions.length > 0 && (
						<div className="toast-actions">
							{actions.map((action) => (
								<Action
									key={action.label}
									action={action}
									running={tone === "loading"}
									onDone={() => {
										// Its task turns this toast into the result.
										if (!lasting && tone !== "loading") toasts.close(item.id);
									}}
								/>
							))}
						</div>
					)}
				</div>
				{!lasting && (
					<Toast.Close className="toast-close" aria-label={t("Close")}>
						<Glyph name="remove" />
					</Toast.Close>
				)}
				{progress && <Bar progress={progress} done={tone !== "loading"} />}
			</Toast.Content>
		</Toast.Root>
	);
}

/** The mark of the tone. It keeps still while work goes on: the bar alone says that it does. */
function Badge({ tone, icon }: { tone: Tone; icon?: ToastData["icon"] }) {
	const Icon = icon ?? (tone === "loading" ? ActivityIcon : icons[tone]);
	return (
		<span className="toast-badge" aria-hidden="true">
			<span key={tone} className="toast-icon">
				<Icon />
			</span>
		</span>
	);
}

type Source = NonNullable<ToastData["progress"]>;
const useProgress = (source: Source) =>
	useSyncExternalStore(source.subscribe, source.get, source.get);

function Percent({ progress }: { progress: Source }) {
	const { percent } = useProgress(progress);
	if (percent === undefined) return null;
	return (
		<span className="toast-percent" aria-hidden="true">
			{formatNumber(percent / 100, { style: "percent" })}
		</span>
	);
}

function Step({ progress }: { progress: Source }) {
	const { detail } = useProgress(progress);
	if (!detail) return null;
	return (
		<p className="toast-detail" aria-hidden="true">
			{detail}
		</p>
	);
}

function Bar({ progress, done }: { progress: Source; done: boolean }) {
	const t = useT();
	const { percent } = useProgress(progress);
	return (
		<span
			className="toast-bar"
			data-done={done || undefined}
			data-unknown={(!done && percent === undefined) || undefined}
			{...(done
				? { "aria-hidden": true }
				: {
						role: "progressbar",
						"aria-label": t("Progress"),
						"aria-valuemin": 0,
						"aria-valuemax": 100,
						"aria-valuenow": percent,
					})}
		>
			<span
				style={
					{
						"--done": (done ? 100 : (percent ?? 0)) / 100,
					} as React.CSSProperties
				}
			/>
		</span>
	);
}

function Action({
	action,
	running,
	onDone,
}: {
	action: ToastAction;
	/** On work under way the bar already says so: a pressed button only greys. */
	running: boolean;
	onDone(): void;
}) {
	const [busy, setBusy] = useState(false);
	const { label, icon: Icon, run, to, href } = action;
	const text = (
		<>
			{Icon && <Icon className="size-4" />}
			{label}
		</>
	);
	if (to)
		return (
			<Link to={to} className="control" onClick={onDone}>
				{text}
			</Link>
		);
	if (href)
		return (
			<a href={href} target="_blank" rel="noreferrer" className="control">
				{text}
				<Glyph name="open" />
			</a>
		);
	return (
		<button
			type="button"
			className="control"
			disabled={busy}
			aria-busy={busy}
			onClick={async () => {
				setBusy(true);
				await run?.();
				setBusy(false);
				onDone();
			}}
		>
			<BusyLabel busy={busy && !running}>
				<span className="inline-flex items-center gap-1.5">{text}</span>
			</BusyLabel>
		</button>
	);
}
