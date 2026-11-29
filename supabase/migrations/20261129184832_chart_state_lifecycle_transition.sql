-- CHART-PR-043 stage 2A, part 2: run the data transition (draft section 11.3).
--
-- The function, its log table and every reader change come from
-- *_chart_state_lifecycle.sql. This file only runs the transition: closed
-- encounters become `in_consultation`, their in-progress charts are completed,
-- and chart state is projected onto the queue entries. Every change is logged in
-- private.chart_lifecycle_transition_log. A second run changes nothing.
-- Restore script: supabase/snippets/chart-pr-043_stage2a_restore.sql.

select private.clair_apply_chart_lifecycle_transition() as chart_lifecycle_transition;
