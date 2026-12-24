import type { MessageEntity } from '@grammyjs/types';
import { instagramUrlRegex, pinterestUrlRegex, tiktokUrlRegex, youtubeUrlRegex } from '@/constants/regex';
import { isSupportedMediaUrl } from '@/utils/urls';

const urlPatterns = [tiktokUrlRegex, instagramUrlRegex, youtubeUrlRegex, pinterestUrlRegex];

export interface DownloadableLink {
  url: string;
}

interface MessageLike {
  caption?: string;
  caption_entities?: MessageEntity[];
  entities?: MessageEntity[];
  text?: string;
}

export function linksFromMessage(message: MessageLike) {
  return extractDownloadableUrls(
    message.text ?? message.caption,
    message.entities ?? message.caption_entities,
  );
}

function parseMediaUrl(url: string): URL | null {
  try {
    return new URL(url.includes('://') ? url : `https://${url}`);
  } catch {
    return null;
  }
}

function hostOf(parsed: URL): string {
  return parsed.hostname.replace(/^www\./u, '').toLowerCase();
}

/** Stable id for cache and in-message dedup. Falls back to host+path+query. */
export function mediaIdentity(url: string): string {
  const parsed = parseMediaUrl(url);

  if (!parsed) {
    return url;
  }

  const host = hostOf(parsed);
  const parts = parsed.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be' || host.endsWith('youtube.com')) {
    const fromQuery = parsed.searchParams.get('v');
    let fromPath: string | undefined;

    if (host === 'youtu.be') {
      fromPath = parts[0];
    } else if (['shorts', 'embed', 'v', 'live'].includes(parts[0] ?? '')) {
      fromPath = parts[1];
    }

    const id = fromQuery && /^[\w-]{11}$/u.test(fromQuery) ? fromQuery : fromPath;

    if (id && /^[\w-]{11}$/u.test(id)) {
      return `youtube:${id}`;
    }
  }

  if (host.endsWith('instagram.com')) {
    if (parts[0] === 'stories') {
      const storyId = parts.at(-1);

      if (storyId && /^\d+$/u.test(storyId)) {
        return `instagram:story:${storyId}`;
      }
    }

    // Keep /share/ URLs on host+path. The share token is not the post shortcode.
    if (parts[0] !== 'share') {
      const kindIndex = parts.findIndex((part) => ['p', 'reel', 'reels', 'tv'].includes(part));
      const code = kindIndex >= 0 ? parts[kindIndex + 1] : undefined;

      if (code) {
        return `instagram:${code}`;
      }
    }
  }

  if (/(?:^|\.)pinterest\.[a-z.]+$/u.test(host)) {
    const pinId = parsed.pathname.match(/\/pin\/(?:[^/]+--)?(\d+)/u)?.[1];

    if (pinId) {
      return `pinterest:${pinId}`;
    }
  }

  if (host.endsWith('tiktok.com')) {
    const kindIndex = parts.findIndex((part) => ['video', 'photo', 'v'].includes(part));
    const id = kindIndex >= 0 ? parts[kindIndex + 1] : undefined;

    if (id && /^\d+$/u.test(id)) {
      return `tiktok:${id}`;
    }

    const slug = parts.at(-1);

    if (slug) {
      return `tiktok:${host}:${slug}`;
    }
  }

  return `${host}${parsed.pathname.replace(/\/+$/u, '')}${parsed.search}`;
}

function sameLink(left: string, right: string) {
  return mediaIdentity(left) === mediaIdentity(right);
}

function withGlobalFlag(regex: RegExp): RegExp {
  return new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
}

export function extractDownloadableUrls(
  text: string | undefined,
  entities?: MessageEntity[],
): DownloadableLink[] {
  const found: DownloadableLink[] = [];
  const seen = new Set<string>();

  const add = (urlRaw: string) => {
    const url = urlRaw.trim();

    if (
      !url ||
      seen.has(url) ||
      found.some((existing) => sameLink(existing.url, url)) ||
      !isSupportedMediaUrl(url)
    ) {
      return;
    }

    seen.add(url);
    found.push({ url });
  };

  for (const entity of entities ?? []) {
    if (entity.type === 'url' && text) {
      add(text.slice(entity.offset, entity.offset + entity.length));
    } else if (entity.type === 'text_link') {
      add(entity.url);
    }
  }

  if (text) {
    for (const pattern of urlPatterns) {
      for (const match of text.matchAll(withGlobalFlag(pattern))) {
        add(match[0]);
      }
    }
  }

  return found;
}
