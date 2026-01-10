import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username, admin } from "better-auth/plugins";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { existsSync, mkdirSync } from "fs";
import { dirname } from "path";
import * as schema from "../auth-schema";

// Setup database path dari environment variable
const dbPath = process.env.DATABASE_URL || "./data/local.db";
const dir = dirname(dbPath);
if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
}

// Create separate database instance for auth
const sqlite = new Database(dbPath);
const authDb = drizzle(sqlite, { schema });

// Get base URL from environment
const baseURL = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

export const auth = betterAuth({
    baseURL,
    database: drizzleAdapter(authDb, {
        provider: "sqlite",
        schema: schema,
    }),
    trustedOrigins: [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        baseURL,
        process.env.NEXT_PUBLIC_APP_URL,
        process.env.BETTER_AUTH_URL,
    ].filter((origin): origin is string => Boolean(origin)),
    emailAndPassword: {
        enabled: true,
        minPasswordLength: 6,
    },
    plugins: [
        username(),
        admin({
            defaultRole: "user",
        }),
    ],
    user: {
        additionalFields: {
            // Custom role field untuk support superadmin
            role: {
                type: "string",
                required: false,
                defaultValue: "user",
            },
        },
    },
    advanced: {
        // Mengizinkan request dari origin yang berbeda
        crossSubDomainCookies: {
            enabled: false,
        },
        // Enable secure cookies for HTTPS in production
        useSecureCookies: baseURL.startsWith("https://"),
    },
});

export type Session = typeof auth.$Infer.Session;
export type User = typeof auth.$Infer.Session["user"];
