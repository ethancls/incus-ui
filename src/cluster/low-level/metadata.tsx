// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { translate, useT } from "@/i18n";
import {
	type InstanceDetail,
	instancePath,
	json,
	list,
	message,
	run,
} from "@/instance/api";
import { DrawerForm, Failure, IconAction, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { AddButton, ConfirmDialog, Glyph } from "@/layout/controls";
import { DeleteIcon } from "@/layout/icons";
import { SaveKey, useSaveShortcut } from "@/layout/shortcut";
import { BusyLabel } from "@/layout/spinner";
import { request } from "@/monitoring/api";
import { Empty } from "@/monitoring/panels";
import { segment } from "../api.ts";
import { Labelled } from "../form.tsx";

const templatePath = (instance: InstanceDetail, name?: string) =>
	instancePath(
		instance,
		`/metadata/templates${name ? `?path=${segment(name)}` : ""}`,
	);

async function readTemplate(
	instance: InstanceDetail,
	name: string,
): Promise<string> {
	const response = await fetch(templatePath(instance, name), {
		credentials: "include",
		cache: "no-store",
	});
	const text = await response.text();
	if (!response.ok)
		throw new Error(
			JSON.parse(text).error ||
				translate("Incus answered {status}.", { status: response.status }),
		);
	return text;
}

function TemplateDialog({
	instance,
	template,
	onClose,
	onDone,
}: {
	instance: InstanceDetail;
	template: { name?: string; content: string };
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	return (
		<DrawerForm
			title={template.name ?? "New template"}
			submit={t("Save")}
			whenChanged={!!template.name}
			onClose={onClose}
			onSubmit={async (data) => {
				await run(
					templatePath(instance, template.name ?? String(data.get("name"))),
					{
						method: "POST",
						headers: { "Content-Type": "application/octet-stream" },
						body: String(data.get("content")),
					},
				);
				onDone();
			}}
		>
			{!template.name && (
				<Labelled label={t("File name")}>
					<input
						name="name"
						required
						aria-label={t("File name")}
						placeholder="hosts.tpl"
						className="input"
					/>
				</Labelled>
			)}
			<Labelled label={t("Content")}>
				<textarea
					name="content"
					rows={14}
					aria-label={t("Content")}
					spellCheck={false}
					defaultValue={template.content}
					className="input font-mono"
				/>
			</Labelled>
		</DrawerForm>
	);
}

/** PATCH merges object fields, so removing a key needs a full PUT. */
function removesKey(previous: unknown, next: unknown): boolean {
	if (
		previous &&
		next &&
		typeof previous === "object" &&
		typeof next === "object" &&
		!Array.isArray(previous) &&
		!Array.isArray(next)
	) {
		const before = previous as Record<string, unknown>;
		const after = next as Record<string, unknown>;
		return Object.keys(before).some(
			(key) => !(key in after) || removesKey(before[key], after[key]),
		);
	}
	return false;
}

export function Metadata({ instance }: { instance: InstanceDetail }) {
	const t = useT();
	const url = instancePath(instance, "/metadata");
	const metadata = useLoad(url, async (signal) =>
		JSON.stringify((await request<unknown>(url, { signal })).metadata, null, 2),
	);
	const templates = useLoad(templatePath(instance), (signal) =>
		list<string>(templatePath(instance), signal),
	);
	const [draft, setDraft] = useState<string>();
	const [saving, setSaving] = useState(false);
	const [template, setTemplate] = useState<{
		name?: string;
		content: string;
	}>();
	const [removing, setRemoving] = useState<string>();
	const [failure, setFailure] = useState<string>();
	const error = failure ?? metadata.error ?? templates.error;
	const dirty = draft !== undefined && draft !== metadata.data;
	const save = async () => {
		if (!dirty) return;
		setFailure(undefined);
		setSaving(true);
		try {
			const next = JSON.parse(draft);
			const previous = JSON.parse(metadata.data ?? "{}");
			const method = removesKey(previous, next) ? "PUT" : "PATCH";
			await run(url, json(method, next));
			setDraft(undefined);
			metadata.refresh();
		} catch (cause) {
			setFailure(message(cause));
		}
		setSaving(false);
	};
	useSaveShortcut(save, dirty && !saving);
	return (
		<div className="space-y-4 text-sm">
			{error && <Failure>{error}</Failure>}
			{metadata.data === undefined && !metadata.error ? (
				<Lines />
			) : (
				<>
					<textarea
						aria-label={t("Image metadata as JSON")}
						spellCheck={false}
						value={draft ?? metadata.data ?? ""}
						onChange={(event) => setDraft(event.target.value)}
						className="input max-h-80 overflow-y-auto font-mono"
					/>
					{dirty && (
						<div className="flex gap-2">
							<button
								type="button"
								disabled={saving}
								aria-busy={saving}
								className="control primary disabled:opacity-50"
								onClick={() => void save()}
							>
								<BusyLabel busy={saving}>{t("Save")}</BusyLabel>
								<SaveKey />
							</button>
							<button
								type="button"
								className="control"
								onClick={() => setDraft(undefined)}
							>
								{t("Discard")}
							</button>
						</div>
					)}
				</>
			)}
			<div>
				<h3 className="mb-1 text-[13px] text-muted-foreground">
					{t("Templates")}
				</h3>
				{templates.data?.length === 0 && <Empty>{t("No template yet")}</Empty>}
				<ul className="striped">
					{templates.data?.map((name) => (
						<li
							key={name}
							className="flex min-h-12 items-center gap-1 rounded-lg px-3"
						>
							<button
								type="button"
								className="item-link mr-auto min-w-0 text-left break-all"
								onClick={() => {
									setFailure(undefined);
									readTemplate(instance, name).then(
										(content) => setTemplate({ name, content }),
										(cause: Error) => setFailure(cause.message),
									);
								}}
							>
								{name}
								<Glyph name="open" />
							</button>
							<IconAction
								label={t("Delete {name}", { name: name })}
								icon={DeleteIcon}
								danger
								onClick={() => setRemoving(name)}
							/>
						</li>
					))}
				</ul>
				<AddButton onClick={() => setTemplate({ content: "" })}>
					{t("Add template")}
				</AddButton>
			</div>
			{template && (
				<TemplateDialog
					instance={instance}
					template={template}
					onClose={() => setTemplate(undefined)}
					onDone={templates.refresh}
				/>
			)}
			{removing && (
				<ConfirmDialog
					title={t("Delete {removing}?", { removing: removing })}
					submit={t("Delete")}
					onClose={() => setRemoving(undefined)}
					onConfirm={async () => {
						await run(templatePath(instance, removing), { method: "DELETE" });
						templates.refresh();
					}}
				/>
			)}
		</div>
	);
}
