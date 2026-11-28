import NextAuth from "next-auth";
import { authConfig } from "./auth.config";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import Naver from "next-auth/providers/naver";
import prisma from "@/lib/prisma";
import { checkCredentials } from "@/lib/credentials-auth";

export const { auth, handlers, signIn, signOut } = NextAuth({
    ...authConfig,
    session: {
        strategy: "jwt",
        maxAge: 3 * 60 * 60, // 3 hours in seconds
    },
    providers: [
        Google({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        }),
        Naver({
            clientId: process.env.NAVER_CLIENT_ID,
            clientSecret: process.env.NAVER_CLIENT_SECRET,
        }),
        Credentials({
            name: "Email",
            credentials: {
                email: { label: "Email", type: "email" },
                password: { label: "Password", type: "password" },
            },
            authorize: async (credentials) => {
                const email = credentials.email as string | undefined;
                const password = credentials.password as string | undefined;

                if (!email || !password) {
                    return null;
                }

                const credentialCheck = await checkCredentials(email, password);

                if (credentialCheck.isRateLimited) {
                    throw new Error("Too many attempts");
                }

                if (!credentialCheck.user) {
                    throw new Error("User not found");
                }

                if (!credentialCheck.isEmailVerified) {
                    throw new Error("Email not verified");
                }

                if (!credentialCheck.hasPassword) {
                    throw new Error("Social login user");
                }

                if (!credentialCheck.isPasswordValid) {
                    throw new Error("Invalid password");
                }

                return credentialCheck.user;
            },
        }),
    ],
    callbacks: {
        ...authConfig.callbacks,
        async signIn({ user, account }) {
            if (account?.provider === "google" || account?.provider === "naver") {
                if (!user.email) return false;

                const rawName = user.name || "사용자";
                const cleanName = rawName.replace(/\s/g, '');

                const existingUser = await prisma.user.findUnique({
                    where: { email: user.email }
                });

                if (!existingUser) {
                    await prisma.user.create({
                        data: {
                            email: user.email,
                            name: cleanName,
                            password: null,
                            emailVerified: new Date(),
                            role: "USER"
                        }
                    });
                    if (process.env.GA4_ENABLED === "true") {
                        await import("@/lib/signup-analytics.server").then(module => module.markSignupComplete()).catch(() => {});
                    }
                } else {
                    if (!existingUser.emailVerified) {
                        await prisma.user.update({
                            where: { email: user.email },
                            data: { emailVerified: new Date() }
                        });
                    }
                }
            }
            return true;
        },
        async session({ session, token }) {
            if (token.sub && session.user) {
                session.user.id = token.sub;
                session.user.role = token.role as string;
                session.user.provider = token.provider as string || "credentials";
            }
            return session;
        },
        async jwt({ token, user, account }) {
            if (user) {
                token.provider = account?.provider || "credentials";
                if (account && (account.provider === "google" || account.provider === "naver")) {
                    const dbUser = await prisma.user.findUnique({
                        where: { email: user.email! }
                    });
                    if (dbUser) {
                        token.sub = dbUser.id;
                        token.id = dbUser.id;
                        token.role = dbUser.role;
                    }
                } else {
                    token.sub = user.id;
                    token.id = user.id;
                    token.role = (user as any).role;
                }
            }
            // Never trust client session data or a stale signed role claim.
            // Recheck persisted authority on every session read, including demotion.
            if (!token.sub) return null;
            const currentUser = await prisma.user.findUnique({
                where: { id: token.sub }, select: { role: true },
            });
            if (!currentUser) return null;
            token.role = currentUser.role;
            return token;
        },
    },
    secret: process.env.AUTH_SECRET,
    trustHost: true
});

