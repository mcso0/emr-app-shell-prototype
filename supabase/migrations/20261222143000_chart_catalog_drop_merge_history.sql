-- Chart order search: stop returning the master-merge history the chart never reads.
--
-- 'executionSourceBaseline' and 'executionCustomizedFields' were about half of the JSON this
-- function produced (3.5 MB to 1.9 MB for 582 rows). The app server already discarded them, so
-- they were only built, transferred and parsed. The hospital admin list keeps its own copy.
-- Signature, owner, grants, returned rows and every other key stay the same, and the app
-- accepts the response with or without these keys, so apply order against a deploy is free.
--
-- Rollback: put the two lines back in front of 'workspaceId'.
do $drop_merge_history$
declare
  signature regprocedure := 'public.clair_list_order_catalog_chart_search_v2(text)'::regprocedure;
  definition text := pg_get_functiondef(signature);
  anchor text := $old$        'executionSourceBaseline', catalog.execution_source_baseline,
        'executionCustomizedFields', to_jsonb(array(select f from unnest(catalog.customized_fields) f where f like 'defaultDetailInputs.%' or f in ('*','defaultDetailInputs','default_detail_inputs'))),
$old$;
begin
  if length(definition) - length(replace(definition, anchor, '')) <> length(anchor)
    or position($next$catalog.default_detail_inputs->'planOrderAuthority',
        'executionSourceBaseline'$next$ in definition) = 0
  then
    raise exception 'chart_catalog_merge_history_drift';
  end if;
  execute replace(definition, anchor, '');
end $drop_merge_history$;
