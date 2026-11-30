import NextAuth from "next-auth";
import { authConfig } from "./auth.config";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import Naver from "next-auth/providers/naver";
import Kakao from "next-auth/providers/kakao";
import prisma from "@/lib/prisma";
import { checkCredentials } from "@/lib/credentials-auth";
import { findOrCreateSocialUser, isSocialProvider } from "@/lib/social-user";

const kakaoClientSecret = process.env.KAKAO_CLIENT_SECRET?.trim() || undefined;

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
        Kakao({
            // REST API key of the Kakao developer app.
            clientId: process.env.KAKAO_CLIENT_ID,
            // Kakao client secret ([앱] > [플랫폼 키] > REST API 키 > 클라이언트 시크릿).
            // It is optional in Kakao: when it is not set here, send no secret at all
            // instead of letting the token request crash on an undefined secret.
            ...(kakaoClientSecret
                ? { clientSecret: kakaoClientSecret }
                : { client: { token_endpoint_auth_method: "none" as const } }),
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
        async signIn({ user, account, profile }) {
            if (isSocialProvider(account?.provider)) {
                if (!user.email) {
                    return account?.provider === "kakao" ? "/login?error=KakaoEmailRequired" : false;
                }
                if (account?.provider === "kakao") {
                    // Accounts are linked by email, so only accept an email Kakao has verified.
                    const kakaoAccount = (profile as { kakao_account?: { is_email_verified?: boolean; is_email_valid?: boolean } } | undefined)?.kakao_account;
                    if (kakaoAccount?.is_email_verified !== true || kakaoAccount?.is_email_valid !== true) {
                        return "/login?error=KakaoEmailRequired";
                    }
                }
                await findOrCreateSocialUser(user.email, user.name);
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
                if (account && isSocialProvider(account.provider)) {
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

