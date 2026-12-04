import type { UsoTokens } from "./modelo";

// Preço de lista do Claude Haiku 5.5 (US$ por milhão de tokens, prompts de até 100 mil); a admin mostra o valor como "estimado".
export const PRECO_US_POR_MILHAO = { entrada: 0.1, cacheEscrita: 0.125, cacheLeitura: 0.01, saida: 0.5 };

export function custoEstimadoUs(u: UsoTokens): number {
  return (
    (u.entrada * PRECO_US_POR_MILHAO.entrada +
      u.cacheEscrita * PRECO_US_POR_MILHAO.cacheEscrita +
      u.cacheLeitura * PRECO_US_POR_MILHAO.cacheLeitura +
      u.saida * PRECO_US_POR_MILHAO.saida) /
    1_000_000
  );
}
