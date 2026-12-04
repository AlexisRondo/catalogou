// Abstração justificada por repetição real: o mesmo aviso de erro de carregamento aparece em várias telas do painel e do admin (Q8).
export function AvisoErro({ oque }: { oque: string }) {
  return <p role="alert" className="rounded-campo border border-erro bg-branco p-4 text-sm text-erro">Não foi possível carregar {oque}. Tente novamente.</p>;
}
