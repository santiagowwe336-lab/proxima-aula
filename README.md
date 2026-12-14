# Próxima Aula

Site para professores organizarem **turmas, frequência e notas**. Funciona sem adesão da escola e sem contas para estudantes.

- **Turmas:** escola opcional, disciplina, série, turno e calendário (bimestres, trimestres ou semestres, com datas editáveis). Cada turma define a média de referência e a frequência mínima (75% por padrão). Turmas podem ser arquivadas.
- **Estudantes:** cadastro colando uma coluna da planilha ou importando CSV, com prévia e aviso de possíveis duplicatas. Aceita só apelidos ou códigos. Homônimos não se confundem.
- **Frequência:** registro da aula (data, número de aulas no dia, conteúdo) e chamada rápida (presente, falta ou justificada, também pelo teclado). Mostra a frequência por estudante em horas-aula e destaca quem está abaixo do mínimo.
- **Notas:** avaliações com peso e nota máxima, lançamento digitado ou colado da planilha (vírgula decimal, F para ausência, D para dispensa). Ausência, dispensa, pendência e zero são tratados como coisas diferentes. Há histórico de correções e anulação de avaliações. A média é ponderada e normalizada de 0 a 10, e aparece como parcial quando falta alguma nota.
- **Painel:** média da turma, quantos estão na referência, frequência média e notas pendentes (sempre com o denominador), lista de quem precisa de atenção, evolução das médias e distribuição das notas. Não há rankings.
- **Boletim por estudante** (para imprimir) e **exportação em CSV** compatível com planilhas em português.
- **Conta:** demonstração com dados fictícios num ambiente separado, exportação de todos os dados (JSON) e exclusão da conta.

## Como funciona

O site é **estático** (Vite + React) e fica publicado no **GitHub Pages**. O navegador conversa direto com o **Supabase**, que cuida do login e do banco Postgres:

- Toda tabela tem **RLS**: cada professor só lê e altera as próprias linhas (`professor_id = auth.uid()`). Sem login, nada é acessível.
- O navegador usa só a **chave pública** (`.env.production`). Os dados ficam protegidos pelo banco, não por esconder a chave.
- Operações que precisam ser atômicas (criar turma com períodos, salvar chamada, lançar notas, exportar, excluir conta, demonstração) são funções no banco. O banco também valida notas acima do máximo e períodos sobrepostos, define o período da avaliação pela data e registra o histórico de correções.
- **Cadastro só com código de convite** enquanto houver um configurado (veja abaixo).

## Publicação

O fluxo `.github/workflows/publicar.yml` roda a cada push na `main`: testa, gera o site e publica na branch `gh-pages`.

Configuração no GitHub (uma vez): em **Settings → Pages**, escolha **Deploy from a branch**, branch `gh-pages`, pasta `/ (root)`. O endereço fica `https://<usuario>.github.io/proxima-aula/`.

Configuração no Supabase (uma vez):

1. Em **Authentication → Sign In / Providers → Email**, desligue **Confirm email**. O envio de e-mail grátis do Supabase só entrega para membros da organização.
2. **Código de convite** (no SQL Editor):
   ```sql
   -- definir ou trocar o código
   insert into privado.configuracao values ('codigo_convite', 'NOVO-CODIGO')
     on conflict (chave) do update set valor = excluded.valor;
   -- abrir o cadastro para qualquer pessoa
   delete from privado.configuracao where chave = 'codigo_convite';
   ```

O banco é criado pelas migrações em `supabase/migrations/`, aplicadas em ordem (pelo SQL Editor ou com `supabase db push`).

## Desenvolvimento

```bash
npm install
npm run dev            # usa .env.production (ou .env.local, se existir)
npm test               # testes de domínio + testes do banco (Postgres local com uma simulação do Supabase)
npm run build
```

Os testes do banco aplicam as migrações num Postgres local (`TEST_PG_ADMIN`, padrão `postgres://postgres@localhost:5432/postgres`). Antes das migrações, rodam `tests/banco/stub-auth.sql`, que simula os papéis e o `auth.uid()` do Supabase. Sem Postgres, esses testes são pulados.

Para o teste de ponta a ponta, sem acesso ao Supabase, há um servidor local **só para testes** que imita a API e o login do Supabase sobre o mesmo banco:

```bash
node scripts/preparar-e2e.mjs
VITE_SUPABASE_URL=http://localhost:54321 VITE_SUPABASE_PUBLISHABLE_KEY=local npx vite build --outDir dist-e2e
DIST=dist-e2e node scripts/servidor-local.mjs &
CHROME_PATH=/usr/bin/google-chrome npm run test:e2e
```

## Limitações

- Não há recuperação de senha por e-mail (exigiria configurar um servidor de e-mail no Supabase).
- Os períodos padrão seguem um calendário genérico (fevereiro a dezembro). Ajuste as datas na tela da turma.
- Sem modo offline: é preciso internet para salvar.
