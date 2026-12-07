import NextAuth from 'next-auth';
import Discord from 'next-auth/providers/discord';
import { PrismaAdapter } from '@auth/prisma-adapter';
import { prisma } from '@/lib/prisma';

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  trustHost: true,
  providers: [
    Discord({
      clientId: process.env.DISCORD_CLIENT_ID!,
      clientSecret: process.env.DISCORD_CLIENT_SECRET!,
      // Discord returns RFC 9207 `iss=https://discord.com` on OAuth2 callbacks;
      // without setting issuer here, @auth/core falls back to https://authjs.dev and rejects the callback.
      issuer: 'https://discord.com',
    }),
  ],
  callbacks: {
    async session({ session, user }) {
      // Attach database user id & KRTrade profile fields to session
      if (session.user && user) {
        session.user.id = user.id;
        const adapterUser = user as typeof user & {
          username?: string | null;
          tradingStyle?: string | null;
          initialBalance?: number | null;
          accountCurrency?: string | null;
          bio?: string | null;
          isOnboarded?: boolean;
        };

        // PrismaAdapter already returns the DB User record; only fallback to DB query if fields are missing
        if (adapterUser.isOnboarded !== undefined) {
          session.user.username = adapterUser.username ?? undefined;
          session.user.tradingStyle = adapterUser.tradingStyle ?? 'Scalping';
          session.user.initialBalance = adapterUser.initialBalance ?? 10000;
          session.user.accountCurrency = adapterUser.accountCurrency ?? 'USD';
          session.user.bio = adapterUser.bio ?? '';
          session.user.isOnboarded = adapterUser.isOnboarded;
        } else {
          const dbUser = await prisma.user.findUnique({
            where: { id: user.id },
            select: {
              username: true,
              tradingStyle: true,
              initialBalance: true,
              accountCurrency: true,
              bio: true,
              isOnboarded: true,
            },
          });
          if (dbUser) {
            session.user.username = dbUser.username ?? undefined;
            session.user.tradingStyle = dbUser.tradingStyle ?? 'Scalping';
            session.user.initialBalance = dbUser.initialBalance ?? 10000;
            session.user.accountCurrency = dbUser.accountCurrency ?? 'USD';
            session.user.bio = dbUser.bio ?? '';
            session.user.isOnboarded = dbUser.isOnboarded ?? false;
          }
        }
      }
      return session;
    },
  },
  pages: {
    signIn: '/auth',
    error: '/auth',
  },
  secret: process.env.NEXTAUTH_SECRET,
});
