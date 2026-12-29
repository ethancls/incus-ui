// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useRef } from "react";
import { ConnectionStatus } from "./connection-status";
import { ReadErrorBanner } from "./read-error-banner";
import { TestAnnouncement } from "./test-announcement";

/** The announcement bar across the top of the app, above the sidebar and the page. */
export function TopAnnouncements() {
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		const root = document.documentElement;
		const measure = () => {
			root.style.setProperty("--announcement-h", `${el.offsetHeight}px`);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		return () => {
			observer.disconnect();
			root.style.removeProperty("--announcement-h");
		};
	}, []);
	return (
		<div
			ref={ref}
			data-announcement=""
			className="fixed inset-x-0 top-0 z-90 flex flex-col empty:hidden"
		>
			<ConnectionStatus />
			<ReadErrorBanner />
			{import.meta.env.DEV && <TestAnnouncement />}
		</div>
	);
}
