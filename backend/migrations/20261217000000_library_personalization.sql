-- migrate:up
ALTER TABLE saves
  ADD COLUMN personal_note TEXT NOT NULL DEFAULT '',
  ADD COLUMN reading_status VARCHAR(20) NOT NULL DEFAULT 'Unread'
    CHECK (reading_status IN ('Unread', 'Reading', 'Completed'));

CREATE TABLE library_collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, name)
);

CREATE TABLE library_collection_items (
  collection_id UUID NOT NULL REFERENCES library_collections(id) ON DELETE CASCADE,
  saved_item_id UUID NOT NULL REFERENCES saves(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (collection_id, saved_item_id)
);

CREATE INDEX idx_library_collections_user ON library_collections(user_id, updated_at DESC);
CREATE INDEX idx_library_collection_items_saved ON library_collection_items(saved_item_id);

-- migrate:down
DROP TABLE IF EXISTS library_collection_items;
DROP TABLE IF EXISTS library_collections;
ALTER TABLE saves DROP COLUMN IF EXISTS personal_note;
ALTER TABLE saves DROP COLUMN IF EXISTS reading_status;
