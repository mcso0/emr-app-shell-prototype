-- Customer list: read every active patient of a workspace, one page at a time.
--
-- clair_search_reception_patient_guardian_lookup is a search reader. It returns at most 50 rows and
-- has no way to ask for the rest, so the customer list stopped at the first 25 patients by name.
-- The search reader stays as it is, because reception, registration and command search use it.
--
-- Pages follow (name, patient_no, id). The next page starts after the last row of the previous one,
-- so a patient registered or removed in between does not shift the remaining rows.
--
-- Additive: no table, row, existing function or grant changes.
-- Rollback: drop function public.clair_list_workspace_patient_profiles(text, integer, text, text, uuid);
create or replace function public.clair_list_workspace_patient_profiles(
  p_workspace_id text,
  p_limit integer default 1000,
  p_after_name text default null,
  p_after_patient_no text default null,
  p_after_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 1000), 1000));
  v_result jsonb;
begin
  if not private.clair_current_user_has_workspace_permission(p_workspace_id, 'patient:view') then
    raise exception 'permission_missing';
  end if;

  with candidates as (
    select p.*
    from public.patients p
    where p.workspace_id = p_workspace_id
      and p.status = 'active'
      and (
        p_after_id is null
        or (p.name, p.patient_no, p.id) > (p_after_name, p_after_patient_no, p_after_id)
      )
    order by p.name, p.patient_no, p.id
    limit v_limit + 1
  ),
  numbered as (
    select
      c.*,
      row_number() over (order by c.name, c.patient_no, c.id) as position
    from candidates c
  )
  select jsonb_build_object(
    'patients',
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'patient',
          jsonb_build_object(
            'id', n.id,
            'workspaceId', n.workspace_id,
            'patientNo', n.patient_no,
            'name', n.name,
            'species', n.species,
            'breed', n.breed,
            'birthDate', n.birth_date,
            'estimatedAgeText', n.estimated_age_text,
            'sex', n.sex,
            'neutered', n.neutered,
            'microchipNo', n.microchip_no,
            'patientRegistrationNo', n.patient_registration_no,
            'weightKg', n.weight_kg,
            'allergyNote', n.allergy_note,
            'specialNote', n.special_note,
            'handlingCautionNote', n.handling_caution_note,
            'handlingCautionLocked', n.handling_caution_locked,
            'status', n.status,
            'createdAt', n.created_at,
            'updatedAt', n.updated_at
          ),
          'primaryGuardian', guardian.profile
        )
        order by n.position
      ) filter (where n.position <= v_limit),
      '[]'::jsonb
    ),
    'nextCursor',
    case
      when count(*) > v_limit then
        (
          select jsonb_build_object('name', last.name, 'patientNo', last.patient_no, 'id', last.id)
          from numbered last
          where last.position = v_limit
        )
    end
  )
  into v_result
  from numbered n
  left join lateral (
    select jsonb_build_object(
      'id', g.id,
      'workspaceId', g.workspace_id,
      'name', g.name,
      'mobilePhone', g.mobile_phone,
      'phone', g.phone,
      'email', g.email,
      'birthDate', g.birth_date,
      'address', g.address,
      'occupation', g.occupation,
      'memo', g.memo,
      'createdAt', g.created_at,
      'updatedAt', g.updated_at
    ) as profile
    from public.patient_guardians pg
    join public.guardians g
      on g.workspace_id = pg.workspace_id
     and g.id = pg.guardian_id
    where pg.workspace_id = n.workspace_id
      and pg.patient_id = n.id
      and pg.is_primary
    order by pg.created_at, pg.id
    limit 1
  ) guardian on true;

  return v_result;
end;
$$;

revoke all on function public.clair_list_workspace_patient_profiles(text, integer, text, text, uuid)
  from public, anon;
grant execute on function public.clair_list_workspace_patient_profiles(text, integer, text, text, uuid)
  to authenticated;
