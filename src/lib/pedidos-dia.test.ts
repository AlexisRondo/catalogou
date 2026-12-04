import { describe, expect, it } from "vitest";
import {
  dataDoDia, formatarRestante, inicioDeOntem, organizarPedidos, prazoCurto, prazoReativar, quandoAs, quandoRelativo, resumoDoDia, type PedidoResumo,
} from "./pedidos-dia";

// Terça, 01/12/2026, 08h10 em Brasília.
const AGORA = Date.parse("2026-12-01T11:10:00Z");
const H = 3600e3;
const iso = (ms: number) => new Date(ms).toISOString();

const base = { cliente: "Cliente", pecas: 2, totalCentavos: 10000, criadoEm: "2026-11-30T12:00:00Z", confirmadoEm: null };
let n = 0;
const pedido = (p: Partial<PedidoResumo> & Pick<PedidoResumo, "situacao" | "expiraEm">): PedidoResumo =>
  ({ ...base, id: `id${++n}`, numero: n, ...p });

describe("formatarRestante", () => {
  it("menos de 1h em minutos; até 10h com minutos; de 10h em diante, horas para baixo", () => {
    expect(formatarRestante(59 * 60e3)).toBe("59min");
    expect(formatarRestante(90 * 60e3)).toBe("1h30");
    expect(formatarRestante(3 * H)).toBe("3h");
    expect(formatarRestante(14.9 * H)).toBe("14h");
  });
});

describe("organizarPedidos", () => {
  it("pendente com 1h30: restante e urgente; com 14h: não urgente", () => {
    const r = organizarPedidos([
      pedido({ situacao: "pendente", expiraEm: "2026-12-01T12:40:00Z" }),
      pedido({ situacao: "pendente", expiraEm: iso(AGORA + 14 * H) }),
    ], AGORA);
    expect(r.esperando[0].restanteMs).toBe(90 * 60e3);
    expect(r.esperando[0].urgente).toBe(true);
    expect(r.esperando[1].urgente).toBe(false);
  });

  it("pendente que expira em 59min é urgente", () => {
    const r = organizarPedidos([pedido({ situacao: "pendente", expiraEm: iso(AGORA + 59 * 60e3) })], AGORA);
    expect(formatarRestante(r.esperando[0].restanteMs)).toBe("59min");
    expect(r.esperando[0].urgente).toBe(true);
  });

  it("ordena por expiraEm mesmo com a entrada fora de ordem", () => {
    const a = pedido({ situacao: "pendente", expiraEm: iso(AGORA + 20 * H) });
    const b = pedido({ situacao: "pendente", expiraEm: iso(AGORA + 2 * H) });
    const c = pedido({ situacao: "pendente", expiraEm: iso(AGORA + 9 * H) });
    expect(organizarPedidos([a, b, c], AGORA).esperando.map((p) => p.id)).toEqual([b.id, c.id, a.id]);
  });

  it("expirado há 1 min sai do Esperando e entra em Pode reativar, com reativarAte = expiraEm + 36h", () => {
    const expiraEm = iso(AGORA - 60e3);
    const r = organizarPedidos([pedido({ situacao: "expirado", expiraEm })], AGORA);
    expect(r.esperando).toHaveLength(0);
    expect(r.podeReativar).toHaveLength(1);
    expect(r.podeReativar[0].reativarAte).toBe(iso(AGORA - 60e3 + 36 * H));
  });

  it("pendente que já passou do prazo (visão atrasada) também vai para Pode reativar", () => {
    const r = organizarPedidos([pedido({ situacao: "pendente", expiraEm: iso(AGORA - 60e3) })], AGORA);
    expect(r.esperando).toHaveLength(0);
    expect(r.podeReativar).toHaveLength(1);
  });

  it("expirado há exatamente 36h sai do painel; há 36h menos 1 min ainda entra", () => {
    const r = organizarPedidos([
      pedido({ situacao: "expirado", expiraEm: iso(AGORA - 36 * H) }),
      pedido({ situacao: "expirado", expiraEm: iso(AGORA - 36 * H + 60e3) }),
    ], AGORA);
    expect(r.podeReativar).toHaveLength(1);
  });

  it("confirmados: desde 00h de ontem em Brasília, mais novo primeiro; cancelado nunca entra", () => {
    const dentro = pedido({ situacao: "confirmado", expiraEm: "2026-11-30T00:00:00Z", confirmadoEm: "2026-12-01T02:59:00Z" }); // 23h59 de ontem
    const fora = pedido({ situacao: "confirmado", expiraEm: "2026-11-30T00:00:00Z", confirmadoEm: "2026-11-30T02:59:00Z" }); // 23h59 de anteontem
    const hoje = pedido({ situacao: "confirmado", expiraEm: "2026-11-30T00:00:00Z", confirmadoEm: "2026-12-01T10:00:00Z" });
    const cancelado = pedido({ situacao: "cancelado", expiraEm: "2026-12-02T00:00:00Z", confirmadoEm: "2026-12-01T10:00:00Z" });
    const r = organizarPedidos([dentro, fora, cancelado, hoje], AGORA);
    expect(r.confirmados.map((p) => p.id)).toEqual([hoje.id, dentro.id]);
    expect(r.esperando).toHaveLength(0);
    expect(r.podeReativar).toHaveLength(0);
  });
});

