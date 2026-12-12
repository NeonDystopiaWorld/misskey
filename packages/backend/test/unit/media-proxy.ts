/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, describe, expect, test } from 'vitest';
import { mock, mockDeep } from 'vitest-mock-extended';
import type { Config } from '@/config.js';
import { DriveFileEntityService } from '@/core/entities/DriveFileEntityService.js';
import type { IdService } from '@/core/IdService.js';
import { envOption } from '@/env.js';
import { canServeImageDirectly, packForNonBrowser } from '@/misc/media-proxy.js';
import type { MiDriveFile, MiMeta } from '@/models/_.js';
import { proxyStreamImage } from '@/util.js';

describe('direct remote images', () => {
	const origin = 'https://local.example';
	const proxy = 'https://external-proxy.example/media';
	const host = 'social.example';
	const image = 'https://media.example/Uploads/photo.jpg?size=large';
	const config = mock<Config>({ url: origin, mediaProxy: proxy, externalMediaProxyEnabled: true });
	const meta = mock<MiMeta>({ mediaProxyBypassInstances: [host], proxyRemoteFiles: false });
	const idService = mock<IdService>();
	idService.parse.mockReturnValue({ date: new Date(0) });
	const service = new DriveFileEntityService(config, meta, mockDeep(), mock(), mock(), mock(), mock(), idService);
	const file = mock<MiDriveFile>({ uri: image, type: 'image/jpeg', userHost: host, properties: {} });
	const originalFlag = envOption.anon;
	afterEach(() => { envOption.anon = originalFlag; });

	test('uses the selected instance for an attachment, avatar and thumbnail on its CDN', async () => {
		expect(service.getBrowserPublicUrl(file)).toBe(image);
		expect(service.getRemoteImageUrl(file, 'avatar')).toBe(image);
		expect((await service.pack(file)).thumbnailUrl).toBe(image);
	});

	test.each(['other.example', 'sub.social.example', 'social.example:8080'])('keeps files on the same CDN proxied for %s', userHost => {
		expect(service.getBrowserPublicUrl({ ...file, userHost })).toMatch(proxy + '/');
		expect(service.getBrowserPublicUrl({ ...file, userHost, uri: null, isLink: true, url: image })).toMatch(proxy + '/');
	});

	test.each([false, true])('profile and export URLs keep the configured proxy with MK_ANON=%s', async anon => {
		envOption.anon = anon;
		const expected = (mode: string) => proxy + '/' + mode + '.webp?url=' + encodeURIComponent(image);
		expect(service.getPublicUrl(file, 'avatar')).toBe(expected('avatar') + '&avatar=1');
		expect(service.getPublicUrl(file)).toBe(expected('image'));
		const exported = await packForNonBrowser(() => service.packNullable(file));
		expect(exported?.url).toBe(expected('image'));
		expect(exported?.thumbnailUrl).toBe(expected('static') + '&static=1');
	});

	test('matches the image URL host when no instance is known', () => {
		expect(canServeImageDirectly('https://SOCIAL.example/img.png', [host])).toBe(true);
		expect(canServeImageDirectly('https://social.example/img.png', [host], 'other.example')).toBe(false);
		for (const input of ['data:image/png,abc', '/Uploads/', 'https://user@social.example/', 'https://social.example.other/img.png']) {
			expect(canServeImageDirectly(input, [host])).toBe(false);
		}
	});

	test('I2P proxies even a matching image, an old linked file, and events packed on clearnet', async () => {
		envOption.anon = true;
		for (const remoteFile of [file, { ...file, uri: null, isLink: true, url: image }]) {
			const packed = await service.pack(remoteFile);
			for (const url of [packed.url, packed.thumbnailUrl!]) {
				const browserUrl = new URL(url, origin);
				expect(browserUrl.origin).toBe(origin);
				expect(browserUrl.searchParams.get('url')).toBe(image);
			}
		}
		const event = { files: [{ type: 'image/jpeg', url: image, thumbnailUrl: image }], user: { avatarUrl: image } };
		const received = JSON.parse(JSON.stringify(event, proxyStreamImage));
		expect(received.files[0].url).toBe('/proxy/image.webp?url=' + encodeURIComponent(image));
		expect(received.files[0].thumbnailUrl).toBe(received.files[0].url);
		expect(received.user.avatarUrl).toBe(received.files[0].url);
	});
});
