/**
 * ==========================================
 * WHATSAPP CONNECT ENDPOINT
 * ==========================================
 *
 * POST /api/admin/whatsapp/connect
 *
 * Initiates WhatsApp connection.
 * If session exists, reconnects.
 * If no session, waits for QR pairing.
 *
 * Response:
 * - message: status message
 * - status: current connection status
 */

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getWhatsAppService } from "@/lib/whatsapp/service";

export async function POST(request: Request) {
    try {
        // ==========================================
        // AUTH CHECK
        // ==========================================
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Unauthorized.",
                },
                { status: 401 }
            );
        }

        if (session.user.role !== "ADMIN") {
            return NextResponse.json(
                {
                    success: false,
                    message: "Akses ditolak.",
                },
                { status: 403 }
            );
        }

        // ==========================================
        // CONNECT
        // ==========================================
        const service = getWhatsAppService();
        const currentStatus = service.getStatus();
        const freshQr = new URL(request.url).searchParams.get("freshQr") === "1";

        if (
            currentStatus.status === "CONNECTED" && !freshQr
        ) {
            return NextResponse.json({
                success: true,
                message:
                    "WhatsApp sudah terhubung.",
                data: {
                    status: currentStatus.status,
                    phoneNumber:
                        currentStatus.phoneNumber,
                },
            });
        }

        if (freshQr) {
            await service.connectWithFreshQr();
        } else {
            // Initiate a regular connection without holding the request open.
            service.connect().catch((err) => {
                console.error("[WHATSAPP] Connect error:", err);
            });
        }

        // Return immediately
        const status = service.getStatus();
        return NextResponse.json({
            success: true,
            message: freshQr
                ? "Pairing QR baru sedang disiapkan."
                : "WhatsApp connection started",
            data: {
                status: status.status,
            },
        });
    } catch (error) {
        console.error(
            "POST WHATSAPP CONNECT ERROR:",
            error
        );

        return NextResponse.json(
            {
                success: false,
                message:
                    "Gagal menghubungkan WhatsApp.",
            },
            { status: 500 }
        );
    }
}
