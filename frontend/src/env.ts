import { defineEnvVars } from "@sveltejs/kit/env";
import { z } from "zod";
export const variables = defineEnvVars({
  PUBLIC_BACKEND_URL: {
    public: true,
    schema: z
      .url()
      .refine((value) => /^https?:\/\//.test(value), "Use an HTTP(S) URL")
      .default("http://localhost:5000"),
  },
  PUBLIC_BRAND_NAME: {
    public: true,
    schema: z.string().trim().min(1).default("Beauty Glam by Alviqa"),
  },
  PUBLIC_BRAND_CONTACT: { public: true, schema: z.string().default("") },
});
