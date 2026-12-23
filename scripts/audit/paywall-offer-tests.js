// Paywall price and trial tests. Run: npm run audit:paywall
const assert = require('assert');
const { require: req } = require('./harness.js');
const { offerFrom, offerCopy, paywallPackage } = req('services/paywallOffer.ts');

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message); process.exitCode = 1; } };

const week = { price: 0, periodUnit: 'WEEK', periodNumberOfUnits: 1, cycles: 1 };
const apple = (over) => ({ identifier: 'm', product: { priceString: '$5.99', introPrice: week, ...over } });
const UNKNOWN = 0, INELIGIBLE = 1, ELIGIBLE = 2, NO_OFFER = 3;

test('new person on iPhone gets 7 days', () => {
  assert.deepStrictEqual(offerFrom(apple(), 'ios', ELIGIBLE), { price: '$5.99', trialDays: 7 });
});
test('used, unknown, missing or no offer means no trial', () => {
  for (const s of [INELIGIBLE, UNKNOWN, NO_OFFER, undefined]) assert.strictEqual(offerFrom(apple(), 'ios', s).trialDays, 0);
});
test('a discounted first month is not a free trial', () => {
  assert.strictEqual(offerFrom(apple({ introPrice: { ...week, price: 0.99 } }), 'ios', ELIGIBLE).trialDays, 0);
});
test('no intro offer on the product', () => {
  assert.strictEqual(offerFrom(apple({ introPrice: null }), 'ios', ELIGIBLE).trialDays, 0);
});
test('the local price is kept as the store wrote it', () => {
  assert.strictEqual(offerFrom(apple({ priceString: '6,99 €' }), 'ios', INELIGIBLE).price, '6,99 €');
});
test('Google: trial only when a free phase is listed, price from the full phase', () => {
  const full = { price: { formatted: '£5.49' } };
  const free = { billingPeriod: { unit: 'DAY', value: 7 } };
  const pkg = (freePhase) => ({ identifier: 'm', product: { priceString: '£0.00', defaultOption: { freePhase, fullPricePhase: full } } });
  assert.deepStrictEqual(offerFrom(pkg(free), 'android', UNKNOWN), { price: '£5.49', trialDays: 7 });
  assert.deepStrictEqual(offerFrom(pkg(null), 'android', UNKNOWN), { price: '£5.49', trialDays: 0 });
});
test('no product or no price is not an offer', () => {
  assert.strictEqual(offerFrom(null, 'ios', ELIGIBLE), null);
  assert.strictEqual(offerFrom(apple({ priceString: '' }), 'ios', ELIGIBLE), null);
});
test('monthly is picked first, then whatever is there', () => {
  assert.strictEqual(paywallPackage({ current: { monthly: { identifier: 'a' }, availablePackages: [{ identifier: 'b' }] } }).identifier, 'a');
  assert.strictEqual(paywallPackage({ current: { monthly: null, availablePackages: [{ identifier: 'b' }] } }).identifier, 'b');
  assert.strictEqual(paywallPackage(undefined), null);
});
test('trial wording', () => {
  const c = offerCopy({ status: 'ready', price: '$5.99', trialDays: 7 });
  assert.deepStrictEqual([c.headline, c.cta], ['7 days free, then $5.99/month', 'Start 7-Day Free Trial']);
  assert.match(c.sub, /Day 8/);
});
test('without a trial, or without a price, nothing says free', () => {
  for (const o of [{ status: 'ready', price: '$5.99', trialDays: 0 }, { status: 'loading' }, { status: 'failed' }]) {
    assert.doesNotMatch(Object.values(offerCopy(o)).join(' '), /free|trial/i);
  }
});
// ── The reminder before a trial is charged ──
const { reminderDay, reminderDate } = req('services/trialReminder.ts');
const now = new Date('2027-01-01T12:00:00Z');
const trial = (over) => ({ periodType: 'TRIAL', willRenew: true, expirationDate: '2027-01-08T12:00:00Z', ...over });
test('a 7-day trial reminds on day 5, three days before the charge', () => {
  assert.strictEqual(reminderDay(7), 5);
  assert.strictEqual(reminderDate(trial(), now).toISOString(), '2027-01-05T12:00:00.000Z');
});
test('a 3-day trial is too short for a reminder', () => {
  assert.strictEqual(reminderDay(3), null);
  assert.strictEqual(reminderDate(trial({ expirationDate: '2027-01-04T12:00:00Z' }), now), null);
});
test('no reminder once canceled, paying, or past the day', () => {
  for (const e of [trial({ willRenew: false }), trial({ periodType: 'NORMAL' }), trial({ expirationDate: null }), undefined]) assert.strictEqual(reminderDate(e, now), null);
  assert.strictEqual(reminderDate(trial(), new Date('2027-01-06T12:00:00Z')), null);
});

// ── The first week, for every Pro style, level and kind of gym ──
const { firstWeek, firstWeekWorkout, dayTitle, DEFAULT_WEEK_STYLE, FIRST_WEEK_DAYS } = req('services/firstWeek.ts');
const { PRO_STYLES } = req('services/proGate.ts');
const GYMS = { none: {}, home: { dumbbells: 1, bench: 1 }, gym: { barbell: 1, squat_rack: 1, dumbbells: 1, bench: 1, cable_machine: 1, pull_up_bar: 1, kettlebell: 1 } };
const quiet = (fn) => { const l = console.log; console.log = () => {}; try { return fn(); } finally { console.log = l; } };
const person = (level, availableEquipment) => ({
  restSlider: 0.5, availableEquipment, fitnessLevel: level, sex: 'female', specialLifeCase: '', specialLifeCaseDetail: '',
  warmUp: true, coolDown: true, recovery: false, addCardio: false,
});
test('every style has a full, named week starting today', () => quiet(() => {
  for (const style of PRO_STYLES) for (const level of ['beginner', 'intermediate', 'advanced']) for (const minutes of [30, 60, 90]) {
    const days = firstWeek({ style, level, minutes, startDate: '2027-01-01' });
    const at = `${style} ${level} ${minutes}`;
    assert.strictEqual(days.length, FIRST_WEEK_DAYS, at);
    assert.strictEqual(days[0].date, '2027-01-01', at);
    assert.ok(days.every((d) => d.date < '2027-01-08'), at);
    for (const [gym, equipment] of Object.entries(GYMS)) days.forEach((d, i) => {
      const w = d.activity_type === 'run' ? null : firstWeekWorkout(d, i, person(level, equipment));
      // A short Hyrox day is rounds of a run and one station.
      if (w) assert.ok(w.workout.length >= (style === 'Hyrox' ? 2 : 3), `${at} ${gym} day ${i + 1}: ${w.workout.length} exercises`);
      assert.notStrictEqual(dayTitle(d, w), 'Auto', at);
    });
  }
}));
test('the default week has both lifting and running', () => quiet(() => {
  const days = firstWeek({ style: DEFAULT_WEEK_STYLE, level: 'beginner', minutes: 45, startDate: '2027-01-01' });
  assert.ok(days.some((d) => d.activity_type === 'run') && days.some((d) => d.activity_type !== 'run'));
}));
console.log(`[paywall-offer] ${passed} passed`);
