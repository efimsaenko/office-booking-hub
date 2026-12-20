import { demoTarget } from "./src/db/demo-target";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "turso",
  schema: "./src/db/schema.ts",
  dbCredentials: {
    url: demoTarget(),
  },
});
