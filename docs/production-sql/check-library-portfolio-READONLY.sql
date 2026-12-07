-- READ-ONLY check after step1 (library + portfolio). Changes nothing.
select 'tables (should be 5)' as check, count(*)::text as value from information_schema.tables
 where table_schema = 'public' and table_name in ('library_items','library_item_versions','library_downloads','portfolios','portfolio_items')
union all
select 'rls on (should be 5)', count(*)::text from pg_tables where schemaname = 'public' and rowsecurity
   and tablename in ('library_items','library_item_versions','library_downloads','portfolios','portfolio_items')
union all
select 'library bucket private (should be false)', coalesce((select public::text from storage.buckets where id = 'library-files'), 'missing')
union all
select 'public portfolio function (should be 1)', count(*)::text from pg_proc where pronamespace = 'public'::regnamespace and proname = 'public_portfolio'
union all
select 'public portfolios (should be 0 at first)', count(*)::text from public.portfolios where status = 'published';
