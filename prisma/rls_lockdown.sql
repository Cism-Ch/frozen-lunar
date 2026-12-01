-- Verrouillage Row Level Security (RLS) sur 100% des tables publiques Supabase.
-- Prisma (rôle postgres / service) conserve son accès complet côté serveur ;
-- les rôles publics PostgREST (`anon`, `authenticated`) n'ont aucun accès direct.

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename NOT LIKE '_prisma_%'
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', r.tablename);
    END LOOP;
END $$;
