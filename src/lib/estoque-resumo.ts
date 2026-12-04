// Resumo de estoque por cor para o painel (a dona vê quantidades exatas). Faixas como no CLAUDE.md:
// "acabando" = 1 a 4 peças (a faixa em que a revista mostra "Últimas unidades").
export type VarianteResumo = { id: string; tamanho: string; estoque: number; voltaEmBreve: boolean };
export type ResumoCor = { pecas: number; acabando: number; esgotados: number; voltaEmBreve: number; esgotada: boolean };

export const ACABANDO_MAX = 4;

export function resumirCor(variantes: VarianteResumo[]): ResumoCor {
  const r: ResumoCor = { pecas: 0, acabando: 0, esgotados: 0, voltaEmBreve: 0, esgotada: false };
  for (const v of variantes) {
    r.pecas += v.estoque;
    if (v.estoque === 0) {
      if (v.voltaEmBreve) r.voltaEmBreve += 1;
      else r.esgotados += 1;
    } else if (v.estoque <= ACABANDO_MAX) r.acabando += 1;
  }
  r.esgotada = variantes.length > 0 && r.pecas === 0;
  return r;
}

const seloVolta = (n: number) => (n === 1 ? "1 volta em breve" : `${n} voltam em breve`);

export function selosDaCor(r: ResumoCor): string[] {
  const selos: string[] = [];
  if (r.esgotada) {
    // Cor toda em 0: um selo só para "Esgotada", e os que voltam separados.
    selos.push("Esgotada");
    if (r.voltaEmBreve > 0) selos.push(seloVolta(r.voltaEmBreve));
    return selos;
  }
  if (r.acabando > 0) selos.push(`${r.acabando} acabando`);
  if (r.esgotados > 0) selos.push(`${r.esgotados} esgotado${r.esgotados > 1 ? "s" : ""}`);
  if (r.voltaEmBreve > 0) selos.push(seloVolta(r.voltaEmBreve));
  return selos;
}

export function faltaParaPublicar(p: { tamanhos: string[]; temCorComFoto: boolean }): string | null {
  const falta: string[] = [];
  if (p.tamanhos.length === 0) falta.push("escolher os tamanhos");
  if (!p.temCorComFoto) falta.push("adicionar uma cor com foto");
  return falta.length ? `Para publicar, falta ${falta.join(" e ")}.` : null;
}

export function paraRepor<T extends VarianteResumo>(linhas: T[]): T[] {
  return linhas.filter((l) => l.estoque >= 1 && l.estoque <= ACABANDO_MAX);
}
