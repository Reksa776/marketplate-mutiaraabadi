import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    const session = await auth();
    if (!session?.user?.id) {
        return NextResponse.json({ success: false, message: "Silakan login terlebih dahulu." }, { status: 401 });
    }
    if (session.user.role !== "ADMIN") {
        return NextResponse.json({ success: false, message: "Akses ditolak." }, { status: 403 });
    }

    try {
        const url = new URL(request.url);
        const page = Math.max(1, Math.min(10000, Number(url.searchParams.get("page")) || 1));
        const pageSize = 25;
        const query = (url.searchParams.get("q") ?? "").trim().slice(0, 120);

        let orderIds: number[] | null = null;
        let promoIds: number[] | null = null;
        if (query) {
            const [orders, promos] = await Promise.all([
                prisma.order.findMany({
                    where: {
                        OR: [
                            { recipientName: { contains: query } },
                            { phone: { contains: query } },
                            { address: { contains: query } },
                            { clientIp: { contains: query } },
                            { clientUserAgent: { contains: query } },
                        ],
                    },
                    select: { id: true },
                    take: 5000,
                }),
                prisma.promoLanding.findMany({
                    where: { OR: [{ title: { contains: query } }, { slug: { contains: query } }] },
                    select: { id: true },
                    take: 500,
                }),
            ]);
            orderIds = orders.map((order) => order.id);
            promoIds = promos.map((promo) => promo.id);
            if (orderIds.length === 0 && promoIds.length === 0) {
                return NextResponse.json({ success: true, data: [], pagination: { page, pageSize, total: 0 } }, { headers: { "Cache-Control": "no-store, private" } });
            }
        }

        const where = {
            checkoutOrderId: { not: null },
            ...(query ? {
                OR: [
                    ...(orderIds?.length ? [{ checkoutOrderId: { in: orderIds } }] : []),
                    ...(promoIds?.length ? [{ promoId: { in: promoIds } }] : []),
                ],
            } : {}),
        };
        const [total, claims] = await Promise.all([
            prisma.promoClaim.count({ where }),
            prisma.promoClaim.findMany({
                where,
                orderBy: [{ claimedAt: "desc" }, { id: "desc" }],
                skip: (page - 1) * pageSize,
                take: pageSize,
                select: {
                    id: true,
                    promoId: true,
                    quotaDate: true,
                    claimedAt: true,
                    checkoutOrderId: true,
                    deviceKeyHash: true,
                    promo: { select: { title: true, slug: true } },
                },
            }),
        ]);

        const orderIdsForPage = claims
            .map((claim) => claim.checkoutOrderId)
            .filter((id): id is number => id !== null);
        const orders = orderIdsForPage.length
            ? await prisma.order.findMany({
                  where: { id: { in: orderIdsForPage } },
                  select: {
                      id: true,
                      orderNumber: true,
                      recipientName: true,
                      phone: true,
                      address: true,
                      province: true,
                      city: true,
                      district: true,
                      postalCode: true,
                      clientIp: true,
                      clientUserAgent: true,
                      createdAt: true,
                      total: true,
                      paymentMethod: true,
                      paymentStatus: true,
                      status: true,
                  },
              })
            : [];
        const orderById = new Map(orders.map((order) => [order.id, order]));

        return NextResponse.json({
            success: true,
            data: claims.map((claim) => ({
                id: claim.id,
                promo: claim.promo,
                claimedAt: claim.claimedAt.toISOString(),
                quotaDate: claim.quotaDate.toISOString().slice(0, 10),
                deviceKey: claim.deviceKeyHash?.slice(0, 12) ?? null,
                order: claim.checkoutOrderId ? orderById.get(claim.checkoutOrderId) ?? null : null,
            })),
            pagination: { page, pageSize, total },
        }, { headers: { "Cache-Control": "no-store, private" } });
    } catch (error) {
        console.error("LIST PROMO REDEMPTIONS ERROR:", error);
        return NextResponse.json({ success: false, message: "Gagal memuat riwayat penukaran promo." }, { status: 500 });
    }
}
