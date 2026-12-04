// Regra de negócio fixa (36h de prazo e 36h para reativar): organização da lista do dia.
import { formatarPreco } from "./preco";

export type PedidoResumo = {
  id: string; numero: number; cliente: string; pecas: number; totalCentavos: number;
  criadoEm: string; expiraEm: string; confirmadoEm: string | null;
  situacao: "pendente" | "expirado" | "confirmado" | "cancelado";
};

export const URGENTE_MS = 6 * 3600 * 1000;
export const JANELA_REATIVAR_MS = 36 * 3600 * 1000;

const FUSO = "America/Sao_Paulo";
const DIA_MS = 24 * 3600 * 1000;

const FORMATO = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO, weekday: "long", day: "numeric", month: "numeric", year: "numeric",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

// Relógio de Brasília de um instante; "dia" conta dias corridos para comparar "hoje", "ontem" etc.
function partes(ms: number) {
  const p = Object.fromEntries(FORMATO.formatToParts(ms).map((x) => [x.type, x.value]));
  const hora = Number(p.hour), minuto = Number(p.minute);
  return {
    hora, minuto, segundos: hora * 3600 + minuto * 60 + Number(p.second),
    diaMes: Number(p.day), mes: Number(p.month), semana: p.weekday.replace(/-feira$/, ""),
    dia: Math.floor(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day)) / DIA_MS),
  };
}

const NOME_MES = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, month: "long" });

const dois = (n: number) => String(n).padStart(2, "0");
const hora = (ms: number) => {
  const { hora: h, minuto: m } = partes(ms);
  return m === 0 ? `${h}h` : `${h}h${dois(m)}`;
};
const dataCurta = (ms: number) => `${dois(partes(ms).diaMes)}/${dois(partes(ms).mes)}`;

export function formatarRestante(ms: number): string {
  const minutos = Math.max(0, Math.floor(ms / 60e3));
  if (minutos < 60) return `${minutos}min`;
  const h = Math.floor(minutos / 60);
  if (h >= 10) return `${h}h`;
  const m = minutos % 60;
  return m === 0 ? `${h}h` : `${h}h${dois(m)}`;
}

// 00h de ontem em Brasília (sem horário de verão desde 2019).
export const inicioDeOntem = (agora: number) => agora - partes(agora).segundos * 1000 - (agora % 1000) - DIA_MS;

export function organizarPedidos(pedidos: PedidoResumo[], agora: number) {
  const t = (iso: string) => new Date(iso).getTime();
  const porPrazo = [...pedidos].sort((a, b) => t(a.expiraEm) - t(b.expiraEm));

  const esperando = porPrazo
    .filter((p) => p.situacao === "pendente" && t(p.expiraEm) > agora)
    .map((p) => {
      const restanteMs = t(p.expiraEm) - agora;
      return { ...p, restanteMs, urgente: restanteMs < URGENTE_MS };
    });

  // Vencido (ou pendente que já passou do prazo) e dentro das 36h seguintes; depois some do painel.
  const podeReativar = porPrazo
    .filter((p) => (p.situacao === "expirado" || p.situacao === "pendente") && t(p.expiraEm) <= agora && t(p.expiraEm) > agora - JANELA_REATIVAR_MS)
    .map((p) => ({ ...p, reativarAte: new Date(t(p.expiraEm) + JANELA_REATIVAR_MS).toISOString() }));

  const desde = inicioDeOntem(agora);
  const confirmados = pedidos
    .filter((p) => p.situacao === "confirmado" && p.confirmadoEm !== null && t(p.confirmadoEm) >= desde)
    .sort((a, b) => t(b.confirmadoEm!) - t(a.confirmadoEm!));

  return { esperando, podeReativar, confirmados };
}

export function quandoRelativo(iso: string, agora: number): string {
  const ms = new Date(iso).getTime();
  const dias = partes(agora).dia - partes(ms).dia;
  if (dias === 0) return `hoje, ${hora(ms)}`;
  if (dias === 1) return `ontem, ${hora(ms)}`;
  if (dias >= 2 && dias <= 6) return `${partes(ms).semana}, ${hora(ms)}`;
  return `${dataCurta(ms)}, ${hora(ms)}`;
}

export function prazoCurto(iso: string, agora: number): string {
  const ms = new Date(iso).getTime();
  const dias = partes(ms).dia - partes(agora).dia;
  if (dias === 0) return `até ${hora(ms)}`;
  if (dias === 1) return `amanhã ${hora(ms)}`;
  return `${dataCurta(ms)} ${hora(ms)}`;
}

export function dataDoDia(agora: number): string {
  const p = partes(agora);
  return `${p.semana[0].toUpperCase()}${p.semana.slice(1)}, ${p.diaMes === 1 ? "1º" : p.diaMes} de ${NOME_MES.format(agora)}`;
}

// "ontem às 6h", "hoje às 9h40", "amanhã às 7h30" ou "03/12 às 7h30".
export function quandoAs(iso: string, agora: number): string {
  const ms = new Date(iso).getTime();
  const dias = partes(ms).dia - partes(agora).dia;
  const h = hora(ms);
  if (dias === -1) return `ontem às ${h}`;
  if (dias === 0) return `hoje às ${h}`;
  if (dias === 1) return `amanhã às ${h}`;
  return `${dataCurta(ms)} às ${h}`;
}

// Até quando um pedido expirado pode ser reativado, em data fixa: "03/12 14h50".
export function prazoReativar(expiraEm: string): string {
  const fim = new Date(expiraEm).getTime() + JANELA_REATIVAR_MS;
  return `${dataCurta(fim)} ${hora(fim)}`;
}

export function resumoDoDia(esperando: { totalCentavos: number; expiraEm: string }[], agora: number): string {
  if (esperando.length === 0) return "Nenhum pedido esperando você.";
  const soma = formatarPreco(esperando.reduce((s, p) => s + p.totalCentavos, 0));
  const primeiro = esperando.map((p) => p.expiraEm).reduce((a, b) => (new Date(a) <= new Date(b) ? a : b));
  const q = quandoAs(primeiro, agora);
  const quando = /^[0-9]/.test(q) ? `em ${q}` : q;
  return esperando.length === 1
    ? `1 pedido esperando você, somando ${soma}. Expira ${quando}.`
    : `${esperando.length} pedidos esperando você, somando ${soma}. O primeiro expira ${quando}.`;
}
