-- =====================================================================
-- IPPONIA · Más detalle en los resultados, y notas de 5 a 10
-- =====================================================================
-- Kumite
--   origen         quién cargó el combate: la Mesa o Kansa (hasta ahora no se distinguían)
--   hantei         el combate se definió por decisión de los jueces (Encho-Sen sin puntos)
--   combate_previo marcador y faltas del tiempo normal cuando hubo Encho-Sen (antes se perdían)
-- Kata, Kobudo y Destreza
--   tipo_carga     'normal', 'desempate' (volvió a pasar) o 'correccion' (reemplaza a una carga anterior):
--                  explica por qué alguien aparece dos veces en la misma ronda
--   duracion_restante_ms  el tiempo que quedaba en el cronómetro (Destreza)
--   Las notas de los jueces tienen que estar entre 5 y 10.
--
-- Todas las columnas nuevas aceptan vacío (o tienen valor por defecto): los resultados que ya existen no
-- cambian y la versión anterior de la aplicación sigue pudiendo guardar.
-- IMPORTANTE: esta migración se aplica ANTES de publicar la aplicación que usa estas columnas.
-- Requiere: 20261019120000_resultados_sin_conexion.sql

alter table public.resultados_kumite
  add column origen text check (origen in ('mesa', 'kansa')),
  add column hantei boolean not null default false,
  add column combate_previo jsonb check (combate_previo is null or jsonb_typeof(combate_previo) = 'object');

alter table public.resultados_jurado
  add column tipo_carga text check (tipo_carga in ('normal', 'desempate', 'correccion')),
  add column duracion_restante_ms integer check (duracion_restante_ms >= 0);

-- El máximo (10) ya lo controla la tabla; acá se agrega el mínimo (5).
-- Se revisa con un trigger y no con un CHECK: un CHECK se vuelve a evaluar ante cualquier
-- cambio de la fila, y un resultado viejo con una nota menor a 5 haría fallar hasta el borrado de su torneo
-- (que le quita el torneo al resultado). Así solo se revisa al cargar o al cambiar las notas.
create function public.jurado_validar_notas()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and (new.juez1_puntaje, new.juez2_puntaje, new.juez3_puntaje, new.juez4_puntaje, new.juez_central_puntaje)
         is not distinct from
         (old.juez1_puntaje, old.juez2_puntaje, old.juez3_puntaje, old.juez4_puntaje, old.juez_central_puntaje) then
    return new;
  end if;
  -- una columna vacía (juez que no actuó) no se revisa
  if exists (
    select 1
    from unnest(array[new.juez1_puntaje, new.juez2_puntaje, new.juez3_puntaje, new.juez4_puntaje, new.juez_central_puntaje]) as nota
    where nota < 5
  ) then
    raise exception 'Las notas de los jueces tienen que estar entre 5 y 10.';
  end if;
  return new;
end;
$$;

create trigger jurado_notas before insert or update on public.resultados_jurado
  for each row execute function public.jurado_validar_notas();

revoke execute on function public.jurado_validar_notas() from public, anon, authenticated;
