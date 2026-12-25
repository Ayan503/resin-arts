-- ══════════════════════════════════════════════════════════════════
-- RESIN AURA — OVERHAUL SETUP   (run this FIRST, before uploading the new files)
--
-- Supabase → SQL Editor → New query → paste everything → Run.
-- It is safe to run more than once. It never deletes your data.
--
-- What it does
--   1. Creates the tables the new site needs (traffic, coupons) and any older
--      table that is still missing (community, stories, notifications, games…)
--   2. Adds the new columns (order payment method / coupon / discount,
--      profile bio + photo, coupon owner)
--   3. Gives the website permission to use every table
--      (Supabase's Data API grant rule — in force since 30 Oct 2026)
--   4. Adds your first coupons (RESIN5/10/15/20, FREESHIP, QUIZWIN) so the
--      Spin / Scratch / Quiz prizes really work at checkout.
--      Edit or switch any of them off later in  Admin → Coupons & Offers.
-- ══════════════════════════════════════════════════════════════════


-- ── 1. SETTINGS TABLE (payment details, announcement, …) ──────────
CREATE TABLE IF NOT EXISTS admin_settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);


-- ── 2. USERS: profile bio + photo ─────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id         BIGSERIAL PRIMARY KEY,
  email      TEXT UNIQUE NOT NULL,
  password   TEXT,
  name       TEXT,
  avatar     TEXT,
  bio        TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio    TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone  TEXT;


-- ── 3. ORDERS: how the customer paid + coupon used ────────────────
DO $$
BEGIN
  IF to_regclass('public.orders') IS NOT NULL THEN
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_method TEXT;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS coupon_code    TEXT;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS discount       NUMERIC DEFAULT 0;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_email TEXT;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS order_logs     JSONB DEFAULT '[]'::jsonb;
  END IF;
END $$;


