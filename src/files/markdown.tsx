// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { SyntaxNode } from "@lezer/common";
import { GFM, parser } from "@lezer/markdown";
import { createElement, Fragment, type ReactNode } from "react";
import { useT } from "@/i18n";
import { ImageIcon } from "@/layout/icons";
import { useFile } from "./frame.tsx";
import { folderOf, type Place, resolve } from "./source.ts";

const markdown = parser.configure(GFM);

/** The words inside HTML, read in a document that runs and loads nothing. */
function wordsOf(html: string) {
	const { body } = new DOMParser().parseFromString(html, "text/html");
	for (const element of body.querySelectorAll("script, style, template"))
		element.remove();
	return body.textContent ?? "";
}

const plain: Record<string, string> = {
	Paragraph: "p",
	ATXHeading1: "h1",
	ATXHeading2: "h2",
	ATXHeading3: "h3",
	ATXHeading4: "h4",
	ATXHeading5: "h5",
	ATXHeading6: "h6",
	SetextHeading1: "h1",
	SetextHeading2: "h2",
	Blockquote: "blockquote",
	BulletList: "ul",
	ListItem: "li",
	Emphasis: "em",
	StrongEmphasis: "strong",
	Strikethrough: "del",
	TableCell: "td",
	TableRow: "tr",
};

/** Signs of the language itself, which the page does not show. */
const silent =
	/Mark$|^(?:LinkTitle|LinkLabel|LinkReference|TableDelimiter|Comment|CommentBlock|ProcessingInstruction|ProcessingInstructionBlock|CodeInfo)$/;

