BEGIN;
SELECT plan(5);

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-000000000791', 'fork-plan-owner@example.invalid'),
  ('00000000-0000-4000-8000-000000000792', 'fork-plan-other@example.invalid');
INSERT INTO public.season_two_modifier_plans (user_id, modifier_ids) VALUES
  ('00000000-0000-4000-8000-000000000791', ARRAY['preview:untar-control:prodigy']),
  ('00000000-0000-4000-8000-000000000792', ARRAY['preview:untar-control:deadline']);

-- The plan has no delete path for a signed-in account: removal happens only with the account.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '00000000-0000-4000-8000-000000000791';
SELECT throws_ok($$DELETE FROM public.season_two_modifier_plans$$, '42501', NULL,
  'a signed-in account cannot delete a plan row directly');
RESET ROLE;

SELECT is(public.fork_delete_account('00000000-0000-4000-8000-000000000791'), '{"deleted": true}'::jsonb,
  'the instance deletion function deletes an account that has a saved plan');
SELECT is((SELECT count(*)::integer FROM public.season_two_modifier_plans
  WHERE user_id = '00000000-0000-4000-8000-000000000791'), 0,
  'the account plan is removed with the account');
SELECT is((SELECT count(*)::integer FROM public.season_two_modifier_plans
  WHERE user_id = '00000000-0000-4000-8000-000000000792'), 1,
  'another account keeps its plan');
SELECT is((SELECT count(*)::integer FROM auth.users
  WHERE id = '00000000-0000-4000-8000-000000000791'), 0,
  'the Auth identity is gone');

SELECT * FROM finish();
ROLLBACK;
