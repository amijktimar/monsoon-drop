import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const scores = pgTable("scores", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  map: text("map").notNull(),
  kills: integer("kills").notNull().default(0),
  placement: integer("placement").notNull().default(30),
  survivalSec: integer("survival_sec").notNull().default(0),
  score: integer("score").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
