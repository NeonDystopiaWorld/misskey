/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { MiEmoji } from './models/Emoji.js';
import { loadConfig, type Config } from './config.js';
import { getBrowserImageUrl, isPackingForBrowser } from './misc/media-proxy.js';
import { envOption } from './env.js';

// OpenAPI generation imports this module before a runtime config exists.
let cachedConfig: Config | undefined;

function getConfig(): Config {
	return cachedConfig ??= loadConfig();
}

/**
 * Use a relative same-origin URL when packing a browser response in anonymous network mode.
 * @param url The URL to process.
 */
export function removeDomain(url: null): null;
export function removeDomain(url: string): string;
export function removeDomain(url: string | null): string | null;
export function removeDomain(url: string | null): string | null {
	if (!isPackingForBrowser() || !envOption.anon) {
		return url;
	}

	const config = getConfig();
	if (url === config.url) return '/';
	if (url?.startsWith(config.url + '/')) {
		const path = url.slice(config.url.length);
		return path.startsWith('//') ? '/.' + path : path;
	}
	return url;
}

export function browserImageUrl(url: string): string;
export function browserImageUrl(url: string | null): string | null;
export function browserImageUrl(url: string | null): string | null {
	return removeDomain(getBrowserImageUrl(url, getConfig()));
}

export function getEmojiImageUrl(emoji: Pick<MiEmoji, 'name' | 'host' | 'publicUrl' | 'originalUrl'>): string {
	if (emoji.host && isPackingForBrowser()) {
		return removeDomain(getConfig().url + '/emoji/' + encodeURIComponent(emoji.name) + '@' + encodeURIComponent(emoji.host) + '.webp');
	}
	return browserImageUrl(emoji.publicUrl || emoji.originalUrl);
}

// Redis events may have been packed by a clearnet worker using direct image URLs.
export function proxyStreamImage(this: Record<string, unknown>, key: string, value: unknown): unknown {
	if ((key === 'emojis' || key === 'reactionEmojis') && value && typeof value === 'object' && !Array.isArray(value)) {
		return Object.fromEntries(Object.entries(value).map(([name, url]) => [name, typeof url === 'string' ? browserImageUrl(url) : url]));
	}
	if (key === 'avatarDecorations' && Array.isArray(value)) {
		return value.map(decoration => ({ ...decoration, url: browserImageUrl(decoration.url) }));
	}
	if (typeof value !== 'string') return value;
	const isImageFile = typeof this.type === 'string' && this.type.startsWith('image/');
	const isEmoji = typeof this.name === 'string' && (this.name.includes('@') || Array.isArray(this.aliases));
	const isImage = key === 'avatarUrl' || key === 'bannerUrl' || key === 'thumbnailUrl' || key === 'iconUrl' || key === 'faviconUrl' ||
		(key === 'url' && (isImageFile || isEmoji));
	if (!isImage) return value;
	const config = getConfig();
	const url = URL.parse(value, config.url);
	if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')) return null;
	if (url.origin === config.url) return removeDomain(url.href);
	return '/proxy/image.webp?url=' + encodeURIComponent(url.href);
}

export type PartialMinote = {
	id: string;
	user: {
		avatarUrl: string | null;
	} | null;
	files?: {
		url: string | null;
		thumbnailUrl: string | null;
	}[];
	renote?: PartialMinote | null;
	reply?: PartialMinote | null;
};

// If the domain is not /, rewrite to /
export async function rewriteMiNote(
	note: PartialMinote,
): Promise<PartialMinote> {
	if (note.user) {
		note.user = await rewriteUser(note.user);
	}

	if (note.files && note.files.length > 0) {
		for (const file of note.files) {
			if (file.url) {
				file.url = removeDomain(file.url);
			}
			if (file.thumbnailUrl) {
				file.thumbnailUrl = removeDomain(file.thumbnailUrl);
			}
		}
	}
	if (note.renote) note.renote = await rewriteMiNote(note.renote);
	if (note.reply) note.reply = await rewriteMiNote(note.reply);

	return note as unknown as PartialMinote;
}

export async function rewriteUser(
	user: { avatarUrl: string | null } | null,
): Promise<{ avatarUrl: string | null } | null> {
	if (user && user.avatarUrl) {
		user.avatarUrl = removeDomain(user.avatarUrl);
	}
	return user;
}

export async function rewriteMiNotes(
	notes: PartialMinote[],
): Promise<PartialMinote[]> {
	return Promise.all(notes.map((n) => rewriteMiNote(n)));
}

// Preprocess a WebSocket message, rewriting URLs as necessary
export async function PreprocessWebsocketMessage(data: any): Promise<any> {
	if (!envOption.anon) return data;

	if (data.channel === 'notesStream') {
		if (data.message) {
			data.message = await rewriteMiNote(data.message);
		}
	}

	if (data.channel.startsWith('mainStream:')) {
		if (data.message) {
			data.message = await processMainStreamMessage(data.message);
		}
	}

	if (data.channel.startsWith('chatUserStream:')) {
		if (data.message) {
			data.message = await processChatMessage(data.message);
		}
	}

	return data;
}

async function processMainStreamMessage(message: any): Promise<any> {
	if (message.avatarUrl) message.avatarUrl = removeDomain(message.avatarUrl);

	if (message.body) {
		if (message.body.note) message.body.note = await rewriteMiNote(message.body.note);
		if (message.body.renote) message.body.renote = await rewriteMiNote(message.body.renote);
		if (message.body.reply) message.body.reply = await rewriteMiNote(message.body.reply);
		if (message.body.user) message.body.user = await rewriteUser(message.body.user);
	}

	return message;
}

async function processChatMessage(message: any): Promise<any> {
	if (message.body) {
		if (message.body.file) message.body.file = await processFileObject(message.body.file);
		if (message.body.fromUser) message.body.fromUser = await rewriteUser(message.body.fromUser);
		if (message.body.toUser) message.body.toUser = await rewriteUser(message.body.toUser);
	}

	return message;
}

async function processFileObject(file: any): Promise<any> {
	if (file.url) {
		file.url = removeDomain(file.url);
	}
	if (file.thumbnailUrl) {
		file.thumbnailUrl = removeDomain(file.thumbnailUrl);
	}
	return file;
}
