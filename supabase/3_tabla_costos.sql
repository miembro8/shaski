-- Tabla de costos de las llamadas (de CostoLlamada.xlsx), en tres escenarios: bajo, medio y alto.
-- La app la usa en "Campaña" para calcular a cuántos clientes conviene llamar.
-- Córrelo una vez en el proyecto de Chaski → SQL Editor → Run.

create table public.chaski_costos (
  orden smallint primary key,
  clave text not null unique,       -- nombre corto que usa la app
  componente text not null,
  unidad text not null,
  bajo numeric(10, 3) not null,
  medio numeric(10, 3) not null,
  alto numeric(10, 3) not null
);

insert into public.chaski_costos (orden, clave, componente, unidad, bajo, medio, alto) values
  (1,  'sueldo',         'Sueldo base del asesor',                                                    'miles de S/ al mes',        1.4,   1.8,   2.3),
  (2,  'costo_mensual',  'Costo mensual para la empresa (EsSalud, gratificaciones, CTS, vacaciones)', 'miles de S/ al mes',        1.96,  2.556, 3.335),
  (3,  'costo_hora',     'Costo por hora productiva',                                                 'S/ por hora',               11.67, 15.21, 20.84),
  (4,  'intentos_hora',  'Intentos por hora',                                                         'intentos por hora',         30,    25,    18),
  (5,  'asesor_intento', 'Asesor, por intento',                                                       'S/ por intento',            0.39,  0.61,  1.16),
  (6,  'supervision',    'Supervisión',                                                               'S/ por intento',            0.04,  0.09,  0.19),
  (7,  'puesto',         'Puesto, licencias y sistema',                                               'S/ por intento',            0.05,  0.08,  0.17),
  (8,  'telefonia',      'Telefonía',                                                                 'S/ por intento',            0.07,  0.12,  0.18),
  (9,  'capacitacion',   'Capacitación y rotación (5% del asesor)',                                   'S/ por intento',            0.02,  0.03,  0.06),
  (10, 'total_intento',  'Total por intento',                                                         'S/ por intento',            0.57,  0.93,  1.76),
  (11, 'contestan',      'Clientes que contestan',                                                    'proporción',                0.40,  0.35,  0.25),
  (12, 'costo_contacto', 'Costo por cliente contactado',                                              'S/ por cliente contactado', 1.43,  2.66,  7.05);

-- Solo los gestores la leen (igual que los clientes)
alter table public.chaski_costos enable row level security;
create policy "gestores leen costos" on public.chaski_costos
  for select to authenticated using ((select public.chaski_es_gestor()));
revoke all on public.chaski_costos from anon, authenticated;
grant select on public.chaski_costos to authenticated;

notify pgrst, 'reload schema';

-- Revisar: deben salir 12 filas
select orden, componente, bajo, medio, alto from public.chaski_costos order by orden;
