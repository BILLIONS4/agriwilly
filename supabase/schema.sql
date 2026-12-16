-- ════════════════════════════════════════════════════════════════════
-- Chronos · Pilotage de projets de terrain — schéma serveur (Supabase / PostgreSQL)
-- Plusieurs entreprises clientes dans une même base : chaque ligne porte entreprise_id
-- et la sécurité au niveau des lignes (RLS) empêche tout accès croisé.
-- À exécuter dans Supabase > SQL Editor.
-- ════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;

-- ── Licences et clés d'activation (gérées par l'éditeur, jamais par le client) ──
create table public.cles_activation (
  cle text primary key,                       -- BTP-XXXX-XXXX-XXXX ou AGR-XXXX-XXXX-XXXX
  secteur text not null check (secteur in ('BTP','AGRI')),   -- la clé fixe le secteur du profil
  utilisateurs_max int not null default 10,
  duree_mois int not null default 12,
  utilisee_le timestamptz,
  entreprise_id uuid,
  creee_le timestamptz not null default now()
);

create table public.entreprises (
  id uuid primary key default gen_random_uuid(),
  secteur text not null check (secteur in ('BTP','AGRI')), -- un profil = un seul secteur, jamais mélangé
  nom text not null,
  ville text,
  devise text not null default 'F CFA',
  seuil_double_validation bigint not null default 1000000,
  seuil_ecart_orange numeric not null default 5,
  seuil_ecart_rouge numeric not null default 10,
  seuil_ipc_rouge numeric not null default 0.90,
  licence_utilisateurs_max int not null,
  licence_fin date not null,
  licence_grace_jours int not null default 15,
  creee_le timestamptz not null default now()
);

create type public.role_app as enum ('dg','controleur','chef_terrain','auditeur');

create table public.membres (
  user_id uuid not null references auth.users(id) on delete cascade,
  entreprise_id uuid not null references public.entreprises(id) on delete cascade,
  nom text not null,
  fonction text,
  role public.role_app not null,
  projets uuid[],                              -- null = tous les projets
  actif boolean not null default true,
  primary key (user_id, entreprise_id)
);

-- ── Cœur de pilotage ──
create table public.projets (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprises(id),
  secteur text not null check (secteur in ('BTP','AGRI')),
  nom text not null, lieu text, client text,
  debut_prevu date not null, fin_prevue date not null,
  responsable_id uuid references auth.users(id),
  montant_marche bigint, avenants bigint default 0,       -- BTP
  prix_vente_kg numeric,                                  -- AGRI
  marge_visee numeric not null default 15,
  budget_version int not null default 1,
  statut text not null default 'actif' check (statut in ('actif','termine')),
  cree_le timestamptz not null default now()
);

create table public.unites (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprises(id),
  projet_id uuid not null references public.projets(id),
  nom text not null,
  quantite numeric, unite_mesure text check (unite_mesure in ('m²','ha','forfait')),
  rendement_prevu_kg_ha numeric
);

create table public.lignes_budget (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprises(id),
  projet_id uuid not null references public.projets(id),
  unite_id uuid not null references public.unites(id),
  version int not null,                                   -- les anciennes versions sont conservées
  poste text not null check (poste in ('main_oeuvre','materiaux','materiel','sous_traitance','transport','frais_generaux')),
  montant bigint not null check (montant >= 0),
  motif_revision text
);

create table public.depenses (
  id uuid primary key,                                    -- généré sur le téléphone (saisie hors ligne)
  entreprise_id uuid not null references public.entreprises(id),
  projet_id uuid not null references public.projets(id),
  unite_id uuid not null references public.unites(id),
  poste text not null,
  libelle text not null, fournisseur text,
  montant bigint not null check (montant > 0),
  date date not null,
  paiement text not null check (paiement in ('especes','banque','mobile_money')),
  photo_chemin text not null,                             -- justificatif obligatoire (Storage)
  geo text,
  auteur_id uuid not null references auth.users(id) default auth.uid(),
  statut text not null default 'en_attente' check (statut in ('en_attente','validee','rejetee','annulee')),
  motif_rejet text,
  cree_le timestamptz not null default now()
);

create table public.validations (
  id bigint generated always as identity primary key,
  entreprise_id uuid not null references public.entreprises(id),
  depense_id uuid not null references public.depenses(id),
  par uuid not null references auth.users(id) default auth.uid(),
  niveau public.role_app not null,
  le timestamptz not null default now()
);

