import { createFileRoute, Link } from "@tanstack/react-router";
import { linkCanonico } from "@/lib/seo";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { Reveal } from "@/components/site/Reveal";
import { CONTAINER, SECAO, BTN_PRIMARIO, BTN_CONTORNO, Eyebrow } from "@/components/site/Editorial";

export const Route = createFileRoute("/termos")({
  head: () => ({
    meta: [
      { title: "Termos de uso · Pólia" },
      {
        name: "description",
        content:
          "Termos de uso da Pólia. Em linguagem clara, sem letra miúda escondendo pegadinha.",
      },
    ],
    links: [linkCanonico("/termos")],
  }),
  component: TermosPage,
});

const TOC = [
  ["aceitacao", "1. Aceitação"],
  ["servico", "2. O que é a Pólia"],
  ["conta", "3. A conta"],
  ["planos", "4. Planos e pagamento"],
  ["uso", "5. Uso aceitável"],
  ["conteudo", "6. O conteúdo"],
  ["vendas", "7. Vendas e serviços conectados"],
  ["propriedade", "8. Propriedade da Pólia"],
  ["cancelamento", "9. Cancelamento"],
  ["garantias", "10. Garantias e responsabilidade"],
  ["mudancas", "11. Mudanças nos termos"],
  ["lei", "12. Lei e foro"],
  ["contato", "13. Contato"],
] as const;

// Link dentro do texto corrido: sublinhado turquesa, texto em tinta (o turquesa
// puro reprova AA em texto pequeno).
const LINK =
  "rounded-sm text-[var(--ink)] underline decoration-[var(--secondary)] decoration-2 underline-offset-[3px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]";

// O corpo do documento é texto corrido com links inline, então o estilo das
// tags mora aqui em vez de repetir classe em cada um dos 13 blocos.
const CORPO = [
  "[&>h2]:mt-[clamp(40px,5vw,56px)] [&>h2]:scroll-mt-28 [&>h2]:text-[clamp(1.2rem,2.2vw,1.5rem)] [&>h2]:font-bold [&>h2]:leading-[1.2] [&>h2]:tracking-[-0.02em] [&>h2]:text-balance [&>h2]:text-[var(--ink)]",
  "[&>p]:mt-4 [&>p]:text-[17px] [&>p]:leading-[1.7] [&>p]:text-[var(--ink-soft)]",
  "[&>ul]:mt-4 [&>ul]:list-disc [&>ul]:pl-5 [&>ul]:text-[17px] [&>ul]:leading-[1.7] [&>ul]:text-[var(--ink-soft)] [&>ul>li]:mt-2",
].join(" ");

