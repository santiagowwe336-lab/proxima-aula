# Relatório de verificação

## Automatizado

| Verificação | Resultado |
|---|---|
| `tsc --noEmit` e `vite build` | sem erros |
| Testes de domínio (médias ponderadas e normalizadas, parcial, anulação, dispensa, zero; frequência em horas-aula, justificadas e mínimo; períodos; importação e colagem; CSV) | 14 aprovados |
| Testes do banco: migrações reais num Postgres local com simulação do Supabase (RLS por `auth.uid()`, papéis `anon` e `authenticated`) | 7 aprovados |
| Fluxo de ponta a ponta no Chrome (`tests/e2e/fluxo.spec.ts`), contra um servidor local que imita a API e o login do Supabase sobre o mesmo banco | aprovado |

O que os testes do banco cobrem:
- Isolamento: B não lê, altera, apaga nem exporta nada de A, e anônimo não acessa nada.
- O professor não muda o próprio id nem cria perfis.
- O período da avaliação é definido pela data; data fora dos períodos e nota acima do máximo são recusadas.
- Histórico com motivo, coerência entre situação e nota, períodos sobrepostos.
- Convite obrigatório quando configurado, sem que o código fique guardado no usuário.
- Exclusão da conta em cascata e demonstração separada.

O que o fluxo de ponta a ponta percorre:
1. Cadastro recusado sem convite e aceito com convite.
2. Turma criada e CSV com duplicata importado (12 estudantes).
3. Duas aulas com chamada, por clique e pelo teclado. Frequência de 0% para quem faltou a tudo e de 33,3% com justificadas contando como falta.
4. Prova colada da planilha (11 linhas: 10 notas e 1 ausência; o 12º estudante ficou pendente), média 7,20. Correção de uma nota leva a 7,30, com o histórico registrado e persistindo após recarregar. Nota acima do máximo é recusada.
5. Segunda avaliação em escala 0–20. Média ponderada e normalizada no quadro (8,7) e CSV no formato esperado.
6. Painel com média 7,46, dois estudantes abaixo de 75% e a lista de quem precisa de atenção. Boletim do estudante.
7. Outra conta não vê a turma nem os dados pela API. A demonstração fica separada e a exclusão de conta funciona.
8. Sair e entrar de novo mantém tudo.
9. Em 390 px de largura, nenhuma tela tem rolagem horizontal.

## No Supabase real (projeto `proxima-aula`, São Paulo)

- Migrações aplicadas: `inicial`, `demonstracao`, `demonstracao_dias_uteis` e `convite_nao_guardado`.
- Primeiro uso real (14/12): o cadastro com convite, o perfil criado automaticamente, a turma, as chamadas, as notas, o histórico de correção e a demonstração ficaram registrados sem erros de servidor.
- Problema encontrado nesse uso e corrigido: o Supabase Auth regrava os metadados logo após o cadastro, e o código de convite ficava guardado na conta. Agora ele é removido também nessas gravações, e o registro existente foi limpo.
- Simulação desfeita no final: a conta A viu as 36 notas dela, a conta B viu 0 e o acesso anônimo foi bloqueado.
- Alertas de segurança do Supabase: só um, intencional. A função `excluir_minha_conta` roda com privilégio elevado e o usuário logado pode chamá-la, mas ela apaga apenas a conta de quem chama.

## Não verificado

- O site publicado no GitHub Pages contra o Supabase real, num navegador de verdade. Este ambiente não alcança `supabase.co`.
- O login real do Supabase Auth: nos testes ele foi simulado com as mesmas regras do banco.
- Leitores de tela e navegadores além do Chrome.
