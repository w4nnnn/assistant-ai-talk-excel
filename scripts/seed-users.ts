/**
 * Script untuk membuat default users (1 user per role)
 * Jalankan dengan: npx tsx scripts/seed-users.ts
 * 
 * Akan membuat:
 *   - superadmin (role: superadmin)
 *   - admin (role: admin)  
 *   - user (role: user)
 */

import "dotenv/config";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { user, account } from "../auth-schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { randomUUID, randomBytes } from "crypto";
import { mkdirSync, existsSync } from "fs";
import { dirname } from "path";

const USERS_TO_CREATE = [
    { username: "superadmin", role: "superadmin" },
    { username: "admin", role: "admin" },
    { username: "user", role: "user" },
];

// Generate random password (8 chars alphanumeric)
function generatePassword(): string {
    return randomBytes(4).toString("hex");
}

async function main() {
    console.log("\n🔧 Seed Users Script");
    console.log("====================\n");

    // Setup database
    const dbPath = process.env.DATABASE_URL || "./data/local.db";
    console.log(`📂 Database path: ${dbPath}\n`);

    // Create directory if it doesn't exist
    const dir = dirname(dbPath);
    if (dir !== "." && !existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
        console.log(`📁 Created directory: ${dir}\n`);
    }

    const sqlite = new Database(dbPath);
    const db = drizzle(sqlite);

    const createdUsers: Array<{ username: string; password: string; role: string }> = [];

    try {
        for (const userData of USERS_TO_CREATE) {
            // Check if user already exists
            const existingUser = await db
                .select()
                .from(user)
                .where(eq(user.username, userData.username))
                .limit(1);

            if (existingUser.length > 0) {
                console.log(`⏭️  User "${userData.username}" sudah ada, dilewati`);
                continue;
            }

            // Generate password and IDs
            const password = generatePassword();
            const userId = randomUUID();
            const accountId = randomUUID();
            const hashedPassword = await bcrypt.hash(password, 10);

            // Create user
            await db.insert(user).values({
                id: userId,
                name: userData.username,
                username: userData.username,
                displayUsername: userData.username,
                role: userData.role,
                emailVerified: false,
                createdAt: new Date(),
                updatedAt: new Date(),
            });

            // Create account with password
            await db.insert(account).values({
                id: accountId,
                accountId: userId,
                providerId: "credential",
                userId: userId,
                password: hashedPassword,
                createdAt: new Date(),
                updatedAt: new Date(),
            });

            createdUsers.push({
                username: userData.username,
                password: password,
                role: userData.role,
            });

            console.log(`✅ Created: ${userData.username} (${userData.role})`);
        }

        // Print summary
        if (createdUsers.length > 0) {
            console.log("\n" + "=".repeat(50));
            console.log("📋 DAFTAR USER YANG DIBUAT:");
            console.log("=".repeat(50));
            console.log("");
            console.log("| Username    | Password | Role       |");
            console.log("|-------------|----------|------------|");
            for (const u of createdUsers) {
                console.log(`| ${u.username.padEnd(11)} | ${u.password.padEnd(8)} | ${u.role.padEnd(10)} |`);
            }
            console.log("");
            console.log("⚠️  SIMPAN PASSWORD DI ATAS! Tidak dapat ditampilkan lagi.");
            console.log("");
        } else {
            console.log("\n✅ Semua user sudah ada di database.");
        }

    } catch (error) {
        console.error("\n❌ Error:", error);
        process.exit(1);
    } finally {
        sqlite.close();
    }
}

main();
