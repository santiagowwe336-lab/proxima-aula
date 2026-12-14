import { afterAll, describe, expect, it } from 'vitest';
import { comoUsuario, conexao, criarTurma, fechar, novoUsuario } from './ajuda';

afterAll(fechar);

describe('isolamento entre professores (RLS do Supabase)', () => {
  it('B não lê, altera, apaga nem exporta nada de A; anônimo não vê nada', async () => {
    const A = await novoUsuario({ nome: 'A' });
    const B = await novoUsuario({ nome: 'B' });
    const { turma, est, aula, av } = await comoUsuario(A, async (c) => {
      const turma = await criarTurma(c);
      const est = (await c.query(`insert into estudantes (turma_id, nome) values ($1, 'Ana') returning id`, [turma])).rows[0].id;
      const aula = (await c.query(`insert into aulas (turma_id, data, conteudo) values ($1, '2026-03-02', 'MU') returning id`, [turma])).rows[0].id;
      await c.query(`select salvar_chamada($1, $2)`, [aula, JSON.stringify([{ estudante_id: est, status: 'falta' }])]);
      const av = (await c.query(`insert into avaliacoes (turma_id, titulo, data) values ($1, 'P1', '2026-03-10') returning id`, [turma])).rows[0].id;
      await c.query(`select lancar_resultados($1, $2)`, [av, JSON.stringify([{ estudante_id: est, situacao: 'confirmado', nota: 8 }])]);
      return { turma, est, aula, av };
    });
    await comoUsuario(B, async (c) => {
      for (const t of ['turmas', 'periodos', 'estudantes', 'aulas', 'presencas', 'avaliacoes', 'resultados', 'professores']) {
        const n = (await c.query(`select count(*)::int as n from ${t}`)).rows[0].n;
        expect(n, t).toBe(t === 'professores' ? 1 : 0); // só o próprio perfil
      }
      expect((await c.query(`update resultados set nota = 10`)).rowCount).toBe(0);
      expect((await c.query(`delete from estudantes`)).rowCount).toBe(0);
      expect((await c.query(`update turmas set nome = 'x' where id = $1`, [turma])).rowCount).toBe(0);
      const exp = (await c.query('select exportar_meus_dados() as d')).rows[0].d;
      expect(exp.turmas).toEqual([]);
    });
    // escrever na turma de A com o id de A também falha
    await expect(comoUsuario(B, (c) => c.query(`insert into estudantes (turma_id, nome, professor_id) values ($1, 'Intruso', $2)`, [turma, A]))).rejects.toThrow();
    await expect(comoUsuario(B, (c) => c.query(`insert into estudantes (turma_id, nome) values ($1, 'Intruso')`, [turma]))).rejects.toThrow();
    await expect(comoUsuario(B, (c) => c.query(`select salvar_chamada($1, $2)`, [aula, JSON.stringify([{ estudante_id: est, status: 'presente' }])]))).rejects.toThrow(/NAO_ENCONTRADO/);
    await expect(comoUsuario(B, (c) => c.query(`select lancar_resultados($1, $2)`, [av, JSON.stringify([{ estudante_id: est, situacao: 'confirmado', nota: 10 }])]))).rejects.toThrow(/NAO_ENCONTRADO/);
    // anônimo (só a chave pública, sem login)
    await expect(comoUsuario(null, (c) => c.query('select * from turmas'))).rejects.toThrow(/permission denied/);
    await expect(comoUsuario(null, (c) => c.query('select exportar_meus_dados()'))).rejects.toThrow(/permission denied/);
    // A continua intacto
    await comoUsuario(A, async (c) => {
      expect((await c.query('select nota from resultados')).rows[0].nota).toBe('8.00');
      expect((await c.query('select status from presencas')).rows[0].status).toBe('falta');
    });
  });

  it('o professor não altera o próprio id nem cria perfis', async () => {
    const A = await novoUsuario();
    await expect(comoUsuario(A, (c) => c.query(`update professores set id = gen_random_uuid()`))).rejects.toThrow(/permission denied/);
    await expect(comoUsuario(A, (c) => c.query(`insert into professores (id) values (gen_random_uuid())`))).rejects.toThrow(/permission denied/);
    await comoUsuario(A, async (c) => expect((await c.query(`update professores set nome = 'Novo nome'`)).rowCount).toBe(1));
  });
});