const withoutSlashes = (text: string) =>
	text.replace(/\\([!-/:-@[-`{-~])/g, "$1");

/**
 * Markdown as elements of the page, built one by one: nothing of the text is ever read as HTML,
 * no picture is fetched from elsewhere, and a link only leads to the web or to another file.
 */
function draw(text: string, file: string, onOpen: (place: Place) => void) {
	const tree = markdown.parse(text);
	const of = (node: SyntaxNode) => text.slice(node.from, node.to);
	const addresses = new Map<string, string>();
	tree.iterate({
		enter({ name, node }) {
			if (name !== "LinkReference") return;
			const label = node.getChild("LinkLabel");
			const url = node.getChild("URL");
			if (label && url) addresses.set(of(label).toLowerCase(), of(url));
		},
	});

	const inside = (
		node: SyntaxNode,
		{ from, to }: { from: number; to: number } = node,
	) => {
		const parts: ReactNode[] = [];
		let end = from;
		for (let child = node.firstChild; child; child = child.nextSibling) {
			if (child.from < from || child.to > to) continue;
			if (child.from > end) parts.push(text.slice(end, child.from));
			parts.push(<Fragment key={child.from}>{element(child)}</Fragment>);
			end = Math.max(end, child.to);
		}
		if (to > end) parts.push(text.slice(end, to));
		return parts;
	};
	/** Without the blank lines between blocks, which would be text in a list or a table. */
	const blocks = (node: SyntaxNode) =>
		inside(node).filter((part) => typeof part !== "string" || part.trim());
	const words = (node: SyntaxNode) => {
		const [open, close] = node.getChildren("LinkMark");
		return { from: open?.to ?? node.from, to: close?.from ?? node.to };
	};
	const addressOf = (node: SyntaxNode) => {
		const url = node.getChild("URL");
		if (url) return withoutSlashes(of(url).replace(/^<|>$/g, ""));
		const label = node.getChild("LinkLabel");
		const { from, to } = words(node);
		return addresses.get(
			(label && of(label) !== "[]"
				? of(label)
				: `[${text.slice(from, to)}]`
			).toLowerCase(),
		);
	};
	const link = (address: string | undefined, children: ReactNode) => {
		if (address && /^(?:https?:\/\/|mailto:)/i.test(address))
			return (
				<a href={address} target="_blank" rel="noopener noreferrer nofollow">
					{children}
				</a>
			);
		// Any other scheme could run something, so its words stay and the link goes.
		if (!address || /^(?:[a-z][a-z\d+.-]*:|#|\/\/)/i.test(address))
			return children;
		let path = address.replace(/[?#].*$/, "");
		try {
			path = decodeURIComponent(path);
		} catch {
			// A stray percent sign belongs to the name.
		}
		return (
			<button
				type="button"
				onClick={() => onOpen({ file: resolve(folderOf(file), path) })}
			>
				{children}
			</button>
		);
	};

	const element = (node: SyntaxNode): ReactNode => {
		const { name } = node;
		if (silent.test(name)) return null;
		const tag = plain[name];
		if (tag)
			return createElement(
				tag,
				null,
				...(/^(?:BulletList|TableRow)$/.test(name) ? blocks : inside)(node),
			);
		switch (name) {
			case "Document":
				return blocks(node);
			case "OrderedList": {
				const mark = node.firstChild?.getChild("ListMark");
				return (
					<ol start={mark ? Number.parseInt(of(mark), 10) : undefined}>
						{blocks(node)}
					</ol>
				);
			}
			case "Task": {
				const mark = node.getChild("TaskMarker");
				return (
					<>
						<input
							type="checkbox"
							disabled
							checked={!!mark && /x/i.test(of(mark))}
							readOnly
						/>
						{inside(node)}
					</>
				);
			}
			case "TaskMarker":
				return null;
			case "HorizontalRule":
				return <hr />;
			case "HardBreak":
				return <br />;
			case "InlineCode": {
				const [open, close] = node.getChildren("CodeMark");
				return (
					<code>
						{text.slice(open?.to ?? node.from, close?.from ?? node.to)}
					</code>
				);
			}
			case "FencedCode":
			case "CodeBlock":
				return (
					<pre>
						<code>{node.getChildren("CodeText").map(of).join("")}</code>
					</pre>
				);
			case "Table": {
				const head = node.getChild("TableHeader");
				return (
					<div className="overflow-x-auto">
						<table>
							{head && (
								<thead>
									<tr>
										{head.getChildren("TableCell").map((cell) => (
											<th key={cell.from}>{inside(cell)}</th>
										))}
									</tr>
								</thead>
							)}
							<tbody>
								{node.getChildren("TableRow").map((row) => (
									<Fragment key={row.from}>{element(row)}</Fragment>
								))}
							</tbody>
						</table>
					</div>
				);
			}
			case "Link":
				return link(addressOf(node), inside(node, words(node)));
			case "Autolink":
			case "URL": {
				const address = of(node).replace(/^<|>$/g, "");
				return link(
					/^www\./i.test(address)
						? `https://${address}`
						: /^[^\s:/]+@[^\s:/]+$/.test(address)
							? `mailto:${address}`
							: address,
					address,
				);
			}
			case "Image": {
				const { from, to } = words(node);
				return <Picture address={addressOf(node)} alt={text.slice(from, to)} />;
			}
			case "Escape":
				return text.slice(node.from + 1, node.to);
			case "Entity":
				return wordsOf(of(node));
			case "HTMLTag":
				return null;
			case "HTMLBlock": {
				const said = wordsOf(of(node)).trim();
				return said && <p>{said}</p>;
			}
			default:
				return inside(node);
		}
	};
	return element(tree.topNode);
}

/** A picture is named, not fetched. */
function Picture({ address, alt }: { address?: string; alt: string }) {
	const t = useT();
	return (
		<span className="inline-flex items-center gap-1.5 align-middle text-muted-foreground">
			<ImageIcon className="size-4 shrink-0" />
			{alt || address || t("Image")}
		</span>
	);
}

export default function MarkdownPreview({ text }: { text: string }) {
	const t = useT();
	const { file, onOpen } = useFile();
	return (
		<article aria-label={t("Preview")} className="markdown">
			{draw(text, file, onOpen)}
		</article>
	);
}
