import { z } from "zod";

export const shiftingDetailsSchema = z
  .object({
    fromAddress: z.string().trim().min(5).max(300),
    toAddress: z.string().trim().min(5).max(300),
    fromFloor: z.number().int().min(0).max(50),
    toFloor: z.number().int().min(0).max(50),
    fromHasLift: z.boolean(),
    toHasLift: z.boolean(),
    vehicleSize: z.enum(["suzuki", "shehzore", "mazda", "container"]),
    inventoryChecklist: z.array(z.string().trim().min(1).max(100)).min(1).max(50),
    packingRequired: z.boolean().default(false),
  })
  .strict();

export const renovationScopeSchema = z.enum([
  "painting",
  "flooring",
  "kitchen",
  "bathroom",
  "electrical",
  "plumbing",
  "full_remodel",
]);

export const renovationDetailsSchema = z
  .object({
    scope: z.array(renovationScopeSchema).min(1).max(10),
    budgetMinPkr: z.number().int().min(1_000).max(500_000_000),
    budgetMaxPkr: z.number().int().min(1_000).max(500_000_000),
    timelineWeeks: z.number().int().min(1).max(104),
    siteVisitRequested: z.boolean().default(true),
    siteVisitDate: z.string().datetime().optional(),
  })
  .strict()
  .refine((val) => val.budgetMaxPkr >= val.budgetMinPkr, {
    message: "budgetMaxPkr must be greater than or equal to budgetMinPkr",
    path: ["budgetMaxPkr"],
  });

export const interiorDesignDetailsSchema = z
  .object({
    pricingModel: z.enum(["package", "per_room"]),
    roomCount: z.number().int().min(1).max(30),
    rooms: z.array(z.string().trim().min(1).max(60)).min(1).max(30),
    stylePreference: z.string().trim().min(2).max(80).optional(),
    consultationMode: z.enum(["on_site", "online"]).default("on_site"),
    budgetMinPkr: z.number().int().min(1_000).max(500_000_000).optional(),
    budgetMaxPkr: z.number().int().min(1_000).max(500_000_000).optional(),
  })
  .strict()
  .refine(
    (val) =>
      val.budgetMinPkr === undefined ||
      val.budgetMaxPkr === undefined ||
      val.budgetMaxPkr >= val.budgetMinPkr,
    {
      message: "budgetMaxPkr must be greater than or equal to budgetMinPkr",
      path: ["budgetMaxPkr"],
    },
  );

export type ShiftingDetails = z.infer<typeof shiftingDetailsSchema>;
export type RenovationDetails = z.infer<typeof renovationDetailsSchema>;
export type InteriorDesignDetails = z.infer<typeof interiorDesignDetailsSchema>;

export function validateServiceRequestDetails(
  categorySlug: string,
  details: unknown,
):
  { success: true; data: Record<string, unknown> | undefined } | { success: false; error: string } {
  const slug = categorySlug.trim().toLowerCase();
  if (slug === "shifting") {
    const parsed = shiftingDetailsSchema.safeParse(details);
    return parsed.success
      ? { success: true, data: parsed.data }
      : { success: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  }
  if (slug === "renovation") {
    const parsed = renovationDetailsSchema.safeParse(details);
    return parsed.success
      ? { success: true, data: parsed.data }
      : { success: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  }
  if (slug === "interior-design") {
    const parsed = interiorDesignDetailsSchema.safeParse(details);
    return parsed.success
      ? { success: true, data: parsed.data }
      : { success: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  }
  if (details === undefined || details === null) {
    return { success: true, data: undefined };
  }
  return { success: true, data: undefined };
}
