/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test } from 'vitest';
import { getCustomEmojiImagePath, isCustomEmojiImagePath } from '@@/js/emoji-name.js';
import { MediaProxy } from '@@/js/media-proxy.js';

describe('image renditions', () => {
	const origin = 'https://local.example';
	const media = new MediaProxy({ mediaProxy: 'https://proxy.example' }, origin);
	const image = 'https://cdn.example/photo.jpg';

	test('asks the backend for a same-origin canvas image', () => {
		const url = new URL(media.getProxiedImageUrl('/files/photo.jpg', undefined, { mustOrigin: true }), origin);
		expect(url.origin + url.pathname).toBe(origin + '/proxy/image.webp');
		expect(url.searchParams.get('url')).toBe(origin + '/files/photo.jpg');
		expect(url.searchParams.get('origin')).toBe('1');
	});

	test('recognizes the backend emoji route with an encoded name and instance port', () => {
		const path = getCustomEmojiImagePath('猫+photo@social.example:8443', 'social.example:8443');
		expect(path).toBe('/emoji/' + encodeURIComponent('猫+photo') + '@social.example%3A8443.webp');
		expect(isCustomEmojiImagePath(path)).toBe(true);
		expect(isCustomEmojiImagePath(window.location.origin + path)).toBe(true);
		expect(isCustomEmojiImagePath('https://other.example' + path)).toBe(false);
	});

	test('requests static emoji from their named endpoint', () => {
		expect(media.getStaticImageUrl('/emoji/cat@social.example.webp')).toBe('/emoji/cat@social.example.webp?static=1');
	});

	test('requests a static rendition of the original image behind an external proxy', () => {
		const url = new URL(media.getStaticImageUrl('https://proxy.example/avatar.webp?avatar=1&fallback=1&url=' + encodeURIComponent(image)), origin);
		expect(url.origin + url.pathname).toBe(origin + '/proxy/avatar.webp');
		expect(url.searchParams.get('avatar')).toBe('1');
		expect(url.searchParams.get('fallback')).toBe('1');
		expect(url.searchParams.get('static')).toBe('1');
		expect(url.searchParams.get('url')).toBe(image);
	});
});
