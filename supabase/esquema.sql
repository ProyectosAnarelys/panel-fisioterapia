-- ============================================================
-- Consultorio de fisioterapia · esquema completo para Supabase
--
-- Cómo usarlo:
--   1. Entra a tu proyecto en supabase.com
--   2. SQL Editor → New query
--   3. Pega TODO este archivo y presiona Run
--
-- Un solo consultorio · cuenta compartida en recepción ·
-- los cuatro fisioterapeutas ven toda la información.
-- ============================================================

create type estado_sesion as enum ('pendiente', 'en_atencion', 'atendido');

-- ---------- Catálogos ----------
create table servicios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  color text not null default '#1256C4',
  activo boolean not null default true,
  es_campo_abierto boolean not null default false,
  orden smallint not null default 0,
  creado_en timestamptz not null default now()
);

create table terapeutas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null, -- previsto para cuentas individuales
  nombre text not null,
  especialidad text,
  cedula text,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

-- ---------- Identidad del consultorio (una sola fila) ----------
create table configuracion (
  id boolean primary key default true check (id),
  nombre text not null default 'Consultorio Fisio',
  lema text,
  logo_url text,
  telefono text,
  correo text,
  direccion text,
  terapeuta_turno uuid references terapeutas(id) on delete set null,
  actualizado_en timestamptz not null default now()
);

