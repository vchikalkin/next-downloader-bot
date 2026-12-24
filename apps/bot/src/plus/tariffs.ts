import {
  isPlusPeriod,
  isPlusStars,
  type PlusPeriod,
  plusPeriods,
  type PlusTariff,
} from './catalog';
import { query } from './db';

interface TariffRow {
  enabled: boolean;
  period: string;
  stars: number;
}

function toTariff(row: TariffRow): PlusTariff | null {
  if (!isPlusPeriod(row.period) || !isPlusStars(row.stars)) {
    return null;
  }

  return {
    enabled: row.enabled,
    period: row.period,
    stars: row.stars,
  };
}

export async function listTariffs(): Promise<PlusTariff[]> {
  const result = await query<TariffRow>(
    `
      SELECT period, stars, enabled
      FROM plus_tariffs
      ORDER BY sort
    `,
  );
  const tariffs = result.rows.flatMap((row) => {
    const tariff = toTariff(row);

    return tariff ? [tariff] : [];
  });

  if (tariffs.length !== plusPeriods.length) {
    throw new Error('plus tariffs missing');
  }

  return tariffs;
}

export async function getTariff(period: PlusPeriod): Promise<PlusTariff | null> {
  const result = await query<TariffRow>(
    'SELECT period, stars, enabled FROM plus_tariffs WHERE period = $1',
    [period],
  );
  const row = result.rows[0];

  return row ? toTariff(row) : null;
}

export async function setTariffPrice(period: PlusPeriod, stars: number): Promise<PlusTariff> {
  if (!isPlusStars(stars)) {
    throw new Error('invalid plus price');
  }

  const result = await query<TariffRow>(
    `
      UPDATE plus_tariffs
      SET stars = $2, updated_at = now()
      WHERE period = $1
      RETURNING period, stars, enabled
    `,
    [period, stars],
  );
  const tariff = result.rows[0] ? toTariff(result.rows[0]) : null;

  if (!tariff) {
    throw new Error('plus tariff update failed');
  }

  return tariff;
}

export async function setTariffEnabled(period: PlusPeriod, enabled: boolean): Promise<PlusTariff> {
  const result = await query<TariffRow>(
    `
      UPDATE plus_tariffs
      SET enabled = $2, updated_at = now()
      WHERE period = $1
      RETURNING period, stars, enabled
    `,
    [period, enabled],
  );
  const tariff = result.rows[0] ? toTariff(result.rows[0]) : null;

  if (!tariff) {
    throw new Error('plus tariff update failed');
  }

  return tariff;
}
