-- Banners da Loja da marca até 5 MB (30/11/2026, Sil: "A Pólia One não conseguiu subir a
-- imagem agora"). O bucket marca-logos nasceu em 23/10 pros logos, com limite de 1 MB. A
-- Loja da marca (22/11) passou a subir banners, capas e imagem do banner com texto no mesmo
-- bucket prometendo "até 5 MB" (IMAGEM_MAX_BYTES em components/lojaDaMarca/dados.ts), mas o
-- limite do bucket ficou em 1 MB: todo PNG de banner acima disso voltava 400.
-- Sobe só o tamanho; tipos aceitos e políticas continuam iguais.
update storage.buckets
   set file_size_limit = 5242880
 where id = 'marca-logos';