function TermosPage() {
  return (
    <div className="polia-v3 min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <SiteHeader />

      <main id="conteudo">
        <section className={SECAO}>
          <div className={`${CONTAINER} max-w-[68ch]`}>
            {/* CABEÇALHO */}
            <Reveal>
              <Eyebrow>Jurídico</Eyebrow>
              <h1 className="mt-4 text-[clamp(2.2rem,5vw,3.4rem)] font-bold leading-[1.06] tracking-[-0.02em] text-balance">
                Termos de uso
              </h1>
              <p className="mt-3 text-[14px] text-[var(--ink-soft)]">
                Última atualização: 28/12/2026
              </p>

              <p className="mt-6 text-[17px] leading-[1.7] text-[var(--ink-soft)]">
                Bem-vinda à Pólia. Estes termos explicam as regras de uso do site, da Pólia One e do
                aplicativo Pólia One para Android. Nós escrevemos do jeito mais direto possível. Ao
                criar uma conta ou usar o site, a usuária concorda com o que está aqui.
              </p>
              <p className="mt-4 text-[15px] leading-[1.7] text-[var(--ink-soft)]">
                A Pólia é operada por Nunoli Soluções Digitais Ltda, CNPJ 18.305.925/0001-06, com
                sede na Rua Kenkiti Shimomoto, São Paulo/SP (“Pólia”, “nós”). Contato:{" "}
                <a href="mailto:oi@usepolia.com.br" className={LINK}>
                  oi@usepolia.com.br
                </a>
                .
              </p>
            </Reveal>

            {/* SUMÁRIO */}
            <nav
              aria-label="Nesta página"
              className="mt-[clamp(40px,5vw,56px)] rounded-2xl border border-[var(--line)] bg-white p-8"
            >
              <Eyebrow>Nesta página</Eyebrow>
              <ul className="mt-4 list-none columns-2 gap-6 p-0">
                {TOC.map(([id, label]) => (
                  <li key={id} className="mb-2 break-inside-avoid">
                    <a
                      href={`#${id}`}
                      className="rounded-sm text-[15px] text-[var(--ink)] no-underline hover:underline hover:decoration-[var(--secondary)] hover:decoration-2 hover:underline-offset-[3px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
                    >
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            {/* CORPO */}
            <div className={CORPO}>
              <h2 id="aceitacao">1. Aceitação</h2>
              <p>
                Ao usar a Pólia, a usuária declara ter pelo menos 18 anos e capacidade para aceitar
                estes termos. Se usa a Pólia em nome de uma empresa, declara ter poderes para isso.
              </p>

              <h2 id="servico">2. O que é a Pólia</h2>
              <p>
                A Pólia One é o sistema de gestão da marca: pedidos, vendas, estoque, clientes,
                finanças, preços e metas num lugar só. A Pólia é uma ferramenta de apoio: organiza
                os números e mostra o cenário, e as decisões sobre o negócio são sempre da usuária.
                Os cálculos de preço, lucro e projeção dependem dos dados que ela informa. Nós não
                prestamos consultoria contábil, jurídica ou financeira.
              </p>
              <p>
                Alguns recursos, como a assistente Poly, usam inteligência artificial pra gerar
                textos e resumos. O texto gerado pode ter erro, então vale conferir antes de usar ou
                de tomar uma decisão com base nele.
              </p>
              <p>
                <strong className="text-[var(--ink)]">Aplicativo para Android.</strong> A Pólia One
                também tem um aplicativo para Android, baixado pelo Google Play. Ele abre a mesma
                conta, com os mesmos dados e o mesmo plano, e precisa de internet para funcionar.
                Estes termos valem para o app; o download e as atualizações também seguem os termos
                do Google Play. O Google não é parte destes termos nem responde pelo app ou pelo
                suporte da Pólia. Os avisos no celular são opcionais e podem ser desligados nas
                configurações do Android.
              </p>

              <h2 id="conta">3. A conta</h2>
              <p>
                A usuária é responsável por manter os dados de acesso em segurança e por tudo que
                acontece na conta. Deve nos avisar se notar uso indevido. Os dados informados devem
                ser verdadeiros e atualizados.
              </p>

              <h2 id="planos">4. Planos e pagamento</h2>
              <ul>
                <li>
                  A Pólia tem três planos pagos: Vitrine, Premium e Pro. Os valores, ciclos de
                  cobrança e o que cada plano inclui são os informados na página de{" "}
                  <Link to="/planos" className={LINK}>
                    Planos
                  </Link>
                  . Não há plano gratuito nem período de teste gratuito.
                </li>
                <li>
                  O pagamento é feito na contratação. A cobrança é recorrente e renova
                  automaticamente, todo mês ou todo ano, conforme o ciclo escolhido. Ao cancelar, a
                  cobrança para a partir dali. Não há mais nenhuma renovação.
                </li>
                <li>
                  Todo plano tem garantia de 7 dias, contados da contratação: quem cancela nesse
                  prazo recebe de volta o valor integral pago (o que também cumpre o direito de
                  arrependimento do art. 49 do Código de Defesa do Consumidor). As renovações
                  automáticas e a troca de plano (do Premium para o Pro, por exemplo) não abrem um
                  novo prazo. Como cancelar está na seção 9.
                </li>
                <li>
                  Conta sem assinatura ativa fica bloqueada: os dados continuam guardados, e só
                  abrem as configurações da conta, a ajuda, os chamados de suporte e a tela de
                  assinatura. Ao assinar de novo, o acesso volta com os dados como estavam.
                </li>
                <li>Impostos aplicáveis podem incidir conforme a legislação brasileira.</li>
              </ul>

              <h2 id="uso">5. Uso aceitável</h2>
              <p>
                A usuária concorda em não usar a Pólia para: violar leis, infringir direitos de
                terceiros, tentar burlar segurança, revender o acesso sem autorização, ou
                sobrecarregar a plataforma de forma indevida. Nós podemos suspender contas que
                quebrem estas regras.
              </p>

              <h2 id="conteudo">6. O conteúdo</h2>
              <p>
                Tudo que é cadastrado na Pólia (dados da marca, clientes, números) continua sendo da
                usuária. Ela nos dá apenas a permissão necessária para operar o serviço: armazenar,
                processar e mostrar esse conteúdo de volta. Nós não vendemos esse conteúdo. O
                tratamento de dados pessoais segue a{" "}
                <Link to="/privacidade" className={LINK}>
                  Política de Privacidade
                </Link>
                .
              </p>
              <p>
                Quando a usuária cadastra dados de outras pessoas, como clientes, compradoras e
                contatos, ela é a controladora desses dados pela LGPD e garante que tem base legal
                pra usá-los, inclusive pra falar com essas pessoas pelo WhatsApp ou por e-mail. A
                Pólia trata esses dados só pra prestar o serviço, como operadora, seguindo as
                instruções da usuária e a Política de Privacidade.
              </p>

              <h2 id="vendas">7. Vendas e serviços conectados</h2>
              <p>
                Nas vendas feitas pela Vitrine online, pela loja da marca ou por qualquer canal
                registrado na Pólia, quem vende é a usuária. A Pólia fornece a ferramenta e não é
                parte da venda: produto, preço, prazo, entrega, troca, devolução, nota fiscal da
                venda e atendimento à compradora são responsabilidade da usuária, inclusive perante
                o Código de Defesa do Consumidor.
              </p>
              <p>
                Ao conectar um serviço de outra empresa (Mercado Livre, TikTok Shop, Shopee, Melhor
                Envio, Instagram ou TikTok), a usuária autoriza a Pólia a acessar a conta dela nesse
                serviço só para o que o recurso faz: trazer pedidos e anúncios, criar e atualizar os
                anúncios que ela mandar, acertar o estoque deles, cotar frete e gerar etiquetas,
                publicar os posts que ela agendou. Ela continua sujeita aos termos de cada serviço,
                e o frete e as etiquetas são contratados na conta dela no Melhor Envio. A Pólia não
                responde por falha, mudança de regra, bloqueio ou cobrança feitos por esses
                serviços. A usuária pode desconectar qualquer um deles quando quiser.
              </p>

              <h2 id="propriedade">8. Propriedade da Pólia</h2>
              <p>
                A marca Pólia, o software, o design e os textos são nossos ou licenciados para nós.
                Estes termos não transferem esses direitos para a usuária, além do uso normal do
                serviço.
              </p>

              <h2 id="cancelamento">9. Cancelamento</h2>
              <p>
                O cancelamento pode ser feito quando quiser, direto no aplicativo, em Configurações,
                sem precisar ligar ou justificar. Fora do prazo de garantia, o acesso continua até o
                fim do ciclo já pago e, depois dele, a conta fica bloqueada com os dados guardados,
                como descrito na seção 4. Nós podemos encerrar contas que violem estes termos,
                avisando quando for possível.
              </p>
              <p>
                <strong className="text-[var(--ink)]">Garantia de 7 dias.</strong> Nos 7 dias
                seguintes à contratação de qualquer plano, mensal ou anual, a usuária pode cancelar
                sem justificar e recebe de volta o valor integral pago. O cancelamento feito no
                aplicativo dentro desse prazo encerra a assinatura na hora e dispara o reembolso
                automaticamente. O prazo vale só para a contratação: as renovações automáticas,
                mensais ou anuais, e a troca entre planos (do Premium para o Pro, por exemplo) não
                dão direito a nova garantia. Quem preferir pode pedir por e-mail para{" "}
                <a href="mailto:privacidade@usepolia.com.br" className={LINK}>
                  privacidade@usepolia.com.br
                </a>
                , com o e-mail da conta. Depois do reembolso, a conta fica bloqueada com os dados
                guardados, e o valor é devolvido pelo mesmo meio de pagamento. O prazo para o
                estorno aparecer na fatura depende do cartão ou do banco. Quando o meio de pagamento
                não permite estorno direto, como o boleto, a Pólia combina a devolução com a usuária
                por e-mail.
              </p>

              <h2 id="garantias">10. Garantias e responsabilidade</h2>
              <p>
                Nós nos esforçamos para manter a Pólia no ar e funcionando, mas o serviço é
                fornecido “como está”, sem garantia de disponibilidade ininterrupta. Na medida
                permitida pela lei, a responsabilidade da Pólia se limita ao valor pago nos últimos
                12 meses, sem prejuízo dos direitos garantidos pelo Código de Defesa do Consumidor.
              </p>

              <h2 id="mudancas">11. Mudanças nos termos</h2>
              <p>
                Nós podemos atualizar estes termos. Quando a mudança for relevante, avisamos por
                e-mail ou dentro do aplicativo, com antecedência razoável. Continuar usando a Pólia
                depois disso significa aceitar a nova versão.
              </p>

              <h2 id="lei">12. Lei e foro</h2>
              <p>
                Estes termos seguem as leis do Brasil. Fica eleito o foro da comarca de São Paulo/SP
                para resolver questões, sem prejuízo dos direitos que a legislação de consumo
                garante à usuária.
              </p>

              <h2 id="contato">13. Contato</h2>
              <p>
                Dúvidas sobre estes termos? O contato é{" "}
                <a href="mailto:oi@usepolia.com.br" className={LINK}>
                  oi@usepolia.com.br
                </a>{" "}
                ou pela nossa{" "}
                <Link to="/ajuda" hash="contato" className={LINK}>
                  Central de Ajuda
                </Link>
                .
              </p>
            </div>

            {/* PRÓXIMO PASSO */}
            <div className="mt-[clamp(48px,6vw,72px)] rounded-2xl border border-[var(--line)] bg-white p-8">
              <Eyebrow>Documentos</Eyebrow>
              <p className="mt-4 text-[17px] leading-[1.7] text-[var(--ink-soft)]">
                A Política de Privacidade explica o tratamento dos dados pessoais. Para qualquer
                dúvida sobre estes termos, o contato é direto.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a href="mailto:oi@usepolia.com.br" className={BTN_PRIMARIO}>
                  Falar com a Pólia
                </a>
                <Link to="/privacidade" className={BTN_CONTORNO}>
                  Ler a Política de Privacidade
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
