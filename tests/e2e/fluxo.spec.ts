/**
 * Fluxo do professor no navegador: cadastro com convite, turma, estudantes (CSV), chamada, notas, painel,
 * boletim, CSV, persistência, isolamento entre contas, demonstração, exclusão de conta e tela pequena.
 */
import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';

const CONVITE = 'CONVITE-TESTE';
const novoEmail = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@teste.local`;

async function cadastrar(page: Page, nome: string, convite = CONVITE) {
  const email = novoEmail();
  await page.goto('/#/cadastrar');
  await page.getByLabel('Seu nome').fill(nome);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('senha-e2e-123');
  await page.getByLabel('Código de convite').fill(convite);
  await page.getByRole('button', { name: 'Criar conta' }).click();
  return email;
}

async function datasDoPeriodo(page: Page) {
  const rot = await page.locator('.seletor-periodo select option:checked').innerText();
  const [, di, mi] = rot.match(/\((\d{2})\/(\d{2}) a/)!;
  const ano = new Date().getFullYear();
  const d = (dias: number) => new Date(Date.UTC(ano, Number(mi) - 1, Number(di) + dias)).toISOString().slice(0, 10);
  return { aula1: d(2), aula2: d(5), prova: d(8), trabalho: d(9) };
}

const linhaChamada = (page: Page, nome: string) => page.locator('.chamada li', { hasText: nome });

test('fluxo completo do professor', async ({ page, browser }) => {
  // cadastro: sem convite é recusado; com convite entra
  await cadastrar(page, 'Profa. Sem Convite', 'errado');
  await expect(page.getByText('Código de convite inválido')).toBeVisible();
  const email = await cadastrar(page, 'Profa. Fluxo');
  await expect(page.getByRole('heading', { name: 'Vamos começar' })).toBeVisible();

  // turma e estudantes (CSV com uma duplicata proposital)
  await page.getByRole('link', { name: 'Criar minha turma' }).click();
  await page.getByLabel('Disciplina').fill('Física');
  await page.getByLabel('Ano / série').fill('1º ano do Ensino Médio');
  await page.getByLabel('Turma', { exact: true }).fill('1º A');
  await page.getByRole('button', { name: 'Criar turma' }).click();
  await expect(page.getByText('Turma criada.')).toBeVisible();
  await page.locator('input[type=file]').setInputFiles('exemplos/estudantes-1A.csv');
  await page.getByRole('button', { name: 'Ver prévia' }).click();
  await expect(page.getByText(/Repetido na lista/)).toBeVisible();
  await page.getByRole('button', { name: 'Importar 12 estudante(s)' }).click();
  await expect(page.getByText('12 estudante(s) adicionado(s).')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Estudantes (12 ativos)' })).toBeVisible();
  const turmaUrl = page.url().replace(/\/estudantes.*$/, '');
  const datas = await datasDoPeriodo(page);

  // chamada: aula 1 (2 aulas), Davi falta (clique), Isabela justificada (teclado)
  await page.getByRole('link', { name: 'Frequência' }).click();
  await page.getByRole('link', { name: 'Registrar aula' }).click();
  await page.getByLabel('Data').fill(datas.aula1);
  await page.getByLabel('Número de aulas no dia').fill('2');
  await page.getByLabel('Conteúdo').fill('Conversão de unidades');
  await linhaChamada(page, 'Davi Nogueira').getByRole('button', { name: 'Falta' }).click();
  await linhaChamada(page, 'Isabela Freitas').focus();
  await page.keyboard.press('j');
  await expect(linhaChamada(page, 'Isabela Freitas')).toHaveClass(/justificada/);
  await page.getByRole('button', { name: 'Salvar aula e chamada' }).click();
  await expect(page.getByText('Aula e chamada salvas: 10 presente(s), 2 ausência(s).')).toBeVisible();
  await page.waitForURL(/frequencia\/[0-9a-f-]{36}$/);
  await page.goto(`${turmaUrl}/frequencia/nova`);
  await page.getByLabel('Data').fill(datas.aula2);
  await page.getByLabel('Conteúdo').fill('Velocidade média');
  await linhaChamada(page, 'Davi Nogueira').getByRole('button', { name: 'Falta' }).click();
  await page.getByRole('button', { name: 'Salvar aula e chamada' }).click();
  await expect(page.getByText(/1 ausência/)).toBeVisible();
  await page.waitForURL(/frequencia\/[0-9a-f-]{36}$/);
  await page.goto(`${turmaUrl}/frequencia`);
  await expect(page.locator('.cartao-aula')).toHaveCount(2);
  const linhaDavi = page.locator('tr', { hasText: 'Davi Nogueira' });
  await expect(linhaDavi).toContainText('0%');
  await expect(linhaDavi).toContainText('abaixo do mínimo');
  await expect(page.locator('tr', { hasText: 'Isabela Freitas' })).toContainText('33,3%'); // justificada conta como falta (padrão)
  await expect(page.locator('tr', { hasText: 'Ana Beatriz Rocha' })).toContainText('100%');

  // notas: prova por colagem (11 linhas, 1 ausente, 1 pendente) e correção com histórico
  await page.getByRole('link', { name: 'Notas', exact: true }).click();
  await page.getByRole('link', { name: 'Nova avaliação' }).click();
  await page.getByLabel('Título').fill('Prova 1');
  await page.getByLabel('Data').fill(datas.prova);
  await page.getByLabel('Peso').fill('2');
  await page.getByRole('button', { name: 'Criar e lançar notas' }).click();
  await page.waitForURL(/notas\/[0-9a-f-]{36}$/);
  await page.getByLabel('Notas coladas').fill('8,5\n7\n9,5\n4\n6,5\n7,5\n10\n5\n8\n6\nF');
  await page.getByRole('button', { name: 'Confirmar 11 lançamento(s)' }).click();
  await expect(page.getByText('11 lançamento(s) gravado(s).')).toBeVisible();
  await expect(page.locator('.indicador', { hasText: 'Média (0 a 10)' }).locator('.valor')).toHaveText('7,20');
  await expect(page.locator('.indicador', { hasText: 'Pendentes' }).locator('.valor')).toHaveText('1');
  const notaDavi = page.getByLabel('Nota de Davi Nogueira');
  await notaDavi.fill('5');
  await notaDavi.press('Enter');
  await expect(page.locator('.indicador', { hasText: 'Média (0 a 10)' }).locator('.valor')).toHaveText('7,30');
  await page.reload();
  await expect(page.getByLabel('Nota de Davi Nogueira')).toHaveValue('5');
  await expect(page.locator('tr', { hasText: 'Davi Nogueira' }).getByText('1 alteração(ões)')).toBeVisible();
  await page.getByLabel('Nota de Ana Beatriz Rocha').fill('11');
  await page.getByLabel('Nota de Bruno Carvalho').focus();
  await expect(page.getByText(/Use um número de 0 a 10/)).toBeVisible();

  // segunda avaliação em escala 0–20, peso 1
  await page.goto(`${turmaUrl}/notas/nova`);
  await page.getByLabel('Título').fill('Trabalho');
  await page.getByLabel('Data').fill(datas.trabalho);
  await page.getByLabel('Nota máxima').fill('20');
  await page.getByRole('button', { name: 'Criar e lançar notas' }).click();
  await page.waitForURL(/notas\/[0-9a-f-]{36}$/);
  await page.getByLabel('Notas coladas').fill('18\n15');
  await page.getByRole('button', { name: 'Confirmar 2 lançamento(s)' }).click();
  await expect(page.getByText('2 lançamento(s) gravado(s).')).toBeVisible();

  // quadro: média ponderada normalizada e frequência
  await page.goto(`${turmaUrl}/notas`);
  const ana = page.locator('tbody tr', { hasText: 'Ana Beatriz Rocha' });
  await expect(ana).toContainText('8,7'); // (8,5×2 + 9×1) / 3
  await expect(page.locator('tbody tr', { hasText: 'Larissa Teles' })).toContainText('Ausente');
  await expect(page.locator('tbody tr', { hasText: 'Mateus Ribeiro' })).toContainText('—');
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar CSV' }).click()]);
  const conteudo = fs.readFileSync((await csv.path())!, 'utf8');
  expect(conteudo.startsWith('﻿')).toBe(true);
  expect(conteudo).toMatch(/Ana Beatriz Rocha;.*;8,50;18,00;8,67;Completa;0;100/);

  // painel e boletim
  await page.getByRole('link', { name: 'Painel' }).click();
  await expect(page.locator('.indicador', { hasText: 'Média da turma' }).locator('.valor')).toHaveText('7,46');
  await expect(page.locator('.indicador', { hasText: 'Abaixo de 75%' })).toContainText('2');
  const atencao = page.locator('section', { hasText: 'Quem precisa de atenção' });
  await expect(atencao).toContainText('Davi Nogueira');
  await expect(atencao).toContainText('frequência 0%');
  await atencao.getByRole('link', { name: 'Davi Nogueira' }).click();
  await expect(page.getByRole('heading', { name: 'Boletim: Davi Nogueira' })).toBeVisible();
  await expect(page.locator('.indicador', { hasText: 'Frequência' })).toContainText('3 falta(s)');

  // isolamento: outra conta não vê a turma nem os dados pela API
  const outro = await browser.newContext();
  const p2 = await outro.newPage();
  await cadastrar(p2, 'Prof. Outra Conta');
  await expect(p2.getByRole('heading', { name: 'Vamos começar' })).toBeVisible();
  await p2.goto(turmaUrl.replace(/^.*#/, 'http://localhost:54321/#') + '/painel');
  await expect(p2.getByText('Turma não encontrada nesta conta.')).toBeVisible();
  const vistos = await p2.evaluate(async () => {
    const chave = Object.keys(localStorage).find((k) => k.includes('auth-token'))!;
    const token = JSON.parse(localStorage.getItem(chave)!).access_token;
    const r = await fetch('/rest/v1/resultados?select=*', { headers: { Authorization: `Bearer ${token}`, apikey: 'x' } });
    return (await r.json()).length;
  });
  expect(vistos).toBe(0);

  // demonstração separada e exclusão de conta (na conta B)
  await p2.goto('http://localhost:54321/#/');
  await p2.getByRole('button', { name: 'Explorar dados fictícios' }).click();
  await expect(p2.getByText('Demonstração com dados fictícios.')).toBeVisible();
  await expect(p2.getByRole('heading', { name: 'Painel' })).toBeVisible();
  await expect(p2.locator('section', { hasText: 'Quem precisa de atenção' })).toContainText('Davi Nogueira');
  await p2.getByRole('button', { name: 'Voltar às minhas turmas' }).click();
  await expect(p2.getByRole('heading', { name: 'Vamos começar' })).toBeVisible();
  await p2.goto('http://localhost:54321/#/conta');
  await p2.getByLabel('Digite EXCLUIR para confirmar').fill('EXCLUIR');
  await p2.getByRole('button', { name: 'Excluir minha conta e todos os dados' }).click();
  await expect(p2.getByRole('heading', { name: 'Próxima Aula' })).toBeVisible();
  await outro.close();

  // persistência entre sessões: sair e entrar de novo
  await page.getByRole('button', { name: 'Sair' }).click();
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('senha-e2e-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Painel' })).toBeVisible();
  await expect(page.locator('.indicador', { hasText: 'Média da turma' }).locator('.valor')).toHaveText('7,46');

  // tela pequena: nenhuma página com rolagem horizontal
  await page.setViewportSize({ width: 390, height: 844 });
  for (const area of ['painel', 'frequencia', 'notas', 'estudantes']) {
    await page.goto(`${turmaUrl}/${area}`);
    await page.locator('h1').first().waitFor();
    await page.waitForTimeout(300);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(extra, area).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `test-results/celular-${area}.png`, fullPage: true });
  }
});
