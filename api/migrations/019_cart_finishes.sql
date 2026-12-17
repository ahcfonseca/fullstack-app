ALTER TABLE cart_items ADD COLUMN finishes text[],
  ADD CONSTRAINT cart_items_finishes_check CHECK (
    cardinality(finishes) = quantity
    AND finishes <@ ARRAY['Original','Graphite','Green','Orange']::text[]
  );
