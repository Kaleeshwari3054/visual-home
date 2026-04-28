import { useEffect, useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";

export default function Auth() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { document.title = "Sign in — RoomCraft Studio"; }, []);

  if (loading) return null;
  if (user) return <Navigate to="/projects" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email, password,
          options: {
            emailRedirectTo: `${window.location.origin}/projects`,
            data: { display_name: name || email.split("@")[0] },
          },
        });
        if (error) throw error;
        toast.success("Account created — check your email to confirm.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate("/projects");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen grid lg:grid-cols-2 bg-background">
      {/* Left brand panel */}
      <aside className="hidden lg:flex flex-col justify-between p-12 bg-gradient-surface border-r border-border relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-canvas-glow pointer-events-none" />
        <div className="relative flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-gradient-primary grid place-items-center shadow-glow">
            <Sparkles className="w-5 h-5 text-primary-foreground" />
          </div>
          <span className="text-lg font-semibold tracking-tight">RoomCraft Studio</span>
        </div>
        <div className="relative space-y-6">
          <h1 className="text-4xl font-semibold tracking-tight leading-tight">
            Design real rooms.<br />
            <span className="text-foreground-dim">Pixel by pixel.</span>
          </h1>
          <p className="text-foreground-dim max-w-md leading-relaxed">
            Upload a photo of your space, drag in furniture, fetch products from the web, and craft
            your perfect interior — all in a polished, real-time workspace.
          </p>
          <div className="flex gap-2">
            <span className="px-2.5 py-1 rounded-md surface-2 border border-border text-xs text-foreground-dim">Drag & drop</span>
            <span className="px-2.5 py-1 rounded-md surface-2 border border-border text-xs text-foreground-dim">URL fetch</span>
            <span className="px-2.5 py-1 rounded-md surface-2 border border-border text-xs text-foreground-dim">Auto-save</span>
          </div>
        </div>
        <div className="relative text-xs text-foreground-muted">© RoomCraft Studio</div>
      </aside>

      {/* Auth form */}
      <section className="flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-sm space-y-7">
          <div className="lg:hidden flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-gradient-primary grid place-items-center">
              <Sparkles className="w-4 h-4 text-primary-foreground" />
            </div>
            <span className="font-semibold">RoomCraft Studio</span>
          </div>
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">{mode === "signin" ? "Welcome back" : "Create your account"}</h2>
            <p className="text-sm text-foreground-dim mt-1">
              {mode === "signin" ? "Sign in to your design workspace." : "Start designing in seconds."}
            </p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === "signup" && (
              <div className="space-y-1.5">
                <Label htmlFor="name">Name</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Designer" />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@studio.com" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw">Password</Label>
              <Input id="pw" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            </div>
            <Button type="submit" disabled={busy} className="w-full bg-gradient-primary hover:opacity-95 shadow-glow">
              {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
            </Button>
          </form>

          <button
            type="button"
            onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
            className="text-sm text-foreground-dim hover:text-foreground transition-colors w-full text-center"
          >
            {mode === "signin" ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
          </button>
        </div>
      </section>
    </main>
  );
}