describe('regras no banco', () => {
  it('período da avaliação vem da data; nota acima do máximo é recusada; histórico registra correções', async () => {
    const A = await novoUsuario();
    await comoUsuario(A, async (c) => {
      const turma = await criarTurma(c);
      const est = (await c.query(`insert into estudantes (turma_id, nome) values ($1, 'Bia') returning id`, [turma])).rows[0].id;
      const av = (await c.query(`insert into avaliacoes (turma_id, titulo, data, nota_maxima) values ($1, 'Trab', '2026-05-02', 20) returning id, periodo_id`, [turma])).rows[0];
      const periodo = (await c.query(`select nome from periodos where id = $1`, [av.periodo_id])).rows[0].nome;
      expect(periodo).toBe('2º bimestre');
      await c.query('savepoint s');
      await expect(c.query(`insert into avaliacoes (turma_id, titulo, data) values ($1, 'X', '2026-01-10')`, [turma])).rejects.toThrow(/DATA_FORA_DO_PERIODO/);
      await c.query('rollback to savepoint s');
      await c.query('savepoint s2');
      await expect(c.query(`select lancar_resultados($1, $2)`, [av.id, JSON.stringify([{ estudante_id: est, situacao: 'confirmado', nota: 21 }])])).rejects.toThrow(/NOTA_ACIMA_DO_MAXIMO/);
      await c.query('rollback to savepoint s2');
      await c.query(`select lancar_resultados($1, $2)`, [av.id, JSON.stringify([{ estudante_id: est, situacao: 'confirmado', nota: 15 }])]);
      await c.query(`select lancar_resultados($1, $2, $3)`, [av.id, JSON.stringify([{ estudante_id: est, situacao: 'confirmado', nota: 17.5 }]), 'revisão de prova']);
      await c.query(`select lancar_resultados($1, $2)`, [av.id, JSON.stringify([{ estudante_id: est, situacao: 'ausente' }])]);
      const h = (await c.query(`select situacao_anterior, nota_anterior, motivo from resultados_historico order by id`)).rows;
      expect(h).toEqual([
        { situacao_anterior: 'confirmado', nota_anterior: '15.00', motivo: 'revisão de prova' },
        { situacao_anterior: 'confirmado', nota_anterior: '17.50', motivo: null },
      ]);
      // situação e nota precisam ser coerentes (ausente não tem nota; confirmado exige nota)
      await c.query('savepoint s3');
      await expect(c.query(`update resultados set situacao = 'ausente', nota = 5 where avaliacao_id = $1`, [av.id])).rejects.toThrow(/check constraint/);
      await c.query('rollback to savepoint s3');
    });
  });

  it('períodos sobrepostos são recusados e editar datas reatribui as avaliações', async () => {
    const A = await novoUsuario();
    await comoUsuario(A, async (c) => {
      const turma = await criarTurma(c);
      const ps = (await c.query(`select id, nome, inicio::text, fim::text from periodos where turma_id = $1 order by ordem`, [turma])).rows;
      const av = (await c.query(`insert into avaliacoes (turma_id, titulo, data) values ($1, 'P', '2026-04-14') returning periodo_id`, [turma])).rows[0];
      expect(av.periodo_id).toBe(ps[0].id);
      const novos = ps.map((p, i) => (i === 0 ? { ...p, fim: '2026-04-10' } : i === 1 ? { ...p, inicio: '2026-04-11' } : p));
      await c.query(`select salvar_periodos($1, $2)`, [turma, JSON.stringify(novos)]);
      expect((await c.query(`select periodo_id from avaliacoes`)).rows[0].periodo_id).toBe(ps[1].id);
      await c.query('savepoint s');
      const errados = ps.map((p, i) => (i === 1 ? { ...p, inicio: '2026-03-01' } : p));
      await expect(c.query(`select salvar_periodos($1, $2)`, [turma, JSON.stringify(errados)])).rejects.toThrow(/PERIODOS_SOBREPOSTOS/);
      await c.query('rollback to savepoint s');
    });
  });
});

