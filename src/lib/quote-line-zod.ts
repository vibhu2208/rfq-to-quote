import { z } from "zod";
import { MAX_QUOTE_UNIT_PRICE } from "@/lib/accounting/money";
import {
  MAX_QUOTE_LINE_QTY,
  MAX_QUOTE_SELL_PRICE,
} from "@/lib/quote-amount-limits";

const sellPriceMaxLabel = MAX_QUOTE_SELL_PRICE.toLocaleString("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const quoteLineQtySchema = z.coerce
  .number()
  .min(1, "Quantity must be greater than 0")
  .max(
    MAX_QUOTE_LINE_QTY,
    `Quantity must be at most ${MAX_QUOTE_LINE_QTY.toLocaleString("en-IN")}`
  );

export const quoteLineSellPriceSchema = z.coerce
  .number()
  .nonnegative("Sell price cannot be negative")
  .max(
    MAX_QUOTE_SELL_PRICE,
    `Sell price must be at most ₹${sellPriceMaxLabel}`
  );

export const quoteLineCostPriceSchema = z.coerce
  .number()
  .nonnegative()
  .max(MAX_QUOTE_UNIT_PRICE, {
    message: `Cost price must be at most ${MAX_QUOTE_UNIT_PRICE}`,
  });