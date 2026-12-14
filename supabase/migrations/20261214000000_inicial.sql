-- Próxima Aula — turmas, notas e frequência (Supabase)
--  * Cada professor é um usuário do Supabase Auth; perfil em public.professores.
--  * Toda tabela tem professor_id = auth.uid() garantido por RLS; o navegador usa só a chave pública.
--  * Chaves compostas (x_id, turma_id) impedem misturar dados de turmas ou professores diferentes.
--  * Regras que precisam de atomicidade ficam em funções (RPC) com security invoker (o RLS continua valendo).

create schema if not exists privado;
revoke all on schema privado from public;
grant usage on schema privado to supabase_auth_admin;

-- Configurações que o navegador não vê (ex.: código de convite).
create table privado.configuracao (
  chave text primary key,
  valor text not null
);
revoke all on privado.configuracao from public;

-- ------------------------------------------------------------------------ professores
create table public.professores (
  id        uuid primary key references auth.users(id) on delete cascade,
  nome      text not null default '',
  criado_em timestamptz not null default now()
);

-- Cadastro só com o código de convite (se houver um configurado). O código não é guardado no usuário.
create or replace function privado.antes_de_cadastrar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_codigo text;
begin
  select valor into v_codigo from privado.configuracao where chave = 'codigo_convite';
  if v_codigo is not null and coalesce(new.raw_user_meta_data ->> 'convite', '') <> v_codigo then
    raise exception 'CONVITE_INVALIDO';
  end if;
  new.raw_user_meta_data := coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'convite';
  return new;
end $$;

create or replace function privado.criar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.professores (id, nome) values (new.id, left(coalesce(new.raw_user_meta_data ->> 'nome', ''), 120));
  return new;
end $$;

create trigger proxima_antes_de_cadastrar before insert on auth.users for each row execute function privado.antes_de_cadastrar();
create trigger proxima_criar_perfil after insert on auth.users for each row execute function privado.criar_perfil();

-- ------------------------------------------------------------------------ turmas
create table public.turmas (
  id                  uuid primary key default gen_random_uuid(),
  professor_id        uuid not null default auth.uid() references public.professores(id) on delete cascade,
  ambiente            text not null default 'real' check (ambiente in ('real', 'demo')),
  escola              text,
  disciplina          text not null check (length(trim(disciplina)) between 1 and 120),
  serie               text not null check (length(trim(serie)) between 1 and 120),
  nome                text not null check (length(trim(nome)) between 1 and 60),
  turno               text not null check (turno in ('manha', 'tarde', 'noite', 'integral')),
  ano_letivo          int  not null check (ano_letivo between 2000 and 2100),
  calendario          text not null check (calendario in ('bimestre', 'trimestre', 'semestre')),
  media_referencia    numeric(4,2) not null default 6 check (media_referencia between 0 and 10),
  frequencia_minima   numeric(5,2) not null default 75 check (frequencia_minima between 0 and 100),
  justificadas_abonam boolean not null default false,
  arquivada_em        timestamptz,
  criado_em           timestamptz not null default now(),
  unique (id, professor_id)
);
create index turmas_professor_idx on public.turmas (professor_id, ambiente);

create table public.periodos (
  id           uuid primary key default gen_random_uuid(),
  professor_id uuid not null default auth.uid(),
  turma_id     uuid not null,
  ordem        int  not null check (ordem > 0),
  nome         text not null check (length(trim(nome)) between 1 and 60),
  inicio       date not null,
  fim          date not null,
  check (fim >= inicio),
  foreign key (turma_id, professor_id) references public.turmas(id, professor_id) on delete cascade,
  unique (turma_id, ordem),
  unique (id, turma_id)
);

create table public.estudantes (
  id           uuid primary key default gen_random_uuid(),
  professor_id uuid not null default auth.uid(),
  turma_id     uuid not null,
  nome         text check (nome is null or length(nome) <= 120),
  codigo       text check (codigo is null or length(codigo) <= 40),
  ativo        boolean not null default true,
  criado_em    timestamptz not null default now(),
  check (length(trim(coalesce(nome, ''))) > 0 or length(trim(coalesce(codigo, ''))) > 0),
  foreign key (turma_id, professor_id) references public.turmas(id, professor_id) on delete cascade,
  unique (id, turma_id)
);
create unique index estudantes_codigo_uk on public.estudantes (turma_id, lower(codigo)) where codigo is not null;
create index estudantes_turma_idx on public.estudantes (turma_id);

