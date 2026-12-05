-- Chaski MVP en su propio proyecto de Supabase.
-- Pégalo completo en Supabase → SQL Editor → Run. Se corre una sola vez.
--
-- chaski_clientes  : los 68.248 clientes de septiembre con la probabilidad del simple de 50 (solo lectura)
-- chaski_gestores  : quién puede ver datos. Se llena solo cuando alguien se registra con el código del equipo
-- chaski_gestiones : el resultado de cada llamada
-- chaski_privado   : esquema que la API no muestra, guarda el código del equipo

create table public.chaski_clientes (
  id_registro text primary key,
  probabilidad real not null check (probabilidad between 0 and 1),
  puesto integer not null unique,                          -- 1 = el que más chance tiene
  grupo smallint not null check (grupo between 1 and 10),  -- 10 = el 10% más alto
  llamar boolean not null,                                 -- el 20% prioritario
  edad smallint,
  estado_civil text,
  nivel_educativo text,
  tipo_vivienda text,
  ingreso numeric(14, 2),
  deuda_sistema numeric(14, 2),
  saldo_aqui numeric(14, 2),
  parte_aqui numeric(7, 2),
  entidades_deuda smallint,
  entidades_consumo smallint,
  entidades_tarjeta smallint,
  uso_tarjeta numeric(14, 2),
  meses_pendientes integer,
  creditos_5_anios smallint,
  senales text[] not null default '{}'
);
create index chaski_clientes_llamar_puesto on public.chaski_clientes (llamar, puesto);
create index chaski_clientes_grupo_puesto on public.chaski_clientes (grupo, puesto);

create table public.chaski_gestores (
  email text primary key check (email = lower(email)),
  nombre text check (char_length(nombre) <= 60)
);

create table public.chaski_gestiones (
  id_registro text primary key references public.chaski_clientes (id_registro) on delete cascade,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'llamado', 'interesado', 'no_interesado', 'credito')),
  nota text check (char_length(nota) <= 500),
  gestor uuid default auth.uid() references auth.users (id) on delete set null,
  actualizado timestamptz not null default now()
);
create index chaski_gestiones_estado on public.chaski_gestiones (estado);
create index chaski_gestiones_gestor on public.chaski_gestiones (gestor);

-- ¿El usuario que pregunta está en la lista de gestores de Chaski?
create function public.chaski_es_gestor()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.chaski_gestores g
    where g.email = lower((select auth.jwt()) ->> 'email')
  );
$$;
revoke execute on function public.chaski_es_gestor() from public, anon;
grant execute on function public.chaski_es_gestor() to authenticated;

-- Acceso: solo usuarios con sesión que estén en chaski_gestores
alter table public.chaski_clientes enable row level security;
alter table public.chaski_gestores enable row level security;
alter table public.chaski_gestiones enable row level security;

create policy "gestores leen clientes" on public.chaski_clientes
  for select to authenticated using ((select public.chaski_es_gestor()));

create policy "cada gestor ve su fila" on public.chaski_gestores
  for select to authenticated using (email = lower((select auth.jwt()) ->> 'email'));

create policy "gestores leen gestiones" on public.chaski_gestiones
  for select to authenticated using ((select public.chaski_es_gestor()));

create policy "gestores registran gestiones" on public.chaski_gestiones
  for insert to authenticated
  with check ((select public.chaski_es_gestor()) and gestor = (select auth.uid()));

create policy "gestores actualizan gestiones" on public.chaski_gestiones
  for update to authenticated
  using ((select public.chaski_es_gestor()))
  with check ((select public.chaski_es_gestor()) and gestor = (select auth.uid()));

revoke all on public.chaski_clientes, public.chaski_gestores, public.chaski_gestiones from anon, authenticated;
grant select on public.chaski_clientes, public.chaski_gestores to authenticated;
grant select, insert, update on public.chaski_gestiones to authenticated;

-- Vistas para la app (respetan el acceso de quien consulta)
create view public.chaski_vista_clientes with (security_invoker = true) as
select c.id_registro, c.probabilidad, c.puesto, c.grupo, c.llamar, c.edad, c.estado_civil, c.nivel_educativo,
       coalesce(g.estado, 'pendiente') as estado, g.actualizado
from public.chaski_clientes c
left join public.chaski_gestiones g on g.id_registro = c.id_registro;

create view public.chaski_avance with (security_invoker = true) as
select coalesce(g.estado, 'pendiente') as estado,
       count(*) filter (where c.llamar) as prioritarios,
       count(*) as todos
from public.chaski_clientes c
left join public.chaski_gestiones g on g.id_registro = c.id_registro
group by 1;

revoke all on public.chaski_vista_clientes, public.chaski_avance from anon, authenticated;
grant select on public.chaski_vista_clientes, public.chaski_avance to authenticated;

-- Registro de usuarios: quien se registra en la app con el código del equipo pasa a ser gestor.
-- Con un código equivocado la cuenta no se crea. Los usuarios creados desde el panel (sin código)
-- se crean sin acceso; para darles acceso, agrega su correo a chaski_gestores.
create schema chaski_privado;
revoke all on schema chaski_privado from public, anon, authenticated;
grant usage on schema chaski_privado to supabase_auth_admin;

create table chaski_privado.config (
  clave text primary key,
  valor text not null
);
alter table chaski_privado.config enable row level security;
revoke all on chaski_privado.config from public, anon, authenticated;

-- El código que el equipo escribe al registrarse: CÁMBIALO antes de correr (para cambiarlo después: update chaski_privado.config ...)
insert into chaski_privado.config (clave, valor) values ('codigo_equipo', 'CAMBIA-ESTE-CODIGO');

create function chaski_privado.registrar_gestor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  codigo_dado text := upper(trim(new.raw_user_meta_data ->> 'codigo'));
  codigo_real text;
begin
  -- Sin código (usuario creado desde el panel): se crea la cuenta pero sin acceso a datos
  if codigo_dado is null then
    return new;
  end if;

  select upper(trim(c.valor)) into codigo_real
  from chaski_privado.config c
  where c.clave = 'codigo_equipo';

  if codigo_real is null or codigo_dado <> codigo_real then
    raise exception 'codigo del equipo invalido';
  end if;

  insert into public.chaski_gestores (email, nombre)
  values (lower(new.email), nullif(left(trim(new.raw_user_meta_data ->> 'nombre'), 60), ''))
  on conflict (email) do update set nombre = coalesce(excluded.nombre, public.chaski_gestores.nombre);

  return new;
end;
$$;

create trigger chaski_registrar_gestor
  after insert on auth.users
  for each row execute procedure chaski_privado.registrar_gestor();

-- Permiso TEMPORAL para subir los clientes por la API: pide una clave en el encabezado
-- y vence sola en la fecha de abajo (ponla un par de horas adelante, en UTC). El archivo 2 lo borra apenas termine la carga.
grant insert on public.chaski_clientes to anon;
create policy "carga temporal (vence sola)" on public.chaski_clientes
  for insert to anon
  with check (
    now() < timestamptz '2026-01-01 00:00:00+00'
    and coalesce(current_setting('request.headers', true)::json ->> 'x-carga', '') = 'CAMBIA-ESTE-TOKEN'
  );

notify pgrst, 'reload schema';
