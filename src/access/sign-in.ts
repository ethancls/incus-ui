// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	type GroupAccess,
	isPlainText,
	readScriptlet,
	ruleProblem,
	writeScriptlet,
} from "./groups.ts";

type Config = Record<string, string>;

const builtInRoutes = {
	unix: "allow",
	tls: "allow",
	"tls-restricted": "tls",
	oidc: "allow",
};

type ClientClass = keyof typeof builtInRoutes;

/** What decides for a class of clients, following the fallbacks of Incus. */
export const routeOf = (config: Config, client: ClientClass) =>
	config[`authorization.client.${client}`] ||
	config["authorization.client.default"] ||
	builtInRoutes[client];

export const usesOidc = (config: Config) =>
	Boolean(config["oidc.issuer"] && config["oidc.client.id"]);

/** Incus gives full access to everyone the provider lets in until a route says otherwise. */
export const isOpenToAll = (config: Config) =>
	usesOidc(config) && routeOf(config, "oidc") === "allow";

/** Whether certificates or the local socket would be judged by a new scriptlet too. */
export const sharesScriptlet = (config: Config) =>
	(["tls", "tls-restricted", "unix"] as const).some(
		(client) => routeOf(config, client) === "scriptlet",
	);

/** The groups in force, when people sign in through this UI's scriptlet. */
export function activeGroups(config: Config): GroupAccess | undefined {
	if (!usesOidc(config) || routeOf(config, "oidc") !== "scriptlet") return;
	const scriptlet = readScriptlet(config["authorization.scriptlet"]);
	return scriptlet.state === "ours" ? scriptlet.access : undefined;
}

export interface Provider {
	issuer: string;
	clientId: string;
	scopes: string;
}

const discoveryPath = "/.well-known/openid-configuration";

/** Accepts a pasted discovery address for the issuer. */
export function cleanIssuer(value: string): string {
	const issuer = value.trim();
	return issuer.endsWith(discoveryPath)
		? issuer.slice(0, -discoveryPath.length)
		: issuer;
}

export function isIssuer(value: string): boolean {
	const url = URL.parse(cleanIssuer(value));
	return (
		!!url &&
		["https:", "http:"].includes(url.protocol) &&
		!url.search &&
		!url.hash &&
		!url.username
	);
}

/** Incus separates scopes with commas. */
export const splitScopes = (value: string) =>
	value.split(/[\s,]+/).filter(Boolean);

export const isProvider = ({ issuer, clientId, scopes }: Provider) =>
	isIssuer(issuer) &&
	isPlainText(clientId.trim()) &&
	splitScopes(scopes).includes("openid");

export const isGroupAccess = ({ claim, standard, rules }: GroupAccess) =>
	isPlainText(claim) &&
	(standard || rules.length > 0) &&
	rules.every((rule) => !ruleProblem(rule, standard));

/**
 * Everything goes in one change: Incus checks the scriptlet, installs it and its
 * route, and only then accepts people from the provider.
 */
export const enableChange = (
	provider: Provider,
	access: GroupAccess,
): Config => ({
	"authorization.scriptlet": writeScriptlet(access),
	"authorization.client.oidc": "scriptlet",
	"oidc.issuer": cleanIssuer(provider.issuer),
	"oidc.client.id": provider.clientId.trim(),
	"oidc.scopes": splitScopes(provider.scopes).join(", "),
});

/** The route stays: Incus drops routes before the provider, which would let everyone in. */
export const disableChange: Config = {
	"oidc.issuer": "",
	"oidc.client.id": "",
};

export interface Discovery {
	issuer: string;
	scopes?: string[];
}

/** Asks the provider about itself; many do not answer to a browser. */
export async function discover(
	issuer: string,
	signal: AbortSignal,
): Promise<Discovery | undefined> {
	try {
		const response = await fetch(
			cleanIssuer(issuer).replace(/\/$/, "") + discoveryPath,
			{ credentials: "omit", referrerPolicy: "no-referrer", signal },
		);
		const answer = await response.json();
		if (typeof answer?.issuer !== "string") return;
		return {
			issuer: answer.issuer,
			scopes: Array.isArray(answer.scopes_supported)
				? answer.scopes_supported
				: undefined,
		};
	} catch {
		return;
	}
}
