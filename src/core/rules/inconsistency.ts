import type { Evidence, Flag, PayPeriod } from '../../shared/index.js';
import { assertNever } from '../../shared/index.js';
import { epochMs, parseIsoDate, weekdayOf } from '../dates.js';
import { makeFlag } from '../flags.js';
import { expectedCurrencies, isKnownCurrency } from './country-currency.js';
import { weekdayDates } from './text-dates.js';
import type { Rule, RuleContext } from './types.js';

/** Payments per year, for turning pay components into one comparable yearly figure. */
function perYear(period: PayPeriod): number {
  switch (period) {
    case 'hourly':
      return 2080;
    case 'daily':
      return 260;
    case 'weekly':
      return 52;
    case 'monthly':
      return 12;
    case 'annual':
    case 'one_time':
      return 1;
    default:
      return assertNever(period, 'pay period');
  }
}

function field(ctx: RuleContext, name: string): Evidence[] {
  const quote = ctx.source.values[name];
  return quote === undefined ? [] : [{ field: name, quote: quote.slice(0, 200) }];
}

function raise(ctx: RuleContext, id: string, evidence: Evidence[]): Flag[] {
  const flag = makeFlag(ctx.source, id, evidence);
  return flag ? [flag] : [];
}

/** A weekday written next to a date that falls on a different weekday. */
function weekdayMismatch(ctx: RuleContext): Flag[] {
  const bad = weekdayDates(ctx.text).filter(
    (m) => m.weekday !== null && weekdayOf(m.date) !== m.weekday,
  );
  return raise(
    ctx,
    'weekday_date_mismatch',
    bad.map((m) => ({ field: 'text', quote: m.quote })),
  );
}

/** The joining date is earlier than the offer date. */
function joiningBeforeOffer(ctx: RuleContext): Flag[] {
  const offer = ctx.fields.offerDate === undefined ? null : parseIsoDate(ctx.fields.offerDate);
  const joining =
    ctx.fields.joiningDate === undefined ? null : parseIsoDate(ctx.fields.joiningDate);
  if (offer === null || joining === null || epochMs(joining) >= epochMs(offer)) return [];
  return raise(ctx, 'joining_before_offer', [
    ...field(ctx, 'joiningDate'),
    ...field(ctx, 'offerDate'),
  ]);
}

/** The pay components, over a year, differ from the stated total by more than the tolerance. */
function componentsSum(ctx: RuleContext): Flag[] {
  const { payComponents, totalCompensation } = ctx.fields;
  if (
    !payComponents ||
    payComponents.length === 0 ||
    totalCompensation === undefined ||
    totalCompensation <= 0
  )
    return [];
  const yearly = payComponents.reduce((sum, c) => sum + c.amount * perYear(c.period), 0);
  const gap = Math.abs(yearly - totalCompensation) / totalCompensation;
  if (gap <= ctx.ruleset.thresholds.sumTolerance) return [];
  return raise(ctx, 'pay_components_sum', [
    ...field(ctx, 'payComponents'),
    ...field(ctx, 'totalCompensation'),
  ]);
}

/** The currency is not one that is normal for the country. */
function currencyCountry(ctx: RuleContext): Flag[] {
  const { country, currency } = ctx.fields;
  if (country === undefined || currency === undefined || !isKnownCurrency(ctx.ruleset, currency))
    return [];
  const expected = expectedCurrencies(ctx.ruleset, country);
  if (expected === null || expected.includes(currency.trim().toUpperCase())) return [];
  return raise(ctx, 'currency_country_mismatch', [
    ...field(ctx, 'country'),
    ...field(ctx, 'currency'),
  ]);
}

/** Dates, pay and currency that disagree with each other. */
export const inconsistency: Rule = (ctx) => [
  ...weekdayMismatch(ctx),
  ...joiningBeforeOffer(ctx),
  ...componentsSum(ctx),
  ...currencyCountry(ctx),
];
