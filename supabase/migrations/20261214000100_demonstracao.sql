-- Dados fictícios para o ambiente de demonstração (separado das turmas reais do professor).
create or replace function public.criar_demonstracao() returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_ano int := extract(year from current_date)::int;
  v_turma uuid; v_turma_b uuid; v_periodo record; v_limite date; v_data date; v_aula uuid;
  v_nomes text[] := array['Ana Beatriz Rocha','Bruno Carvalho','Camila Duarte','Davi Nogueira','Eduarda Lins','Felipe Moraes',
                          'Gabriela Pires','Heitor Campos','Isabela Freitas','João Pedro Alves','Larissa Teles','Mateus Ribeiro'];
  v_conteudos text[] := array['Grandezas físicas e unidades','Conversão de unidades','Velocidade média','Exercícios de velocidade média',
                              'Movimento uniforme: função horária','Gráficos do movimento uniforme','Aceleração média',
                              'Exercícios de aceleração','Revisão para a prova','Correção da prova','Movimento uniformemente variado','Queda livre'];
  v_est uuid[]; v_av1 uuid; v_av2 uuid; v_av3 uuid; i int; k int := 0; v_status text;
  v_p1 numeric[] := array[8.5, 7, 9.5, 4, 6.5, 7.5, 10, 5, 8, 6, null, null];
  v_p2 numeric[] := array[9, 8, 9, 6, 7, 8, 9.5, null, 8.5, 7, 7.5, 8];
  v_p3 numeric[] := array[18, 15, 19, 9, 14, 16, 20, 12, 17, 13, 15, 16];
  periodos jsonb := jsonb_build_array(
    jsonb_build_object('nome','1º bimestre','inicio',make_date(v_ano,2,1),'fim',make_date(v_ano,4,15)),
    jsonb_build_object('nome','2º bimestre','inicio',make_date(v_ano,4,16),'fim',make_date(v_ano,7,15)),
    jsonb_build_object('nome','3º bimestre','inicio',make_date(v_ano,7,16),'fim',make_date(v_ano,9,30)),
    jsonb_build_object('nome','4º bimestre','inicio',make_date(v_ano,10,1),'fim',make_date(v_ano,12,20)));
begin
  if auth.uid() is null then raise exception 'NAO_AUTENTICADO'; end if;
  delete from public.turmas where professor_id = auth.uid() and ambiente = 'demo';
  v_turma := public.criar_turma(jsonb_build_object('ambiente','demo','escola','Escola Estadual Exemplo (fictícia)','disciplina','Física',
    'serie','1º ano do Ensino Médio','nome','1º A','turno','manha','ano_letivo',v_ano,'calendario','bimestre',
    'media_referencia',6,'frequencia_minima',75), periodos);
  v_turma_b := public.criar_turma(jsonb_build_object('ambiente','demo','escola','Escola Estadual Exemplo (fictícia)','disciplina','Física',
    'serie','1º ano do Ensino Médio','nome','1º B','turno','tarde','ano_letivo',v_ano,'calendario','bimestre'), periodos);
  insert into public.estudantes (turma_id, nome) select v_turma_b, unnest(array['Nina Prado','Otávio Reis','Paula Sena']);

  for i in 1..array_length(v_nomes, 1) loop
    insert into public.estudantes (turma_id, nome, codigo) values (v_turma, v_nomes[i], (100 + i)::text);
  end loop;
  select array_agg(id order by codigo) into v_est from public.estudantes where turma_id = v_turma;

  -- período atual (ou o mais próximo)
  select * into v_periodo from public.periodos where turma_id = v_turma and current_date between inicio and fim;
  if not found then
    select * into v_periodo from public.periodos where turma_id = v_turma order by abs(inicio - current_date) limit 1;
  end if;
  v_limite := least(v_periodo.fim, greatest(current_date, v_periodo.inicio + 40));

  -- aulas com chamada: duas por semana até hoje
  v_data := v_periodo.inicio + 2;
  while v_data <= v_limite and k < 12 loop
    while extract(isodow from v_data) > 5 loop v_data := v_data + 1; end loop;  -- só dias úteis
    exit when v_data > v_limite;
    k := k + 1;
    insert into public.aulas (turma_id, data, quantidade, conteudo)
    values (v_turma, v_data, case when k % 2 = 1 then 2 else 1 end, v_conteudos[k]) returning id into v_aula;
    for i in 1..array_length(v_est, 1) loop
      v_status := case
        when i = 4 and k % 3 <> 0 then 'falta'                -- Davi: muitas faltas (abaixo da frequência mínima)
        when i = 9 and k = 3 then 'justificada'
        when (i * 7 + k * 3) % 17 = 0 then 'falta'
        else 'presente' end;
      insert into public.presencas (aula_id, estudante_id, turma_id, status) values (v_aula, v_est[i], v_turma, v_status);
    end loop;
    v_data := v_data + case when k % 2 = 1 then 3 else 4 end;
  end loop;

  -- avaliações
  insert into public.avaliacoes (turma_id, titulo, data, peso, nota_maxima)
    values (v_turma, 'Prova 1', least(v_periodo.inicio + 24, v_periodo.fim), 2, 10) returning id into v_av1;
  insert into public.avaliacoes (turma_id, titulo, data, peso, nota_maxima)
    values (v_turma, 'Trabalho em grupo', least(v_periodo.inicio + 12, v_periodo.fim), 1, 10) returning id into v_av2;
  insert into public.avaliacoes (turma_id, titulo, data, peso, nota_maxima)
    values (v_turma, 'Lista de exercícios', least(v_periodo.inicio + 18, v_periodo.fim), 1, 20) returning id into v_av3;
  for i in 1..array_length(v_est, 1) loop
    insert into public.resultados (avaliacao_id, estudante_id, turma_id, situacao, nota) values
      (v_av1, v_est[i], v_turma, case when i = 11 then 'ausente' when i = 12 then 'pendente' else 'confirmado' end, v_p1[i]),
      (v_av2, v_est[i], v_turma, case when i = 8 then 'dispensado' else 'confirmado' end, v_p2[i]),
      (v_av3, v_est[i], v_turma, 'confirmado', v_p3[i]);
  end loop;
  return v_turma;
end $$;

create or replace function public.apagar_demonstracao() returns void
language sql security invoker set search_path = public as $$
  delete from public.turmas where professor_id = auth.uid() and ambiente = 'demo';
$$;

revoke all on function public.criar_demonstracao(), public.apagar_demonstracao() from anon, public;
grant execute on function public.criar_demonstracao(), public.apagar_demonstracao() to authenticated;
