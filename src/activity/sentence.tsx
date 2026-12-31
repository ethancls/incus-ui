// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { Fragment, type ReactNode } from "react";
import { statusLabel, useT } from "@/i18n";
import { Glyph } from "@/layout/controls";
import type { Requestor } from "./api.ts";
import { type Entry, targets } from "./entries.ts";
import { EntityLink } from "./parts.tsx";

/** Sentences are whole messages, so each language keeps its own word order. */
const verbs: Record<string, [someone: string, unknown: string]> = {
	"agent-started": [
		"{who} connected the agent of {object}",
		"The agent of {object} connected",
	],
	"agent-stopped": [
		"{who} disconnected the agent of {object}",
		"The agent of {object} disconnected",
	],
	"console-reset": [
		"{who} cleared the console log of {object}",
		"The console log of {object} was cleared",
	],
	"console-retrieved": [
		"{who} downloaded the console log of {object}",
		"The console log of {object} was downloaded",
	],
	"health-changed": [
		"{who} changed the health of {object}",
		"The health of {object} changed",
	],
	acknowledged: ["{who} acknowledged {object}", "Acknowledged: {object}"],
	added: ["{who} added {object}", "Added: {object}"],
	console: [
		"{who} opened the console of {object}",
		"The console of {object} was opened",
	],
	created: ["{who} created {object}", "Created: {object}"],
	deleted: ["{who} deleted {object}", "Deleted: {object}"],
	disabled: ["{who} disabled {object}", "Disabled: {object}"],
	enabled: ["{who} enabled {object}", "Enabled: {object}"],
	evacuated: ["{who} evacuated {object}", "Evacuated: {object}"],
	exec: ["{who} ran a command in {object}", "A command ran in {object}"],
	healed: ["{who} healed {object}", "Healed: {object}"],
	migrated: ["{who} moved {object}", "Moved: {object}"],
	offline: ["{who} marked {object} offline", "Went offline: {object}"],
	paused: ["{who} paused {object}", "Paused: {object}"],
	pushed: ["{who} sent {object}", "Sent: {object}"],
	ready: ["{who} reported {object} ready", "Ready: {object}"],
	refreshed: ["{who} refreshed {object}", "Refreshed: {object}"],
	removed: ["{who} removed {object}", "Removed: {object}"],
	renamed: ["{who} renamed {object}", "Renamed: {object}"],
	reset: ["{who} reset {object}", "Reset: {object}"],
	restarted: ["{who} restarted {object}", "Restarted: {object}"],
	restored: ["{who} restored {object}", "Restored: {object}"],
	resumed: ["{who} resumed {object}", "Resumed: {object}"],
	retrieved: ["{who} downloaded {object}", "Downloaded: {object}"],
	shutdown: ["{who} shut down {object}", "Shut down: {object}"],
	started: ["{who} started {object}", "Started: {object}"],
	stopped: ["{who} stopped {object}", "Stopped: {object}"],
	updated: ["{who} updated {object}", "Updated: {object}"],
};

const objects: Record<string, string> = {
	certificate: "certificate {name}",
	cluster: "the cluster {name}",
	"cluster-certificate": "the cluster certificate {name}",
	"cluster-group": "cluster group {name}",
	"cluster-member": "cluster member {name}",
	"cluster-token": "a join token {name}",
	config: "the server settings {name}",
	image: "image {name}",
	"image-alias": "image alias {name}",
	"image-secret": "an image download key {name}",
	instance: "instance {name}",
	"instance-backup": "instance backup {name}",
	"instance-file": "a file of instance {name}",
	"instance-log": "a log of instance {name}",
	"instance-metadata": "the metadata of instance {name}",
	"instance-metadata-template": "a template of instance {name}",
	"instance-snapshot": "snapshot {name}",
	network: "network {name}",
	"network-acl": "network ACL {name}",
	"network-address-set": "address set {name}",
	"network-forward": "network forward {name}",
	"network-integration": "network integration {name}",
	"network-load-balancer": "load balancer {name}",
	"network-peer": "network peering {name}",
	"network-zone": "network zone {name}",
	"network-zone-record": "zone record {name}",
	operation: "an operation {name}",
	profile: "profile {name}",
	project: "project {name}",
	"storage-bucket": "bucket {name}",
	"storage-bucket-key": "bucket key {name}",
	"storage-pool": "storage pool {name}",
	"storage-volume": "volume {name}",
	"storage-volume-backup": "volume backup {name}",
	"storage-volume-snapshot": "volume snapshot {name}",
	warning: "a warning {name}",
};

