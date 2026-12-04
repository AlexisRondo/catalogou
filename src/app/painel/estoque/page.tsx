import { redirect } from "next/navigation";

// A aba Estoque saiu: o estoque agora está em Produtos (resumo por cor e "Para repor").
export default function Page() {
  redirect("/painel/produtos");
}
