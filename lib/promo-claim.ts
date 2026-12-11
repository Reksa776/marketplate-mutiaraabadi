import { createHash, createHmac } from "node:crypto";
import { prisma } from "@/lib/prisma";

const PROMO_TIME_ZONE = "Asia/Jakarta";
export const PROMO_VISITOR_COOKIE = "promo_claim_visitor";
export const PROMO_DEVICE_COOKIE = "promo_claim_device";

export function promoQuotaDate(now = new Date()): Date {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: PROMO_TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(now);
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));

    return new Date(
        Date.UTC(
            Number(values.year),
            Number(values.month) - 1,
            Number(values.day)
        )
    );
}

export function hashPromoVisitorKey(key: string): string {
    return createHash("sha256").update(key).digest("hex");
}

export function normalizePromoName(value: unknown): string | null {
    if (typeof value !== "string") return null;
    const normalized = value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID");
    return normalized.length >= 2 && normalized.length <= 100 ? normalized : null;
}

export function normalizePromoPhone(value: unknown): string | null {
    if (typeof value !== "string") return null;
    let digits = value.replace(/\D/g, "");
    if (digits.startsWith("62")) digits = `0${digits.slice(2)}`;
    return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

export function normalizePromoAddress(value: unknown): string | null {
    if (typeof value !== "string") return null;
    const normalized = value.normalize("NFKC").toLocaleLowerCase("id-ID")
        .replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
    return normalized.length >= 8 && normalized.length <= 1000 ? normalized : null;
}

export function promoClaimIdentityHashes(input: {
    name: unknown;
    phone: unknown;
    address: unknown;
    ip: string | null;
    deviceKey: string | null;
}) {
    const name = normalizePromoName(input.name);
    const phone = normalizePromoPhone(input.phone);
    const address = normalizePromoAddress(input.address);
    if (!name || !phone || !address) {
        throw new Error("Nama penerima, nomor telepon, dan alamat checkout wajib diisi untuk menggunakan promo.");
    }
    return {
        nameHash: hashPromoIdentity(name),
        phoneHash: hashPromoIdentity(phone),
        addressHash: hashPromoIdentity(address),
        ipHash: input.ip ? hashPromoIdentity(input.ip) : null,
        deviceKeyHash: input.deviceKey ? hashPromoIdentity(input.deviceKey) : null,
    };
}

function hashPromoIdentity(value: string): string {
    const secret = process.env.AUTH_SECRET;
    if (!secret) throw new Error("AUTH_SECRET harus diatur untuk mengaktifkan pembatasan promo.");
    return createHmac("sha256", secret).update(value).digest("hex");
}

export function promoVisitorHashFromCookieValue(value: string | null | undefined): string | null {
    return value ? hashPromoVisitorKey(value) : null;
}

export function promoVisitorHashFromCookieHeader(header: string | null | undefined): string | null {
    if (!header) return null;
    const prefix = `${PROMO_VISITOR_COOKIE}=`;
    const entry = header.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
    if (!entry) return null;
    try {
        return promoVisitorHashFromCookieValue(decodeURIComponent(entry.slice(prefix.length)));
    } catch {
        return null;
    }
}

export function promoDeviceKeyFromCookieHeader(header: string | null | undefined): string | null {
    if (!header) return null;
    const prefix = `${PROMO_DEVICE_COOKIE}=`;
    const entry = header.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
    if (!entry) return null;
    try {
        return decodeURIComponent(entry.slice(prefix.length)) || null;
    } catch {
        return null;
    }
}

export function isPromoActive(
    promo: { isActive: boolean; startAt: Date; endAt: Date },
    now = new Date()
): boolean {
    return promo.isActive && promo.startAt <= now && promo.endAt >= now;
}

export type PromoClaimResult =
    | { status: "CLAIMED"; alreadyClaimed: boolean }
    | { status: "DUPLICATE" }
    | { status: "NOT_FOUND" | "INACTIVE" };

export async function claimDailyPromo(input: {
    slug: string;
    visitorKeyHash: string;
    now?: Date;
}): Promise<PromoClaimResult> {
    const now = input.now ?? new Date();
    const quotaDate = promoQuotaDate(now);

    try {
        return await prisma.$transaction(async (tx) => {
            const promo = await tx.promoLanding.findUnique({
                where: { slug: input.slug },
            });

            if (!promo) return { status: "NOT_FOUND" };
            if (
                !isPromoActive(promo, now) ||
                promo.variantId === null ||
                promo.promoPrice === null
            ) {
                return { status: "INACTIVE" };
            }

            const priorClaim = await tx.promoClaim.findUnique({
                where: {
                    promoId_quotaDate_visitorKeyHash: {
                        promoId: promo.id,
                        quotaDate,
                        visitorKeyHash: input.visitorKeyHash,
                    },
                },
            });

            if (priorClaim) {
                return { status: "DUPLICATE" };
            }

            await tx.promoClaim.create({
                data: {
                    promoId: promo.id,
                    quotaDate,
                    visitorKeyHash: input.visitorKeyHash,
                },
            });

            return {
                status: "CLAIMED",
                alreadyClaimed: false,
            };
        });
    } catch (error) {
        // Concurrent requests from the same browser are idempotent.
        if ((error as { code?: string })?.code === "P2002") {
            const promo = await prisma.promoLanding.findUnique({
                where: { slug: input.slug },
                select: { id: true },
            });
            if (!promo) return { status: "NOT_FOUND" };
            const priorClaim = await prisma.promoClaim.findUnique({
                where: {
                    promoId_quotaDate_visitorKeyHash: {
                        promoId: promo.id,
                        quotaDate,
                        visitorKeyHash: input.visitorKeyHash,
                    },
                },
            });
            if (priorClaim) {
                return { status: "DUPLICATE" };
            }
        }
        throw error;
    }
}