describe("quandoRelativo", () => {
  it("23h30 de Brasília (02h30 UTC do dia seguinte) é de ontem", () => {
    expect(quandoRelativo("2026-12-01T02:30:00Z", AGORA)).toBe("ontem, 23h30");
  });
  it("hoje, ontem, dia da semana até 6 dias e data depois", () => {
    expect(quandoRelativo("2026-12-01T10:52:00Z", AGORA)).toBe("hoje, 7h52");
    expect(quandoRelativo("2026-11-30T13:05:00Z", AGORA)).toBe("ontem, 10h05");
    expect(quandoRelativo("2026-11-29T00:40:00Z", AGORA)).toBe("sábado, 21h40"); // 21h40 de sábado em Brasília
    expect(quandoRelativo("2026-11-30T00:40:00Z", AGORA)).toBe("domingo, 21h40");
    expect(quandoRelativo("2026-11-24T12:00:00Z", AGORA)).toBe("24/11, 9h");
  });
});

describe("prazoCurto", () => {
  it("hoje, amanhã e data", () => {
    expect(prazoCurto("2026-12-02T01:05:00Z", AGORA)).toBe("até 22h05");
    expect(prazoCurto("2026-12-02T10:30:00Z", AGORA)).toBe("amanhã 7h30");
    expect(prazoCurto("2026-12-03T10:30:00Z", AGORA)).toBe("03/12 7h30");
  });
});

describe("quandoAs", () => {
  it("ontem, hoje, amanhã ou data, sempre com \"às\"", () => {
    expect(quandoAs("2026-11-30T09:00:00Z", AGORA)).toBe("ontem às 6h");
    expect(quandoAs("2026-12-01T21:00:00Z", AGORA)).toBe("hoje às 18h");
    expect(quandoAs("2026-12-02T10:30:00Z", AGORA)).toBe("amanhã às 7h30");
    expect(quandoAs("2026-12-03T10:30:00Z", AGORA)).toBe("03/12 às 7h30");
  });
});

describe("prazoReativar", () => {
  it("36h depois de expirar, com os minutos", () => {
    expect(prazoReativar("2026-12-02T05:50:00Z")).toBe("03/12 14h50");
    expect(prazoReativar("2026-12-02T05:00:00Z")).toBe("03/12 14h");
  });
});

describe("inicioDeOntem", () => {
  it("é 00h de ontem em Brasília (03h UTC)", () => {
    expect(new Date(inicioDeOntem(AGORA)).toISOString()).toBe("2026-11-30T03:00:00.000Z");
  });
});

describe("dataDoDia", () => {
  it("dia da semana, dia 1 com º e mês por extenso", () => {
    expect(dataDoDia(AGORA)).toBe("Terça, 1º de dezembro");
    expect(dataDoDia(Date.parse("2026-12-03T15:00:00Z"))).toBe("Quinta, 3 de dezembro");
  });
});

describe("resumoDoDia", () => {
  const e = (totalCentavos: number, expiraEm: string) => ({ totalCentavos, expiraEm });
  const nbsp = (s: string) => s.replace(/\u00a0/g, " ");
  it("vários pedidos: soma e o primeiro a expirar", () => {
    const t = resumoDoDia([
      e(66000, "2026-12-01T22:05:00Z"), e(132000, "2026-12-01T12:40:00Z"), e(33000, "2026-12-02T10:30:00Z"), e(33000, "2026-12-02T22:52:00Z"),
    ], AGORA);
    expect(nbsp(t)).toBe("4 pedidos esperando você, somando R$ 2.640,00. O primeiro expira hoje às 9h40.");
  });
  it("um pedido, no singular, com hoje, amanhã e data", () => {
    expect(nbsp(resumoDoDia([e(13200000 / 100, "2026-12-01T12:40:00Z")], AGORA))).toBe("1 pedido esperando você, somando R$ 1.320,00. Expira hoje às 9h40.");
    expect(nbsp(resumoDoDia([e(1000, "2026-12-02T10:30:00Z")], AGORA))).toBe("1 pedido esperando você, somando R$ 10,00. Expira amanhã às 7h30.");
    expect(nbsp(resumoDoDia([e(1000, "2026-12-03T10:30:00Z")], AGORA))).toBe("1 pedido esperando você, somando R$ 10,00. Expira em 03/12 às 7h30.");
  });
  it("plural com prazo amanhã ou em outra data", () => {
    expect(nbsp(resumoDoDia([e(1000, "2026-12-02T10:30:00Z"), e(1000, "2026-12-03T10:30:00Z")], AGORA))).toContain("O primeiro expira amanhã às 7h30.");
    expect(nbsp(resumoDoDia([e(1000, "2026-12-04T10:30:00Z"), e(1000, "2026-12-05T10:30:00Z")], AGORA))).toContain("O primeiro expira em 04/12 às 7h30.");
  });
  it("nenhum pedido", () => {
    expect(resumoDoDia([], AGORA)).toBe("Nenhum pedido esperando você.");
  });
});
