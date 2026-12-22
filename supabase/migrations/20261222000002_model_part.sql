-- Two models can share a booklet page (Ice Cream Cone and Fish): part 0 and 1,
-- each with its own card and its own progress.
alter table public.kid_models add column if not exists part int not null default 0;
alter table public.builds add column if not exists part int not null default 0;
alter table public.kid_models drop constraint if exists kid_models_kid_id_book_id_page_key;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'kid_models_model_key') then
    alter table public.kid_models add constraint kid_models_model_key unique (kid_id, book_id, page, part);
  end if;
end $$;

insert into public.kid_models (user_id, kid_id, book_id, book_code, page, end_page, part, name, position, done, state)
  select user_id, kid_id, book_id, book_code, page, end_page, 1, 'Fish', position + 1, done, '{}'::jsonb
  from public.kid_models where name = 'Ice Cream Cone/Fish' and part = 0
  on conflict do nothing;
update public.kid_models set name = 'Ice Cream Cone', state = '{}'::jsonb where name = 'Ice Cream Cone/Fish' and part = 0;
