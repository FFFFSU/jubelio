ALTER TABLE products ADD COLUMN category text NULL;

CREATE INDEX products_category_idx ON products (category);
