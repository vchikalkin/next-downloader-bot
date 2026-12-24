export const tiktokUrlRegex =
  /https:\/\/(?:m|t|www|vm|vt|lite)?\.?tiktok\.com\/(.*\b(?:(?:usr|v|embed|user|video|photo)\/|\?shareId=|&item_id=)(\d+)|\w+)/u;

export const instagramUrlRegex =
  /https?:\/\/(?:www\.)?instagram\.com\/(?:(?:p|reels?|tv)\/[\w-]+\/?(?:\?\S*)?|share\/(?:(?:p|reels?|tv)\/)?[\w-]+\/?(?:\?\S*)?|stories\/(?:highlights\/\d+|[\w.-]+\/\d+)\/?(?:\?\S*)?)/u;

export const youtubeUrlRegex =
  /(?:https?:\/\/)?(?:www\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/|live\/))([\w-]{11})(?:[?&]\S*)?/u;

export const pinterestUrlRegex =
  /https?:\/\/(?:pin\.it\/[\w-]+\/?(?:\?\S*)?|(?:[\w-]+\.)*pinterest\.[a-z.]{2,}\/pin\/(?:[\w%-]+--)?\d+\/?(?:sent\/)?(?:\?\S*)?)/iu;

export const tagsRegex = /#[\p{L}\p{N}_-]+/gu;
