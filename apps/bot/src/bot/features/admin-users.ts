import { InlineKeyboard } from 'grammy';
import type { AdminUserDetail, UserListItem, UserPayment } from '@/plus/access';
import { activeTariff } from '@/plus/active-tariff';
import { formatPlusDate } from '@/plus/dates';

export const usersPageSize = 8;

export interface UsersMenuCopy {
  back: string;
  created: (date: string) => string;
  grant: string;
  grants: (count: number) => string;
  id: (id: string) => string;
  kind: (kind: string) => string;
  kindAdmin: string;
  kindFree: string;
  kindMonth: string;
  kindPrepaid: (months: string) => string;
  kindTrial: string;
  kindYear: string;
  missing: string;
  next: string;
  noUsername: string;
  payment: (amount: number, kind: string, status: string, date: string) => string;
  paymentDonate: string;
  paymentPlus: string;
  statusPaid: string;
  statusRefunded: string;
  payments: string;
  paymentsEmpty: string;
  plusEnded: (date: string) => string;
  plusUntil: (date: string) => string;
  prev: string;
  renewNo: string;
  renewYes: string;
  title: string;
  trialNo: string;
  trialYes: (date: string) => string;
  username: (username: string) => string;
}

export function usersPageCount(total: number, pageSize = usersPageSize): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

export function clampUsersPage(page: number, total: number, pageSize = usersPageSize): number {
  const pages = usersPageCount(total, pageSize);

  if (!Number.isInteger(page) || page < 0) {
    return 0;
  }

  return Math.min(page, pages - 1);
}

export function hasPlus(plusUntil: Date | null, now = new Date()): boolean {
  return plusUntil !== null && plusUntil.getTime() > now.getTime();
}

export function userButtonLabel(row: UserListItem, now = new Date()): string {
  const name = row.username ? `@${row.username} · ${String(row.telegramId)}` : String(row.telegramId);

  return hasPlus(row.plusUntil, now) ? `⭐ ${name}` : name;
}

export function usersListText(copy: UsersMenuCopy, page: number, pages: number): string {
  if (pages <= 1) {
    return copy.title;
  }

  return `${copy.title}\n${String(page + 1)}/${String(pages)}`;
}

export function usersListKeyboard(
  rows: UserListItem[],
  page: number,
  pages: number,
  copy: UsersMenuCopy,
  now = new Date(),
): InlineKeyboard {
  const keyboard = new InlineKeyboard();

  for (const row of rows) {
    keyboard.text(userButtonLabel(row, now), `au:u:${String(row.telegramId)}:${String(page)}`).row();
  }

  if (pages > 1) {
    if (page > 0) {
      keyboard.text(copy.prev, `au:p:${String(page - 1)}`);
    }

    if (page < pages - 1) {
      keyboard.text(copy.next, `au:p:${String(page + 1)}`);
    }
  }

  return keyboard;
}

export function usersBackKeyboard(copy: UsersMenuCopy, page: number): InlineKeyboard {
  return new InlineKeyboard().text(copy.back, `au:p:${String(page)}`);
}

export function userDetailKeyboard(
  copy: UsersMenuCopy,
  telegramId: number,
  page: number,
): InlineKeyboard {
  return new InlineKeyboard()
    .text(copy.grant, `au:g:${String(telegramId)}:${String(page)}`)
    .row()
    .text(copy.back, `au:p:${String(page)}`);
}

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function kindLabel(plusKind: string | null, copy: UsersMenuCopy): string {
  if (plusKind === 'admin') {
    return copy.kindAdmin;
  }

  const tariff = activeTariff(plusKind);

  if (tariff === 'trial') {
    return copy.kindTrial;
  }

  if (tariff === 'month') {
    return copy.kindMonth;
  }

  if (tariff === '12') {
    return copy.kindYear;
  }

  if (tariff !== null && ['3', '6'].includes(tariff)) {
    return copy.kindPrepaid(tariff);
  }

  return copy.kindFree;
}

function plusStatusLine(user: AdminUserDetail, copy: UsersMenuCopy, now: Date): string {
  if (user.plusUntil && hasPlus(user.plusUntil, now)) {
    return `<b>${copy.plusUntil(formatPlusDate(user.plusUntil))}</b>`;
  }

  if (user.plusUntil) {
    return `<b>${copy.plusEnded(formatPlusDate(user.plusUntil))}</b>`;
  }

  return `<b>${copy.kindFree}</b>`;
}

export function userDetailText(
  user: AdminUserDetail,
  payments: UserPayment[],
  grants: number,
  copy: UsersMenuCopy,
  now = new Date(),
): string {
  const lines = [
    plusStatusLine(user, copy, now),
    '',
    user.username
      ? `<b>${copy.username(escapeHtml(user.username))}</b>`
      : `<i>${copy.noUsername}</i>`,
    copy.id(String(user.telegramId)),
    '',
    copy.kind(`<b>${kindLabel(user.plusKind, copy)}</b>`),
    user.trialUsedAt ? copy.trialYes(formatPlusDate(user.trialUsedAt)) : `<i>${copy.trialNo}</i>`,
    user.monthlyRenew ? copy.renewYes : copy.renewNo,
    copy.grants(grants),
    `<i>${copy.created(formatPlusDate(user.createdAt))}</i>`,
    '',
    `<b>${copy.payments}</b>`,
  ];

  if (payments.length === 0) {
    lines.push(`<i>${copy.paymentsEmpty}</i>`);
  } else {
    for (const payment of payments) {
      lines.push(
        copy.payment(
          payment.amount,
          payment.kind === 'donate' ? copy.paymentDonate : copy.paymentPlus,
          payment.status === 'refunded' ? copy.statusRefunded : copy.statusPaid,
          formatPlusDate(payment.createdAt),
        ),
      );
    }
  }

  return lines.join('\n');
}

export function parseUsersCallback(
  data: string,
):
  | { page: number; type: 'page' }
  | { page: number; telegramId: number; type: 'grant' }
  | { page: number; telegramId: number; type: 'user' }
  | null {
  const pageMatch = data.match(/^au:p:(\d+)$/u);

  if (pageMatch?.[1]) {
    return { page: Number(pageMatch[1]), type: 'page' };
  }

  const grantMatch = data.match(/^au:g:(\d+):(\d+)$/u);

  if (grantMatch?.[1] && grantMatch[2]) {
    return {
      page: Number(grantMatch[2]),
      telegramId: Number(grantMatch[1]),
      type: 'grant',
    };
  }

  const userMatch = data.match(/^au:u:(\d+):(\d+)$/u);

  if (userMatch?.[1] && userMatch[2]) {
    return {
      page: Number(userMatch[2]),
      telegramId: Number(userMatch[1]),
      type: 'user',
    };
  }

  return null;
}
