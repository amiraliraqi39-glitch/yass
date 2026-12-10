# Supabase database schema

The migration in `migrations/` creates the site's data tables with row-level security enabled. It revokes direct access from `anon` and `authenticated`; only trusted server functions using the server-side `service_role` key can access the tables.

This schema is intentionally separate from the current Netlify Blobs implementation. Applying the migration does not switch the live site or migrate existing data. Do not configure a browser Supabase client with the service-role key. A backend migration should be a separate change with a tested data export/import and rollback plan.

Apply the migration only after linking this project to the intended Supabase project and reviewing the SQL:

```powershell
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` only in Netlify's server-side environment configuration. Never commit real values in `.env`, `.env.example`, or source files.
