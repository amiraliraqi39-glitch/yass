-- Private application schema. Browser roles intentionally receive no table access.
-- Netlify Functions must authenticate requests before using the server-only service_role key.

create domain public.safe_content_url as text
  check (
    length(value) <= 2048
    and (
      value = ''
      or value ~* '^https?://'
      or (left(value, 1) = '/' and left(value, 2) <> '//' and position(chr(92) in value) = 0)
    )
  );

create table if not exists public.site_settings (
  singleton boolean primary key default true check (singleton),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  updated_at timestamptz not null default now()
);

create table if not exists public.member_accounts (
  id uuid primary key default gen_random_uuid(),
  username text not null check (length(username) between 3 and 64),
  credential_hash text not null
    check (length(credential_hash) >= 32 and credential_hash ~ '^[$](argon2id|scrypt|2[aby])[$]'),
  role text not null check (role in ('writer', 'board')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists member_accounts_username_lower_uidx
  on public.member_accounts (lower(username));

create table if not exists public.writers (
  id uuid primary key default gen_random_uuid(),
  account_id uuid unique references public.member_accounts(id) on delete set null,
  name text not null check (length(name) between 1 and 200),
  writer_type text not null default 'كاتب' check (length(writer_type) <= 80),
  bio text not null default '' check (length(bio) <= 10000),
  image_url public.safe_content_url not null default '',
  birth_year text not null default '' check (length(birth_year) <= 4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.board_members (
  id uuid primary key default gen_random_uuid(),
  account_id uuid unique references public.member_accounts(id) on delete set null,
  name text not null check (length(name) between 1 and 200),
  position text not null default '' check (length(position) <= 200),
  bio text not null default '' check (length(bio) <= 10000),
  image_url public.safe_content_url not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.publications (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 300),
  author_name text not null default '' check (length(author_name) <= 200),
  author_type text not null default '' check (length(author_type) <= 80),
  category text not null default '' check (length(category) <= 100),
  cover_image_url public.safe_content_url not null default '',
  pdf_url public.safe_content_url not null default '',
  description text not null default '' check (length(description) <= 10000),
  publication_year text not null default '' check (length(publication_year) <= 4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.news (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 300),
  content text not null default '' check (length(content) <= 20000),
  published_on date not null default current_date,
  image_url public.safe_content_url not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.magazine_issues (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 300),
  issue_number text not null default '' check (length(issue_number) <= 40),
  published_on date,
  cover_image_url public.safe_content_url not null default '',
  pdf_url public.safe_content_url not null default '',
  description text not null default '' check (length(description) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.library_books (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 300),
  author text not null default '' check (length(author) <= 200),
  category text not null default '' check (length(category) <= 100),
  cover_image_url public.safe_content_url not null default '',
  pdf_url public.safe_content_url not null default '',
  description text not null default '' check (length(description) <= 10000),
  publication_year text not null default '' check (length(publication_year) <= 4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.forum_topics (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 300),
  author text not null default '' check (length(author) <= 200),
  category text not null default '' check (length(category) <= 100),
  content text not null default '' check (length(content) <= 20000),
  published_on date not null default current_date,
  replies integer not null default 0 check (replies >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  submitter_account_id uuid references public.member_accounts(id) on delete set null,
  submitter_name text not null check (length(submitter_name) between 1 and 200),
  submitter_role text not null check (submitter_role in ('writer', 'board')),
  target text not null check (target in ('publications', 'library', 'magazine')),
  title text not null check (length(title) between 1 and 300),
  author text not null default '' check (length(author) <= 200),
  category text not null default '' check (length(category) <= 100),
  cover_image_url public.safe_content_url not null default '',
  pdf_url public.safe_content_url not null default '',
  description text not null default '' check (length(description) <= 10000),
  publication_year text not null default '' check (length(publication_year) <= 4),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  submitted_on date not null default current_date,
  admin_note text not null default '' check (length(admin_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists submissions_status_date_idx
  on public.submissions (status, submitted_on desc);
create index if not exists submissions_submitter_idx
  on public.submissions (submitter_account_id, submitted_on desc);

alter table public.site_settings enable row level security;
alter table public.member_accounts enable row level security;
alter table public.writers enable row level security;
alter table public.board_members enable row level security;
alter table public.publications enable row level security;
alter table public.news enable row level security;
alter table public.magazine_issues enable row level security;
alter table public.library_books enable row level security;
alter table public.forum_topics enable row level security;
alter table public.submissions enable row level security;

alter table public.site_settings force row level security;
alter table public.member_accounts force row level security;
alter table public.writers force row level security;
alter table public.board_members force row level security;
alter table public.publications force row level security;
alter table public.news force row level security;
alter table public.magazine_issues force row level security;
alter table public.library_books force row level security;
alter table public.forum_topics force row level security;
alter table public.submissions force row level security;

revoke all on table
  public.site_settings,
  public.member_accounts,
  public.writers,
  public.board_members,
  public.publications,
  public.news,
  public.magazine_issues,
  public.library_books,
  public.forum_topics,
  public.submissions
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.site_settings,
  public.member_accounts,
  public.writers,
  public.board_members,
  public.publications,
  public.news,
  public.magazine_issues,
  public.library_books,
  public.forum_topics,
  public.submissions
to service_role;

