import type { Bot } from 'grammy';
import type { LanguageCode } from '@grammyjs/types';
import { BOT_NAME, DESCRIPTION, SHORT_DESCRIPTION } from '@/constants/i18n';
import type { Context } from '../context';
import { i18n } from '../i18n';

async function applyProfile(api: Bot<Context>['api'], locale: string, languageCode?: LanguageCode) {
  const options = languageCode ? { language_code: languageCode } : undefined;
  const name = i18n.t(locale, BOT_NAME);
  const description = i18n.t(locale, DESCRIPTION);
  const shortDescription = i18n.t(locale, SHORT_DESCRIPTION);
  const currentName = await api.getMyName(options);

  if (currentName.name !== name) {
    await api.setMyName(name, options);
  }

  const currentDescription = await api.getMyDescription(options);

  if (currentDescription.description !== description) {
    await api.setMyDescription(description, options);
  }

  const currentShortDescription = await api.getMyShortDescription(options);

  if (currentShortDescription.short_description !== shortDescription) {
    await api.setMyShortDescription(shortDescription, options);
  }
}

export async function setInfo({ api }: Bot<Context>) {
  for (const locale of i18n.locales) {
    await applyProfile(api, locale, locale as LanguageCode);
  }

  // ponytail: catalogs scrape the no-language profile. Keep Russian, it is the live listing.
  await applyProfile(api, 'ru');
}