-- ---------- Expedientes ----------
create table pacientes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  edad smallint check (edad between 0 and 120),
  sexo text check (sexo in ('Femenino','Masculino','Otro')),
  telefono text,
  correo text,
  autoriza_envio boolean not null default false,  -- consentimiento para recibir su ficha
  diagnostico text not null default 'Por valorar',
  referido_por text,
  antecedentes text,
  activo boolean not null default true,           -- false = archivado
  es_ejemplo boolean not null default false,      -- permite borrar la demo de un golpe
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create table sesiones (
  id uuid primary key default gen_random_uuid(),
  paciente_id uuid not null references pacientes(id) on delete cascade,
  terapeuta_id uuid references terapeutas(id) on delete set null,
  fecha date not null default current_date,
  hora time not null default localtime,
  estado estado_sesion not null default 'pendiente',
  ingreso_en timestamptz not null default now(),
  inicio_en timestamptz,
  fin_en timestamptz,
  espera_min smallint,
  duracion_min smallint check (duracion_min is null or duracion_min > 0),
  detalle_otros text,
  notas text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create table sesion_servicios (
  sesion_id uuid not null references sesiones(id) on delete cascade,
  servicio_id uuid not null references servicios(id) on delete restrict,
  primary key (sesion_id, servicio_id)
);

-- ---------- Bitácora de envíos de ficha ----------
create table envios (
  id uuid primary key default gen_random_uuid(),
  sesion_id uuid references sesiones(id) on delete cascade,
  paciente_id uuid references pacientes(id) on delete cascade,
  canal text not null default 'correo' check (canal in ('correo','whatsapp')),
  destino text not null,
  estado text not null default 'enviado' check (estado in ('pendiente','enviado','fallido')),
  error text,
  enviado_en timestamptz,
  creado_en timestamptz not null default now()
);

create index on sesiones (fecha desc);
create index on sesiones (paciente_id);
create index on sesiones (terapeuta_id);
create index on sesiones (estado) where estado <> 'atendido';
create index on sesion_servicios (servicio_id);
create index on pacientes (activo) where activo;
create index on envios (paciente_id);

-- ---------- Cronómetro y sellos de tiempo ----------
create or replace function tg_sesion_tiempos() returns trigger language plpgsql as $$
begin
  if new.estado = 'atendido' then
    new.inicio_en := coalesce(new.inicio_en, new.ingreso_en);
    if new.duracion_min is null then                      -- cerrada arrastrando la tarjeta
      new.fin_en := coalesce(new.fin_en, now());
      new.duracion_min := greatest(1, round(extract(epoch from (new.fin_en - new.inicio_en)) / 60)::int);
    else                                                  -- minutos capturados a mano
      new.fin_en := new.inicio_en + make_interval(mins => new.duracion_min);
    end if;
    new.espera_min := coalesce(new.espera_min,
      greatest(0, round(extract(epoch from (new.inicio_en - new.ingreso_en)) / 60)::int));
  elsif new.estado = 'en_atencion' then
    new.inicio_en := coalesce(new.inicio_en, now());
    new.espera_min := greatest(0, round(extract(epoch from (new.inicio_en - new.ingreso_en)) / 60)::int);
    new.fin_en := null;
    new.duracion_min := null;
  else
    new.inicio_en := null; new.fin_en := null;
    new.duracion_min := null; new.espera_min := null;
  end if;
  new.actualizado_en := now();
  return new;
end $$;

create trigger t_sesion_tiempos before insert or update on sesiones
  for each row execute function tg_sesion_tiempos();

create or replace function tg_actualizado() returns trigger language plpgsql as $$
begin new.actualizado_en := now(); return new; end $$;

create trigger t_pac_actualizado before update on pacientes
  for each row execute function tg_actualizado();

create trigger t_cfg_actualizado before update on configuracion
  for each row execute function tg_actualizado();

-- ---------- Vistas para el panel ----------
create view v_resumen_paciente as
select p.id as paciente_id, p.nombre,
       count(s.*) filter (where s.estado = 'atendido')                        as visitas,
       coalesce(sum(s.duracion_min) filter (where s.estado = 'atendido'), 0)  as minutos,
       round(avg(s.duracion_min) filter (where s.estado = 'atendido'))        as promedio_min,
       max(s.fecha) filter (where s.estado = 'atendido')                      as ultima_visita
from pacientes p left join sesiones s on s.paciente_id = p.id
group by p.id, p.nombre;

create view v_kpi_servicio as
select sv.id as servicio_id, sv.nombre, sv.color, s.fecha,
       count(*)                         as aplicaciones,
       count(distinct s.paciente_id)    as pacientes,
       coalesce(sum(s.duracion_min), 0) as minutos
from sesion_servicios ss
join sesiones s   on s.id  = ss.sesion_id
join servicios sv on sv.id = ss.servicio_id
group by sv.id, sv.nombre, sv.color, s.fecha;

-- ---------- Seguridad: nadie anónimo, todos los autenticados ven todo ----------
alter table servicios        enable row level security;
alter table terapeutas       enable row level security;
alter table configuracion    enable row level security;
alter table pacientes        enable row level security;
alter table sesiones         enable row level security;
alter table sesion_servicios enable row level security;
alter table envios           enable row level security;

create policy acceso_total on servicios        for all to authenticated using (true) with check (true);
create policy acceso_total on terapeutas       for all to authenticated using (true) with check (true);
create policy acceso_total on configuracion    for all to authenticated using (true) with check (true);
create policy acceso_total on pacientes        for all to authenticated using (true) with check (true);
create policy acceso_total on sesiones         for all to authenticated using (true) with check (true);
create policy acceso_total on sesion_servicios for all to authenticated using (true) with check (true);
create policy acceso_total on envios           for all to authenticated using (true) with check (true);

-- ---------- Catálogos iniciales ----------
insert into servicios (nombre, color, es_campo_abierto, orden) values
  ('Fisioterapia',              '#1256C4', false, 1),
  ('Ultrasonido',               '#2E9BC9', false, 2),
  ('Ondas de choque',           '#B57F1C', false, 3),
  ('Compresas frías/calientes', '#0E8F7A', false, 4),
  ('Suelo pélvico',             '#7A5AD8', false, 5),
  ('Fisioterapia pediátrica',   '#D6537A', false, 6),
  ('Otros',                     '#6B7A90', true,  7);

-- Cambia estos nombres y cédulas por los reales del consultorio
insert into terapeutas (nombre, especialidad, cedula) values
  ('Lic. A. Quijano',  'Fisioterapia general',    'CED-4471'),
  ('Lic. M. Sandoval', 'Suelo pélvico',           'CED-5928'),
  ('Lic. R. Bermúdez', 'Fisioterapia pediátrica', 'CED-6310'),
  ('Lic. J. Ortega',   'Terapia deportiva',       'CED-7104');

insert into configuracion (id, nombre, lema) values (true, 'Consultorio Fisio', 'Expedientes clínicos');

-- ============================================================
-- Notas útiles
--
-- Borrar los datos de ejemplo cuando arranquen en serio:
--   delete from pacientes where es_ejemplo;
--
-- El logo se guarda en Storage: crea un bucket privado llamado "marca"
-- y la ruta del archivo queda en configuracion.logo_url
-- ============================================================
