# Fase 7 (TikTok Shop): produtos nos dois sentidos

Rascunho de 22/12/2026, a pedido da Sil: "integrar os produtos da Pólia One no TikTok Shop e vice versa".
Nada implementado. Falta a aprovação.

## Hoje

A Pólia lê os anúncios e **liga** cada um a um produto que já existe. Não cria anúncio nem produto.
Pedido vira venda (TikTok para Pólia) e estoque vai para o TikTok (Pólia para TikTok, se ligado).

## A. Do TikTok para a Pólia: "Trazer como produto"

- Na tela **Ligar anúncios**, anúncio sem produto ganha "Trazer como produto".
- Cria o produto com nome, preço, descrição, fotos, SKU, peso e medidas, e já liga ao anúncio.
- Custo fica vazio (o TikTok não tem essa informação) e a tela pede para calcular.
- Usa só leitura (`Product Basic`), já liberada. Ninguém precisa autorizar de novo.
- Respeita o limite de produtos ativos do plano.

## B. Da Pólia para o TikTok: "Anunciar no TikTok"

Um produto por vez, sempre com tela de revisão antes de enviar.

1. Escolher o produto.
2. Completar o que o TikTok pede e a Pólia não tem: categoria, atributos da categoria, peso e medidas do
   pacote, depósito (vem da loja), preço e estoque do canal.
3. Revisar e enviar como **rascunho** (a confirmar na documentação que a API aceita). Publicar é um segundo passo.
4. A Pólia guarda o vínculo e mostra o estado do anúncio: rascunho, em análise, ativo ou recusado, com o motivo.

Wireframe:

```
┌ Anunciar no TikTok: Chaveiro clicker 3D café da manhã ─┐
│ [foto] [foto] [+]                                      │
│ Título      [______________________________________]  │
│ Descrição   [______________________________________]  │
│ Categoria   [ escolher v ]   (sugerida pelo TikTok)    │
│ Atributos   (mudam conforme a categoria)               │
│ Pacote      peso [___] kg   A [__] L [__] C [__] cm    │
│ Preço       [R$ ____]  taxa R$ __  lucro R$ __         │
│ Estoque     [___]                                      │
│                                  [ Enviar rascunho ]   │
└────────────────────────────────────────────────────────┘
```

## O que precisa ser conferido antes de codar

A busca de 22/12 não trouxe a lista oficial de campos. Conferir no Partner Center:

- `Create Product`, `Recommend Category`, `Get Category Rules`, `Get Attributes`, upload de imagem e
  `Get Warehouse List`: versão, campos obrigatórios e escopo de cada um.
- Se o escopo já ligado em 24/10 (`seller.product.write`) cobre tudo. Escopo novo obriga cada loja a autorizar de novo.
- Certificação exigida no Brasil por categoria.
- Se o app publicado precisa de nova revisão para anunciar "criar produto". A política de dados e o PRD hoje
  dizem que o `Product Modify` só grava estoque: atualizar os dois.

## Conferido na documentação (22/12, APROVADO pela Sil, começando por B)

| Chamada | Rota (202309) | Escopo | Temos |
|---|---|---|---|
| Criar produto | `POST /product/202309/products` | `seller.product.write` | sim |
| Enviar imagem (multipart, até 10 MB) | `POST /product/202309/images/upload` | `seller.product.basic` | sim |
| Sugerir categoria | `POST /product/202309/categories/recommend` | `seller.product.basic` | sim |
| Regras da categoria | `GET /product/202309/categories/{id}/rules` | `seller.product.basic` | sim |
| Atributos da categoria | rota a anotar (página `get-category-attributes-202309`) | `seller.product.basic` | sim |
| Listar depósitos | `GET /logistics/202309/warehouses` | `seller.logistics` (Logistics Basic) | **não** |

- `save_mode: AS_DRAFT` salva como rascunho; o padrão é `LISTING` (manda para análise), então mandar sempre explícito.
- Obrigatórios: `title` (BR até 300), `category_id` (folha), `main_images` (até 9, 300 a 4000 px, por URI do TikTok),
  `skus`, peso do pacote. Descrição em HTML até 10.000. Certificação depende da categoria.
- Usar `idempotency_key` para não duplicar anúncio.
- **Bloqueio:** o estoque do SKU pede o depósito, e listar depósitos exige escopo que a Pólia One não tem. Ligar
  `Logistics Basic` no Partner Center e cada loja autorizar de novo. Se o app publicado passa por nova revisão: não conferido.

## Situação dos dados do Mundo de Aimer (22/12)

- 95 produtos ativos, 91 com foto, 71 com descrição, todos com preço.
- **Nenhum com peso nem medidas.** Sem isso o anúncio não sai.
- 19 têm no nome personagem ou marca de terceiro (Baby Yoda, bruxinho, Dobby, Friends). Não anunciar.
- Há fotos que parecem geradas por computador. Anúncio pede foto da peça real.

## Ordem proposta

1. Conferir a documentação (lista acima).
2. B com um produto, como rascunho, na loja do Mundo de Aimer.
3. A, para quem já tem loja cheia (testar na loja de teste da conta +teste2, que o Mundo de Aimer está vazio).
4. Liberar para as clientes junto com tutorial, aviso no sino e textos da política.

Fica fora: envio em massa, variações com mais de um eixo, sincronizar edição de título e foto, Mercado Livre e Shopee.