/** Splits an action such as `instance-snapshot-created` into object and verb. */
export function parseAction(action: string) {
	// These two name the verb alone.
	if (action === "instance-exec") return { object: "instance", verb: "exec" };
	if (action === "instance-console")
		return { object: "instance", verb: "console" };
	const verb = Object.keys(verbs)
		.sort((a, b) => b.length - a.length)
		.find((name) => action.endsWith(`-${name}`));
	const object = verb && action.slice(0, -verb.length - 1);
	return object && objects[object] ? { object, verb } : undefined;
}

/** The words after the collection names in a path such as /1.0/instances/web/snapshots/one. */
function nameOf(path: string) {
	const [, , , ...rest] = new URL(path, "http://incus").pathname.split("/");
	return rest
		.filter((part) => part !== "custom")
		.filter((_, index) => index % 2 === 0)
		.map(decodeURIComponent)
		.join("/");
}

/** Fills the {name} holes of a message with elements. */
function fill(message: string, parts: Record<string, ReactNode>) {
	return message.split(/(\{\w+\})/).map((piece, index) => (
		// biome-ignore lint/suspicious/noArrayIndexKey: Pieces keep their place.
		<Fragment key={index}>
			{/^\{\w+\}$/.test(piece) ? parts[piece.slice(1, -1)] : piece}
		</Fragment>
	));
}

/** The person behind a request, as far as Incus says. */
export function actor(
	requestor: Requestor | undefined,
	names: Record<string, string>,
): string | undefined {
	const name = requestor?.username;
	if (!name) return undefined;
	return (
		names[name] ?? (/^[0-9a-f]{64}$/.test(name) ? name.slice(0, 12) : name)
	);
}

function Target({ path }: { path: string }) {
	const url = new URL(path, "http://incus");
	const [, , kind, name, ...rest] = url.pathname.split("/");
	if (!name) return null;
	const label = nameOf(path);
	if (kind !== "instances")
		return rest.length ? (
			<strong>{label}</strong>
		) : (
			<EntityLink
				path={path}
				short={/^[0-9a-f]{64}$/.test(label) ? label.slice(0, 12) : undefined}
			/>
		);
	return (
		<Link
			to="/instances/$project/$name"
			params={{
				project: url.searchParams.get("project") ?? "default",
				name: decodeURIComponent(name),
			}}
			className="timeline-link"
		>
			{label}
			<Glyph name="open" />
		</Link>
	);
}

/** A name; one this page worked out itself says so. */
function Who({ name, deduced }: { name?: string; deduced: boolean }) {
	const t = useT();
	return (
		<>
			<strong>{name}</strong>
			{deduced && (
				<span className="text-muted-foreground"> ({t("deduced")})</span>
			)}
		</>
	);
}

/** What happened, in words, with a link to what it happened to. */
export function Sentence({
	entry,
	names,
}: {
	entry: Entry;
	names: Record<string, string>;
}) {
	const t = useT();
	const change = (
		action: string,
		source: string,
		requestor: Requestor | undefined,
		deduced = false,
	) => {
		const parsed = parseAction(action);
		if (!parsed) return undefined;
		const who = actor(requestor, names);
		const [someone, unknown] = verbs[parsed.verb] as [string, string];
		return fill(t(who ? someone : unknown), {
			who: <Who name={who} deduced={deduced} />,
			object: fill(t(objects[parsed.object] as string), {
				name: <Target path={source} />,
			}),
		});
	};
	if (entry.kind === "change") {
		const { message, source = "", requestor } = entry.event;
		return (
			change(message, source, requestor) ?? (
				<>
					{message} <Target path={source} />
				</>
			)
		);
	}
	if (entry.kind === "log") return <strong>{entry.event.message}</strong>;
	if (entry.kind === "warning") {
		const { type, entity_url } = entry.warning;
		return (
			<>
				<strong>{type}</strong>
				{entity_url && (
					<>
						{" · "}
						<Target path={entity_url} />
					</>
				)}
			</>
		);
	}
	const { operation, events, requestor, state } = entry;
	const first = events[0];
	if (state === "done" && first) {
		const sentence = change(first.message, first.source ?? "", requestor, true);
		if (sentence) return <>{sentence}</>;
	}
	const who = actor(requestor, names);
	return (
		<>
			<strong>{statusLabel(operation.description ?? t("Operation"))}</strong>{" "}
			{targets(operation).map((path) => (
				<Fragment key={path}>
					<Target path={path} />{" "}
				</Fragment>
			))}
			{who && fill(t("by {who}"), { who: <Who name={who} deduced /> })}
		</>
	);
}
