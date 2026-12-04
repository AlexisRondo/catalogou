"use client";

// Serviço externo: o cadastro e a verificação do TOTP usam o cliente Supabase do navegador.
import { CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { criarClienteNavegador } from "@/lib/supabase/navegador";

const GENERICO = "Não foi possível concluir. Tente novamente.";

export function FormularioMfa({ temFator, reverificacao, volta }: { temFator: boolean; reverificacao: boolean; volta: string }) {
  const router = useRouter();
  const [fatorId, setFatorId] = useState<string | null>(null);
  const [cadastro, setCadastro] = useState<{ qr: string; segredo: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function iniciarCadastro() {
    setErro(null);
    setOcupado(true);
    const supabase = criarClienteNavegador();
    // Cadastro abandonado antes: remove o fator não verificado para não travar um novo.
    const { data: lista } = await supabase.auth.mfa.listFactors();
    for (const f of lista?.all ?? []) {
      if (f.factor_type === "totp" && f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `app-${Date.now()}` });
    setOcupado(false);
    if (error || !data) return setErro(GENERICO);
    setFatorId(data.id);
    setCadastro({ qr: data.totp.qr_code, segredo: data.totp.secret });
  }

  async function verificar(form: FormData) {
    setErro(null);
    setOcupado(true);
    const supabase = criarClienteNavegador();
    let id = fatorId;
    if (!id) {
      const { data } = await supabase.auth.mfa.listFactors();
      id = data?.totp[0]?.id ?? null;
    }
    const code = String(form.get("codigo") ?? "").replace(/\s/g, "");
    if (!id) { setOcupado(false); return setErro(GENERICO); }
    const { data: desafio, error: e1 } = await supabase.auth.mfa.challenge({ factorId: id });
    if (e1 || !desafio) { setOcupado(false); return setErro(GENERICO); }
    const { error: e2 } = await supabase.auth.mfa.verify({ factorId: id, challengeId: desafio.id, code });
    setOcupado(false);
    if (e2) return setErro("Código incorreto ou expirado. Tente de novo.");
    router.replace(volta);
    router.refresh();
  }

  if (!temFator && !cadastro) {
    return (
      <>
        <p className="text-base text-tinta-2">Para administrar as lojas, proteja sua conta com um app autenticador (Google Authenticator, Authy, etc.).</p>
        {erro ? (
          <p role="alert" className="flex items-center gap-1 text-sm/[1.4] text-erro">
            <CircleAlert size={16} strokeWidth={1.5} aria-hidden="true" />
            {erro}
          </p>
        ) : null}
        <Botao onClick={iniciarCadastro} disabled={ocupado} className="w-full">{ocupado ? "Aguarde..." : "Configurar autenticador"}</Botao>
      </>
    );
  }

  return (
    <form action={verificar} className="flex flex-col gap-4">
      {cadastro ? (
        <>
          <p className="text-base text-tinta-2">Leia o QR code no app autenticador ou digite a chave abaixo.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cadastro.qr} alt="QR code para o app autenticador" width={192} height={192} className="self-center" />
          <p className="text-sm">Chave: <code className="break-all select-all font-mono">{cadastro.segredo}</code></p>
        </>
      ) : reverificacao ? (
        <p className="text-base text-tinta-2">Por segurança, confirme o código do autenticador para entrar na administração.</p>
      ) : (
        <p className="text-base text-tinta-2">Digite o código de 6 dígitos do seu app autenticador.</p>
      )}
      <Campo rotulo="Código de 6 dígitos" name="codigo" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required erro={erro ?? undefined} />
      <Botao type="submit" disabled={ocupado} className="w-full">{ocupado ? "Aguarde..." : "Verificar"}</Botao>
    </form>
  );
}
