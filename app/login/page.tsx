import LoginForm from "@/components/login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <LoginForm
        notice={
          error === "no-role"
            ? "Your account has no role yet. Ask the admin to assign you one."
            : undefined
        }
      />
    </main>
  );
} 
