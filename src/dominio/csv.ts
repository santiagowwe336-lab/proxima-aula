/** CSV para planilhas em português (Excel/LibreOffice/Google Planilhas): ";" como separador, UTF-8 com BOM. */
export function csvPtBR(linhas: (string | number | null | undefined)[][]): string {
  const cel = (v: string | number | null | undefined) => {
    let s = v == null ? '' : String(v);
    // evita injeção de fórmulas ao abrir o arquivo numa planilha
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(,\d+)?$/.test(s)) s = "'" + s;
    return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return '﻿' + linhas.map((l) => l.map(cel).join(';')).join('\r\n') + '\r\n';
}
