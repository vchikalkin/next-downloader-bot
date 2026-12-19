export function parseCachedPhotoIds(raw: string | null): string[] | null {
  if (!raw) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (!Array.isArray(parsed) || parsed.length === 0) {
      return null;
    }

    const photoIds: string[] = [];

    for (const item of parsed) {
      if (typeof item !== 'string' || item.length === 0) {
        return null;
      }

      photoIds.push(item);
    }

    return photoIds;
  } catch {
    return null;
  }
}
