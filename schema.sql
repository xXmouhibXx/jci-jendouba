-- JCI JENDOUBA : base de données complète. Projet Supabase NEUF > SQL Editor > coller > Run.
-- 1) Remplacez l'adresse ci-dessous par la vôtre : ce compte devient propriétaire (owner) à l'inscription.
create table public.app_settings (id int primary key default 1 check (id = 1), owner_email text not null);
alter table public.app_settings enable row level security;
insert into public.app_settings (owner_email) values ('VOTRE_EMAIL_ICI');
do $$ begin
  if (select owner_email from public.app_settings) not like '%@%' then
    raise exception 'Remplacez VOTRE_EMAIL_ICI (ligne 5) par votre adresse email, puis relancez.';
  end if;
end $$;

create type user_role as enum ('owner','president','vice_president','secretary_general','treasurer','bureau_member','member');
create type user_status as enum ('active','pending','rejected');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null check (length(first_name) <= 60), last_name text not null check (length(last_name) <= 60),
  email text unique not null, phone text, bio text, photo_url text, linkedin text, facebook text,
  show_email boolean not null default false, show_phone boolean not null default false,
  role user_role not null default 'member', status user_status not null default 'pending',
  joined_year int not null default extract(year from now()), created_at timestamptz not null default now()
);
create table public.mandates (
  id uuid primary key default gen_random_uuid(), year int unique not null, is_current boolean not null default false
);
create unique index one_current_mandate on public.mandates (is_current) where is_current;
-- Un poste du bureau : lié à un compte, ou un simple nom tant que la personne n'est pas inscrite
create table public.bureau_slots (
  id uuid primary key default gen_random_uuid(),
  mandate_id uuid not null references public.mandates(id) on delete cascade,
  role user_role not null check (role not in ('owner','member')),
  title text, full_name text, profile_id uuid references public.profiles(id) on delete set null
);
create unique index one_president on public.bureau_slots (mandate_id) where role = 'president';
create table public.past_presidents (
  id uuid primary key default gen_random_uuid(), profile_id uuid references public.profiles(id) on delete set null,
  full_name text not null, year int not null, ended_at timestamptz not null default now()
);
create table public.posts (
  id uuid primary key default gen_random_uuid(), type text not null check (type in ('event','announcement')),
  title text not null, category text not null, body text not null, location text, event_date date, image_url text,
  author_id uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now()
);
create table public.event_registrations (
  post_id uuid references public.posts(id) on delete cascade, profile_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (post_id, profile_id)
);
create table public.history_entries (
  id uuid primary key default gen_random_uuid(), year_label text not null, category text not null,
  type text not null check (type in ('president','milestone')), title text not null, body text not null,
  people jsonb not null default '[]', highlight boolean not null default false
);
create table public.gallery_photos (
  id uuid primary key default gen_random_uuid(), image_url text not null, label text not null, category text not null,
  in_hero boolean not null default false, created_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(), title text not null, body text not null,
  from_id uuid references public.profiles(id) on delete set null,
  target text not null check (target in ('all','bureau','user')), created_at timestamptz not null default now()
);
create table public.notification_targets (
  notification_id uuid references public.notifications(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete cascade, primary key (notification_id, profile_id)
);
create table public.notification_reads (
  notification_id uuid references public.notifications(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete cascade, primary key (notification_id, profile_id)
);

-- ---------- Droits ----------
create function public.my_role() returns user_role language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() and status = 'active' $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce(my_role() in ('owner','president'), false) $$;
create function public.can_post() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce(my_role() <> 'member', false) $$;
create function public.is_notified(n uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from notification_targets where notification_id = n and profile_id = auth.uid()) $$;

-- Le rôle d'un compte découle toujours de son poste dans le mandat en cours
create function public.refresh_roles() returns void language sql security definer set search_path = public as $$
  update profiles p set role = r.role from (
    select x.id, coalesce((select s.role from bureau_slots s join mandates m on m.id = s.mandate_id
      where m.is_current and s.profile_id = x.id order by s.role limit 1), 'member') as role from profiles x) r
  where p.id = r.id and p.role <> 'owner' and p.role <> r.role $$;
revoke all on function public.refresh_roles() from public, anon, authenticated;

create function public.set_member_status(target uuid, new_status user_status) returns void
language plpgsql security definer set search_path = public as $$ begin
  if not is_admin() then raise exception 'Réservé aux administrateurs'; end if;
  update profiles set status = new_status where id = target and role not in ('owner','president');
  if not found then raise exception 'Compte protégé ou introuvable'; end if;
  if new_status <> 'active' then update bureau_slots s set profile_id = null from mandates m
    where m.id = s.mandate_id and m.is_current and s.profile_id = target; end if;
  perform refresh_roles();
end $$;

create function public.assign_slot(slot uuid, target uuid) returns void
language plpgsql security definer set search_path = public as $$ declare s bureau_slots; nm text; begin
  if not is_admin() then raise exception 'Réservé aux administrateurs'; end if;
  select b.* into s from bureau_slots b join mandates m on m.id = b.mandate_id where b.id = slot and m.is_current for update of b;
  if s.id is null then raise exception 'Poste introuvable'; end if;
  if s.role = 'president' and (my_role() <> 'owner' or s.profile_id is not null) then
    raise exception 'La présidence se transmet par la passation'; end if;
  if target is null then update bureau_slots set profile_id = null, full_name = null where id = slot;
  else
    select first_name||' '||last_name into nm from profiles where id = target and status = 'active';
    if nm is null then raise exception 'Choisissez un membre actif'; end if;
    update bureau_slots set profile_id = target, full_name = nm where id = slot;
  end if;
  perform refresh_roles();
end $$;

create function public.add_slot(new_role user_role, new_title text) returns void
language plpgsql security definer set search_path = public as $$ begin
  if not is_admin() then raise exception 'Réservé aux administrateurs'; end if;
  if new_role in ('owner','president','member') then raise exception 'Poste invalide'; end if;
  insert into bureau_slots (mandate_id, role, title) select id, new_role, nullif(trim(new_title),'') from mandates where is_current;
end $$;
create function public.remove_slot(slot uuid) returns void
language plpgsql security definer set search_path = public as $$ begin
  if not is_admin() then raise exception 'Réservé aux administrateurs'; end if;
  delete from bureau_slots b using mandates m where b.id = slot and m.id = b.mandate_id and m.is_current and b.role <> 'president';
  perform refresh_roles();
end $$;

-- Passation : même année (remplacement) ou nouveau mandat
create function public.handover_presidency(successor uuid, new_year int) returns void
language plpgsql security definer set search_path = public as $$ declare cur mandates; old bureau_slots; nm text; nid uuid; begin
  if not is_admin() then raise exception 'Réservé au président en exercice ou au propriétaire'; end if;
  select * into cur from mandates where is_current for update;
  select * into old from bureau_slots where mandate_id = cur.id and role = 'president';
  select first_name||' '||last_name into nm from profiles where id = successor and status = 'active';
  if nm is null then raise exception 'Le successeur doit être un membre actif'; end if;
  if new_year < cur.year or new_year > cur.year + 1 then raise exception 'Année de mandat invalide'; end if;
  if new_year = cur.year and old.profile_id = successor then raise exception 'Cette personne est déjà présidente'; end if;
  if old.full_name is not null then insert into past_presidents (profile_id, full_name, year) values (old.profile_id, old.full_name, cur.year); end if;
  if new_year = cur.year then
    update bureau_slots set profile_id = null, full_name = null where mandate_id = cur.id and profile_id = successor;
    update bureau_slots set profile_id = successor, full_name = nm where id = old.id;
  else
    update mandates set is_current = false where id = cur.id;
    insert into mandates (year, is_current) values (new_year, true) returning id into nid;
    insert into bureau_slots (mandate_id, role, title, profile_id, full_name)
      select nid, role, title, case when role = 'president' then successor end, case when role = 'president' then nm end
      from bureau_slots where mandate_id = cur.id;
  end if;
  perform refresh_roles();
  insert into notifications (title, body, from_id, target)
    values ('Nouvelle présidence', nm||' assure la présidence de la JCI Jendouba pour '||new_year||'.', auth.uid(), 'all');
end $$;

create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare own boolean := lower(new.email) = (select lower(owner_email) from app_settings); begin
  insert into profiles (id, first_name, last_name, phone, email, role, status) values (new.id,
    left(coalesce(new.raw_user_meta_data->>'first_name',''),60), left(coalesce(new.raw_user_meta_data->>'last_name',''),60),
    left(new.raw_user_meta_data->>'phone',30), new.email,
    case when own then 'owner'::user_role else 'member' end, case when own then 'active'::user_status else 'pending' end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- Règles d'accès (RLS) ----------
do $$ declare t text; begin foreach t in array array['profiles','mandates','bureau_slots','past_presidents','posts','event_registrations',
  'history_entries','gallery_photos','notifications','notification_targets','notification_reads'] loop
  execute format('alter table public.%I enable row level security', t); end loop; end $$;

create policy "profil lecture" on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "profil soi" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke insert, update, delete, truncate on public.profiles from anon, authenticated;
grant update (first_name, last_name, phone, bio, photo_url, linkedin, facebook, show_email, show_phone) on public.profiles to authenticated;

create policy "postes admin" on public.bureau_slots for select using (public.is_admin());
create policy "mandats lecture" on public.mandates for select using (true);
create policy "anciens lecture" on public.past_presidents for select using (true);

create policy "posts lecture" on public.posts for select using (true);
create policy "posts ajout" on public.posts for insert to authenticated with check (public.can_post() and author_id = auth.uid());
create policy "posts modif" on public.posts for update to authenticated
  using (public.is_admin() or (public.can_post() and author_id = auth.uid())) with check (public.is_admin() or author_id = auth.uid());
create policy "posts suppr" on public.posts for delete to authenticated using (public.is_admin() or (public.can_post() and author_id = auth.uid()));

create policy "inscr lecture" on public.event_registrations for select to authenticated using (profile_id = auth.uid() or public.is_admin()
  or exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()));
create policy "inscr ajout" on public.event_registrations for insert to authenticated with check (profile_id = auth.uid() and public.my_role() is not null
  and exists (select 1 from public.posts p where p.id = post_id and p.type = 'event' and p.event_date >= current_date));
create policy "inscr retrait" on public.event_registrations for delete to authenticated using (profile_id = auth.uid());

create policy "histoire lecture" on public.history_entries for select using (true);
create policy "histoire admin" on public.history_entries for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "galerie lecture" on public.gallery_photos for select using (true);
create policy "galerie admin" on public.gallery_photos for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "notif lecture" on public.notifications for select to authenticated using (public.is_admin() or (public.my_role() is not null
  and (target = 'all' or (target = 'bureau' and public.can_post()) or (target = 'user' and public.is_notified(id)))));
create policy "notif envoi" on public.notifications for insert to authenticated with check (public.is_admin() and from_id = auth.uid());
create policy "notif suppr" on public.notifications for delete to authenticated using (public.is_admin());
create policy "cibles lecture" on public.notification_targets for select to authenticated using (profile_id = auth.uid() or public.is_admin());
create policy "cibles envoi" on public.notification_targets for insert to authenticated with check (public.is_admin());
create policy "lus lecture" on public.notification_reads for select to authenticated using (profile_id = auth.uid() or public.is_admin());
create policy "lus ajout" on public.notification_reads for insert to authenticated with check (profile_id = auth.uid());

-- Bureau public : contacts affichés seulement si la personne l'a choisi
create view public.bureau_public as select s.id as slot_id, m.year, m.is_current, s.role, s.title, s.profile_id,
  coalesce(p.first_name||' '||p.last_name, s.full_name) as name, p.photo_url, p.linkedin, p.facebook,
  case when p.show_email then p.email end as email, case when p.show_phone then p.phone end as phone
  from public.bureau_slots s join public.mandates m on m.id = s.mandate_id left join public.profiles p on p.id = s.profile_id;
-- Noms des membres, visibles entre membres actifs
create view public.member_names as select id, first_name, last_name, photo_url, role from public.profiles
  where status = 'active' and public.my_role() is not null;
revoke all on public.bureau_public, public.member_names from anon, authenticated;
grant select on public.bureau_public to anon, authenticated;
grant select on public.member_names to authenticated;

-- ---------- Photos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('media','media',true,3145728,array['image/jpeg']);
create policy "media ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text and public.my_role() is not null);

-- ---------- Contenu de départ ----------
insert into public.mandates (year, is_current) values (2027, true);
insert into public.bureau_slots (mandate_id, role, title, full_name) select m.id, v.r::user_role, v.t, v.n from public.mandates m,
  (values ('president',null,'Ikbel Karim'),('vice_president','Vice-Président · FD','Mamoun Mejri'),('vice_president','Vice-Président · PR','Hermi Mouhib'),
  ('secretary_general',null,'Wala Torkhani'),('treasurer','Trésorière','Eya Amri')) v(r,t,n);
insert into public.posts (type,title,category,body,location,event_date,image_url,created_at) values
  ('event','Formation en Personal Branding','Formation','Formation animée par Mohamed Gattoussi et Emna Soltani, organisée avec JCI Bousalem, JCI Fernana et JCI UJ-Jendouba.','CSR Coworking Space','2026-11-01','local:g8','2026-11-01'),
  ('event','Trail Aïn Draham – Bni Mtir','Action','La JCI Jendouba a reçu un trophée lors de la 5e édition du trail, organisée par le Club Athlétisme Jendouba.','Aïn Draham','2026-04-19','local:g9','2026-04-19'),
  ('announcement','Convention avec l’Université de Jendouba','Partenariat','L’Université de Jendouba et la JCI ont signé une convention pour développer l’esprit d’initiative et le leadership chez les étudiants.',null,null,null,'2026-03-24');
insert into public.history_entries (year_label,category,type,title,body,people,highlight) values
  ('1977','debuts','president','La fondation','Mohamed Al-Mouldi Ayari fonde la Jeune Chambre Internationale de Jendouba.','[{"name": "Mohamed Al-Mouldi Ayari", "linkedin": null}]',false),
  ('1978–79','debuts','president','Les premiers leaders','Mohamed Moncef Barouni, puis Chérif Lachnani, poursuivent la construction du chapitre.','[{"name": "Mohamed Moncef Barouni", "linkedin": null}, {"name": "Chérif Lachnani", "linkedin": null}]',false),
  ('1982–83','debuts','president','Une organisation qui grandit','Mahmoud El-Barouni puis Mohamed Mongi Hajji se succèdent à la présidence du chapitre.','[{"name": "Mahmoud El-Barouni", "linkedin": null}, {"name": "Mohamed Mongi Hajji", "linkedin": null}]',false),
  ('1986','rayonnement','milestone','De Jendouba à la scène mondiale','Mohamed Moncef Barouni devient Président Mondial de la JCI — le premier Africain à occuper cette fonction.','[{"name": "Mohamed Moncef Barouni", "linkedin": null}]',true),
  ('2014','archives','milestone','Assemblée Générale 2014','Le chapitre partage les photos de son assemblée générale du 26 janvier.','[]',false),
  ('2017','archives','milestone','Assemblée Générale 2017','Un album de l''AGPP du 22 janvier illustre la vie communautaire du chapitre.','[]',false),
  ('2019','archives','milestone','Rencontre de formation 2019','Une rencontre de formation « Communiquons pour un avenir meilleur » se tient à Aïn Draham.','[]',false),
  ('2027','50ans','milestone','50 ans, un nouveau chapitre','Un demi-siècle d''engagement : honorer l''histoire du chapitre et inspirer les générations futures.','[{"name": "Ikbel Karim", "linkedin": null}]',true);
insert into public.gallery_photos (image_url,label,category,in_hero,created_at) values
  ('local:g3','Rassemblement de la Zone B à Jendouba','Événement',true, now() - interval '0 minutes'),
  ('local:g4','L''équipe JCI Jendouba','Événement',true, now() - interval '1 minutes'),
  ('local:g2','JCI Jendouba à un événement de la Zone B','Événement',true, now() - interval '2 minutes'),
  ('local:g1','Collecte de cartables scolaires','Action',true, now() - interval '3 minutes'),
  ('local:g6','Remise des attestations de participation','Formation',false, now() - interval '4 minutes'),
  ('local:g5','Rencontre des membres','Formation',false, now() - interval '5 minutes'),
  ('local:g7','Présentation de la JCI','Formation',false, now() - interval '6 minutes'),
  ('local:g8','Formation Personal Branding, 1er novembre 2026','Formation',false, now() - interval '7 minutes'),
  ('local:g9','Trail Aïn Draham – Bni Mtir, 5e édition, 19 avril 2026','Action',false, now() - interval '8 minutes'),
  ('local:g10','Mohamed Moncef Barouni, un pionnier d''exception','Héritage',false, now() - interval '9 minutes');
