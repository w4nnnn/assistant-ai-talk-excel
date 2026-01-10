import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";

export default withAuth(
    function middleware(request) {
        return NextResponse.next();
    },
    {
        callbacks: {
            authorized: ({ token, req }) => {
                const pathname = req.nextUrl.pathname;

                // Public routes yang tidak memerlukan auth
                if (
                    pathname.startsWith("/login") ||
                    pathname.startsWith("/api/auth") ||
                    pathname.startsWith("/_next") ||
                    pathname.includes(".")
                ) {
                    return true;
                }

                // Protected routes memerlukan token
                return !!token;
            },
        },
        pages: {
            signIn: "/login",
        },
    }
);

export const config = {
    matcher: [
        "/((?!api/auth|_next/static|_next/image|favicon.ico).*)",
    ],
};
