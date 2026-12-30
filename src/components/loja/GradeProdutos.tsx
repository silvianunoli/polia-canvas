import { Link } from "@tanstack/react-router";
import { descontoDoDePor, faixaDePreco, reais, type ProdutoLoja } from "@/lib/loja";
import { SemFoto } from "./icones";

/** Cartões da vitrine: a segunda foto aparece no hover (modelo do Lab). */
export function GradeProdutos({ slug, produtos }: { slug: string; produtos: ProdutoLoja[] }) {
  return (
    <ul className="grade">
      {produtos.map((p) => (
        <li key={p.id}>
          <CartaoProduto slug={slug} produto={p} />
        </li>
      ))}
    </ul>
  );
}

function CartaoProduto({ slug, produto: p }: { slug: string; produto: ProdutoLoja }) {
  const [f1, f2] = p.fotos;
  const opcoes = p.variacoes.length;
  const faixa = faixaDePreco(p);
  const desconto =
    p.precoSobConsulta || faixa.varia || faixa.menor !== p.preco
      ? null
      : descontoDoDePor(p.precoDe, p.preco);
  return (
    <Link to="/loja/$slug/$produto" params={{ slug, produto: p.id }} className="card">
      <div className="foto">
        {f1 ? <img src={f1} alt={p.nome} loading="lazy" decoding="async" /> : <SemFoto />}
        {f2 && <img className="f2" src={f2} alt="" loading="lazy" decoding="async" />}
        <span className="ver" aria-hidden="true">
          {opcoes > 1 ? "Ver as opções" : "Ver detalhes"}
        </span>
        {(p.esgotado || p.prontaEntrega) && (
          <span className={`etiqueta-produto${p.esgotado ? " esgotado" : ""}`}>
            {p.esgotado ? "Esgotado" : "Pronta entrega"}
          </span>
        )}
        {desconto && <span className="selo-desconto">-{desconto}%</span>}
      </div>
      <div className="txt">
        <h3>{p.nome}</h3>
        {p.precoSobConsulta ? (
          <span className="vl">Preço sob consulta</span>
        ) : desconto && p.precoDe ? (
          <span className="vl">
            <s className="de">
              <span className="sr-only">De </span>
              {reais(p.precoDe)}
            </s>{" "}
            <span className="por">
              <span className="sr-only">por </span>
              {reais(p.preco)}
            </span>
          </span>
        ) : (
          <span className="vl">
            {faixa.varia ? "a partir de " : ""}
            {reais(faixa.menor)}
          </span>
        )}
      </div>
      {opcoes > 1 && <p className="opcoes">{opcoes} opções</p>}
    </Link>
  );
}
