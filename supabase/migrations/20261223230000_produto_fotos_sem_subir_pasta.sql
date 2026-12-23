-- O servidor lê estas fotos com a própria chave para mandar aos marketplaces. Um
-- caminho com ".." passava na regra da pasta e podia apontar para outro bucket.
alter table public.produto_fotos
  add constraint produto_fotos_path_sem_subir_pasta check (position('..' in path) = 0);
