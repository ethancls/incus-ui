// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { openSearchPanel } from "@codemirror/search";
import { type Text, Transaction } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n";
import { Lines } from "@/instance/ui";
import { ConfirmDialog } from "@/layout/controls";
import { EyeIcon, SaveIcon, SearchIcon, WrapIcon } from "@/layout/icons";
import { useReadOnly } from "@/layout/read-only";
import { SaveKey, useSaveShortcut } from "@/layout/shortcut";
import { BusyLabel } from "@/layout/spinner";
import { track } from "@/layout/task";
import { notifyFailure } from "@/layout/toast";
import { UnsavedGuard } from "@/layout/unsaved";
import { ChangedDialog } from "./changed-dialog.tsx";
import { CodeEditor, useWrap } from "./code-editor.tsx";
import {
	encodeText,
	encodingNames,
	newlineNames,
	type TextFormat,
} from "./content.ts";
import { Frame, useFile } from "./frame.tsx";
import { languageOf } from "./languages.ts";
import type { OpenedAs } from "./open.ts";
import { changedSince } from "./save.ts";
import { isDrawing } from "./shapes.ts";
import { nameOf, stat as readStat, write } from "./source.ts";

const MarkdownPreview = lazy(() => import("./markdown.tsx"));
const Drawing = lazy(() => import("./drawing.tsx"));

/** The text as it goes back to the file, with the line ends it had. */
const contentOf = ({ state }: EditorView, { mixed, newline }: TextFormat) =>
	mixed
		? state.sliceDoc()
		: state.doc.sliceString(0, state.doc.length, newline);

