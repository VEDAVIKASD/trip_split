# Reporting security issues

Report a potential issue privately to the repository owner. Include the affected revision, expected permissions and observed behavior. Use a disposable trip and redact invite codes, payment handles and session tokens.

The browser uses the public Supabase key. Database policies and RPCs enforce trip membership and writes. Service-role keys belong outside this application. Review grants and SECURITY DEFINER functions when changing migrations. Run the PostgreSQL integration suite with `npm test` before merging authorization changes.
