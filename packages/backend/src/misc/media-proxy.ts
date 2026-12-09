/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import type { Config } from '@/config.js';
import { envOption } from '@/env.js';

// Entity packers default to browser URLs. Exports and webhooks explicitly select non-browser output.
const mediaUrlAudience = new AsyncLocalStorage<'non-browser'>();

export function isPackingForBrowser(): boolean {
	return mediaUrlAudience.getStore() !== 'non-browser';
}

export function packForNonBrowser<T>(pack: () => T): T {
	return mediaUrlAudience.run('non-browser', pack);
}

export function getBrowserMediaProxy(config: Config): string {
	return envOption.anon ? config.url + '/proxy' : config.mediaProxy;
}

export function getBrowserImageUrl(url: string, config: Config): string;
export function getBrowserImageUrl(url: string | null, config: Config): string | null;
export function getBrowserImageUrl(url: string | null, config: Config): string | null {
	if (!isPackingForBrowser() || !envOption.anon || !url) return url;
	if (url.startsWith(config.mediaProxy + '/')) {
		return getBrowserMediaProxy(config) + url.slice(config.mediaProxy.length);
	}
	const source = URL.parse(url, config.url);
	if (!source || source.origin === config.url) return url;
	return getBrowserMediaProxy(config) + '/image.webp?url=' + encodeURIComponent(source.href);
}

export function canServeImageDirectly(url: string, instances: readonly string[], instanceHost?: string | null): boolean {
	if (envOption.anon || !instances?.length || !/^https?:\/\//i.test(url)) return false;
	const parsed = URL.parse(url);
	return parsed != null && !parsed.username && !parsed.password && instances.includes((instanceHost ?? parsed.host).toLowerCase());
}

export function getInstanceIconUrl(url: string | null, host: string, config: Config, instances: readonly string[]): string | null {
	if (!url || !isPackingForBrowser()) return url;
	const source = URL.parse(url);
	if (!source || !['http:', 'https:'].includes(source.protocol) || source.username || source.password) return null;
	if (canServeImageDirectly(url, instances, host)) return url;
	const proxy = envOption.anon ? '/proxy' : config.mediaProxy;
	return proxy + '/preview.webp?' + new URLSearchParams({ url, preview: '1', fallback: '1' });
}