-- ------------------------------------------------------------------------ aulas e frequência
create table public.aulas (
  id           uuid primary key default gen_random_uuid(),
  professor_id uuid not null default auth.uid(),
  turma_id     uuid not null,
  data         date not null,
  quantidade   int  not null default 1 check (quantidade between 1 and 10),  -- aulas (horas-aula) no dia
  conteudo     text not null default '' check (length(conteudo) <= 4000),
  observacoes  text not null default '' check (length(observacoes) <= 4000),
  criado_em    timestamptz not null default now(),
  foreign key (turma_id, professor_id) references public.turmas(id, professor_id) on delete cascade,
  unique (id, turma_id)
);
create index aulas_turma_data_idx on public.aulas (turma_id, data);

create table public.presencas (
  aula_id      uuid not null,
  estudante_id uuid not null,
  turma_id     uuid not null,
  professor_id uuid not null default auth.uid(),
  status       text not null check (status in ('presente', 'falta', 'justificada')),
  primary key (aula_id, estudante_id),
  foreign key (aula_id, turma_id) references public.aulas(id, turma_id) on delete cascade,
  foreign key (estudante_id, turma_id) references public.estudantes(id, turma_id) on delete cascade,
  foreign key (turma_id, professor_id) references public.turmas(id, professor_id) on delete cascade
);
create index presencas_turma_idx on public.presencas (turma_id);

-- ------------------------------------------------------------------------ avaliações e notas
create table public.avaliacoes (
  id             uuid primary key default gen_random_uuid(),
  professor_id   uuid not null default auth.uid(),
  turma_id       uuid not null,
  periodo_id     uuid,
  titulo         text not null check (length(trim(titulo)) between 1 and 120),
  data           date not null,
  peso           numeric(6,2) not null default 1 check (peso > 0),
  nota_maxima    numeric(7,2) not null default 10 check (nota_maxima > 0),
  anulada        boolean not null default false,
  anulada_motivo text,
  criado_em      timestamptz not null default now(),
  foreign key (periodo_id, turma_id) references public.periodos(id, turma_id),
  foreign key (turma_id, professor_id) references public.turmas(id, professor_id) on delete cascade,
  unique (id, turma_id)
);
create index avaliacoes_turma_idx on public.avaliacoes (turma_id, periodo_id);

create table public.resultados (
  avaliacao_id  uuid not null,
  estudante_id  uuid not null,
  turma_id      uuid not null,
  professor_id  uuid not null default auth.uid(),
  situacao      text not null default 'pendente' check (situacao in ('pendente', 'ausente', 'dispensado', 'confirmado')),
  nota          numeric(7,2) check (nota is null or nota >= 0),
  atualizado_em timestamptz not null default now(),
  check ((situacao = 'confirmado') = (nota is not null)),
  primary key (avaliacao_id, estudante_id),
  foreign key (avaliacao_id, turma_id) references public.avaliacoes(id, turma_id) on delete cascade,
  foreign key (estudante_id, turma_id) references public.estudantes(id, turma_id) on delete cascade,
  foreign key (turma_id, professor_id) references public.turmas(id, professor_id) on delete cascade
);
create index resultados_turma_idx on public.resultados (turma_id);

create table public.resultados_historico (
  id            bigint generated always as identity primary key,
  professor_id  uuid not null default auth.uid(),
  turma_id      uuid not null,
  avaliacao_id  uuid not null,
  estudante_id  uuid not null,
  registrado_em timestamptz not null default now(),
  situacao_anterior text not null,
  nota_anterior numeric(7,2),
  motivo        text,
  foreign key (avaliacao_id, estudante_id) references public.resultados(avaliacao_id, estudante_id) on delete cascade,
  foreign key (turma_id, professor_id) references public.turmas(id, professor_id) on delete cascade
);
create index historico_resultado_idx on public.resultados_historico (avaliacao_id, estudante_id);

-- ------------------------------------------------------------------------ gatilhos de integridade
-- A avaliação pertence ao período que contém a sua data.
create or replace function public.avaliacoes_define_periodo() returns trigger
language plpgsql set search_path = public as $$
begin
  select p.id into new.periodo_id from public.periodos p
   where p.turma_id = new.turma_id and new.data between p.inicio and p.fim
   order by p.ordem limit 1;
  if new.periodo_id is null then
    raise exception 'DATA_FORA_DO_PERIODO: a data não está em nenhum período da turma';
  end if;
  return new;
