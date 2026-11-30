-- Fork: profile handles are final once claimed (FORK.md 3.19), and our own names are reserved.
--
-- Upstream's 20261121122524 lets every account rename its handle straight through PostgREST
-- (UPDATE grant on the column plus an UPDATE policy). This fork does not apply those two
-- statements (RUNBOOK 7d), and this migration makes a file-order rebuild safe as well. It is
-- idempotent: on a database that never received them the REVOKE and DROP POLICY change nothing.
-- Claiming a first handle is untouched (the INSERT grant and policy stay).
REVOKE UPDATE (handle) ON public.profile_handles FROM authenticated;
DROP POLICY IF EXISTS "Rename own profile handle" ON public.profile_handles;

-- Reserve the instance's brand and role names, ignoring underscores and trailing digits
-- ("tarkov_stammtisch", "s_t_ammtisch2", "stammtisch_fan" ...). NOT VALID: existing handles keep
-- working and stay as they are; only new claims are checked.
ALTER TABLE public.profile_handles DROP CONSTRAINT IF EXISTS profile_handles_fork_reserved;
ALTER TABLE public.profile_handles ADD CONSTRAINT profile_handles_fork_reserved CHECK (
  replace(handle, '_', '') !~ '^(stammtisch|tarkovstammtisch|admin|administrator|moderator|mod|support|staff)[0-9]*$'
  AND handle !~ '^(stammtisch|tarkov_?stammtisch)([0-9_].*)?$'
) NOT VALID;
