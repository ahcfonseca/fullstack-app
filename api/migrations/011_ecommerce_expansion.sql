ALTER TABLE products ADD COLUMN active boolean NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN display_name text NOT NULL DEFAULT '';

CREATE TABLE wishlists (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id integer NOT NULL REFERENCES users(id),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX wishlists_customer_id_idx ON wishlists (customer_id, id);
CREATE TABLE wishlist_items (
  wishlist_id integer NOT NULL REFERENCES wishlists(id) ON DELETE CASCADE,
  product_id integer NOT NULL REFERENCES products(id),
  PRIMARY KEY (wishlist_id, product_id)
);

CREATE TABLE carts (
  customer_id integer PRIMARY KEY REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE cart_items (
  customer_id integer NOT NULL REFERENCES carts(customer_id) ON DELETE CASCADE,
  product_id integer NOT NULL REFERENCES products(id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 100),
  PRIMARY KEY (customer_id, product_id)
);
