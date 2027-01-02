// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	type ReactNode,
	type PointerEvent as ReactPointerEvent,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { useT } from "@/i18n";
import { Hint } from "@/layout/controls";
import { MinusIcon, PlusIcon } from "@/layout/icons";
import type { Size } from "./picture.ts";

const LARGEST = 16;
/** Kept free around a picture that fits, so the handles of its corners stay in reach. */
const AROUND = 24;

interface View {
	scale: number;
	/** From the middle of the box to the middle of the picture. */
	x: number;
	y: number;
}

interface Point {
	x: number;
	y: number;
}

/** How a picture lies in its box. Without a view of its own, it fits. */
function useZoom(size: Size | undefined) {
	const node = useRef<HTMLDivElement>(null);
	const [box, setBox] = useState<Size>();
	const [own, setOwn] = useState<View>();
	useLayoutEffect(() => {
		const element = node.current;
		if (!element) return;
		const measure = () =>
			setBox({ width: element.clientWidth, height: element.clientHeight });
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	const fit =
		box && size
			? Math.min(
					1,
					Math.max(1, box.width - 2 * AROUND) / size.width,
					Math.max(1, box.height - 2 * AROUND) / size.height,
				)
			: 1;
	const view = own ?? { scale: fit, x: 0, y: 0 };

	const change = useCallback(
		(next: (view: View) => View) => {
			if (!box || !size) return;
			setOwn((current) => {
				const { scale, x, y } = next(current ?? { scale: fit, x: 0, y: 0 });
				if (scale <= fit) return undefined;
				const keep = (value: number, inner: number, outer: number) => {
					const room = Math.max(0, (inner * scale - outer) / 2 + AROUND);
					return Math.min(room, Math.max(-room, value));
				};
				return {
					scale,
					x: keep(x, size.width, box.width),
					y: keep(y, size.height, box.height),
				};
			});
		},
		[box, size, fit],
	);
	/** What is under `at` stays under it. */
	const zoom = useCallback(
		(factor: number, at: Point = { x: 0, y: 0 }) =>
			change(({ scale, x, y }) => {
				const next = Math.min(LARGEST, Math.max(fit, scale * factor));
				const ratio = next / scale;
				return {
					scale: next,
					x: at.x - (at.x - x) * ratio,
					y: at.y - (at.y - y) * ratio,
				};
			}),
		[change, fit],
	);
	const move = useCallback(
		(dx: number, dy: number) =>
			change(({ scale, x, y }) => ({ scale, x: x + dx, y: y + dy })),
		[change],
	);
	const reset = useCallback(() => setOwn(undefined), []);
	return { node, view, fit, fitted: !own, zoom, move, reset };
}

type Zoom = ReturnType<typeof useZoom>;

/** Goes from the whole picture to its real size, and back. */
const toggle = ({ fitted, fit, zoom, reset }: Zoom, at?: Point) =>
	fitted ? zoom(fit < 1 ? 1 / fit : 2, at) : reset();

/** The box of a picture: a wheel or two fingers zoom it, one finger or the mouse moves it. */
export function Stage({
	label,
	size,
	busy = false,
	children,
}: {
	label: string;
	/** Known once the picture is read. */
	size?: Size;
	/** Something is drawn over the whole picture, which needs the room of the buttons. */
	busy?: boolean;
	children(scale: number): ReactNode;
}) {
	const zoom = useZoom(size);
	const { node, view, reset } = zoom;
	const fingers = useRef(new Map<number, Point>());
	useEffect(() => {
		if (busy) reset();
	}, [busy, reset]);
	const point = (event: { clientX: number; clientY: number }): Point => {
		const box = node.current?.getBoundingClientRect() ?? new DOMRect();
		return {
			x: event.clientX - box.left - box.width / 2,
			y: event.clientY - box.top - box.height / 2,
		};
	};
	const last = useRef({ zoom, point });
	useLayoutEffect(() => {
		last.current = { zoom, point };
	});
	useEffect(() => {
		const element = node.current;
		if (!element) return;
		// React listens to the wheel without the right to keep the page still.
		const wheel = (event: WheelEvent) => {
			event.preventDefault();
			const lines = event.deltaMode === 1 ? 16 : 1;
			const { zoom, point } = last.current;
			zoom.zoom(
				Math.exp(-event.deltaY * lines * (event.ctrlKey ? 0.01 : 0.002)),
				point(event),
			);
		};
		element.addEventListener("wheel", wheel, { passive: false });
		return () => element.removeEventListener("wheel", wheel);
	}, [node]);

	const moved = (event: ReactPointerEvent) => {
		const held = fingers.current;
		const before = held.get(event.pointerId);
		if (!before) return;
		const after = point(event);
		const other = [...held].find(([id]) => id !== event.pointerId)?.[1];
		held.set(event.pointerId, after);
		if (!other) return zoom.move(after.x - before.x, after.y - before.y);
		const apart = (a: Point) => Math.hypot(a.x - other.x, a.y - other.y) || 1;
		zoom.zoom(apart(after) / apart(before), {
			x: (before.x + other.x) / 2,
			y: (before.y + other.y) / 2,
		});
		zoom.move((after.x - before.x) / 2, (after.y - before.y) / 2);
	};
	const released = ({ pointerId }: ReactPointerEvent) =>
		void fingers.current.delete(pointerId);
	return (
		<>
			{/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for a form. */}
			<div
				ref={node}
				role="group"
				aria-label={label}
				// biome-ignore lint/a11y/noNoninteractiveTabindex: the keys move and zoom the picture.
				tabIndex={0}
				className="stage"
				data-fitted={zoom.fitted || undefined}
				onPointerDown={(event) => {
					if (event.button || fingers.current.size > 1) return;
					event.currentTarget.setPointerCapture(event.pointerId);
					fingers.current.set(event.pointerId, point(event));
				}}
				onPointerMove={moved}
				onPointerUp={released}
				onPointerCancel={released}
				onLostPointerCapture={released}
				onDoubleClick={(event) => toggle(zoom, point(event))}
				onKeyDown={(event) => {
					if (event.ctrlKey || event.metaKey || event.altKey) return;
					const act = {
						"+": () => zoom.zoom(1.5),
						"=": () => zoom.zoom(1.5),
						"-": () => zoom.zoom(1 / 1.5),
						"0": zoom.reset,
						ArrowLeft: () => zoom.move(48, 0),
						ArrowRight: () => zoom.move(-48, 0),
						ArrowUp: () => zoom.move(0, 48),
						ArrowDown: () => zoom.move(0, -48),
					}[event.key];
					if (!act) return;
					event.preventDefault();
					act();
				}}
			>
				{size ? (
					<div
						className="stage-picture"
						data-pixels={view.scale >= 4 || undefined}
						style={{
							width: size.width * view.scale,
							height: size.height * view.scale,
							translate: `calc(-50% + ${view.x}px) calc(-50% + ${view.y}px)`,
						}}
					>
						{children(view.scale)}
					</div>
				) : (
					children(1)
				)}
			</div>
			{size && !busy && <ZoomButtons zoom={zoom} />}
		</>
	);
}

/** Smaller, larger, and how large it is, which goes to its real size and back. */
function ZoomButtons({ zoom }: { zoom: Zoom }) {
	const t = useT();
	const { view, fit, fitted } = zoom;
	return (
		<div className="stage-zoom" data-keep-clear>
			<button
				type="button"
				className="icon-button pointer-coarse:size-11"
				aria-label={t("Zoom out")}
				disabled={fitted}
				onClick={() => zoom.zoom(1 / 1.5)}
			>
				<MinusIcon className="size-4" />
			</button>
			<Hint text={fitted ? (fit < 1 ? "Actual size" : "Zoom in") : "Fit"}>
				<button
					type="button"
					className="h-9 w-14 rounded-lg text-center text-[13px] tabular-nums outline-none hover:bg-(--hover) focus-visible:ring-2 focus-visible:ring-ring/60 pointer-coarse:h-11"
					onClick={() => toggle(zoom)}
				>
					{t("{value}%", {
						value: Math.max(1, Math.round(view.scale * 100)),
					})}
				</button>
			</Hint>
			<button
				type="button"
				className="icon-button pointer-coarse:size-11"
				aria-label={t("Zoom in")}
				disabled={view.scale >= LARGEST}
				onClick={() => zoom.zoom(1.5)}
			>
				<PlusIcon className="size-4" />
			</button>
		</div>
	);
}
