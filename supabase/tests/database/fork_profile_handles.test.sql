BEGIN;
SELECT plan(9);

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-000000000801', 'fork-handle-a@example.invalid'),
  ('00000000-0000-4000-8000-000000000802', 'fork-handle-b@example.invalid');

SELECT is((SELECT count(*)::integer FROM pg_policies
  WHERE schemaname = 'public' AND tablename = 'profile_handles' AND policyname = 'Rename own profile handle'),
  0, 'no policy opens handle renames');
SELECT is(has_column_privilege('authenticated', 'public.profile_handles', 'handle', 'UPDATE'), false,
  'signed-in clients have no UPDATE on the handle column');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '00000000-0000-4000-8000-000000000801';
SELECT lives_ok($$INSERT INTO public.profile_handles (handle) VALUES ('rat_first')$$,
  'the first claim still works');
SELECT throws_ok($$UPDATE public.profile_handles SET handle = 'rat_second'$$, '42501', NULL,
  'a claimed handle cannot be renamed through the API');

SET LOCAL request.jwt.claim.sub = '00000000-0000-4000-8000-000000000802';
SELECT throws_ok($$INSERT INTO public.profile_handles (handle) VALUES ('stammtisch')$$, '23514', NULL,
  'the instance name is reserved');
SELECT throws_ok($$INSERT INTO public.profile_handles (handle) VALUES ('tarkov_stammtisch')$$, '23514', NULL,
  'the instance name is reserved with a separator');
SELECT throws_ok($$INSERT INTO public.profile_handles (handle) VALUES ('s_t_a_m_m_t_i_s_c_h_2')$$, '23514', NULL,
  'scattered separators and a trailing digit do not get around the reservation');
SELECT throws_ok($$INSERT INTO public.profile_handles (handle) VALUES ('admin')$$, '23514', NULL,
  'plain admin is reserved');
SELECT lives_ok($$INSERT INTO public.profile_handles (handle) VALUES ('rat_second')$$,
  'ordinary handles are still accepted');

SELECT * FROM finish();
ROLLBACK;
