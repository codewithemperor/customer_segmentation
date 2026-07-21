"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Card, Button, Separator, Label, Input, TextField } from "@heroui/react";
import { Users, Mail, Lock, Loader2, AlertCircle } from "lucide-react";

export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@segment.local");
  const [password, setPassword] = useState("password123");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });

    setLoading(false);

    if (res?.error) {
      setError("Invalid email or password.");
      return;
    }
    router.refresh();
    router.replace("/");
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-content1 px-4 py-8">
      <Card className="w-full max-w-md shadow-xl">
        <Card.Header className="flex flex-col items-center gap-2 pt-8 pb-2 px-6">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <Users className="h-7 w-7" />
          </div>
          <Card.Title className="text-2xl font-semibold mt-2">
            Customer Segmentation System
          </Card.Title>
          <Card.Description className="text-sm text-default-500">
            Sign in to analyze and segment your customers
          </Card.Description>
        </Card.Header>
        <Card.Content className="px-6 pb-8 pt-4">
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <TextField className="flex flex-col gap-1.5">
              <Label className="text-sm font-medium text-default-700">Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-default-400 pointer-events-none z-10" />
                <Input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full pl-10"
                />
              </div>
            </TextField>

            <TextField className="flex flex-col gap-1.5">
              <Label className="text-sm font-medium text-default-700">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-default-400 pointer-events-none z-10" />
                <Input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full pl-10"
                />
              </div>
            </TextField>

            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Button
              type="submit"
              color="primary"
              size="lg"
              className="mt-2 font-medium"
              isDisabled={loading}
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Sign in"
              )}
            </Button>
          </form>

          <Separator className="my-6" />

          <div className="rounded-lg bg-default-100 px-4 py-3 text-sm text-default-600">
            <p className="font-medium text-default-700 mb-1">Demo credentials</p>
            <p>
              Email:{" "}
              <code className="text-primary font-mono">admin@segment.local</code>
            </p>
            <p>
              Password:{" "}
              <code className="text-primary font-mono">password123</code>
            </p>
          </div>

          <p className="mt-6 text-center text-xs text-default-400">
            Academic project · Built with Next.js, HeroUI &amp; TypeScript
          </p>
        </Card.Content>
      </Card>
    </div>
  );
}
