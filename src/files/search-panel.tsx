// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	closeSearchPanel,
	findNext,
	findPrevious,
	getSearchQuery,
	replaceAll,
	replaceNext,
	SearchQuery,
	setSearchQuery,
} from "@codemirror/search";
import type { EditorView } from "@codemirror/view";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n";
import { Glyph, Hint } from "@/layout/controls";
import { SortDownIcon, SortUpIcon } from "@/layout/icons";

function Toggle({
	label,
	pressed,
	onPress,
	children,
}: {
	label: string;
	pressed: boolean;
	onPress(): void;
	children: ReactNode;
}) {
	const t = useT();
	return (
		<Hint text={label}>
			<button
				type="button"
				className="control px-0! font-mono text-[13px]"
				aria-label={t(label)}
				aria-pressed={pressed}
				onClick={onPress}
			>
				{children}
			</button>
		</Hint>
	);
}

/** Searching and replacing in the open text, with the controls of the page. */
export function SearchPanel({
	view,
	readOnly,
}: {
	view: EditorView;
	readOnly: boolean;
}) {
	const t = useT();
	const input = useRef<HTMLInputElement>(null);
	const [query, setQuery] = useState(() => getSearchQuery(view.state));
	useEffect(() => {
		input.current?.focus();
		input.current?.select();
	}, []);
	const change = (
		next: Partial<
			Pick<SearchQuery, "search" | "replace" | "caseSensitive" | "regexp">
		>,
	) => {
		const { search, replace, caseSensitive, regexp } = query;
		const changed = new SearchQuery({
			search,
			replace,
			caseSensitive,
			regexp,
			...next,
		});
		setQuery(changed);
		view.dispatch({ effects: setSearchQuery.of(changed) });
	};
	const missing =
		query.search !== "" &&
		(!query.valid || !!query.getCursor(view.state).next().done);
	const idle = missing || !query.search;
	const leave = () => {
		closeSearchPanel(view);
		view.focus();
	};
	const close = (
		<button
			type="button"
			className="close-button"
			aria-label={t("Close the search")}
			onClick={leave}
		>
			<Glyph name="remove" />
		</button>
	);
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: Escape leaves the search from any of its fields.
		<div
			className="file-search"
			onKeyDown={(event) => {
				if (event.key !== "Escape") return;
				event.preventDefault();
				event.stopPropagation();
				leave();
			}}
		>
			<div>
				<input
					ref={input}
					{...{ "main-field": "true" }}
					className="input"
					aria-label={t("Search in the file")}
					aria-invalid={missing}
					placeholder={t("Search")}
					spellCheck={false}
					autoComplete="off"
					value={query.search}
					onChange={(event) => change({ search: event.target.value })}
					onKeyDown={(event) => {
						if (event.key !== "Enter") return;
						event.preventDefault();
						(event.shiftKey ? findPrevious : findNext)(view);
					}}
				/>
				<Toggle
					label="Match case"
					pressed={query.caseSensitive}
					onPress={() => change({ caseSensitive: !query.caseSensitive })}
				>
					Aa
				</Toggle>
				<Toggle
					label="Regular expression"
					pressed={query.regexp}
					onPress={() => change({ regexp: !query.regexp })}
				>
					.*
				</Toggle>
				<button
					type="button"
					className="icon-button pointer-coarse:size-11"
					aria-label={t("Previous match")}
					disabled={idle}
					onClick={() => findPrevious(view)}
				>
					<SortUpIcon className="size-4" />
				</button>
				<button
					type="button"
					className="icon-button pointer-coarse:size-11"
					aria-label={t("Next match")}
					disabled={idle}
					onClick={() => findNext(view)}
				>
					<SortDownIcon className="size-4" />
				</button>
				{readOnly && close}
			</div>
			{!readOnly && (
				<div>
					<input
						className="input"
						aria-label={t("Replace with")}
						placeholder={t("Replace with")}
						spellCheck={false}
						autoComplete="off"
						value={query.replace}
						onChange={(event) => change({ replace: event.target.value })}
						onKeyDown={(event) => {
							if (event.key !== "Enter") return;
							event.preventDefault();
							replaceNext(view);
						}}
					/>
					<button
						type="button"
						className="control"
						disabled={idle}
						onClick={() => replaceNext(view)}
					>
						{t("Replace")}
					</button>
					<button
						type="button"
						className="control"
						disabled={idle}
						onClick={() => replaceAll(view)}
					>
						{t("Replace all")}
					</button>
					{close}
				</div>
			)}
		</div>
	);
}
