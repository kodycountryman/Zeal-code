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
console.log(`[paywall-offer] ${passed} passed`);
