import { withAuth } from 'next-auth/middleware';
import { NextResponse } from 'next/server';

export default withAuth(
  function middleware(req) {
    return NextResponse.next();
  },
  {
    callbacks: {
      authorized: ({ token, req }) => {
        const { pathname } = req.nextUrl;
        if (pathname === '/' || pathname === '/login' || pathname === '/registro' ||
            pathname.startsWith('/api/auth') || pathname.startsWith('/api/signup') ||
            pathname.startsWith('/api/public/') ||
            // Técnicos (avance de obra): entran con teléfono + PIN, su propia cookie (lib/tecnico-auth.ts).
            pathname === '/tecnico' || pathname.startsWith('/tecnico/') || pathname.startsWith('/api/tecnico/') ||
            // Los cron (GitHub Actions) se autentican con el header x-cron-secret en su propia ruta.
            pathname.startsWith('/api/cron/')) {
          return true;
        }
        return !!token;
      },
    },
  }
);

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.*|og-image.*|manifest.webmanifest|apple-touch-icon.*|pwa/|api/auth|api/signup|api/public/|api/cron/).*)'],
};
