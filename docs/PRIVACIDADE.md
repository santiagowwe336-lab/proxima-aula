# Privacidade

O piloto trata dados de estudantes, em geral crianças e adolescentes. Este documento não substitui avaliação jurídica.

## O que o sistema já faz

- **Minimização.** Sem contas de estudantes. Só nome, apelido ou código; nada de documento, contato, foto ou data de nascimento.
- **Isolamento no banco.** RLS em todas as tabelas, chaves compostas por turma e professor, e nenhum acesso anônimo. O navegador só tem a chave pública.
- **Convite.** Só cria conta quem tem o código, e o código não fica guardado no usuário.
- **Direitos do titular.** Exportação completa em JSON e exclusão da conta com todos os dados (em cascata).
- **Sem terceiros além do Supabase e do GitHub Pages.** Não há IA, analytics nem rastreadores.
- **No navegador fica só** a sessão de login, o período escolhido e a última turma aberta. Nenhuma nota ou nome é guardado fora do Supabase.

## Antes de usar com dados reais

1. Definir quem é o controlador (o professor, a escola ou a rede) e a base legal do tratamento de dados de menores (LGPD, art. 14), com assessoria jurídica.
2. Escrever um aviso de privacidade simples: finalidade, dados tratados, operadores (Supabase e GitHub), local de processamento (região São Paulo), retenção, direitos e um canal de contato.
3. Orientar os professores a preferir códigos ou apelidos e a guardar com cuidado os CSV exportados.
4. Revisar os termos do Supabase (backups, retenção, suboperadores).
5. Ativar a proteção contra senhas vazadas e a exigência de senha forte no Supabase Auth, se disponíveis no plano.
6. Definir por quanto tempo os dados ficam guardados (por exemplo, excluir turmas arquivadas depois de N anos) e como os pedidos de exclusão afetam os backups.
7. Ter um plano de resposta a incidentes.
