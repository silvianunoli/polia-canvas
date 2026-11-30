import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Mail, Phone, User } from "lucide-react";
import { z } from "zod";
import { toastErro } from "@/lib/toast";
import { supabase } from "@/integrations/supabase/client";
import { track } from "@/lib/analytics";
import { marcarLoginPendente, registrar } from "@/lib/founder-eventos";
import { gtagEvent } from "@/lib/gtag";
import { eventIdCadastro, lerFbp, pixelCadastro } from "@/lib/metaPixel";
import { tiktokCadastro } from "@/lib/tiktokPixel";
import { registrarCadastroMeta } from "@/lib/metaCapi.functions";
import { hasConsent } from "@/lib/cookieConsent";
import {
  AuthShell,
  AuthButton,
  Divider,
  SerifHeadline,
  SubText,
} from "@/components/cosmic/AuthShell";
import {
  CosmicInput,
  PasswordRequirements,
  CapsLockHint,
  SugestaoEmailHint,
} from "@/components/cosmic/CosmicInput";
import { sugerirEmail } from "@/lib/sugestaoEmail";
import { GoogleButton } from "@/components/cosmic/GoogleButton";
import { isNativeApp } from "@/lib/platform";
import { entrarComGoogleNoApp } from "@/lib/appNativo";
import { AvisoSessaoAberta } from "@/components/cosmic/SairDaConta";
import { senhaCumpreRequisitos } from "@/lib/senha";
import { whatsappDaConta } from "@/lib/telefone";
import { emailJaTemConta } from "@/lib/signup";
import { ehErroDeCaptcha, MSG_CAPTCHA, tokenCaptcha } from "@/lib/captcha";
import { TurnstileCampo, useCaptcha } from "@/components/TurnstileCampo";
import { useCaptchaPronto } from "@/hooks/useCaptchaPronto";
import { useCapsLockWarning } from "@/hooks/useCapsLockWarning";
import {
  campoDeBusca,
  guardarOrigemParaOAuth,
  lerOrigemCampanha,
  temOrigemCampanha,
} from "@/lib/origemCampanha";

// origem e utm_* chegam das landings de campanha (/landing-a, /landing-b). Aqui
// só entram como texto opcional e tolerante (o router faz JSON.parse da URL, e
// ?utm_content=123 viraria number e derrubaria a rota); a allowlist de verdade
// é lerOrigemCampanha. E-mail inválido na URL só deixa de pré-preencher.
const searchSchema = z.object({
  email: z.string().email().optional().catch(undefined),
  origem: campoDeBusca,
  utm_source: campoDeBusca,
  utm_medium: campoDeBusca,
  utm_campaign: campoDeBusca,
  utm_content: campoDeBusca,
  utm_term: campoDeBusca,
  // Clique no anúncio do Meta (ver lerFbclidDaQuery). Só vai pro servidor.
  fbclid: campoDeBusca,
});

export const Route = createFileRoute("/auth/cadastro")({
  // Cadastro aberto ao público (05/10/2026). ?email= ainda pré-preenche o campo
  // pra quem chega por link de convite, mas não é mais exigido.
  validateSearch: (search) => searchSchema.parse(search),
  head: () => ({
    meta: [
      // Não é conteúdo de busca: fica fora do índice.
      { name: "robots", content: "noindex, nofollow" },
      { title: "Criar conta · Pólia" },
      {
        name: "description",
        content: "A conta na Pólia, a plataforma guiada para mulheres empreendedoras brasileiras.",
      },
      { property: "og:title", content: "Criar conta · Pólia" },
      {
        property: "og:description",
        content: "A conta na Pólia, a plataforma guiada para mulheres empreendedoras brasileiras.",
      },
    ],
  }),
  component: CadastroPage,
});

