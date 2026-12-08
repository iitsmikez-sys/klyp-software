import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SPARKS_ALLOWANCE } from '../lib/tier.ts';
import { planOf, maxSecondsFor, uploadsAllowed, autoClipAllowed, checkSourceLimit } from '../lib/plan-limits.ts';

test('Lite is a paid plan with 8-hour videos, no uploads and no automatic clipping', () => {
  assert.equal(planOf({ tier: 'lite', stripe_subscription_id: 'sub_1' }), 'lite');
  assert.equal(planOf({ tier: 'lite', stripe_subscription_id: null }), 'free');
  for (const kind of ['twitch', 'kick', 'youtube']) assert.equal(maxSecondsFor('lite', kind), 8 * 3600);
  assert.equal(uploadsAllowed('lite'), false);
  assert.equal(autoClipAllowed('lite'), false);
  assert.match(checkSourceLimit('lite', 'twitch', 9 * 3600).message, /^The Lite plan/);
});

test('the database gives Lite the same Sparks the app does', () => {
  const sql = readFileSync(new URL('../supabase/migrations/054_lite_plan.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes(`when 'lite' then ${SPARKS_ALLOWANCE.lite}`));
  assert.ok(sql.includes("p_tier not in ('free', 'lite', 'pro')"));
});
