// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { redirect } from "@tanstack/react-router";
import { useSyncExternalStore } from "react";
import { translate } from "@/i18n";
import { getPreference, setPreference } from "@/layout/preferences";
import { learnRights } from "./rights";

export type Session =
	| {
			state: "trusted";
			method: string;
			name?: string;
			/** Incus gave the server configuration, which it does to whoever reads the whole server. */
			configured: boolean;
	  }
	| { state: "untrusted"; methods: string[]; title?: string }
	| { state: "refused" }
	| { state: "unreachable"; message: string };

type Answer = {
	type?: string;
	error?: string;
	error_code?: number;
	metadata?: {
		auth?: string;
		auth_methods?: string[] | null;
		auth_user_method?: string;
		auth_user_name?: string;
		config?: Record<string, string> | null;
	} | null;
};

const call = (path: string, init: RequestInit = {}) =>
	fetch(path, {
		credentials: "include",
		cache: "no-store",
		signal: AbortSignal.timeout(8000),
		...init,
	});

const answer = (response: Response): Promise<Answer | undefined> =>
	response.json().catch(() => undefined);

const failure = (response: Response, body?: Answer) =>
	body?.error ||
	translate("Incus answered {status}.", { status: response.status });

/** Asks Incus who this browser is; anything Incus did not say counts as unreachable. */
export async function readSession(): Promise<Session> {
	let response: Response;
	try {
		response = await call("/1.0");
	} catch (error) {
		return {
			state: "unreachable",
			message: error instanceof Error ? error.message : String(error),
		};
	}
	const body = await answer(response);
	// Incus always sends metadata, which tells its refusals apart from a proxy's.
	const incus = !!body && "metadata" in body;
	const metadata = body?.metadata;
	if (incus && response.ok && metadata?.auth === "trusted") {
		const method = metadata.auth_user_method;
		if (method === "oidc" || method === "tls") setPreference("signIn", method);
		return {
			state: "trusted",
			method: metadata.auth_user_method ?? "",
			name: metadata.auth_user_name,
			configured: !!metadata.config,
		};
	}
	if (incus && response.ok && metadata?.auth === "untrusted")
		return {
			state: "untrusted",
			methods: metadata.auth_methods ?? [],
			title: metadata.config?.["user.ui.title"],
		};
	// A stale single sign-on cookie is answered with 401 and the provider headers.
	if (incus && response.status === 401)
		return {
			state: "untrusted",
			methods: response.headers.has("X-Incus-OIDC-issuer")
				? ["tls", "oidc"]
				: ["tls"],
		};
	if (incus && response.status === 403) return { state: "refused" };
	return { state: "unreachable", message: failure(response, body) };
}

/** Keeps a return address inside the UI of this origin, as a router path. */
export function safeReturn(value: unknown): string {
	if (typeof value !== "string" || !/^\/(?![/\\])/.test(value)) return "/";
	const url = new URL(`/ui${value}`, location.origin);
	if (url.origin !== location.origin || !url.pathname.startsWith("/ui/"))
		return "/";
	const path = url.pathname.slice(3);
	if (path.startsWith("//") || /^\/auth(\/|$)/.test(path)) return "/";
	return path + url.search + url.hash;
}

const pendingKey = "incus-ui:sign-in";

/** Incus sends the browser back to /ui/ after single sign-on, so the page wanted is kept here. */
function takePending(): string | undefined {
	try {
		const saved = JSON.parse(sessionStorage.getItem(pendingKey) ?? "null");
		sessionStorage.removeItem(pendingKey);
		if (saved && Date.now() - saved.at < 10 * 60_000)
			return safeReturn(saved.to);
	} catch {
		// Without storage the sign-in lands on the Overview.
	}
}

export async function startSingleSignOn(to: string): Promise<void> {
	// Incus answers with an error page when the provider is down, so ask first.
	const response = await call("/oidc/login", { redirect: "manual" });
	if (response.type !== "opaqueredirect" && !response.ok)
		throw new Error(
			(await response.text().catch(() => "")).trim().slice(0, 300) ||
				failure(response),
		);
	try {
		sessionStorage.setItem(pendingKey, JSON.stringify({ to, at: Date.now() }));
	} catch {
		// Without storage the sign-in lands on the Overview.
	}
	location.assign("/oidc/login");
}

/** Whether this server takes access tokens in the browser, which older ones do not. */
export async function supportsAccessToken(): Promise<boolean> {
	const response = await call("/tls/login").catch(() => undefined);
	return response?.status !== 404;
}

