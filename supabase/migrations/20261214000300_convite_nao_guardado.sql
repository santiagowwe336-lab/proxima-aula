-- O Supabase Auth regrava os metadados do usuário logo após o cadastro e os copia para auth.identities.
-- Para que o código de convite não fique guardado, ele é removido também nessas gravações.
create or replace function privado.remover_convite_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data ? 'convite' then
    new.raw_user_meta_data := new.raw_user_meta_data - 'convite';
  end if;
  return new;
end $$;

create or replace function privado.remover_convite_identidade() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.identity_data ? 'convite' then
    new.identity_data := new.identity_data - 'convite';
  end if;
  return new;
end $$;

drop trigger if exists proxima_remover_convite on auth.users;
create trigger proxima_remover_convite before update on auth.users
  for each row execute function privado.remover_convite_usuario();

drop trigger if exists proxima_remover_convite on auth.identities;
create trigger proxima_remover_convite before insert or update on auth.identities
  for each row execute function privado.remover_convite_identidade();

-- limpa o que já foi gravado
update auth.users set raw_user_meta_data = raw_user_meta_data - 'convite' where raw_user_meta_data ? 'convite';
update auth.identities set identity_data = identity_data - 'convite' where identity_data ? 'convite';
