-- OPTIONAL. Run only after the new server is deployed.
--
-- Replaces leftover plaintext values in netflex_accounts.password_hash.
-- Rows that already use the scrypt$ format are left alone.
--
-- Do this after either:
--   * each existing password user has signed in once (the server rewrites
--     the hash in its own store and, when SUPABASE_SERVICE_ROLE_KEY is set,
--     writes the scrypt hash back here), or
--   * you accept that any account that exists only in this table and still
--     has a plaintext password will need to register again.
--
-- This does not delete users, profiles, watchlists, or history.

update public.netflex_accounts
set password_hash = 'revoked'
where password_hash is not null
  and password_hash not like 'scrypt$%';
