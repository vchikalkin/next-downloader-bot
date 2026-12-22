import type { Bot } from 'grammy';
import { Command, CommandGroup } from '@grammyjs/commands';
import type { LanguageCode } from '@grammyjs/types';
import type { Context } from '@/bot/context';
import { i18n } from '@/bot/i18n';
import {
  commandDescriptionKey,
  DONATE,
  PAYSUPPORT,
  PLUS,
  START,
  SUPPORT,
  TERMS,
} from '@/constants/i18n';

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

export async function setCommands({ api }: Bot<Context>) {
  const commands = [START, PLUS, DONATE, TERMS, PAYSUPPORT, SUPPORT].map((name) =>
    addLocalizations(createCommand(name)),
  );

  const commandsGroup = new CommandGroup().add(commands);

  await commandsGroup.setCommands({ api });
}
