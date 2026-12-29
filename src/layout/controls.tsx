// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { Select as BaseSelect } from "@base-ui/react/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@hyecompany/vem-ui";
import {
	type ComponentType,
	type ReactElement,
	type ReactNode,
	useEffect,
	useState,
} from "react";
import {
	CheckIcon,
	CheckMarkIcon,
	CopyIcon,
	InfoIcon,
	MinusIcon,
	MoreIcon,
} from "./icons";

type Icon = ComponentType<{ className?: string }>;

const glyphs = {
	open: "↗",
	back: "←",
	up: "↑",
	falling: "↓",
	next: "›",
	down: "›",
	add: "+",
	remove: "×",
};

/** Arrows and signs drawn by the text font, so they weigh the same as the words. */
export function Glyph({
	name,
	className = "",
}: {
	name: keyof typeof glyphs;
	className?: string;
}) {
	return (
		<span aria-hidden="true" data-glyph={name} className={`glyph ${className}`}>
			{glyphs[name]}
		</span>
	);
}

/** Takes one line out of a form. */
export function RemoveButton({
	label,
	onClick,
}: {
	label: string;
	onClick(): void;
}) {
	return (
		<button
			type="button"
			aria-label={label}
			onClick={onClick}
			className="remove-button"
		>
			<Glyph name="remove" />
		</button>
	);
}

/** Adds one line to a form. */
export function AddButton({
	children,
	onClick,
}: {
	children: ReactNode;
	onClick(): void;
}) {
	return (
		<button type="button" onClick={onClick} className="add-button">
			<Glyph name="add" />
			{children}
		</button>
	);
}

const documentation = "https://linuxcontainers.org/incus/docs/main/";

/** Explains a field people may not know, with a way to read more. */
export function Info({
	about,
	children,
	page = "",
}: {
	about: string;
	children: ReactNode;
	/** Path in the Incus documentation, such as "reference/instance_options/#boot". */
	page?: string;
}) {
	const [open, setOpen] = useState(false);
	return (
		<BasePopover.Root open={open} onOpenChange={setOpen}>
			<BasePopover.Trigger
				aria-label={`About ${about}`}
				openOnHover
				delay={250}
				className="info-button"
			>
				<InfoIcon />
			</BasePopover.Trigger>
			<BasePopover.Portal>
				<BasePopover.Positioner sideOffset={6} className="z-70 outline-none">
					<BasePopover.Popup className="floating info-popup">
						<BasePopover.Close aria-label="Close" className="info-close">
							<Glyph name="remove" />
						</BasePopover.Close>
						<BasePopover.Description render={<div />} className="info-body">
							{children}
						</BasePopover.Description>
						<a
							href={documentation + page}
							target="_blank"
							rel="noreferrer"
							className="info-doc"
						>
							Documentation
							<Glyph name="open" />
						</a>
					</BasePopover.Popup>
				</BasePopover.Positioner>
			</BasePopover.Portal>
		</BasePopover.Root>
	);
}

/** A short name or value shown on hover and focus. */
export function Hint({
	text,
	side = "top",
	children,
}: {
	text: ReactNode;
	side?: "top" | "bottom" | "left" | "right";
	children: ReactElement;
}) {
	return (
		<Tooltip>
			<TooltipTrigger render={children} />
			<TooltipContent side={side}>{text}</TooltipContent>
		</Tooltip>
	);
}

/** Works alone with `checked`, or in a form with `name` and `defaultChecked`. */
export function Checkbox({
	label,
	hideLabel = false,
	mixed,
	onChange,
	...props
}: {
	label: string;
	hideLabel?: boolean;
	name?: string;
	/** Sent with the form when checked. */
	value?: string;
	checked?: boolean;
	defaultChecked?: boolean;
	mixed?: boolean;
	disabled?: boolean;
	onChange?(checked: boolean): void;
}) {
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: The checkbox is the child.
		<label className="inline-flex cursor-pointer items-center gap-2.5 text-sm has-data-disabled:cursor-default has-data-disabled:opacity-50">
			<BaseCheckbox.Root
				{...props}
				indeterminate={mixed}
				aria-label={hideLabel ? label : undefined}
				onCheckedChange={(checked) => onChange?.(checked)}
				className="checkbox"
			>
				<BaseCheckbox.Indicator className="checkbox-mark" keepMounted>
					{mixed ? <MinusIcon /> : <CheckMarkIcon />}
				</BaseCheckbox.Indicator>
			</BaseCheckbox.Root>
			{!hideLabel && label}
		</label>
	);
}

