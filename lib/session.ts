import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";

export async function getSession() {
    const session = await getServerSession(authOptions);
    return session;
}

export async function requireAuth() {
    const session = await getSession();
    if (!session) {
        return null;
    }
    return session;
}

export async function requireRole(allowedRoles: string[]) {
    const session = await getSession();
    if (!session) {
        return null;
    }

    const userRole = (session.user as { role?: string }).role || "user";
    if (!allowedRoles.includes(userRole)) {
        return null;
    }

    return session;
}