/** A text that can be edited, and written back the way it was written. */
export default function TextFile({ opened }: { opened: OpenedAs<"text"> }) {
	const t = useT();
	const { source, file, onReload, onWritten } = useFile();
	const readOnly = useReadOnly();
	const name = nameOf(file);
	const view = useRef<EditorView>(undefined);
	const saved = useRef<Text>(undefined);
	const seen = useRef(opened);
	const [stat, setStat] = useState(opened.stat);
	const [format, setFormat] = useState(opened.format);
	const [modified, setModified] = useState(false);
	const [saving, setSaving] = useState(false);
	/** What stands in the way of saving until the person decides. */
	const [question, setQuestion] = useState<"changed" | "encoding">();
	// A drawing is looked at first, and its text is one press away.
	const [drawing] = useState(() => isDrawing(opened.text));
	const [preview, setPreview] = useState(drawing ? opened.text : undefined);
	const [wrap, toggleWrap] = useWrap();
	const language = languageOf(file, opened.text)?.name;

	// The refresh button reads the file again: what was typed stays, the rest follows.
	useEffect(() => {
		const editor = view.current;
		if (seen.current === opened || !editor) return;
		seen.current = opened;
		if (modified) return;
		setStat(opened.stat);
		setFormat(opened.format);
		const { state } = editor;
		const next = state.toText(opened.text);
		if (!state.doc.eq(next))
			editor.dispatch({
				changes: { from: 0, to: state.doc.length, insert: next },
				annotations: Transaction.addToHistory.of(false),
			});
		saved.current = editor.state.doc;
		setModified(false);
		setPreview((current) => (current === undefined ? current : opened.text));
	}, [opened, modified]);

	const lacking = (as: TextFormat) =>
		t("Some characters do not exist in {name}.", {
			name: encodingNames[as.encoding],
		});
	/** `inline` leaves the reason of a failure to the caller. */
	const persist = async (as: TextFormat, inline = false) => {
		const editor = view.current;
		if (!editor) return;
		const { doc } = editor.state;
		const bytes = encodeText(contentOf(editor, format), as);
		if (!bytes) throw new Error(lacking(as));
		await track(
			{
				icon: SaveIcon,
				title: t("Saving {name}", { name }),
				done: t("{name} saved", { name }),
				failed: t("Could not save {name}", { name }),
				retry: () => void save(as),
				inline: () => inline,
			},
			() => write(source, stat.path, new Blob([bytes]), stat),
		);
		saved.current = doc;
		setModified(!editor.state.doc.eq(doc));
		setFormat(as);
		setStat(await readStat(source, stat.path).catch(() => stat));
		onWritten();
	};
	const save = async (as = format, overwrite = false) => {
		const editor = view.current;
		if (!editor) return;
		setSaving(true);
		try {
			if (!encodeText(contentOf(editor, format), as)) setQuestion("encoding");
			else if (!overwrite && (await changedSince(source, stat)))
				setQuestion("changed");
			// A failure to write is told by its toast.
			else await persist(as).catch(() => {});
		} catch (cause) {
			notifyFailure(t("Could not save {name}", { name }), cause);
		}
		setSaving(false);
	};
	useSaveShortcut(() => void save(), !readOnly && modified && !saving);

	return (
		<Frame
			stat={stat}
			modified={modified}
			facts={[
				language,
				format.encoding !== "utf-8" && encodingNames[format.encoding],
				format.mixed
					? t("Mixed line ends")
					: format.newline !== "\n" && newlineNames[format.newline],
				readOnly && t("Read-only"),
			]}
			actions={[
				...(drawing || language === "Markdown"
					? [
							{
								label: "Preview",
								icon: EyeIcon,
								pressed: preview !== undefined,
								onSelect: () =>
									setPreview(
										preview === undefined
											? view.current?.state.sliceDoc()
											: undefined,
									),
							},
						]
					: []),
				{
					label: "Search",
					icon: SearchIcon,
					disabled: preview !== undefined,
					onSelect: () => view.current && openSearchPanel(view.current),
				},
				{
					label: "Wrap lines",
					icon: WrapIcon,
					pressed: wrap,
					disabled: preview !== undefined,
					onSelect: toggleWrap,
				},
			]}
			save={
				!readOnly && (
					<button
						type="button"
						className="primary ml-1"
						disabled={!modified || saving}
						aria-busy={saving}
						onClick={() => void save()}
					>
						<BusyLabel busy={saving}>{t("Save")}</BusyLabel>
						<SaveKey />
					</button>
				)
			}
		>
			<div className="size-full" hidden={preview !== undefined}>
				<CodeEditor
					path={file}
					text={opened.text}
					label={t("Content of {name}", { name })}
					readOnly={readOnly}
					wrap={wrap}
					separator={opened.format.mixed ? "\n" : undefined}
					onReady={(editor) => {
						view.current = editor;
						saved.current = editor.state.doc;
					}}
					onChange={(editor) =>
						setModified(!!saved.current && !editor.state.doc.eq(saved.current))
					}
				/>
			</div>
			{preview !== undefined && (
				<Suspense
					fallback={
						<div className="px-4">
							<Lines />
						</div>
					}
				>
					{drawing ? (
						<Drawing name={name} text={preview} format={format} />
					) : (
						<MarkdownPreview text={preview} />
					)}
				</Suspense>
			)}
			<UnsavedGuard
				dirty={modified}
				onSave={async () => {
					if (await changedSince(source, stat))
						throw new Error(t("This file changed on the server"));
					await persist(format, true);
				}}
			/>
			{question === "changed" && (
				<ChangedDialog
					onKeep={() => setQuestion(undefined)}
					onReload={onReload}
					onOverwrite={() => {
						setQuestion(undefined);
						void save(format, true);
					}}
				/>
			)}
			{question === "encoding" && (
				<ConfirmDialog
					title={t("Save as UTF-8?")}
					submit={t("Save")}
					danger={false}
					onClose={() => setQuestion(undefined)}
					onConfirm={() =>
						void save({ ...format, encoding: "utf-8", mark: false })
					}
				>
					<p className="text-muted-foreground">{lacking(format)}</p>
				</ConfirmDialog>
			)}
		</Frame>
	);
}