create table public.avancements (
  id uuid primary key,
  entreprise_id uuid not null references public.entreprises(id),
  projet_id uuid not null references public.projets(id),
  unite_id uuid not null references public.unites(id),
  pourcentage numeric not null check (pourcentage between 0 and 100),
  stade text, recolte_kg numeric, perte_kg numeric,
  note text, photo_chemin text not null, geo text, date date not null,
  auteur_id uuid not null references auth.users(id) default auth.uid(),
  statut text not null default 'en_attente' check (statut in ('en_attente','validee','rejetee')),
  valide_par uuid references auth.users(id), motif_rejet text
);

create table public.recettes (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprises(id),
  projet_id uuid not null references public.projets(id),
  type text not null check (type in ('decompte','vente','avance')),
  libelle text not null, montant bigint not null, encaisse bigint not null default 0 check (encaisse <= montant),
  quantite_kg numeric, date date not null, echeance date,
  auteur_id uuid not null references auth.users(id) default auth.uid()
);

-- Journal d'audit : alimenté par déclencheur, ni modifiable ni supprimable
create table public.journal (
  id bigint generated always as identity primary key,
  entreprise_id uuid not null,
  le timestamptz not null default now(),
  par uuid default auth.uid(),
  table_nom text not null,
  operation text not null,
  ligne_id text,
  avant jsonb,
  apres jsonb
);

-- ── Fonctions d'accès ──
create or replace function public.mon_role(e uuid) returns public.role_app
language sql stable security definer set search_path = public as $$
  select role from membres where user_id = auth.uid() and entreprise_id = e and actif
$$;

