/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as Misskey from 'misskey-js';
import { query, tryParseUrl } from './url.js';

// Requests for an explicit rendition always go through the serving backend.
export class MediaProxy {
	constructor(private readonly serverMetadata: Pick<Misskey.entities.MetaDetailed, 'mediaProxy'>, private readonly url: string) {}

	private sourceUrl(imageUrl: string): string {
		const image = tryParseUrl(imageUrl, this.url);
		if (!image) return imageUrl;
		const configuredProxy = new URL(this.serverMetadata.mediaProxy, this.url);
		if (image.href.startsWith(this.url + '/proxy/') || image.href.startsWith(configuredProxy.href.replace(/\/$/, '') + '/')) {
			return image.searchParams.get('url') ?? image.href;
		}
		return image.href;
	}

	public getProxiedImageUrl(imageUrl: string, type?: 'preview' | 'emoji' | 'avatar', {
		mustOrigin = false, noFallback = false,
	}: { mustOrigin?: boolean; noFallback?: boolean } = {}): string {
		const filename = type === 'preview' ? 'preview.webp' : 'image.webp';
		return '/proxy/' + filename + '?' + query({
			url: this.sourceUrl(imageUrl),
			...(!noFallback ? { fallback: '1' } : {}),
			...(type ? { [type]: '1' } : {}),
			...(mustOrigin ? { origin: '1' } : {}),
		});
	}

	public getStaticImageUrl(imageUrl: string): string {
		const image = new URL(imageUrl, this.url);
		const configuredProxy = new URL(this.serverMetadata.mediaProxy, this.url);
		if (image.href.startsWith(configuredProxy.href.replace(/\/$/, '') + '/')) {
			image.searchParams.set('static', '1');
			return '/proxy' + image.pathname.slice(configuredProxy.pathname.replace(/\/$/, '').length) + image.search;
		}
		if (image.origin === this.url && (image.pathname.startsWith('/emoji/') || image.pathname.startsWith('/proxy/'))) {
			image.searchParams.set('static', '1');
			return image.pathname + image.search;
		}
		return '/proxy/static.webp?' + query({ url: image.href, static: '1' });
	}
}
