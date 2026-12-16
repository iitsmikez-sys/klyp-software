import test from 'node:test';
import assert from 'node:assert/strict';
import { tierForSubscription, liteEnabled } from '../lib/lite.ts';
import { switchPlan } from '../lib/plan-switch.ts';

const sub = (unit_amount, extra = {}) => ({ status: 'active', items: { data: [{ id: 'si_1', price: { unit_amount, product: 'prod_1', recurring: { interval: 'month' } } }] }, ...extra });
const fake = (current) => { const calls = []; return { calls, subscriptions: { retrieve: async () => current, update: async (id, params) => calls.push([id, params]) } }; };
const ctx = { userId: 'u', subscriptionId: 'sub_1' };

test('the price on the subscription decides the plan, and Lite is off unless switched on', () => {
  assert.equal(tierForSubscription(sub(1700), {}), 'lite');
  assert.equal(tierForSubscription(sub(2800), {}), 'pro');
  assert.equal(tierForSubscription({}, {}), 'pro');
  assert.equal(liteEnabled({}), false);
  assert.equal(liteEnabled({ NEXT_PUBLIC_KLYP_LITE: 'on' }), true);
});

test('moving up charges now and changes nothing if the card fails', async () => {
  const stripe = fake(sub(1700));
  assert.equal((await switchPlan(stripe, ctx, 'pro')).body.when, 'now');
  const [, params] = stripe.calls[0];
  assert.equal(params.items[0].price_data.unit_amount, 2800);
  assert.equal(params.payment_behavior, 'error_if_incomplete');
  assert.equal(params.billing_cycle_anchor, 'now');
  assert.equal(params.metadata.plan_change, 'upgrade');
});

test('moving down waits for renewal, with no charge or refund now', async () => {
  const stripe = fake(sub(2800));
  assert.equal((await switchPlan(stripe, ctx, 'lite')).body.when, 'renewal');
  const [, params] = stripe.calls[0];
  assert.equal(params.proration_behavior, 'none');
  assert.equal(params.billing_cycle_anchor, undefined);
});

test('no switch during the pass, a pause, on a yearly plan, or to the plan already held', async () => {
  const yearly = sub(27600); yearly.items.data[0].price.recurring.interval = 'year';
  for (const [current, to] of [[sub(2800, { status: 'trialing' }), 'lite'], [sub(2800, { pause_collection: {} }), 'lite'], [yearly, 'lite'], [sub(2800), 'pro']]) {
    const stripe = fake(current);
    assert.equal((await switchPlan(stripe, ctx, to)).status, 409);
    assert.equal(stripe.calls.length, 0);
  }
});
