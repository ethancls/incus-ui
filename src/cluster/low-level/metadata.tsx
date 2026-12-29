// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import {
	type InstanceDetail,
	instancePath,
	json,
	list,
	run,
} from "@/instance/api";
import { Failure, IconAction, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { AddIcon, DeleteIcon, RenameIcon } from "@/layout/icons";
import { request } from "@/monitoring/api";
import { segment } from "../api.ts";
import { FormDialog, Labelled } from "../form.tsx";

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
			JSON.parse(text).error || `Incus answered ${response.status}.`,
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
	return (
		<FormDialog
			title={template.name ?? "New template"}
			submit="Save"
			size="large"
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
				<Labelled label="File name">
					<input
						name="name"
						required
						aria-label="File name"
						placeholder="hosts.tpl"
						className="input"
					/>
				</Labelled>
			)}
			<Labelled label="Content">
				<textarea
					name="content"
					rows={14}
					aria-label="Content"
					spellCheck={false}
					defaultValue={template.content}
					className="input font-mono"
				/>
			</Labelled>
		</FormDialog>
	);
}

export function Metadata({ instance }: { instance: InstanceDetail }) {
	const url = instancePath(instance, "/metadata");
	const metadata = useLoad(url, async (signal) =>
		JSON.stringify((await request<unknown>(url, { signal })).metadata, null, 2),
	);
	const templates = useLoad(templatePath(instance), (signal) =>
		list<string>(templatePath(instance), signal),
	);
	const [editing, setEditing] = useState<"metadata">();
	const [template, setTemplate] = useState<{
		name?: string;
		content: string;
	}>();
	const [removing, setRemoving] = useState<string>();
	const [failure, setFailure] = useState<string>();
	const error = failure ?? metadata.error ?? templates.error;
	return (
		<div className="space-y-4 text-sm">
			{error && <Failure>{error}</Failure>}
			{metadata.data === undefined && !metadata.error ? (
				<Lines />
			) : (
				<>
					<pre className="log max-h-64!">{metadata.data}</pre>
					<button
						type="button"
						className="control"
						onClick={() => setEditing("metadata")}
					>
						<RenameIcon className="size-4" />
						Edit metadata
					</button>
				</>
			)}
			<div>
				<h3 className="mb-1 text-[13px] text-muted-foreground">Templates</h3>
				<ul className="striped">
					{templates.data?.map((name) => (
						<li
							key={name}
							className="flex min-h-12 items-center gap-1 rounded-lg px-3"
						>
							<span className="mr-auto min-w-0 break-all">{name}</span>
							<IconAction
								label={`Edit ${name}`}
								icon={RenameIcon}
								onClick={() => {
									setFailure(undefined);
									readTemplate(instance, name).then(
										(content) => setTemplate({ name, content }),
										(cause: Error) => setFailure(cause.message),
									);
								}}
							/>
							<IconAction
								label={`Delete ${name}`}
								icon={DeleteIcon}
								danger
								onClick={() => setRemoving(name)}
							/>
						</li>
					))}
				</ul>
				<button
					type="button"
					className="control mt-2"
					onClick={() => setTemplate({ content: "" })}
				>
					<AddIcon className="size-4" />
					New template
				</button>
			</div>
			{editing === "metadata" && (
				<FormDialog
					title="Image metadata"
					submit="Save"
					size="large"
					onClose={() => setEditing(undefined)}
					onSubmit={async (data) => {
						await run(url, json("PUT", JSON.parse(String(data.get("json")))));
						metadata.refresh();
					}}
				>
					<textarea
						name="json"
						rows={18}
						aria-label="Image metadata as JSON"
						spellCheck={false}
						defaultValue={metadata.data}
						className="input font-mono"
					/>
				</FormDialog>
			)}
			{template && (
				<TemplateDialog
					instance={instance}
					template={template}
					onClose={() => setTemplate(undefined)}
					onDone={templates.refresh}
				/>
			)}
			{removing && (
				<FormDialog
					title={`Delete ${removing}?`}
					submit="Delete"
					danger
					onClose={() => setRemoving(undefined)}
					onSubmit={async () => {
						await run(templatePath(instance, removing), { method: "DELETE" });
						templates.refresh();
					}}
				/>
			)}
		</div>
	);
}
