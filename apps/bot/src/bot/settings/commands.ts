import { type Bot, GrammyError } from 'grammy';
import { Command, CommandGroup } from '@grammyjs/commands';
import type { LanguageCode } from '@grammyjs/types';
import type { Context } from '@/bot/context';
import { i18n } from '@/bot/i18n';
import { env } from '@/config/env';
import {
  commandDescriptionKey,
  DONATE,
  GRANT,
  PAYSUPPORT,
  PLUS,
  START,
  STATS,
  SUPPORT,
  TARIFFS,
  TERMS,
  USERS,
} from '@/constants/i18n';

const publicCommands = [START, PLUS, DONATE, TERMS, PAYSUPPORT, SUPPORT];
const adminCommands = [...publicCommands, GRANT, STATS, USERS, TARIFFS];

let isAdminMenuReady = false;
let adminMenuPublish: Promise<void> | undefined;

function createCommand(name: string) {
  return new Command(name, i18n.t('en', commandDescriptionKey(name))).addToScope({
    type: 'all_private_chats',
  });
}

function addLocalizations(command: Command) {
  for (const locale of i18n.locales) {
    command.localize(
      locale as LanguageCode,
      command.name,
      i18n.t(locale, commandDescriptionKey(String(command.name))),
    );
  }

  return command;
}

function localizedCommands(names: string[], locale: string) {
  return names.map((name) => {
    return {
      command: name,
      description: i18n.t(locale, commandDescriptionKey(name)),
    };
  });
}

export function isMissingChatError(error: unknown) {
  return (
    error instanceof GrammyError &&
    error.error_code === 400 &&
    /chat not found/iu.test(error.description)
  );
}

export function privateCommandGroup() {
  return new CommandGroup().add(publicCommands.map((name) => addLocalizations(createCommand(name))));
}

export function adminMenuCommands(locale = 'en') {
  return localizedCommands(adminCommands, locale);
}

async function publishAdminMenu(api: Bot<Context>['api']) {
  if (isAdminMenuReady) {
    return;
  }

  const pending =
    adminMenuPublish ??
    setAdminMenu(api)
      .then(() => {
        isAdminMenuReady = true;
      })
      .finally(() => {
        adminMenuPublish = undefined;
      });

  adminMenuPublish = pending;
  await pending;
}

async function setAdminMenu(api: Bot<Context>['api']) {
  const scope = { chat_id: env.ADMIN_TELEGRAM_ID, type: 'chat' as const };

  await api.setMyCommands(adminMenuCommands(), { scope });

  for (const locale of i18n.locales) {
    await api.setMyCommands(adminMenuCommands(locale), {
      language_code: locale as LanguageCode,
      scope,
    });
  }
}

export async function setCommands({ api }: Bot<Context>) {
  await privateCommandGroup().setCommands({ api });

  try {
    await publishAdminMenu(api);
  } catch (error) {
    // Telegram has no private chat until this bot gets a message from the admin.
    if (!isMissingChatError(error)) {
      throw error;
    }
  }
}

export async function ensureAdminMenu(ctx: Context) {
  if (isAdminMenuReady || ctx.chat?.type !== 'private' || ctx.from?.id !== env.ADMIN_TELEGRAM_ID) {
    return;
  }

  try {
    await publishAdminMenu(ctx.api);
  } catch (error) {
    if (!isMissingChatError(error)) {
      throw error;
    }
  }
}
