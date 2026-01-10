import NextAuth, { AuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import { user, account } from "@/lib/db/schema";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";

export const authOptions: AuthOptions = {
    secret: process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET,
    session: {
        strategy: "jwt",
    },
    pages: {
        signIn: "/login",
    },
    providers: [
        CredentialsProvider({
            name: "credentials",
            credentials: {
                username: { label: "Username", type: "text" },
                password: { label: "Password", type: "password" },
            },
            async authorize(credentials) {
                if (!credentials?.username || !credentials?.password) {
                    return null;
                }

                const username = credentials.username;
                const password = credentials.password;

                // Find user by username only
                const users = await db
                    .select()
                    .from(user)
                    .where(eq(user.username, username))
                    .limit(1);

                if (users.length === 0) {
                    return null;
                }

                const foundUser = users[0];

                // Get account with password
                const accounts = await db
                    .select()
                    .from(account)
                    .where(eq(account.userId, foundUser.id))
                    .limit(1);

                if (accounts.length === 0 || !accounts[0].password) {
                    return null;
                }

                const isPasswordValid = await bcrypt.compare(
                    password,
                    accounts[0].password
                );

                if (!isPasswordValid) {
                    return null;
                }

                // Check if user is banned
                if (foundUser.banned) {
                    return null;
                }

                return {
                    id: foundUser.id,
                    name: foundUser.name,
                    email: foundUser.email,
                    image: foundUser.image ?? undefined,
                    role: foundUser.role || "user",
                    username: foundUser.username ?? undefined,
                };
            },
        }),
    ],
    callbacks: {
        async jwt({ token, user }) {
            if (user) {
                token.id = user.id;
                token.role = (user as { role?: string }).role || "user";
                token.username = (user as { username?: string }).username;
            }
            return token;
        },
        async session({ session, token }) {
            if (session.user) {
                (session.user as { id: string }).id = token.id as string;
                (session.user as { role: string }).role = token.role as string;
                (session.user as { username?: string }).username = token.username as string;
            }
            return session;
        },
    },
};

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
