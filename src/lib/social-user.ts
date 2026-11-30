import prisma from "@/lib/prisma";

export const SOCIAL_PROVIDERS = ["google", "naver", "kakao"] as const;
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number];

export function isSocialProvider(value: unknown): value is SocialProvider {
    return typeof value === "string" && (SOCIAL_PROVIDERS as readonly string[]).includes(value);
}

/**
 * Finds the account for a verified social-login email, or creates one.
 * Social accounts are keyed by email, the same as Google/Naver have always been,
 * so a person who signs in with Kakao using the same email lands on the same account.
 */
export async function findOrCreateSocialUser(email: string, rawName: string | null | undefined) {
    const normalizedEmail = email.trim();
    const cleanName = (rawName || "사용자").replace(/\s/g, "") || "사용자";

    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });

    if (!existingUser) {
        const created = await prisma.user.create({
            data: {
                email: normalizedEmail,
                name: cleanName,
                password: null,
                emailVerified: new Date(),
                role: "USER",
            },
        });
        if (process.env.GA4_ENABLED === "true") {
            await import("@/lib/signup-analytics.server").then(module => module.markSignupComplete()).catch(() => {});
        }
        return created;
    }

    if (!existingUser.emailVerified) {
        return prisma.user.update({
            where: { email: normalizedEmail },
            data: { emailVerified: new Date() },
        });
    }
    return existingUser;
}