end $$;
create trigger avaliacoes_define_periodo before insert or update of data, turma_id on public.avaliacoes
  for each row execute function public.avaliacoes_define_periodo();

-- Nota dentro da escala da avaliação.
create or replace function public.resultados_valida() returns trigger
language plpgsql set search_path = public as $$
declare v_max numeric;
begin
  select nota_maxima into v_max from public.avaliacoes where id = new.avaliacao_id;
  if new.nota is not null and new.nota > v_max then
    raise exception 'NOTA_ACIMA_DO_MAXIMO: a nota passa da nota máxima da avaliação';
  end if;
  new.atualizado_em := now();
  return new;
end $$;
create trigger resultados_valida before insert or update on public.resultados
  for each row execute function public.resultados_valida();

-- Histórico de correções: toda mudança num lançamento já feito (não pendente) fica registrada.
create or replace function public.resultados_registra_historico() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.situacao <> 'pendente' and (old.situacao is distinct from new.situacao or old.nota is distinct from new.nota) then
    insert into public.resultados_historico (turma_id, avaliacao_id, estudante_id, situacao_anterior, nota_anterior, motivo)
    values (old.turma_id, old.avaliacao_id, old.estudante_id, old.situacao, old.nota, nullif(current_setting('app.motivo', true), ''));
  end if;
  return new;
end $$;
create trigger resultados_registra_historico after update on public.resultados
  for each row execute function public.resultados_registra_historico();

