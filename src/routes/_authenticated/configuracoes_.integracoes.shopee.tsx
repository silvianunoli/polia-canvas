import { useEffect, useRef } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { PaginaLogada } from "@/components/layout/PaginaLogada";
import { CHAVE_STATUS_SHOPEE } from "@/hooks/useCanaisConectados";
import { finalizarConexaoShopee } from "@/lib/shopee.functions";
import { toastErro, toastSucesso } from "@/lib/toast";
import { track } from "@/lib/analytics";
import {
  lerRetornoShopee,
  type RetornoShopee,
} from "../../../supabase/functions/_shared/shopee.ts";

// Volta da autorização da Shopee (VND-17): troca o code por token e leva
// para Ligar anúncios, o próximo passo; falhou, volta para Marketplaces. Sem state, ou com state que não é dela, recusa.

export const Route = createFileRoute("/_authenticated/configuracoes_/integracoes/shopee")({
  // Os nomes da URL ficam como a Shopee manda: a tela lê com lerRetornoShopee.
  validateSearch: (search: Record<string, unknown>): Record<string, unknown> => search,
  head: () => ({ meta: [{ title: "Conectando a Shopee · Pólia One" }] }),
  component: RetornoDaShopee,
});

function RetornoDaShopee() {
  const retorno: RetornoShopee = lerRetornoShopee(Route.useSearch());
  const navigate = useNavigate();
  const qc = useQueryClient();
  // StrictMode roda o efeito duas vezes em dev; o code da Shopee só vale uma.
  const jaRodou = useRef(false);

  useEffect(() => {
    if (jaRodou.current) return;
    jaRodou.current = true;
    const voltar = (conectou = false) => {
      qc.invalidateQueries({ queryKey: [CHAVE_STATUS_SHOPEE] });
      navigate({
        to: conectou ? "/produtos/anuncios/shopee" : "/produtos/anuncios",
        replace: true,
      });
    };

    if (retorno.contaPrincipal) {
      toastErro("A Pólia One conecta uma loja por vez. Entra na Shopee com o login da loja.");
      voltar();
      return;
    }
    if (!retorno.code || !retorno.state || !retorno.shopId) {
      toastErro("A autorização da Shopee não foi concluída. Tenta conectar de novo.");
      voltar();
      return;
    }
    finalizarConexaoShopee({
      data: { code: retorno.code, state: retorno.state, shopId: retorno.shopId },
    })
      .then((res) => {
        if (res.ok) {
          track("evento_shopee_conectada");
          toastSucesso("Shopee conectada. Agora liga os anúncios aos produtos da Pólia.");
        } else
          toastErro(res.error ?? "A Pólia One não conseguiu confirmar a conexão com a Shopee.");
        voltar(res.ok);
      })
      .catch(() => {
        toastErro("A Pólia One não conseguiu confirmar a conexão com a Shopee.");
        voltar();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <PaginaLogada titulo="Shopee" eyebrow="Marketplaces">
      <p className="font-sans text-[var(--ink-soft)] text-[15px]" role="status" aria-live="polite">
        Conectando a Shopee...
      </p>
    </PaginaLogada>
  );
}
