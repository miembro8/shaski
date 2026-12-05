-- Córrelo en el proyecto nuevo → SQL Editor después de la carga de clientes.

-- 1. Cerrar el permiso temporal de carga
drop policy if exists "carga temporal (vence sola)" on public.chaski_clientes;
revoke insert on public.chaski_clientes from anon;

-- 2. Revisar: debe decir 68248 clientes, 13649 prioritarios, 10 grupos y registro_activo = 1
--    (gestores cuenta a quienes ya se registraron con el código del equipo)
select count(*) as clientes,
       count(*) filter (where llamar) as prioritarios,
       count(distinct grupo) as grupos,
       (select count(*) from public.chaski_gestores) as gestores,
       (select count(*) from pg_trigger where tgname = 'chaski_registrar_gestor') as registro_activo
from public.chaski_clientes;