-- ── 4. COUPONS (admin-controlled offers) ──────────────────────────
CREATE TABLE IF NOT EXISTS coupons (
  id           BIGSERIAL PRIMARY KEY,
  code         TEXT NOT NULL,
  kind         TEXT NOT NULL DEFAULT 'percent',      -- percent | flat | freeship
  amount       NUMERIC DEFAULT 0,
  min_order    NUMERIC DEFAULT 0,
  max_discount NUMERIC,
  expires_at   TIMESTAMPTZ,
  max_uses     INTEGER,
  used_count   INTEGER DEFAULT 0,
  active       BOOLEAN DEFAULT true,
  label        TEXT,
  issued_from  TEXT,                                 -- set on single-use codes given out by the games
  owner_email  TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS issued_from TEXT;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS owner_email TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS coupons_code_key ON coupons (code);
CREATE INDEX IF NOT EXISTS idx_coupons_active ON coupons (active);

-- Starter offers (with sensible minimum orders so you can't lose money on a tiny order).
-- Skipped automatically if the code already exists.
INSERT INTO coupons (code, kind, amount, min_order, max_discount, label, active) VALUES
  ('RESIN5',   'percent',  5,  500, 150, '5% off — min ₹500',                  true),
  ('RESIN10',  'percent', 10,  500, 300, '10% off — min ₹500, max ₹300 off',   true),
  ('RESIN15',  'percent', 15,  800, 400, '15% off — min ₹800, max ₹400 off',   true),
  ('RESIN20',  'percent', 20, 1000, 500, '20% off — min ₹1000, max ₹500 off',  true),
  ('FREESHIP', 'freeship', 0,  500, NULL,'Free delivery — min ₹500',           true),
  ('QUIZWIN',  'flat',    100, 800, NULL,'₹100 off — quiz reward, min ₹800',   true)
ON CONFLICT (code) DO NOTHING;


-- ── 5. SITE TRAFFIC (so you can see how many people visit) ────────
CREATE TABLE IF NOT EXISTS site_events (
  id         BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  day        DATE DEFAULT CURRENT_DATE,
  kind       TEXT NOT NULL,        -- view | product | cart | checkout | order | click
  path       TEXT,
  ref        TEXT,
  visitor    TEXT,
  source     TEXT,
  device     TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_created ON site_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_kind    ON site_events (kind, created_at DESC);


-- ── 6. COMMUNITY, STORIES, NOTIFICATIONS, GAMES (only if missing) ──
CREATE TABLE IF NOT EXISTS community_posts (
  id             BIGSERIAL PRIMARY KEY,
  author_email   TEXT NOT NULL,
  author_name    TEXT,
  author_avatar  TEXT,
  text           TEXT,
  image          TEXT,
  video          TEXT,
  is_official    BOOLEAN DEFAULT false,
  likes          INTEGER DEFAULT 0,
  shares         INTEGER DEFAULT 0,
  comments_count INTEGER DEFAULT 0,
  created_at     TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_posts_created ON community_posts (created_at DESC);

CREATE TABLE IF NOT EXISTS post_media (
  post_id BIGINT PRIMARY KEY REFERENCES community_posts(id) ON DELETE CASCADE,
  image   TEXT,
  video   TEXT
);

CREATE TABLE IF NOT EXISTS community_comments (
  id            BIGSERIAL PRIMARY KEY,
  post_id       BIGINT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  author_email  TEXT NOT NULL,
  author_name   TEXT,
  author_avatar TEXT,
  text          TEXT NOT NULL,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_comments_post ON community_comments (post_id);

CREATE TABLE IF NOT EXISTS community_stories (
  id            BIGSERIAL PRIMARY KEY,
  author_email  TEXT NOT NULL,
  author_name   TEXT,
  author_avatar TEXT,
  type          TEXT DEFAULT 'photo',
  image         TEXT,
  text          TEXT,
  bg_idx        INTEGER,
  likes         INTEGER DEFAULT 0,
  viewers       TEXT DEFAULT '[]',
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  expires_at    TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_stories_expires ON community_stories (expires_at);

CREATE TABLE IF NOT EXISTS story_media (
  story_id BIGINT PRIMARY KEY REFERENCES community_stories(id) ON DELETE CASCADE,
  image    TEXT
);

CREATE TABLE IF NOT EXISTS story_viewers (
  id            BIGSERIAL PRIMARY KEY,
  story_id      BIGINT NOT NULL,
  viewer_email  TEXT NOT NULL,
  viewer_name   TEXT,
  viewer_avatar TEXT,
  viewed_at     TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (story_id, viewer_email)
);
CREATE INDEX IF NOT EXISTS idx_sv_story  ON story_viewers (story_id);
CREATE INDEX IF NOT EXISTS idx_sv_viewer ON story_viewers (viewer_email);

CREATE TABLE IF NOT EXISTS story_comments (
  id            BIGSERIAL PRIMARY KEY,
  story_id      BIGINT NOT NULL,
  author_email  TEXT NOT NULL,
  author_name   TEXT,
  author_avatar TEXT,
  text          TEXT NOT NULL,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sc_story ON story_comments (story_id);

CREATE TABLE IF NOT EXISTS community_media (
  id         BIGSERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  type       TEXT NOT NULL CHECK (type IN ('image','video','audio')),
  url        TEXT NOT NULL,
  size       BIGINT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id              BIGSERIAL PRIMARY KEY,
  recipient_email TEXT NOT NULL,
  type            TEXT NOT NULL,
  actor_name      TEXT,
  actor_avatar    TEXT,
  actor_email     TEXT,
  ref_id          TEXT,
  ref_type        TEXT,
  message         TEXT,
  is_read         BOOLEAN DEFAULT false,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notif_recipient ON notifications (recipient_email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notif_unread    ON notifications (recipient_email, is_read) WHERE is_read = false;

CREATE TABLE IF NOT EXISTS game_scores (
  id           BIGSERIAL PRIMARY KEY,
  game         TEXT NOT NULL,
  player_name  TEXT NOT NULL,
  player_email TEXT,
  score        INTEGER NOT NULL,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_game_scores       ON game_scores (game, score DESC);
CREATE INDEX IF NOT EXISTS idx_game_scores_email ON game_scores (player_email, game, created_at DESC);

CREATE TABLE IF NOT EXISTS game_prizes (
  id      BIGSERIAL PRIMARY KEY,
  emoji   TEXT DEFAULT '🎁',
  label   TEXT NOT NULL,
  type    TEXT DEFAULT 'coupon',
  value   TEXT DEFAULT '',
  weight  INTEGER DEFAULT 10,
  active  BOOLEAN DEFAULT true
);

-- Wheel / scratch-card prizes (only if you have none yet)
INSERT INTO game_prizes (emoji, label, type, value, weight, active)
SELECT v.emoji, v.label, v.type, v.value, v.weight, true
FROM (VALUES
  ('🎁','5% OFF',   'coupon','RESIN5',   30),
  ('🎊','10% OFF',  'coupon','RESIN10',  20),
  ('🚚','Free Ship','coupon','FREESHIP', 15),
  ('😅','Try Again','none',  '',         25),
  ('💎','15% OFF',  'coupon','RESIN15',   8),
  ('🏆','20% OFF',  'coupon','RESIN20',   2)
) AS v(emoji, label, type, value, weight)
WHERE NOT EXISTS (SELECT 1 FROM game_prizes);

-- Quiz reward coupon + payment methods (only if not set yet)
INSERT INTO admin_settings (key, value)
SELECT 'quiz_coupon', 'QUIZWIN' WHERE NOT EXISTS (SELECT 1 FROM admin_settings WHERE key = 'quiz_coupon');
INSERT INTO admin_settings (key, value)
SELECT 'pay_methods', '{"upi":true,"cod":true,"bank":false}' WHERE NOT EXISTS (SELECT 1 FROM admin_settings WHERE key = 'pay_methods');


-- ── 8. PERMISSIONS: row-level security policy + Data API grants ───
-- (Every table the website uses. Tables that don't exist are skipped.)
DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'users','products','orders','reviews','admin_settings',
    'coupons','site_events',
    'community_posts','post_media','community_comments','community_stories','story_media',
    'story_viewers','story_comments','community_media','notifications',
    'game_scores','game_prizes'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('DROP POLICY IF EXISTS "ra_open_access" ON public.%I', t);
      EXECUTE format('CREATE POLICY "ra_open_access" ON public.%I FOR ALL USING (true) WITH CHECK (true)', t);
      EXECUTE format('GRANT ALL ON TABLE public.%I TO anon, authenticated', t);
    END IF;
  END LOOP;
END $$;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;


-- ── 9. TIDY-UP OF OLDER DATA (skipped quietly if it doesn't apply) ──
-- Old photos/videos stored inside the post/story rows move to their own tables
-- (keeps the feed fast), and every post's comment count is made correct.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='community_posts' AND column_name='image')
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='community_posts' AND column_name='video') THEN
    INSERT INTO post_media (post_id, image, video)
      SELECT id, image, video FROM community_posts WHERE image IS NOT NULL OR video IS NOT NULL
      ON CONFLICT (post_id) DO NOTHING;
    UPDATE community_posts SET image = NULL, video = NULL WHERE image IS NOT NULL OR video IS NOT NULL;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='community_stories' AND column_name='image') THEN
    INSERT INTO story_media (story_id, image)
      SELECT id, image FROM community_stories WHERE image IS NOT NULL
      ON CONFLICT (story_id) DO NOTHING;
    UPDATE community_stories SET image = NULL WHERE image IS NOT NULL;
  END IF;
  UPDATE community_posts p
    SET comments_count = (SELECT COUNT(*) FROM community_comments c WHERE c.post_id = p.id)
    WHERE comments_count IS DISTINCT FROM (SELECT COUNT(*) FROM community_comments c WHERE c.post_id = p.id);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Tidy-up skipped: %', SQLERRM;
END $$;


-- ── ✅ DONE — this should list your coupons ──
SELECT code, kind, amount, min_order, max_discount, active FROM coupons WHERE issued_from IS NULL ORDER BY code;
