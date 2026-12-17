ALTER TABLE "Order"
  ADD COLUMN "requestedDeliveryDate" DATE,
  ADD COLUMN "requestedDeliveryTime" TEXT,
  ADD CONSTRAINT "Order_requestedDelivery_date_time_check" CHECK (
    ("requestedDeliveryDate" IS NULL AND "requestedDeliveryTime" IS NULL)
    OR ("requestedDeliveryDate" IS NOT NULL AND "requestedDeliveryTime" IS NOT NULL
      AND "requestedDeliveryTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
  );