function CadastroPage() {
  const navigate = useNavigate();
  const { email: emailConvite, fbclid, ...buscaCampanha } = Route.useSearch();
  const origemCampanha = lerOrigemCampanha(buscaCampanha);
  const [values, setValues] = useState({
    nome: "",
    email: emailConvite ?? "",
    whatsapp: "",
    senha: "",
  });
  const [errors, setErrors] = useState<{ nome?: string; email?: ReactNode; whatsapp?: string }>({});
  const [senhaInvalida, setSenhaInvalida] = useState(false);
  const [loading, setLoading] = useState(false);
  const captcha = useCaptcha();
  // Botão só libera com o token do Turnstile (ou depois da espera máxima).
  const captchaPronto = useCaptchaPronto(captcha);
  const [googleLoading, setGoogleLoading] = useState(false);
  const nomeRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const whatsappRef = useRef<HTMLInputElement>(null);
  const senhaRef = useRef<HTMLInputElement>(null);
  const caps = useCapsLockWarning();
  // "Você quis dizer fulana@gmail.com?" (15/10/2026): calculada ao sair do
  // campo e no envio, apagada quando o e-mail muda. Só sugere, não bloqueia.
  const [sugestaoEmail, setSugestaoEmail] = useState<string | null>(null);
  const sugestaoVisivel = sugestaoEmail && !errors.email ? sugestaoEmail : null;

  function set<K extends keyof typeof values>(key: K, v: string) {
    setValues((s) => ({ ...s, [key]: v }));
    if (errors[key as "nome" | "email" | "whatsapp"])
      setErrors((e) => ({ ...e, [key]: undefined }));
    if (key === "senha") setSenhaInvalida(false);
    if (key === "email") setSugestaoEmail(null);
  }

  function aceitarSugestao(email: string) {
    set("email", email);
    emailRef.current?.focus();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nome = values.nome.trim();
    const email = values.email.trim();
    // WhatsApp é opcional (23/10/2026): vazio passa; preenchido precisa fechar,
    // porque é por ele que a Pólia manda lembrete de tarefa.
    const whatsappDigitado = values.whatsapp.trim();
    const whatsapp = whatsappDigitado ? whatsappDaConta(whatsappDigitado) : null;
    setSugestaoEmail(sugerirEmail(email));

    const fieldErrors: typeof errors = {};
    if (nome.length < 2) fieldErrors.nome = "Falta o seu nome.";
    if (!email) fieldErrors.email = "Falta o seu e-mail.";
    else if (!z.string().email().safeParse(email).success) {
      fieldErrors.email = "E-mail inválido. Confere o @.";
    }
    if (whatsappDigitado && !whatsapp) {
      fieldErrors.whatsapp = "Confere o número com DDD, tipo (11) 98888-0000.";
    }
    const senhaOk = senhaCumpreRequisitos(values.senha);
    if (!senhaOk) setSenhaInvalida(true);
    if (Object.keys(fieldErrors).length || !senhaOk) {
      setErrors(fieldErrors);
      // Foca sempre o primeiro campo com erro, na ordem visual: nome → e-mail → WhatsApp → senha.
      if (fieldErrors.nome) nomeRef.current?.focus();
      else if (fieldErrors.email) emailRef.current?.focus();
      else if (fieldErrors.whatsapp) whatsappRef.current?.focus();
      else if (!senhaOk) senhaRef.current?.focus();
      return;
    }

    setErrors({});
    setSenhaInvalida(false);
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password: values.senha,
        options: {
          // Direto pro Painel desde 14/10/2026 (o onboarding de 5 passos saiu;
          // o Painel abre com o bloco "Primeiros passos").
          emailRedirectTo: `${window.location.origin}/painel`,
          captchaToken: tokenCaptcha(captcha.token),
          // origem_campanha só entra quando veio de landing com tag válida. O
          // whatsapp vai normalizado e o handle_new_user copia pro perfil
          // (migration 20261023250000), que grava a data do aceite.
          data: {
            full_name: nome,
            ...(whatsapp ? { whatsapp } : {}),
            ...(temOrigemCampanha(origemCampanha) ? { origem_campanha: origemCampanha } : {}),
          },
        },
      });
      if (emailJaTemConta(data, error)) {
        track("cadastro_falhou", { motivo: "email_ja_cadastrado" });
        setErrors({
          email: (
            <>
              Esse e-mail já tem conta.{" "}
              <Link
                to="/auth/login"
                search={{ email }}
                className="text-[var(--danger)] underline underline-offset-2"
              >
                Entrar
              </Link>
              . Se a conta foi criada com o Google, é só entrar com o Google.
            </>
          ),
        });
        emailRef.current?.focus();
        return;
      }
      if (ehErroDeCaptcha(error)) {
        track("cadastro_falhou", { motivo: "captcha" });
        toastErro(MSG_CAPTCHA);
        return;
      }
      if (error) {
        track("cadastro_falhou", { motivo: "erro_signup" });
        toastErro(
          "A Pólia não conseguiu criar a conta agora. Tenta de novo, o que você preencheu continua aqui.",
        );
        return;
      }
      // O convite é marcado como usado no servidor (trigger AFTER INSERT em
      // auth.users), não daqui — ver migração 20260709170100.
      track("cadastro_concluido", {
        via_convite: !!emailConvite,
        precisa_verificacao: !data.session,
        com_whatsapp: !!whatsapp,
        ...origemCampanha,
      });
      void registrar("signup", {
        feature: "conta",
        propriedades: { metodo: "email", via_convite: !!emailConvite, ...origemCampanha },
      });
      // Conversão principal do Google Ads (FUN-09), importada do GA4.
      gtagEvent("sign_up", { method: "email" });
      // Mesma conversão pro Meta: Pixel no navegador (com consentimento) e API
      // de Conversões pelo servidor, com o mesmo event_id pra contar uma vez só.
      // As duas só com o aceite dos cookies de medição.
      if (data.user?.id) {
        pixelCadastro("email", eventIdCadastro(data.user.id));
        tiktokCadastro("email", eventIdCadastro(data.user.id), { email, userId: data.user.id });
        const fbp = lerFbp();
        if (hasConsent("analytics")) void registrarCadastroMeta({
          data: {
            consentimento: true,
            userId: data.user.id,
            metodo: "email",
            ...(fbclid ? { fbclid } : {}),
            ...(fbp ? { fbp } : {}),
            url: window.location.href.split("?")[0],
          },
        }).catch(() => {});
      } else {
        pixelCadastro("email");
        tiktokCadastro("email", undefined, { email });
      }
      if (!data.session) {
        // A origem e o fbclid seguem junto: o "E-mail errado? Corrigir" da
        // verificação volta pra cá com eles, e a conta refeita não perde a campanha.
        navigate({
          to: "/auth/verificacao",
          search: { email, ...origemCampanha, ...(fbclid ? { fbclid } : {}) },
        });
      } else {
        navigate({ to: "/painel" });
      }
    } catch {
      track("cadastro_falhou", { motivo: "excecao_client" });
      toastErro(
        "A Pólia não conseguiu criar a conta agora. Tenta de novo, o que você preencheu continua aqui.",
      );
    } finally {
      setLoading(false);
      // Token do Turnstile é de uso único: cada tentativa pede um novo.
      captcha.resetar();
    }
  }

  async function handleGoogle() {
    setGoogleLoading(true);
    marcarLoginPendente("google");
    // O OAuth sai do site e volta em /painel: a origem espera no sessionStorage
    // da aba e é gravada na conta pelo _authenticated (gravarOrigemDoOAuth).
    guardarOrigemParaOAuth(origemCampanha);
    // Dentro do app Android o Google recusa a WebView (AND-09): abre no
    // navegador do celular e volta pelo esquema do app (lib/appNativo).
    if (isNativeApp()) {
      const ok = await entrarComGoogleNoApp("/painel");
      setGoogleLoading(false);
      if (!ok) {
        toastErro(
          "O Google não respondeu agora. Tenta de novo ou cria a conta com e-mail e senha.",
        );
      }
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/painel` },
    });
    if (error) {
      setGoogleLoading(false);
      toastErro("O Google não respondeu agora. Tenta de novo ou cria a conta com e-mail e senha.");
    }
  }

  return (
    <AuthShell>
      <SerifHeadline size={28}>Vamos começar.</SerifHeadline>
      <SubText>Sua conta em menos de um minuto.</SubText>
      <AvisoSessaoAberta />

      <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3" noValidate>
        <CosmicInput
          ref={nomeRef}
          label="Seu nome"
          name="nome"
          autoComplete="name"
          placeholder="como prefere ser chamada"
          icon={<User size={18} />}
          value={values.nome}
          onChange={(e) => set("nome", e.target.value)}
          error={errors.nome}
          reserveErrorSpace
          disabled={loading}
        />
        <div>
          <CosmicInput
            ref={emailRef}
            label="Seu e-mail"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="voce@seunegocio.com.br"
            icon={<Mail size={18} />}
            value={values.email}
            onChange={(e) => set("email", e.target.value)}
            onBlur={(e) => setSugestaoEmail(sugerirEmail(e.target.value))}
            error={errors.email}
            // Com a dica na tela, ela ocupa o lugar da linha de erro reservada.
            reserveErrorSpace={!sugestaoVisivel}
            {...(sugestaoVisivel ? { "aria-describedby": "email-sugestao" } : {})}
            disabled={loading}
          />
          <SugestaoEmailHint
            id="email-sugestao"
            sugestao={sugestaoVisivel}
            onAceitar={aceitarSugestao}
          />
        </div>
        <div>
          <CosmicInput
            ref={whatsappRef}
            label="Seu WhatsApp"
            hint={<span className="text-[12px] text-[var(--muted)]">opcional</span>}
            name="whatsapp"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="(11) 98888-0000"
            icon={<Phone size={18} />}
            value={values.whatsapp}
            onChange={(e) => set("whatsapp", e.target.value)}
            error={errors.whatsapp}
            {...(errors.whatsapp ? {} : { "aria-describedby": "whatsapp-uso" })}
            disabled={loading}
          />
          {!errors.whatsapp && (
            <p id="whatsapp-uso" className="mt-1.5 text-[12px] text-[var(--muted)]">
              Pra Pólia mandar lembrete de tarefa por lá. Dá pra tirar em Configurações.
            </p>
          )}
        </div>
        <div>
          <CosmicInput
            ref={senhaRef}
            label="Crie uma senha"
            name="senha"
            type="password"
            autoComplete="new-password"
            placeholder="crie uma senha segura"
            value={values.senha}
            onChange={(e) => set("senha", e.target.value)}
            onKeyUp={caps.onKeyUp}
            invalid={senhaInvalida}
            aria-describedby="senha-requisitos"
            disabled={loading}
          />
          <CapsLockHint ligado={caps.ligado} />
          <PasswordRequirements id="senha-requisitos" password={values.senha} />
        </div>

        <TurnstileCampo captcha={captcha} />
        <div className="mt-1">
          <AuthButton type="submit" fullWidth loading={loading} disabled={!captchaPronto}>
            {!captchaPronto ? (
              "Verificando que não é um robô..."
            ) : loading ? (
              "Criando..."
            ) : (
              <>
                Criar conta <span aria-hidden="true">→</span>
              </>
            )}
          </AuthButton>
        </div>
      </form>

      <Divider />
      <GoogleButton onClick={handleGoogle} loading={googleLoading} />

      <p className="mt-4 text-center text-[14px] text-[var(--muted)]">
        Já tem conta?{" "}
        <Link to="/auth/login" className="text-[var(--ink-soft)] underline underline-offset-2">
          Entrar
        </Link>
      </p>
      <p className="mt-2 text-center text-[12px] text-[var(--muted)]">
        Ao criar a conta, você concorda com os nossos{" "}
        <Link to="/termos" className="text-[var(--ink-soft)] underline">
          Termos de Uso
        </Link>{" "}
        e{" "}
        <Link to="/privacidade" className="text-[var(--ink-soft)] underline">
          Política de Privacidade
        </Link>
        .
      </p>
    </AuthShell>
  );
}