export interface SelectOption {
	value: string;
	label: string;
	detail?: string;
	disabled?: boolean;
}

/** Works alone with `value`, or in a form with `name` and `defaultValue`. */
export function Select({
	label,
	options,
	placeholder = "Select",
	onChange,
	className = "",
	...props
}: {
	/** Accessible name; put a visible label beside it when needed. */
	label: string;
	options: readonly SelectOption[];
	placeholder?: string;
	name?: string;
	value?: string;
	defaultValue?: string;
	required?: boolean;
	disabled?: boolean;
	onChange?(value: string): void;
	className?: string;
}) {
	return (
		<BaseSelect.Root
			{...props}
			items={options}
			onValueChange={(value) => value !== null && onChange?.(value)}
		>
			<BaseSelect.Trigger
				aria-label={label}
				className={`control group w-full justify-between hover:bg-(--hover) data-disabled:opacity-50 ${className}`}
			>
				<span className="truncate">
					<BaseSelect.Value placeholder={placeholder} />
				</span>
				<Glyph
					name="down"
					className="text-muted-foreground transition-transform duration-150 group-data-popup-open:-rotate-90"
				/>
			</BaseSelect.Trigger>
			<BaseSelect.Portal>
				<BaseSelect.Positioner
					sideOffset={6}
					alignItemWithTrigger={false}
					className="z-70 outline-none"
				>
					<BaseSelect.Popup className="floating max-h-[min(20rem,var(--available-height))] min-w-(--anchor-width) overflow-y-auto">
						<BaseSelect.List>
							{options.map((option) => (
								<BaseSelect.Item
									key={option.value}
									value={option.value}
									disabled={option.disabled}
									className="floating-item"
								>
									<BaseSelect.ItemText className="truncate">
										{option.label}
									</BaseSelect.ItemText>
									{option.detail && (
										<span className="text-muted-foreground">
											{option.detail}
										</span>
									)}
									<BaseSelect.ItemIndicator className="ml-auto pl-4">
										<CheckMarkIcon className="size-4 text-primary" />
									</BaseSelect.ItemIndicator>
								</BaseSelect.Item>
							))}
						</BaseSelect.List>
					</BaseSelect.Popup>
				</BaseSelect.Positioner>
			</BaseSelect.Portal>
		</BaseSelect.Root>
	);
}

export interface MenuEntry {
	label: string;
	icon?: Icon;
	onSelect?(): void;
	/** A router link, for an entry that opens a page. */
	link?: ReactElement;
	disabled?: boolean;
	danger?: boolean;
	/** Draws a line above the entry. */
	separated?: boolean;
}

/** Opens from a three-dot button unless another trigger is given. */
export function ActionMenu({
	label,
	entries,
	trigger,
	side = "bottom",
	align = "end",
	open,
	onOpenChange,
}: {
	label: string;
	entries: readonly MenuEntry[];
	trigger?: ReactElement;
	side?: "bottom" | "right" | "top" | "left";
	align?: "start" | "center" | "end";
	open?: boolean;
	onOpenChange?(open: boolean): void;
}) {
	return (
		<BaseMenu.Root open={open} onOpenChange={onOpenChange}>
			<BaseMenu.Trigger
				aria-label={label}
				render={
					trigger ?? (
						<button
							type="button"
							className="icon-button data-popup-open:bg-(--hover) data-popup-open:text-foreground pointer-coarse:size-11"
						>
							<MoreIcon className="size-[18px]" />
						</button>
					)
				}
			/>
			<BaseMenu.Portal>
				<BaseMenu.Positioner
					side={side}
					align={align}
					sideOffset={6}
					className="z-70 outline-none"
				>
					<BaseMenu.Popup className="floating min-w-44">
						{entries.map((entry) => (
							<div key={entry.label} className="contents">
								{entry.separated && (
									<BaseMenu.Separator className="mx-2 my-1 h-px bg-border" />
								)}
								<BaseMenu.Item
									render={entry.link}
									disabled={entry.disabled}
									onClick={entry.onSelect}
									data-danger={entry.danger ? "" : undefined}
									className="floating-item"
								>
									{entry.icon && <entry.icon className="size-4 shrink-0" />}
									{entry.label}
								</BaseMenu.Item>
							</div>
						))}
					</BaseMenu.Popup>
				</BaseMenu.Positioner>
			</BaseMenu.Portal>
		</BaseMenu.Root>
	);
}