export async function signInWithToken(input: string): Promise<void> {
	const token = input.replace(/\s+/g, "");
	if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token))
		throw new Error(translate("This is not an access token."));
	const response = await call("/tls/login", {
		method: "POST",
		headers: { Authorization: `Bearer ${token}` },
	});
	if (response.status === 403)
		throw new Error(
			translate(
				"The server refused this token. It has expired or its certificate is not trusted.",
			),
		);
	if (!response.ok) throw new Error(failure(response, await answer(response)));
	const session = await readSession();
	if (session.state !== "trusted")
		throw new Error(
			session.state === "unreachable"
				? session.message
				: translate("The browser did not keep the sign-in cookie."),
		);
	setPreference("tokenUntil", String(tokenExpiry(token)));
}

function tokenExpiry(token: string): number {
	try {
		const payload = token.split(".")[1] ?? "";
		const { exp } = JSON.parse(
			atob(payload.replace(/-/g, "+").replace(/_/g, "/")),
		);
		if (typeof exp === "number") return exp * 1000;
	} catch {
		// A token without a readable expiry is treated as short lived.
	}
	return Date.now() + 60 * 60_000;
}

/** Adds the certificate this browser presents to the trust store, using a trust token. */
export async function trustBrowser(token: string): Promise<void> {
	const response = await call("/1.0/certificates", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ type: "client", trust_token: token.trim() }),
	});
	if (response.ok) return;
	const body = await answer(response);
	if (response.status === 403)
		throw new Error(translate("The server refused this trust token."));
	if (body?.error?.includes("No client certificate"))
		throw new Error(
			translate(
				"The browser presented no certificate. It must connect straight to Incus, without a proxy that ends TLS; the trust token is now used up.",
			),
		);
	throw new Error(failure(response, body));
}

let current: Session | undefined;
const listeners = new Set<() => void>();

function remember(session: Session): Session {
	current = session;
	for (const listener of listeners) listener();
	return session;
}

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

/** Who Incus says is signed in; it gives an identifier and no picture. */
export function useAccount() {
	const session = useSyncExternalStore(subscribe, () => current);
	return session?.state === "trusted" ? session : undefined;
}

/** The sessions this page can end: single sign-on, and the access tokens it signed in with. */
export function useSignOut(): (() => Promise<void>) | undefined {
	const session = useSyncExternalStore(subscribe, () => current);
	if (session?.state !== "trusted") return;
	if (session.method === "oidc") return () => signOut(["/oidc/logout"]);
	if (Number(getPreference("tokenUntil")) > Date.now())
		return () => signOut(["/tls/logout"]);
}

export async function signOut(
	paths = ["/oidc/logout", "/tls/logout"],
): Promise<void> {
	for (const path of paths) {
		const response = await call(path, {
			method: path === "/tls/logout" ? "POST" : "GET",
		});
		// A server without single sign-on has no logout for it.
		if (!response.ok && response.status !== 404)
			throw new Error(failure(response));
	}
	setPreference("tokenUntil", undefined);
	location.assign("/ui/auth");
}

/**
 * Decides what a visitor is shown before any page renders; Incus itself is what protects the data.
 * The sign-in pages are for the untrusted, every other page is for the trusted.
 */
export async function guard({
	pathname,
	href,
	search,
}: {
	pathname: string;
	href: string;
	search: object;
}): Promise<{ session: Session }> {
	if (!/^\/auth(\/|$)/.test(pathname))
		return { session: await requireSession(href) };
	const session = await readSession();
	if (session.state === "trusted")
		throw redirect({
			href: `/ui${safeReturn("return" in search ? search.return : "/")}`,
			reloadDocument: true,
		});
	return { session };
}

/** A slow server does not hold the page back for longer. */
const RIGHTS_WAIT_MS = 3000;

/** Other failures than a refusal stay in the app, under its announcement. */
async function requireSession(wanted: string): Promise<Session> {
	if (current?.state === "trusted") return current;
	const session = remember(await readSession());
	if (session.state === "unreachable") return session;
	const pending = takePending();
	const to = safeReturn(wanted === "/" ? (pending ?? wanted) : wanted);
	if (session.state === "trusted") {
		if (to !== wanted && wanted === "/")
			throw redirect({ href: `/ui${to}`, reloadDocument: true });
		// Known before the first page, so nothing shows that then goes away.
		await Promise.race([
			learnRights(session.configured),
			new Promise((done) => setTimeout(done, RIGHTS_WAIT_MS)),
		]);
		return session;
	}
	throw redirect({
		to: "/auth",
		search: {
			...(to !== "/" && { return: to }),
			...(pending && { refused: true }),
		},
		replace: true,
	});
}

/** Leaves the app for the sign-in page when a session that was open has ended. */
export async function checkSession(): Promise<void> {
	const session = await readSession();
	if (session.state !== "untrusted" && session.state !== "refused") return;
	const wanted =
		location.pathname.replace(/^\/ui/, "") + location.search + location.hash;
	location.assign(`/ui/auth?return=${encodeURIComponent(safeReturn(wanted))}`);
}
