// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type PointerEvent, useRef } from "react";
import { useT } from "@/i18n";
import { type Area, dragArea, type Size } from "./picture.ts";

const grips = {
	nw: "Top left corner",
	n: "Top side",
	ne: "Top right corner",
	e: "Right side",
	se: "Bottom right corner",
	s: "Bottom side",
	sw: "Bottom left corner",
	w: "Left side",
} as const;

/** What is kept of a picture: its sides and corners move, and so does the whole. */
export function CropFrame({
	area,
	size,
	scale,
	onChange,
}: {
	area: Area;
	size: Size;
	scale: number;
	onChange(area: Area): void;
}) {
	const t = useT();
	const start = useRef<{ x: number; y: number; area: Area }>(undefined);
	const part = (grip: string, label: string) => ({
		type: "button" as const,
		"aria-label": t(label),
		onPointerDown: (event: PointerEvent<HTMLElement>) => {
			// The stage would take it to move the picture.
			event.stopPropagation();
			if (event.button) return;
			event.currentTarget.setPointerCapture(event.pointerId);
			start.current = { x: event.clientX, y: event.clientY, area };
		},
		onPointerMove: (event: PointerEvent<HTMLElement>) => {
			const from = start.current;
			if (!from) return;
			onChange(
				dragArea(
					from.area,
					grip,
					(event.clientX - from.x) / scale,
					(event.clientY - from.y) / scale,
					size,
				),
			);
		},
		onLostPointerCapture: () => {
			start.current = undefined;
		},
		onKeyDown: (event: React.KeyboardEvent) => {
			const way = {
				ArrowLeft: [-1, 0],
				ArrowRight: [1, 0],
				ArrowUp: [0, -1],
				ArrowDown: [0, 1],
			}[event.key];
			if (!way) return;
			event.preventDefault();
			event.stopPropagation();
			const by = event.shiftKey ? 10 : 1;
			onChange(
				dragArea(area, grip, (way[0] ?? 0) * by, (way[1] ?? 0) * by, size),
			);
		},
	});
	const box = {
		left: `${(area.x / size.width) * 100}%`,
		top: `${(area.y / size.height) * 100}%`,
		width: `${(area.width / size.width) * 100}%`,
		height: `${(area.height / size.height) * 100}%`,
	};
	return (
		<>
			<div className="absolute inset-0 overflow-hidden">
				<div className="crop-shade" style={box} />
			</div>
			<div className="crop-frame" style={box}>
				<button {...part("", "Part to keep")} className="crop-move" />
				{Object.entries(grips).map(([grip, label]) => (
					<button
						key={grip}
						{...part(grip, label)}
						className="crop-grip"
						data-grip={grip}
					/>
				))}
			</div>
		</>
	);
}
