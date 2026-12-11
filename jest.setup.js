process.env.NODE_ENV ||= "test";
process.env.DATABASE_URL ||= "postgresql://postgres:postgres@localhost:5432/postgres?schema=public";
process.env.JWT_SECRET_KEY ||= "test-secret";
process.env.JWT_REFRESH_SECRET_KEY ||= "test-refresh-secret";
process.env.JWT_PASSWORD_REDEFINITION_SECRET_KEY ||= "test-password-redefinition-secret";
process.env.BREVO_API_KEY ||= "test-brevo-api-key";
process.env.EMAIL_FROM ||= "noreply@example.com";
process.env.FRONTEND_PROD_URL ||= "https://example.com";
process.env.INTERNAL_TOKEN ||= "test-internal-token";
// Protege a suíte: o seed demonstrativo nunca deve rodar de verdade contra o banco
// de testes compartilhado só porque algum arquivo importou prisma/seed.ts.
process.env.ANATOQUIZUP_PRODUCTION ||= "true";
