import { normalizarTexto } from './numeros';

export interface EstudanteBase {
  id: string;
  nome: string | null;
  codigo: string | null;
  ativo: boolean;
}

export type Estudante = EstudanteBase & { rotulo: string };

/** Nome/apelido ou código; homônimos ganham o código (ou um número) para não se confundirem. */
export function rotular<E extends EstudanteBase>(lista: E[]): (E & { rotulo: string })[] {
  const ordenada = [...lista].sort((a, b) =>
    (a.nome ?? '').localeCompare(b.nome ?? '', 'pt-BR') || (a.codigo ?? '').localeCompare(b.codigo ?? '', 'pt-BR') || a.id.localeCompare(b.id));
  const contagem = new Map<string, number>();
  for (const e of ordenada) if (e.nome) contagem.set(normalizarTexto(e.nome), (contagem.get(normalizarTexto(e.nome)) ?? 0) + 1);
  const vistos = new Map<string, number>();
  return ordenada.map((e) => {
    let rotulo = e.nome?.trim() || `Código ${e.codigo}`;
    const k = e.nome ? normalizarTexto(e.nome) : '';
    if (e.nome && (contagem.get(k) ?? 0) > 1) {
      const n = (vistos.get(k) ?? 0) + 1;
      vistos.set(k, n);
      rotulo = e.codigo ? `${e.nome} (${e.codigo})` : `${e.nome} (${n})`;
    }
    return { ...e, rotulo };
  });
}