describe('contas', () => {
  it('com código de convite configurado, só cadastra quem informa o código (e o código não fica guardado)', async () => {
    const c = await conexao();
    await c.query(`insert into privado.configuracao values ('codigo_convite', 'PILOTO-2027')`);
    try {
      await expect(novoUsuario({ nome: 'Sem convite' })).rejects.toThrow(/CONVITE_INVALIDO/);
      await expect(novoUsuario({ nome: 'Errado', convite: 'x' })).rejects.toThrow(/CONVITE_INVALIDO/);
      const id = await novoUsuario({ nome: 'Com convite', convite: 'PILOTO-2027' });
      const u = (await c.query('select raw_user_meta_data from auth.users where id = $1', [id])).rows[0];
      expect(u.raw_user_meta_data).toEqual({ nome: 'Com convite' });
      // como o Supabase Auth faz: regrava os metadados e copia para a identidade — o código continua fora
      await c.query(`update auth.users set raw_user_meta_data = raw_user_meta_data || '{"convite":"PILOTO-2027"}' where id = $1`, [id]);
      await c.query(`insert into auth.identities (user_id, identity_data) values ($1, '{"sub":"x","convite":"PILOTO-2027"}')`, [id]);
      expect((await c.query('select raw_user_meta_data from auth.users where id = $1', [id])).rows[0].raw_user_meta_data).toEqual({ nome: 'Com convite' });
      expect((await c.query('select identity_data from auth.identities where user_id = $1', [id])).rows[0].identity_data).toEqual({ sub: 'x' });
      // o navegador não consegue ler o código
      await expect(comoUsuario(id, (cc) => cc.query('select * from privado.configuracao'))).rejects.toThrow(/permission denied/);
    } finally {
      await c.query(`delete from privado.configuracao where chave = 'codigo_convite'`);
    }
  });

  it('excluir a conta apaga o usuário e todos os dados em cascata', async () => {
    const A = await novoUsuario();
    await comoUsuario(A, async (c) => { await criarTurma(c); await c.query('select criar_demonstracao()'); });
    await comoUsuario(A, (c) => c.query('select excluir_minha_conta()'));
    const c = await conexao();
    expect((await c.query('select count(*)::int as n from auth.users where id = $1', [A])).rows[0].n).toBe(0);
    expect((await c.query('select count(*)::int as n from turmas where professor_id = $1', [A])).rows[0].n).toBe(0);
    expect((await c.query('select count(*)::int as n from presencas where professor_id = $1', [A])).rows[0].n).toBe(0);
  });

  it('a demonstração fica separada (ambiente demo) e pode ser apagada', async () => {
    const A = await novoUsuario();
    await comoUsuario(A, async (c) => {
      const real = await criarTurma(c, 'Minha turma');
      const demo = (await c.query('select criar_demonstracao() as id')).rows[0].id;
      expect((await c.query(`select ambiente from turmas where id = $1`, [demo])).rows[0].ambiente).toBe('demo');
      expect((await c.query(`select count(*)::int as n from estudantes where turma_id = $1`, [demo])).rows[0].n).toBe(12);
      expect((await c.query(`select count(*)::int as n from aulas where turma_id = $1`, [demo])).rows[0].n).toBeGreaterThan(5);
      expect((await c.query(`select count(*)::int as n from resultados where turma_id = $1`, [demo])).rows[0].n).toBe(36);
      await c.query('select criar_demonstracao()'); // recriar não duplica
      expect((await c.query(`select count(*)::int as n from turmas where ambiente = 'demo'`)).rows[0].n).toBe(2);
      await c.query('select apagar_demonstracao()');
      expect((await c.query(`select id from turmas`)).rows.map((r) => r.id)).toEqual([real]);
    });
  });
});
