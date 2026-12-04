// Regra de negócio fixa (MASTER 2.3): paleta fechada de cores de destaque; o banco guarda só o nome.
export const CORES_DESTAQUE = {
  caramelo: { destaque: "#C29A6B", sobreDestaque: "#1C1A17", rotulo: "Caramelo" },
  terracota: { destaque: "#A64B2A", sobreDestaque: "#FFFFFF", rotulo: "Terracota" },
  "rosa-queimado": { destaque: "#A3536D", sobreDestaque: "#FFFFFF", rotulo: "Rosa queimado" },
  vinho: { destaque: "#6D1F35", sobreDestaque: "#FFFFFF", rotulo: "Vinho" },
  oliva: { destaque: "#646B2C", sobreDestaque: "#FFFFFF", rotulo: "Oliva" },
  esmeralda: { destaque: "#1D6A50", sobreDestaque: "#FFFFFF", rotulo: "Esmeralda" },
  marinho: { destaque: "#1F2E57", sobreDestaque: "#FFFFFF", rotulo: "Marinho" },
  preto: { destaque: "#1C1A17", sobreDestaque: "#FFFFFF", rotulo: "Preto" },
} as const satisfies Record<string, { destaque: string; sobreDestaque: string; rotulo: string }>;

export type NomeCor = keyof typeof CORES_DESTAQUE;

// Fundo do menu e cor dos ícones do painel: o destaque, escurecido quando preciso para o branco ter 7:1 em cima (conferido em cores.test.ts).
export const CORES_MENU: Record<NomeCor, string> = {
  caramelo: "#5E452B", terracota: "#7A351D", "rosa-queimado": "#743A4E", vinho: "#6D1F35",
  oliva: "#4A5020", esmeralda: "#17523E", marinho: "#1F2E57", preto: "#1C1A17",
};
