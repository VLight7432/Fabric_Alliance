DO $$
DECLARE
  policy_record RECORD;
  using_expression TEXT;
  check_expression TEXT;
BEGIN
  FOR policy_record IN
    SELECT
      p.polname,
      n.nspname AS schema_name,
      c.relname AS table_name,
      pg_get_expr(p.polqual, p.polrelid) AS using_expression,
      pg_get_expr(p.polwithcheck, p.polrelid) AS check_expression
    FROM pg_policy p
    JOIN pg_class c ON c.oid = p.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND (
        pg_get_expr(p.polqual, p.polrelid) LIKE '%auth.uid()%'
        OR pg_get_expr(p.polwithcheck, p.polrelid) LIKE '%auth.uid()%'
      )
  LOOP
    using_expression := replace(
      policy_record.using_expression,
      'auth.uid()',
      '(select auth.uid())'
    );
    check_expression := replace(
      policy_record.check_expression,
      'auth.uid()',
      '(select auth.uid())'
    );

    IF policy_record.using_expression LIKE '%auth.uid()%' THEN
      EXECUTE format(
        'ALTER POLICY %I ON %I.%I USING (%s)',
        policy_record.polname,
        policy_record.schema_name,
        policy_record.table_name,
        using_expression
      );
    END IF;

    IF policy_record.check_expression LIKE '%auth.uid()%' THEN
      EXECUTE format(
        'ALTER POLICY %I ON %I.%I WITH CHECK (%s)',
        policy_record.polname,
        policy_record.schema_name,
        policy_record.table_name,
        check_expression
      );
    END IF;
  END LOOP;
END
$$;