create or replace function public.licence_active(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select licence_fin + licence_grace_jours >= current_date from entreprises where id = e
$$;

create or replace function public.voit_projet(e uuid, p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membres m where m.user_id = auth.uid() and m.entreprise_id = e and m.actif
                 and (m.projets is null or p = any(m.projets)))
$$;

-- ── Création du profil d'une entreprise par sa clé d'activation : seule porte d'entrée ──
create or replace function public.activer_profil(p_cle text, p_entreprise text, p_ville text, p_nom_dg text)
returns uuid language plpgsql security definer set search_path = public as $$
declare k cles_activation; e uuid;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into k from cles_activation where cle = upper(p_cle) for update;
  if not found then raise exception 'Clé inconnue'; end if;
  if k.utilisee_le is not null then raise exception 'Clé déjà utilisée'; end if;
  insert into entreprises (secteur, nom, ville, licence_utilisateurs_max, licence_fin)
  values (k.secteur, p_entreprise, p_ville, k.utilisateurs_max, current_date + make_interval(months => k.duree_mois))
  returning id into e;
  insert into membres (user_id, entreprise_id, nom, fonction, role) values (auth.uid(), e, p_nom_dg, 'Directeur général', 'dg');
  update cles_activation set utilisee_le = now(), entreprise_id = e where cle = k.cle;
  return e;
end $$;

-- ── Validation d'une dépense : règles de contrôle interne appliquées par le serveur ──
create or replace function public.valider_depense(p_depense uuid) returns text
language plpgsql security definer set search_path = public as $$
declare d depenses; r role_app; seuil bigint; a_dg boolean;
begin
  select * into d from depenses where id = p_depense for update;
  r := mon_role(d.entreprise_id);
  if r not in ('controleur','dg') then raise exception 'Droit de validation requis'; end if;
  if not licence_active(d.entreprise_id) then raise exception 'Licence expirée : lecture seule'; end if;
  if d.auteur_id = auth.uid() then raise exception 'On ne valide pas sa propre saisie'; end if;
  if d.statut <> 'en_attente' then raise exception 'Dépense déjà traitée'; end if;
  if exists (select 1 from validations where depense_id = d.id and par = auth.uid()) then raise exception 'Déjà validée par vous'; end if;
  insert into validations (entreprise_id, depense_id, niveau) values (d.entreprise_id, d.id, r);
  select seuil_double_validation into seuil from entreprises where id = d.entreprise_id;
  select exists (select 1 from validations where depense_id = d.id and niveau = 'dg') into a_dg;
  if d.montant <= seuil or a_dg then
    update depenses set statut = 'validee' where id = d.id;
    return 'validee';
  end if;
  return 'pre_validee';
end $$;

-- ── Journal automatique ──
create or replace function public.tracer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into journal (entreprise_id, table_nom, operation, ligne_id, avant, apres)
  values (coalesce(new.entreprise_id, old.entreprise_id), tg_table_name, tg_op,
          to_jsonb(coalesce(new, old))->>'id', case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$ declare t text;
begin
  foreach t in array array['projets','unites','lignes_budget','depenses','validations','avancements','recettes','membres'] loop
    execute format('create trigger trace_%1$s after insert or update or delete on public.%1$s for each row execute function public.tracer()', t);
  end loop;
end $$;

-- Empêcher la modification d'une dépense validée (on annule par une opération inverse)
create or replace function public.figer_depense() returns trigger language plpgsql as $$
begin
  if old.statut = 'validee' then raise exception 'Une dépense validée ne se modifie pas : passez une annulation motivée'; end if;
  return new;
end $$;
create trigger figer_depense before update on public.depenses for each row execute function public.figer_depense();

-- ── Sécurité au niveau des lignes ──
alter table public.entreprises enable row level security;
alter table public.membres enable row level security;
alter table public.projets enable row level security;
alter table public.unites enable row level security;
alter table public.lignes_budget enable row level security;
alter table public.depenses enable row level security;
alter table public.validations enable row level security;
alter table public.avancements enable row level security;
alter table public.recettes enable row level security;
alter table public.journal enable row level security;
alter table public.cles_activation enable row level security;   -- aucune politique : invisible pour les clients

create policy lecture on public.entreprises for select using (mon_role(id) is not null);
create policy maj on public.entreprises for update using (mon_role(id) in ('dg','controleur'));
create policy lecture on public.membres for select using (mon_role(entreprise_id) is not null);
create policy gestion on public.membres for all using (mon_role(entreprise_id) = 'dg') with check (mon_role(entreprise_id) = 'dg');

-- lecture : membres de l'entreprise, limités à leurs projets
create policy lecture on public.projets for select using (voit_projet(entreprise_id, id));
create policy lecture on public.unites for select using (voit_projet(entreprise_id, projet_id));
create policy lecture on public.lignes_budget for select using (voit_projet(entreprise_id, projet_id));
create policy lecture on public.depenses for select using (voit_projet(entreprise_id, projet_id));
create policy lecture on public.validations for select using (mon_role(entreprise_id) is not null);
create policy lecture on public.avancements for select using (voit_projet(entreprise_id, projet_id));
create policy lecture on public.recettes for select using (voit_projet(entreprise_id, projet_id));
create policy lecture on public.journal for select using (mon_role(entreprise_id) in ('dg','controleur','auditeur'));

-- écriture : licence active obligatoire ; l'auditeur ne peut rien écrire
create policy creation on public.projets for insert with check (mon_role(entreprise_id) in ('dg','controleur') and licence_active(entreprise_id)
  and secteur = (select e.secteur from entreprises e where e.id = entreprise_id));   -- pas de projet d'un autre secteur
create policy maj on public.projets for update using (mon_role(entreprise_id) in ('dg','controleur') and licence_active(entreprise_id));
create policy creation on public.unites for insert with check (mon_role(entreprise_id) in ('dg','controleur') and licence_active(entreprise_id));
create policy creation on public.lignes_budget for insert with check (mon_role(entreprise_id) in ('dg','controleur') and licence_active(entreprise_id));
create policy saisie on public.depenses for insert with check (voit_projet(entreprise_id, projet_id) and mon_role(entreprise_id) in ('dg','controleur','chef_terrain') and auteur_id = auth.uid() and statut = 'en_attente' and licence_active(entreprise_id));
create policy rejet on public.depenses for update using (mon_role(entreprise_id) in ('dg','controleur') and auteur_id <> auth.uid() and licence_active(entreprise_id));
create policy saisie on public.avancements for insert with check (voit_projet(entreprise_id, projet_id) and mon_role(entreprise_id) in ('dg','controleur','chef_terrain') and auteur_id = auth.uid() and statut = 'en_attente' and licence_active(entreprise_id));
create policy decision on public.avancements for update using (mon_role(entreprise_id) in ('dg','controleur') and auteur_id <> auth.uid() and licence_active(entreprise_id));
create policy saisie on public.recettes for insert with check (mon_role(entreprise_id) in ('dg','controleur') and licence_active(entreprise_id));
create policy encaissement on public.recettes for update using (mon_role(entreprise_id) in ('dg','controleur') and licence_active(entreprise_id));
-- Aucune politique DELETE : rien ne se supprime. Le journal n'a aucune politique d'écriture.

-- Clé de test (à supprimer en production) :
-- insert into public.cles_activation (cle, secteur) values ('BTP-TEST-2026-XXXX', 'BTP');

-- ═══════════════════════ CONSOLE YAPITHE (intranet du cabinet) ═══════════════════════
-- Accessible uniquement au personnel du cabinet (table admins_yapithe liée à auth.users).
create table public.admins_yapithe (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nom text not null,
  cree_le timestamptz not null default now()
);
create or replace function public.est_admin_yapithe() returns boolean
  language sql stable security definer set search_path = public
  as $$ select exists (select 1 from admins_yapithe where user_id = auth.uid()) $$;

create table public.formules (
  id text primary key,                       -- essentiel, pro, entreprise
  nom text not null,
  utilisateurs int not null check (utilisateurs > 0),
  prix_mensuel bigint not null check (prix_mensuel >= 0)
);

create table public.abonnements (
  id uuid primary key default gen_random_uuid(),
  cle text not null unique references public.cles_activation(cle),
  secteur text not null check (secteur in ('BTP','AGRI')),
  entreprise text not null,
  contact text not null,
  telephone text,
  ville text,
  formule text not null references public.formules(id),
  debut date not null default current_date,
  fin date not null,
  statut text not null default 'essai' check (statut in ('essai','actif','suspendu','resilie')),
  note text,
  cree_par uuid references auth.users(id),
  cree_le timestamptz not null default now()
);

create table public.paiements (
  id uuid primary key default gen_random_uuid(),
  abonnement_id uuid not null references public.abonnements(id),
  date date not null default current_date,
  montant bigint not null check (montant > 0),
  moyen text not null check (moyen in ('mtn_momo','orange_money','virement','especes')),
  reference text,
  mois int not null check (mois between 1 and 36),
  par uuid references auth.users(id),
  cree_le timestamptz not null default now(),
  unique (moyen, reference)                  -- une transaction Mobile Money ne peut être saisie deux fois
);

create table public.journal_console (
  id bigint generated always as identity primary key,
  le timestamptz not null default now(),
  par uuid references auth.users(id),
  action text not null,
  objet text
);

alter table public.admins_yapithe enable row level security;
alter table public.formules enable row level security;
alter table public.abonnements enable row level security;
alter table public.paiements enable row level security;
alter table public.journal_console enable row level security;

create policy admins_lecture on public.admins_yapithe for select using (public.est_admin_yapithe());
create policy formules_admin on public.formules for all using (public.est_admin_yapithe()) with check (public.est_admin_yapithe());
create policy abonnements_admin on public.abonnements for select using (public.est_admin_yapithe());
create policy abonnements_ecriture on public.abonnements for insert with check (public.est_admin_yapithe());
create policy abonnements_maj on public.abonnements for update using (public.est_admin_yapithe()) with check (public.est_admin_yapithe());
create policy paiements_admin on public.paiements for select using (public.est_admin_yapithe());
create policy paiements_ajout on public.paiements for insert with check (public.est_admin_yapithe());
create policy journal_console_lecture on public.journal_console for select using (public.est_admin_yapithe());
-- Aucune politique DELETE : ni abonnement ni paiement ne peut être effacé ; le journal n'est alimenté que par la fonction ci-dessous.

-- Encaissement : enregistre le paiement, prolonge l'abonnement et synchronise la licence de l'entreprise, en une transaction
create or replace function public.encaisser(p_abonnement uuid, p_montant bigint, p_moyen text, p_reference text, p_mois int)
  returns date language plpgsql security definer set search_path = public as $$
declare a abonnements; nouvelle date;
begin
  if not est_admin_yapithe() then raise exception 'Accès réservé au cabinet'; end if;
  select * into a from abonnements where id = p_abonnement for update;
  if not found then raise exception 'Abonnement introuvable'; end if;
  nouvelle := (case when a.fin > current_date and a.statut <> 'essai' then a.fin else current_date end + make_interval(months => p_mois))::date;
  insert into paiements (abonnement_id, montant, moyen, reference, mois, par) values (p_abonnement, p_montant, p_moyen, nullif(p_reference, ''), p_mois, auth.uid());
  update abonnements set fin = nouvelle, statut = 'actif' where id = p_abonnement;
  update entreprises set licence_fin = nouvelle where id = (select entreprise_id from cles_activation where cle = a.cle);
  insert into journal_console (par, action, objet) values (auth.uid(), 'Paiement enregistré', a.entreprise || ' · ' || p_montant || ' F CFA · ' || p_moyen);
  return nouvelle;
end $$;

-- La licence d'une entreprise tient aussi compte d'une suspension décidée dans la console
create or replace function public.licence_active(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select en.licence_fin + en.licence_grace_jours >= current_date
     and not exists (select 1 from cles_activation k join abonnements a on a.cle = k.cle
                     where k.entreprise_id = en.id and a.statut in ('suspendu','resilie'))
  from entreprises en where en.id = e
$$;
