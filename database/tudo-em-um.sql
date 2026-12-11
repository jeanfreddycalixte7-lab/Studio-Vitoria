-- Studio Vitoria Farasco: TUDO EM UM (tabelas + segurança + serviços/preços). Cole no SQL Editor do Supabase e clique Run.
-- =====================================================================
-- Studio Vitoria Farasco — sistema de agendamento (Supabase / PostgreSQL)
-- Execute no SQL Editor do Supabase (uma vez), depois database/seed.sql.
-- Atalho: database/tudo-em-um.sql já contém schema.sql + seed.sql.
-- Fuso do studio: America/Sao_Paulo
-- =====================================================================

-- ---------- Tabelas ----------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null default 'admin' check (role in ('admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('cilios','sobrancelhas')),
  group_name text not null,                  -- ex.: 'Colocação', 'Manutenção de 15 dias'
  name text not null,                        -- ex.: 'Volume Brasileiro'
  duration_minutes integer not null check (duration_minutes between 15 and 480),
  price_cents integer not null check (price_cents >= 0),
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- weekday: 0 = domingo ... 6 = sábado. opens/closes nulos = fechado.
create table if not exists public.business_hours (
  weekday smallint primary key check (weekday between 0 and 6),
  opens time,
  closes time,
  check ((opens is null and closes is null) or (opens is not null and closes is not null and opens < closes))
);

create table if not exists public.blocked_times (
  id uuid primary key default gen_random_uuid(),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

-- Linha única de configurações
create table if not exists public.settings (
  id boolean primary key default true check (id),
  slot_step_minutes integer not null default 30 check (slot_step_minutes in (10,15,20,30,60)),
  min_notice_minutes integer not null default 120 check (min_notice_minutes >= 0),
  max_advance_days integer not null default 60 check (max_advance_days between 1 and 365),
  max_active_per_phone integer not null default 3 check (max_active_per_phone >= 1),
  max_bookings_per_hour integer not null default 20 check (max_bookings_per_hour >= 1),
  cancel_notice_hours integer not null default 12 check (cancel_notice_hours >= 0)
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  service_id uuid not null references public.services(id),
  service_name text not null,                -- cópia (histórico não muda se o preço/nome mudar)
  price_cents integer not null,
  customer_name text not null,
  customer_phone text not null,              -- somente dígitos (DDD + número)
  notes text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'confirmed' check (status in ('confirmed','cancelled','completed','no_show')),
  cancelled_by text check (cancelled_by in ('customer','admin')),
  consented_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  -- GARANTIA CONTRA HORÁRIO DUPLICADO: o banco recusa qualquer reserva ativa
  -- que se sobreponha a outra, mesmo se duas pessoas clicarem ao mesmo tempo.
  constraint appointments_no_overlap
    exclude using gist (tstzrange(starts_at, ends_at, '[)') with &&)
    where (status = 'confirmed')
);

create index if not exists appointments_starts_at_idx on public.appointments (starts_at);
create index if not exists appointments_phone_idx on public.appointments (customer_phone);

-- ---------- Funções auxiliares ----------

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
$$;

create or replace function public.normalize_phone(p text)
returns text language sql immutable as $$
  select case
    when d ~ '^55[0-9]{10,11}$' then substr(d, 3)
    else d
  end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) x;
$$;

-- ---------- Horários disponíveis (público) ----------

create or replace function public.get_available_slots(p_service_id uuid, p_date date)
returns table (slot_start timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  tz constant text := 'America/Sao_Paulo';
  v_dur integer; s settings%rowtype;
  v_open time; v_close time;
  v_t timestamptz; v_end timestamptz; v_slot_end timestamptz;
  v_today date := (now() at time zone tz)::date;
begin
  select duration_minutes into v_dur from services where id = p_service_id and active;
  if not found then return; end if;
  select * into s from settings limit 1;
  if p_date < v_today or p_date > v_today + s.max_advance_days then return; end if;

  select opens, closes into v_open, v_close from business_hours where weekday = extract(dow from p_date)::int;
  if v_open is null then return; end if;

  v_t := (p_date + v_open) at time zone tz;
  v_end := (p_date + v_close) at time zone tz;

  while v_t + make_interval(mins => v_dur) <= v_end loop
    v_slot_end := v_t + make_interval(mins => v_dur);
    if v_t >= now() + make_interval(mins => s.min_notice_minutes)
       and not exists (select 1 from appointments a
                       where a.status = 'confirmed'
                         and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(v_t, v_slot_end, '[)'))
       and not exists (select 1 from blocked_times b
                       where tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(v_t, v_slot_end, '[)'))
    then
      slot_start := v_t;
      return next;
    end if;
    v_t := v_t + make_interval(mins => s.slot_step_minutes);
  end loop;
end;
$$;

create or replace function public.get_available_days(p_service_id uuid, p_from date, p_to date)
returns table (day date)
language plpgsql stable security definer set search_path = public as $$
declare d date;
begin
  if p_to < p_from or p_to - p_from > 62 then return; end if;
  for d in select g::date from generate_series(p_from, p_to, interval '1 day') g loop
    if exists (select 1 from public.get_available_slots(p_service_id, d)) then
      day := d; return next;
    end if;
  end loop;
end;
$$;

-- ---------- Criar agendamento (público, validado no servidor) ----------

create or replace function public.create_appointment(
  p_service_id uuid, p_starts_at timestamptz, p_name text, p_phone text, p_notes text default null
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  tz constant text := 'America/Sao_Paulo';
  s settings%rowtype; sv services%rowtype;
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_phone text := public.normalize_phone(p_phone);
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_ends timestamptz; a appointments%rowtype;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    return jsonb_build_object('ok', false, 'error', 'invalid_name', 'message', 'Informe seu nome.');
  end if;
  if v_phone !~ '^[1-9][0-9][2-9][0-9]{7,8}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_phone', 'message', 'Informe um telefone válido com DDD.');
  end if;
  if v_notes is not null and char_length(v_notes) > 300 then
    return jsonb_build_object('ok', false, 'error', 'invalid_notes', 'message', 'A observação é muito longa (máx. 300 caracteres).');
  end if;

  select * into sv from services where id = p_service_id and active;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid_service', 'message', 'Serviço indisponível.');
  end if;
  select * into s from settings limit 1;

  -- o horário precisa ser exatamente um dos horários livres calculados pelo servidor
  if not exists (select 1 from public.get_available_slots(p_service_id, (p_starts_at at time zone tz)::date) g
                 where g.slot_start = p_starts_at) then
    return jsonb_build_object('ok', false, 'error', 'slot_taken', 'message', 'Esse horário não está mais disponível. Escolha outro.');
  end if;

  if (select count(*) from appointments
       where customer_phone = v_phone and status = 'confirmed' and ends_at > now()) >= s.max_active_per_phone then
    return jsonb_build_object('ok', false, 'error', 'too_many', 'message', 'Você já possui o limite de agendamentos ativos. Cancele um ou fale com o studio.');
  end if;
  if (select count(*) from appointments where created_at > now() - interval '1 hour') >= s.max_bookings_per_hour then
    return jsonb_build_object('ok', false, 'error', 'busy', 'message', 'Muitas solicitações no momento. Tente novamente em alguns minutos.');
  end if;

  v_ends := p_starts_at + make_interval(mins => sv.duration_minutes);
  begin
    insert into appointments (service_id, service_name, price_cents, customer_name, customer_phone, notes, starts_at, ends_at)
    values (sv.id, sv.group_name || ' — ' || sv.name, sv.price_cents, v_name, v_phone, v_notes, p_starts_at, v_ends)
    returning * into a;
  exception when exclusion_violation then
    return jsonb_build_object('ok', false, 'error', 'slot_taken', 'message', 'Esse horário acabou de ser reservado. Escolha outro.');
  end;

  return jsonb_build_object('ok', true, 'code', a.code, 'service', a.service_name,
    'price_cents', a.price_cents, 'starts_at', a.starts_at, 'ends_at', a.ends_at, 'name', a.customer_name);
end;
$$;

-- ---------- Cancelamento pela própria cliente (código + telefone) ----------

create or replace function public.cancel_appointment(p_code text, p_phone text)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare s settings%rowtype; a appointments%rowtype;
begin
  select * into s from settings limit 1;
  select * into a from appointments
   where code = upper(btrim(coalesce(p_code, ''))) and customer_phone = public.normalize_phone(p_phone);
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'message', 'Agendamento não encontrado. Confira o código e o telefone.');
  end if;
  if a.status <> 'confirmed' then
    return jsonb_build_object('ok', false, 'error', 'not_active', 'message', 'Este agendamento não está mais ativo.');
  end if;
  if a.starts_at - now() < make_interval(hours => s.cancel_notice_hours) then
    return jsonb_build_object('ok', false, 'error', 'too_late',
      'message', format('Cancelamentos online só até %s h antes. Fale com o studio pelo WhatsApp.', s.cancel_notice_hours));
  end if;
  update appointments set status = 'cancelled', cancelled_by = 'customer' where id = a.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- Agendamento manual pela administradora (telefone / presencial) ----------
-- Só funciona para quem está em public.profiles. Respeita conflitos e bloqueios;
-- não aplica antecedência mínima nem limite por telefone (a Vitória decide).

create or replace function public.admin_create_appointment(
  p_service_id uuid, p_starts_at timestamptz, p_name text, p_phone text, p_notes text default null
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  sv services%rowtype;
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_phone text := public.normalize_phone(p_phone);
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_ends timestamptz; a appointments%rowtype;
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'error', 'forbidden', 'message', 'Sem permissão.');
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    return jsonb_build_object('ok', false, 'error', 'invalid_name', 'message', 'Informe o nome da cliente.');
  end if;
  if v_phone !~ '^[1-9][0-9][2-9][0-9]{7,8}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_phone', 'message', 'Telefone inválido (use DDD + número).');
  end if;
  if v_notes is not null and char_length(v_notes) > 300 then
    return jsonb_build_object('ok', false, 'error', 'invalid_notes', 'message', 'Observação muito longa (máx. 300).');
  end if;
  select * into sv from services where id = p_service_id and active;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid_service', 'message', 'Serviço indisponível.');
  end if;
  if p_starts_at < now() - interval '2 hours' then
    return jsonb_build_object('ok', false, 'error', 'in_past', 'message', 'Esse horário já passou.');
  end if;

  v_ends := p_starts_at + make_interval(mins => sv.duration_minutes);
  if exists (select 1 from blocked_times b where tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(p_starts_at, v_ends, '[)')) then
    return jsonb_build_object('ok', false, 'error', 'blocked', 'message', 'Esse horário está bloqueado na agenda. Remova o bloqueio primeiro.');
  end if;

  begin
    insert into appointments (service_id, service_name, price_cents, customer_name, customer_phone, notes, starts_at, ends_at)
    values (sv.id, sv.group_name || ' — ' || sv.name, sv.price_cents, v_name, v_phone, v_notes, p_starts_at, v_ends)
    returning * into a;
  exception when exclusion_violation then
    return jsonb_build_object('ok', false, 'error', 'slot_taken', 'message', 'Já existe um agendamento nesse horário.');
  end;

  return jsonb_build_object('ok', true, 'code', a.code, 'service', a.service_name,
    'starts_at', a.starts_at, 'ends_at', a.ends_at, 'name', a.customer_name);
end;
$$;

-- ---------- Segurança: RLS + permissões mínimas ----------

alter table public.profiles       enable row level security;
alter table public.services       enable row level security;
alter table public.business_hours enable row level security;
alter table public.blocked_times  enable row level security;
alter table public.settings       enable row level security;
alter table public.appointments   enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- público (site): só lê serviços ativos e horários de funcionamento
grant select on public.services, public.business_hours to anon, authenticated;
create policy "public reads active services" on public.services
  for select to anon, authenticated using (active);
create policy "public reads business hours" on public.business_hours
  for select to anon, authenticated using (true);

-- painel (usuária autenticada E registrada como admin em public.profiles)
grant select on public.profiles to authenticated;
create policy "own profile" on public.profiles for select to authenticated using (id = auth.uid());

grant select, update on public.appointments to authenticated;
create policy "admin reads appointments"   on public.appointments for select to authenticated using (public.is_admin());
create policy "admin updates appointments" on public.appointments for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select, insert, delete on public.blocked_times to authenticated;
create policy "admin manages blocks" on public.blocked_times for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select, update on public.services to authenticated;
create policy "admin reads all services" on public.services for select to authenticated using (public.is_admin());
create policy "admin updates services"   on public.services for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Nenhuma política pública em appointments: o site só cria reservas pela função
-- create_appointment, que valida tudo no servidor.
grant execute on function public.get_available_slots(uuid, date)  to anon, authenticated;
grant execute on function public.get_available_days(uuid, date, date) to anon, authenticated;
grant execute on function public.create_appointment(uuid, timestamptz, text, text, text) to anon, authenticated;
grant execute on function public.cancel_appointment(text, text) to anon, authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_create_appointment(uuid, timestamptz, text, text, text) to authenticated;

-- =====================================================================
-- Dados iniciais — Studio Vitoria Farasco
-- Execute DEPOIS do schema.sql.
--
-- ATENÇÃO: os PREÇOS vêm da tabela de valores enviada pela cliente.
-- As DURAÇÕES (duration_minutes) são PROVISÓRIAS — a Vitória precisa
-- confirmar quanto tempo leva cada serviço. Ajuste na tabela "services"
-- (Supabase → Table Editor → services → coluna duration_minutes).
-- =====================================================================

insert into public.settings (id) values (true) on conflict (id) do nothing;

-- Horário de funcionamento (0=domingo ... 6=sábado)
insert into public.business_hours (weekday, opens, closes) values
  (0, null,    null),
  (1, '14:00', '20:00'),
  (2, '14:00', '20:00'),
  (3, '14:00', '20:00'),
  (4, '14:00', '20:00'),
  (5, '14:00', '20:00'),
  (6, '09:00', '16:00')
on conflict (weekday) do update set opens = excluded.opens, closes = excluded.closes;

delete from public.services;  -- seed limpo (só rode em banco novo)

-- CÍLIOS: (grupo, volume, duração provisória, preço em centavos)
insert into public.services (category, group_name, name, duration_minutes, price_cents, sort_order) values
 ('cilios','Colocação','Volume Brasileiro',120,10000,10),
 ('cilios','Colocação','Volume Sirena',150,13500,11),
 ('cilios','Colocação','Volume Egípcio',150,13500,12),
 ('cilios','Colocação','Volume Luxo',150,15000,13),
 ('cilios','Colocação','Fox Eyes',150,17000,14),
 ('cilios','Colocação','Mega Russo',150,17000,15),

 ('cilios','Manutenção de 15 dias','Volume Brasileiro',60,8000,20),
 ('cilios','Manutenção de 15 dias','Volume Sirena',75,10500,21),
 ('cilios','Manutenção de 15 dias','Volume Egípcio',75,10500,22),
 ('cilios','Manutenção de 15 dias','Volume Luxo',75,12000,23),
 ('cilios','Manutenção de 15 dias','Fox Eyes',75,14000,24),
 ('cilios','Manutenção de 15 dias','Mega Russo',75,14000,25),

 ('cilios','Manutenção de 20 dias','Volume Brasileiro',75,8500,30),
 ('cilios','Manutenção de 20 dias','Volume Sirena',90,11500,31),
 ('cilios','Manutenção de 20 dias','Volume Egípcio',90,11500,32),
 ('cilios','Manutenção de 20 dias','Volume Luxo',90,13000,33),
 ('cilios','Manutenção de 20 dias','Fox Eyes',90,14500,34),
 ('cilios','Manutenção de 20 dias','Mega Russo',90,14500,35),

 ('cilios','Manutenção de 25 dias','Volume Brasileiro',90,9000,40),
 ('cilios','Manutenção de 25 dias','Volume Sirena',105,12000,41),
 ('cilios','Manutenção de 25 dias','Volume Egípcio',105,12000,42),
 ('cilios','Manutenção de 25 dias','Volume Luxo',105,14000,43),
 ('cilios','Manutenção de 25 dias','Fox Eyes',105,15500,44),
 ('cilios','Manutenção de 25 dias','Mega Russo',105,15500,45),

 ('sobrancelhas','Sobrancelhas','Design Personalizado',30,3000,50),
 ('sobrancelhas','Sobrancelhas','Design com Henna',45,4000,51),
 ('sobrancelhas','Sobrancelhas','Brow Lamination',60,10000,52),
 ('sobrancelhas','Sobrancelhas','Spa Labial',30,3000,53);