-- ------------------------------------------------------------------------ RLS
alter table public.professores enable row level security;
create policy professores_proprio_select on public.professores for select to authenticated using (id = (select auth.uid()));
create policy professores_proprio_update on public.professores for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['turmas','periodos','estudantes','aulas','presencas','avaliacoes','resultados','resultados_historico'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (professor_id = (select auth.uid())) with check (professor_id = (select auth.uid()))', t || '_dono', t);
  end loop;
end $$;

-- Ninguém sem login acessa nada; o professor só altera o próprio nome; histórico não se edita.
revoke all on all tables in schema public from anon;
revoke insert, update, delete on public.professores from authenticated;
grant select on public.professores to authenticated;
grant update (nome) on public.professores to authenticated;
revoke update, delete on public.resultados_historico from authenticated;
grant select, insert, update, delete on public.turmas, public.periodos, public.estudantes, public.aulas, public.presencas,
  public.avaliacoes, public.resultados to authenticated;
grant select, insert on public.resultados_historico to authenticated;

-- ------------------------------------------------------------------------ funções chamadas pelo app (RPC)

-- Cria a turma com seus períodos numa única transação.
create or replace function public.criar_turma(dados jsonb, periodos jsonb) returns uuid
language plpgsql security invoker set search_path = public as $$
declare v_id uuid; p jsonb; n int := 0;
begin
  if jsonb_array_length(periodos) < 1 then raise exception 'PERIODOS_VAZIOS'; end if;
  insert into public.turmas (ambiente, escola, disciplina, serie, nome, turno, ano_letivo, calendario, media_referencia, frequencia_minima, justificadas_abonam)
  values (coalesce(dados ->> 'ambiente', 'real'), nullif(trim(dados ->> 'escola'), ''), trim(dados ->> 'disciplina'), trim(dados ->> 'serie'),
          trim(dados ->> 'nome'), dados ->> 'turno', (dados ->> 'ano_letivo')::int, dados ->> 'calendario',
          coalesce((dados ->> 'media_referencia')::numeric, 6), coalesce((dados ->> 'frequencia_minima')::numeric, 75),
          coalesce((dados ->> 'justificadas_abonam')::boolean, false))
  returning id into v_id;
  for p in select * from jsonb_array_elements(periodos) loop
    n := n + 1;
    insert into public.periodos (turma_id, ordem, nome, inicio, fim) values (v_id, n, p ->> 'nome', (p ->> 'inicio')::date, (p ->> 'fim')::date);
  end loop;
  perform public.validar_periodos(v_id);
  return v_id;
end $$;

create or replace function public.validar_periodos(p_turma uuid) returns void
language plpgsql security invoker set search_path = public as $$
begin
  if exists (
    select 1 from public.periodos a join public.periodos b on a.turma_id = b.turma_id and a.id <> b.id
     where a.turma_id = p_turma and a.inicio <= b.fim and b.inicio <= a.fim
  ) then
    raise exception 'PERIODOS_SOBREPOSTOS: há períodos com datas sobrepostas';
  end if;
end $$;

-- Atualiza nomes e datas dos períodos e reatribui as avaliações ao período certo.
create or replace function public.salvar_periodos(p_turma uuid, periodos jsonb) returns void
language plpgsql security invoker set search_path = public as $$
declare p jsonb;
begin
  for p in select * from jsonb_array_elements(periodos) loop
    update public.periodos set nome = p ->> 'nome', inicio = (p ->> 'inicio')::date, fim = (p ->> 'fim')::date
     where id = (p ->> 'id')::uuid and turma_id = p_turma;
  end loop;
  perform public.validar_periodos(p_turma);
  update public.avaliacoes set data = data where turma_id = p_turma; -- dispara a redefinição do período
end $$;

-- Chamada da aula: grava a situação de cada estudante (presente, falta, justificada).
create or replace function public.salvar_chamada(p_aula uuid, registros jsonb) returns int
language plpgsql security invoker set search_path = public as $$
declare v_turma uuid; r jsonb; n int := 0;
begin
  select turma_id into v_turma from public.aulas where id = p_aula;
  if v_turma is null then raise exception 'NAO_ENCONTRADO: aula'; end if;
  for r in select * from jsonb_array_elements(registros) loop
    insert into public.presencas (aula_id, estudante_id, turma_id, status)
    values (p_aula, (r ->> 'estudante_id')::uuid, v_turma, r ->> 'status')
    on conflict (aula_id, estudante_id) do update set status = excluded.status;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Lança vários resultados de uma avaliação de uma vez (com motivo opcional para o histórico).
create or replace function public.lancar_resultados(p_avaliacao uuid, itens jsonb, motivo text default null) returns int
language plpgsql security invoker set search_path = public as $$
declare v_turma uuid; i jsonb; n int := 0; v_sit text; v_nota numeric;
begin
  select turma_id into v_turma from public.avaliacoes where id = p_avaliacao;
  if v_turma is null then raise exception 'NAO_ENCONTRADO: avaliação'; end if;
  perform set_config('app.motivo', coalesce(motivo, ''), true);
  for i in select * from jsonb_array_elements(itens) loop
    v_sit := i ->> 'situacao';
    v_nota := case when v_sit = 'confirmado' then (i ->> 'nota')::numeric else null end;
    insert into public.resultados (avaliacao_id, estudante_id, turma_id, situacao, nota)
    values (p_avaliacao, (i ->> 'estudante_id')::uuid, v_turma, v_sit, v_nota)
    on conflict (avaliacao_id, estudante_id) do update set situacao = excluded.situacao, nota = excluded.nota;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Exportação completa dos dados do professor.
create or replace function public.exportar_meus_dados() returns jsonb
language sql security invoker stable set search_path = public as $$
  select jsonb_build_object(
    'formato', 'proxima-aula/2',
    'exportado_em', now(),
    'professor', (select to_jsonb(p) from public.professores p where p.id = auth.uid()),
    'turmas', coalesce((select jsonb_agg(to_jsonb(t)) from public.turmas t), '[]'),
    'periodos', coalesce((select jsonb_agg(to_jsonb(t)) from public.periodos t), '[]'),
    'estudantes', coalesce((select jsonb_agg(to_jsonb(t)) from public.estudantes t), '[]'),
    'aulas', coalesce((select jsonb_agg(to_jsonb(t)) from public.aulas t), '[]'),
    'presencas', coalesce((select jsonb_agg(to_jsonb(t)) from public.presencas t), '[]'),
    'avaliacoes', coalesce((select jsonb_agg(to_jsonb(t)) from public.avaliacoes t), '[]'),
    'resultados', coalesce((select jsonb_agg(to_jsonb(t)) from public.resultados t), '[]'),
    'resultados_historico', coalesce((select jsonb_agg(to_jsonb(t)) from public.resultados_historico t), '[]')
  )
$$;

-- Exclusão definitiva da conta (o usuário do Auth e, em cascata, todos os dados).
create or replace function public.excluir_minha_conta() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'NAO_AUTENTICADO'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- Funções: nada para anônimos; o professor logado executa só as funções do app.
revoke all on all functions in schema public from anon, public;
grant execute on function public.criar_turma(jsonb, jsonb), public.validar_periodos(uuid), public.salvar_periodos(uuid, jsonb),
  public.salvar_chamada(uuid, jsonb), public.lancar_resultados(uuid, jsonb, text), public.exportar_meus_dados(),
  public.excluir_minha_conta() to authenticated;
