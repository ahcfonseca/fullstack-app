ALTER TABLE products
ADD COLUMN description text NOT NULL DEFAULT '',
ADD COLUMN category text NOT NULL DEFAULT 'other'
  CHECK (category IN ('phones', 'audio', 'wearables', 'other')),
ADD COLUMN image_url text;