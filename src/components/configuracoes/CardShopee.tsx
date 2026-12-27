import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import {
  alternarCuidaEstoqueShopee,
  desconectarShopee,
  iniciarConexaoShopee,
  statusConexaoShopee,
} from "@/lib/shopee.functions";
import { ConfirmarAcao } from "@/components/ui/ConfirmarAcao";
import { Switch } from "@/components/ui/switch";
import { LinkInterno } from "@/components/ui/LinkInterno";
import { BTN_MIUDO } from "@/lib/botoes";
import { toastErro, toastSucesso } from "@/lib/toast";
import { CHAVE_STATUS_SHOPEE } from "@/hooks/useCanaisConectados";

// Card da Shopee (VND-17), na tela Marketplaces. Só no Pro, e por enquanto só
// para as contas de teste (shopeeApi.ts). Conecta, liga e cria anúncios, recebe
// pedidos (3b.4) e manda o estoque da Pólia (3b.5).

export function CardShopee({ userId }: { userId: string | undefined }) {
  const queryClient = useQueryClient();
  const statusQuery = useQuery({
    queryKey: [CHAVE_STATUS_SHOPEE, userId],
    enabled: !!userId,
    queryFn: () => statusConexaoShopee(),
  });
  const shopee = statusQuery.data?.configurado ? statusQuery.data : null;
  const [confirmandoDesconectar, setConfirmandoDesconectar] = useState(false);

  const conectar = useMutation({
    mutationFn: () => iniciarConexaoShopee(),
    onSuccess: (res) => {
      if (res.error || !res.url) {
        toastErro(res.error ?? "A Pólia One não conseguiu conectar com a Shopee agora.");
        return;
      }
      window.location.href = res.url;
    },
    onError: () => toastErro("A Pólia One não conseguiu iniciar a conexão com a Shopee."),
  });

  const cuidaEstoque = useMutation({
    mutationFn: (ligar: boolean) => alternarCuidaEstoqueShopee({ data: { ligar } }),
    onSuccess: (res, ligar) => {
      if (!res.ok) {
        toastErro(res.error ?? "A Pólia One não conseguiu salvar agora.");
        return;
      }
      queryClient.invalidateQueries({ queryKey: [CHAVE_STATUS_SHOPEE, userId] });
      toastSucesso(
        ligar
          ? "A Pólia passa a cuidar do estoque da Shopee. As quantidades sobem em alguns minutos."
          : "O estoque da Shopee volta a ser cuidado só na Shopee.",
      );
    },
    onError: () => toastErro("A Pólia One não conseguiu salvar agora."),
  });

  const desconectar = useMutation({
    mutationFn: () => desconectarShopee(),
    onSuccess: (res) => {
      if (!res.ok) {
        toastErro(res.error ?? "A Pólia One não conseguiu desconectar agora.");
        return;
      }
      setConfirmandoDesconectar(false);
      queryClient.invalidateQueries({ queryKey: [CHAVE_STATUS_SHOPEE, userId] });
      toastSucesso("Shopee desconectada.");
    },
    onError: () => toastErro("A Pólia One não conseguiu desconectar agora."),
  });

  if (!shopee) return null;

  return (
    <>
      <div className="p-4 border border-[var(--line)] rounded-xl bg-white">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-sans text-[var(--ink)] text-[14px] font-medium mb-0.5">
              Shopee
              {shopee.conectada && shopee.lojaNome ? ` · ${shopee.lojaNome}` : ""}
            </p>
            <p className="font-sans text-[var(--ink-soft)] text-[12px]">
              {shopee.conectada
                ? shopee.ultimoSync
                  ? `conectada · última sincronização ${new Date(shopee.ultimoSync).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`
                  : "conectada · os pedidos pagos começam a chegar em alguns minutos"
                : "em teste: pedidos pagos viram venda na Pólia, com a taxa que a Shopee informa"}
            </p>
          </div>
          {shopee.conectada ? (
            <button
              type="button"
              onClick={() => setConfirmandoDesconectar(true)}
              className={`${BTN_MIUDO} hover:border-[var(--danger)] hover:text-[var(--danger)]`}
            >
              Desconectar
            </button>
          ) : !shopee.liberado ? (
            <LinkInterno
              href={`/upgrade?rota=${encodeURIComponent("/produtos/anuncios")}&tier=projete`}
              className={BTN_MIUDO}
            >
              <Lock size={13} aria-hidden="true" /> Abre no Pro
            </LinkInterno>
          ) : (
            <button
              type="button"
              onClick={() => conectar.mutate()}
              disabled={conectar.isPending}
              className={BTN_MIUDO}
            >
              {conectar.isPending ? "Conectando..." : shopee.erro ? "Conectar de novo" : "Conectar"}
            </button>
          )}
        </div>
        {shopee.erro && !shopee.conectada && (
          <p className="font-sans text-[var(--danger)] text-[12px] mt-2" role="alert">
            {shopee.erro}
          </p>
        )}
        {shopee.conectada && shopee.liberado && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="font-sans text-[var(--ink-soft)] text-[12px]">
              {shopee.anunciosLigados === 0
                ? "Nenhum anúncio ligado a produto da Pólia ainda."
                : `${shopee.anunciosLigados} ${shopee.anunciosLigados === 1 ? "anúncio ligado" : "anúncios ligados"} a produtos da Pólia.`}
            </p>
            <div className="flex flex-wrap gap-2">
              <LinkInterno href="/produtos/anuncios/shopee-publicar" className={BTN_MIUDO}>
                Anunciar produto
              </LinkInterno>
              <LinkInterno href="/produtos/anuncios/shopee" className={BTN_MIUDO}>
                Ligar anúncios
              </LinkInterno>
            </div>
          </div>
        )}
        {shopee.conectada && (shopee.liberado || shopee.cuidaEstoque) && (
          <div className="mt-3 flex items-start justify-between gap-4 border-t border-[var(--line)] pt-3">
            <div>
              <p className="font-sans text-[var(--ink)] text-[13px] font-medium mb-0.5">
                A Pólia cuida do estoque
              </p>
              <p className="font-sans text-[var(--ink-soft)] text-[12px]">
                Toda venda, entrada ou ajuste na Pólia atualiza a quantidade dos anúncios ligados na
                Shopee. Com quantidade zero, o anúncio aparece esgotado.
              </p>
            </div>
            <Switch
              checked={shopee.cuidaEstoque}
              disabled={cuidaEstoque.isPending}
              onCheckedChange={(ligar) => cuidaEstoque.mutate(ligar)}
              aria-label="A Pólia cuida do estoque da Shopee"
            />
          </div>
        )}
      </div>
      <ConfirmarAcao
        open={confirmandoDesconectar}
        onOpenChange={(aberto) => {
          if (!desconectar.isPending) setConfirmandoDesconectar(aberto);
        }}
        titulo="Desconectar a Shopee?"
        descricao="Os pedidos param de chegar e as ligações entre anúncios e produtos são apagadas. As vendas que já entraram continuam na Pólia."
        textoConfirmar="Desconectar"
        textoCarregando="Desconectando..."
        destrutivo
        carregando={desconectar.isPending}
        onConfirmar={() => desconectar.mutateAsync()}
      />
    </>
  );
}
