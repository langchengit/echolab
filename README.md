# Benchlog

Benchlog is a Next.js lab notebook. Accounts use Supabase Auth. Lab readings and class rosters use the included sample data, and edits reset when the workspace reloads.

## Run locally

Use Node.js 22 or later.

```sh
npm ci
cp .env.example .env.local
```

1. Open your Supabase project's **Connect** dialog. Put its Project URL and **publishable** key in `.env.local`.
2. Under **Authentication → Sign In / Providers**, enable email and password sign-in and allow new users to sign up. The pages support the **Confirm email** setting.
3. Under **Authentication → URL Configuration**, set **Site URL** to your app's address and allow `http://localhost:3000/auth/callback` for local development. For deployment, add the production HTTPS URL with the same `/auth/callback` path. Keep the default **Confirm signup** email link (`{{ .ConfirmationURL }}`) and open the link in the same browser used to sign up.
4. Run `npm run dev` and open [Benchlog locally](http://localhost:3000). Sign-in is at `/login` and account creation is at `/signup`.

For confirmation emails to arbitrary recipients, configure a custom SMTP provider in Supabase. The built-in SMTP service restricts recipients to the project's team members. See the [Supabase SMTP guide](https://supabase.com/docs/guides/auth/auth-smtp).

## Class access

After signing in, add a sample class from the Classes page. Use course code `CHEM-11B` and select C → Fe → Au. Students enter their assigned group's element password before opening Readings. Group A uses H → He → Li, Group B uses N → O → Ne, and Group C uses Mg → Al → Si.

The app reads optional `benchlog_group` (`A`, `B`, `C`) and `benchlog_role` (`teacher`) values from administrator-managed Supabase `app_metadata`. Set those through Supabase's [server-side admin API](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid). New accounts default to Group A unless a course provides a sample assignment. Teachers can change the sample roster assignments in the class overview. Enrollments and sample assignment changes are stored in the current browser.

## Checks

```sh
npm run lint
npm run build
```

The auth illustrations use `public/benchlog-glassware.jpg`, generated with Codex's built-in ImageGen from a prompt for a portrait studio photograph of an Erlenmeyer flask with cyan water and two test tubes on a pale blue lab bench.
