"use server";

import { db } from "@/lib/db";
import { user, account } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { getSession } from "@/lib/session";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";

export type UserData = {
    id: string;
    name: string;
    username: string;
    role: string | null;
    createdAt: Date;
};

/**
 * Get all users
 */
export async function getUsers() {
    try {
        const session = await getSession();
        if (!session?.user) {
            return { success: false, error: "Unauthorized" };
        }

        // Only superadmin can view users
        if ((session.user as { role?: string }).role !== "superadmin") {
            return { success: false, error: "Hanya superadmin yang bisa melihat daftar user" };
        }

        const users = await db
            .select({
                id: user.id,
                name: user.name,
                username: user.username,
                role: user.role,
                createdAt: user.createdAt,
            })
            .from(user)
            .orderBy(user.createdAt);

        return { success: true, data: users as UserData[] };
    } catch (error) {
        console.error("Error getting users:", error);
        return { success: false, error: "Gagal mengambil data user" };
    }
}

export type CreateUserInput = {
    username: string;
    password: string;
    name: string;
    role: string;
};

/**
 * Create a new user
 */
export async function createUser(input: CreateUserInput) {
    try {
        const session = await getSession();
        if (!session?.user) {
            return { success: false, error: "Unauthorized" };
        }

        // Only superadmin can create users
        if ((session.user as { role?: string }).role !== "superadmin") {
            return { success: false, error: "Hanya superadmin yang bisa membuat user" };
        }

        // Validate input
        if (!input.username || input.username.length < 3) {
            return { success: false, error: "Username minimal 3 karakter" };
        }
        if (!input.password || input.password.length < 6) {
            return { success: false, error: "Password minimal 6 karakter" };
        }

        // Check if username already exists
        const existingUser = await db
            .select()
            .from(user)
            .where(eq(user.username, input.username))
            .limit(1);

        if (existingUser.length > 0) {
            return { success: false, error: "Username sudah digunakan" };
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(input.password, 10);
        const userId = randomUUID();
        const accountId = randomUUID();

        // Create user directly in database
        await db.insert(user).values({
            id: userId,
            name: input.name,
            username: input.username,
            role: input.role,
            createdAt: new Date(),
            updatedAt: new Date(),
        });

        // Create account with password
        await db.insert(account).values({
            id: accountId,
            userId: userId,
            password: hashedPassword,
            createdAt: new Date(),
            updatedAt: new Date(),
        });

        revalidatePath("/");
        return { success: true, data: { id: userId, name: input.name, username: input.username } };
    } catch (error) {
        console.error("Error creating user:", error);
        return { success: false, error: "Gagal membuat user" };
    }
}

export type UpdateUserInput = {
    name?: string;
    username?: string;
    password?: string;
    role?: string;
};

/**
 * Update a user
 */
export async function updateUser(userId: string, input: UpdateUserInput) {
    try {
        const session = await getSession();
        if (!session?.user) {
            return { success: false, error: "Unauthorized" };
        }

        // Only superadmin can update users
        if ((session.user as { role?: string }).role !== "superadmin") {
            return { success: false, error: "Hanya superadmin yang bisa mengubah user" };
        }

        // Prevent superadmin from demoting themselves
        if (userId === (session.user as { id: string }).id && input.role && input.role !== "superadmin") {
            return { success: false, error: "Anda tidak bisa menurunkan role diri sendiri" };
        }

        // Check if new username already exists (if changing username)
        if (input.username) {
            const existingUser = await db
                .select()
                .from(user)
                .where(eq(user.username, input.username))
                .limit(1);

            if (existingUser.length > 0 && existingUser[0].id !== userId) {
                return { success: false, error: "Username sudah digunakan" };
            }
        }

        // Update user data
        const updateData: Record<string, unknown> = { updatedAt: new Date() };
        if (input.name) updateData.name = input.name;
        if (input.username) updateData.username = input.username;
        if (input.role) updateData.role = input.role;

        await db.update(user).set(updateData).where(eq(user.id, userId));

        // Update password if provided
        if (input.password && input.password.length >= 6) {
            const hashedPassword = await bcrypt.hash(input.password, 10);
            await db
                .update(account)
                .set({ password: hashedPassword, updatedAt: new Date() })
                .where(eq(account.userId, userId));
        }

        revalidatePath("/");
        return { success: true };
    } catch (error) {
        console.error("Error updating user:", error);
        return { success: false, error: "Gagal memperbarui user" };
    }
}

/**
 * Delete a user
 */
export async function deleteUser(userId: string) {
    try {
        const session = await getSession();
        if (!session?.user) {
            return { success: false, error: "Unauthorized" };
        }

        // Only superadmin can delete users
        if ((session.user as { role?: string }).role !== "superadmin") {
            return { success: false, error: "Hanya superadmin yang bisa menghapus user" };
        }

        // Prevent superadmin from deleting themselves
        if (userId === (session.user as { id: string }).id) {
            return { success: false, error: "Anda tidak bisa menghapus akun sendiri" };
        }

        await db.delete(user).where(eq(user.id, userId));

        revalidatePath("/");
        return { success: true };
    } catch (error) {
        console.error("Error deleting user:", error);
        return { success: false, error: "Gagal menghapus user" };
    }
}

export type UpdateOwnProfileInput = {
    name?: string;
    username?: string;
    password?: string;
};

/**
 * Update own profile (name, username, and/or password)
 */
export async function updateOwnProfile(input: UpdateOwnProfileInput) {
    try {
        const session = await getSession();
        if (!session?.user) {
            return { success: false, error: "Unauthorized" };
        }

        const userId = (session.user as { id: string }).id;

        // Check if new username already exists (if changing username)
        if (input.username) {
            const existingUser = await db
                .select()
                .from(user)
                .where(eq(user.username, input.username))
                .limit(1);

            if (existingUser.length > 0 && existingUser[0].id !== userId) {
                return { success: false, error: "Username sudah digunakan" };
            }
        }

        // Update user data if name or username provided
        const updateData: Record<string, unknown> = {};
        if (input.name) updateData.name = input.name;
        if (input.username) updateData.username = input.username;

        if (Object.keys(updateData).length > 0) {
            updateData.updatedAt = new Date();
            await db
                .update(user)
                .set(updateData)
                .where(eq(user.id, userId));
        }

        // Update password if provided
        if (input.password && input.password.length >= 6) {
            const hashedPassword = await bcrypt.hash(input.password, 10);

            await db
                .update(account)
                .set({ password: hashedPassword, updatedAt: new Date() })
                .where(eq(account.userId, userId));
        }

        revalidatePath("/");
        return { success: true };
    } catch (error) {
        console.error("Error updating own profile:", error);
        return { success: false, error: "Gagal memperbarui profil" };
    }
}
