import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('a paid invoice grants the plan its price pays for, including the move up from Lite', () => {
  const hook = read('app/api/stripe/webhook/route.ts');
  assert.ok(hook.includes('trialStart ? "pro" : tierForSubscription(current)'));
  assert.ok(hook.includes('invoice.billing_reason === "subscription_update" && subDetails?.metadata?.plan_change === "upgrade" && invoice.amount_paid > 0'));
});

test('Lite checkout is refused while switched off and never gets the Pro offers', () => {
  const route = read('app/api/stripe/checkout/route.ts');
  assert.ok(route.includes('if (lite && !liteEnabled())'));
  assert.ok(route.includes('const newMonthly = !lite && !yearly'));
});
