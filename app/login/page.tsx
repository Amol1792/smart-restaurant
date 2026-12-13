import LoginForm from "@/components/login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; msg?: string }> }) {
  const { error, msg } = await searchParams;
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <LoginForm
        notice={
          error === "no-role"
            ? "Your account has no role yet. Ask the admin to assign you one."
            : error === "db"
              ? `Database problem: ${msg ?? "unknown"}. Check that supabase/schema.sql and migration_v2.sql were run.`
              : undefined
        }
      />
    </main>
  );
}