/** A centred window. Render it while it is open, or pass `open` to animate its exit. */
export function Dialog({
	title,
	open = true,
	size = "small",
	keepOnOutsidePress = false,
	onClose,
	footer,
	children,
}: {
	title: string;
	open?: boolean;
	size?: "small" | "medium" | "large";
	/** Keeps typed text or an upload safe from a stray click. */
	keepOnOutsidePress?: boolean;
	onClose(): void;
	footer?: ReactNode;
	children?: ReactNode;
}) {
	return (
		<BaseDialog.Root
			open={open}
			disablePointerDismissal={keepOnOutsidePress}
			onOpenChange={(next) => !next && onClose()}
		>
			<BaseDialog.Portal>
				<BaseDialog.Backdrop className="dialog-backdrop" />
				<BaseDialog.Popup className="dialog-window" data-size={size}>
					<div className="min-h-0 flex-1 overflow-y-auto px-6 pt-6 pb-5">
						<BaseDialog.Title className="text-lg leading-7 font-medium tracking-tight break-words">
							{title}
						</BaseDialog.Title>
						{children && <div className="mt-2.5 text-sm">{children}</div>}
					</div>
					{footer && (
						<div className="flex shrink-0 justify-end gap-2 px-6 pb-5">
							{footer}
						</div>
					)}
				</BaseDialog.Popup>
			</BaseDialog.Portal>
		</BaseDialog.Root>
	);
}

/** A value that copies itself when pressed; the icon answers with a check. */
export function Copy({
	value,
	children,
}: {
	value: string;
	/** What to show when it differs from the copied value. */
	children?: ReactNode;
}) {
	const [copies, setCopies] = useState(0);
	const [copied, setCopied] = useState(false);
	useEffect(() => {
		if (!copies) return;
		setCopied(true);
		const timer = setTimeout(() => setCopied(false), 1400);
		return () => clearTimeout(timer);
	}, [copies]);
	return (
		<button
			type="button"
			aria-label={copied ? `${value} copied` : `Copy ${value}`}
			data-copied={copied ? "" : undefined}
			className="copy"
			onClick={() =>
				navigator.clipboard.writeText(value).then(
					() => setCopies((count) => count + 1),
					() => {},
				)
			}
		>
			<span className="min-w-0 break-all">{children ?? value}</span>
			<span aria-hidden="true" className="copy-icons">
				<CopyIcon />
				<CheckIcon />
			</span>
		</button>
	);
}

/** Slides over an edge: details on the right, output such as logs at the bottom. */
export function Drawer({
	title,
	open,
	side = "right",
	actions,
	onClose,
	children,
}: {
	title: ReactNode;
	open: boolean;
	side?: "right" | "bottom";
	/** Buttons shown beside the title. */
	actions?: ReactNode;
	onClose(): void;
	children?: ReactNode;
}) {
	return (
		<BaseDialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
			<BaseDialog.Portal>
				<BaseDialog.Backdrop className="drawer-backdrop" />
				<BaseDialog.Popup className="drawer" data-side={side}>
					<div className="flex min-h-9 shrink-0 items-center gap-2 px-6 pt-4 pb-2">
						<BaseDialog.Title className="mr-auto min-w-0 truncate text-[15px] font-medium">
							{title}
						</BaseDialog.Title>
						{actions}
						<BaseDialog.Close
							aria-label="Close"
							className="remove-button -mr-1"
						>
							<Glyph name="remove" />
						</BaseDialog.Close>
					</div>
					<div className="min-h-0 flex-1 overflow-y-auto px-6 pt-2 pb-6">
						{children}
					</div>
				</BaseDialog.Popup>
			</BaseDialog.Portal>
		</BaseDialog.Root>
	);
}
