import { instagramUrlRegex, pinterestUrlRegex, tiktokUrlRegex, youtubeUrlRegex } from '@/constants/regex';

export function validateInstagramUrl(url: string) {
  return instagramUrlRegex.test(url);
}

export function validateTikTokUrl(url: string) {
  return tiktokUrlRegex.test(url);
}

export function validateYoutubeUrl(url: string) {
  return youtubeUrlRegex.test(url);
}

export function validatePinterestUrl(url: string) {
  return pinterestUrlRegex.test(url);
}

export function isSupportedMediaUrl(url: string) {
  return (
    validateTikTokUrl(url) ||
    validateInstagramUrl(url) ||
    validateYoutubeUrl(url) ||
    validatePinterestUrl(url)
  );
}
