"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Compass, Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { GridwatchLogo } from "@/components/GridwatchMarks";
import { useGridwatch } from "@/context/GridwatchContext";

export default function LoginPage() {
  const router = useRouter();
  const { signIn, authSession, signOut } = useGridwatch();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const res = await signIn(email.trim(), password);
    setLoading(false);

    if (!res.ok) {
      setError(res.message || "Sign in failed. Verify your credentials.");
      return;
    }

    router.push("/");
  }

  return (
    <main className="flex min-h-dvh flex-col bg-[#F2F5F7] lg:flex-row">
      {/* Left Transit Operations Brief */}
      <section className="flex flex-col justify-between bg-[#152C35] p-8 text-white lg:w-[46%] lg:p-12">
        <div className="flex items-center gap-3">
          <GridwatchLogo size={38} />
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight">
              GRIDWATCH
            </h1>
            <p className="text-xs text-[#A6BCC6]">
              EV Charging Network Operations
            </p>
          </div>
        </div>

        <div className="my-10 max-w-md">
          <p className="font-display text-xs font-bold uppercase tracking-widest text-[#FFD43B]">
            Infrastructure Operations Console
          </p>
          <h2 className="mt-3 font-display text-3xl font-bold leading-tight sm:text-4xl">
            Keep the network moving.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[#D4DFE5]">
            Inspect charger availability on a live geographic map, triage
            maintenance tickets from fault report to resolution, and audit
            installed charging capacity across regions.
          </p>

          {/* Frictionless Demo Network Entry */}
          <div className="mt-7 rounded-md border border-[#2B4B59] bg-[#1C3742] p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#FFD43B]">
              Public Demonstration Mode
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#D4DFE5]">
              Explore the live network map, station availability, maintenance
              queue, and analytics immediately without credentials. Interactive
              changes stay isolated in your browser session.
            </p>
            <Link
              href="/"
              className="mt-3.5 inline-flex items-center gap-2 rounded-md bg-[#FFD43B] px-4 py-2 text-xs font-bold text-[#152C35] transition-colors hover:bg-[#F2C41F]"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              Explore demo network
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <p className="text-xs text-[#7A9099]">
          Designed and built by SiddSynth.
        </p>
      </section>

      {/* Right Sign In Form */}
      <section className="flex flex-1 items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md rounded-lg border border-[#D4DFE5] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#152C35]">
                Operator Sign In
              </h2>
              <p className="mt-1 text-xs text-[#4A626C]">
                Sign in with an operator account to persist database changes.
              </p>
            </div>
            <Lock className="h-5 w-5 text-[#4A626C]" aria-hidden="true" />
          </div>

          {authSession ? (
            <div className="mt-6 space-y-4 rounded-md border border-[#A7DCD6] bg-[#E5F4F2] p-4 text-xs text-[#005F56]">
              <div className="flex items-center gap-2 font-bold">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Signed in as {authSession.user.name || authSession.user.email} (
                {authSession.user.role})
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/"
                  className="rounded-md bg-[#152C35] px-3.5 py-2 font-semibold text-white hover:bg-[#22414E]"
                >
                  Open Network Workspace
                </Link>
                <button
                  type="button"
                  onClick={signOut}
                  className="rounded-md border border-[#007F73] bg-white px-3.5 py-2 font-semibold text-[#005F56]"
                >
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-semibold text-[#152C35]"
                >
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@evcompany.com"
                  className="mt-1.5 w-full rounded-md border border-[#B8C7D0] bg-white px-3.5 py-2.5 text-sm text-[#152C35] placeholder:text-[#7A9099]"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-[#152C35]"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full rounded-md border border-[#B8C7D0] bg-white px-3.5 py-2.5 pr-12 text-sm text-[#152C35] placeholder:text-[#7A9099]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#4A626C] hover:text-[#152C35]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-md border border-[#F0BABA] bg-[#FBEBEB] px-3 py-2.5 text-xs font-medium text-[#9E2B2B]"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-md bg-[#152C35] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#22414E] disabled:opacity-60"
              >
                {loading ? "Signing in..." : "Sign in"}
              </button>

              <div className="border-t border-[#E6ECEF] pt-4 text-center">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#152C35] underline decoration-[#B8C7D0] underline-offset-4 hover:decoration-[#152C35]"
                >
                  Continue to Demo Network without signing in
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
