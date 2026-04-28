import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Plus, Sparkles, MoreHorizontal, Edit2, Copy, Trash2, LogOut, FolderOpen } from "lucide-react";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { formatDistanceToNow } from "@/lib/format";

interface Project {
  id: string; name: string; updated_at: string; created_at: string;
}

export default function Projects() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  useEffect(() => { document.title = "My Projects — RoomCraft Studio"; }, []);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("projects")
      .select("id,name,updated_at,created_at")
      .order("updated_at", { ascending: false });
    if (error) toast.error(error.message);
    else setProjects(data ?? []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const createProject = async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("projects")
      .insert({ user_id: user.id, name: "Untitled Project" })
      .select().single();
    if (error || !data) { toast.error(error?.message ?? "Failed"); return; }
    // Create the room row
    await supabase.from("rooms").insert({ project_id: data.id });
    navigate(`/editor/${data.id}`);
  };

  const duplicate = async (p: Project) => {
    if (!user) return;
    const { data: newProject, error } = await supabase
      .from("projects")
      .insert({ user_id: user.id, name: `${p.name} (copy)` })
      .select().single();
    if (error || !newProject) { toast.error(error?.message ?? "Failed"); return; }
    const { data: room } = await supabase.from("rooms").select("*").eq("project_id", p.id).single();
    if (room) {
      const { id: _i, project_id: _p, created_at: _c, updated_at: _u, ...rest } = room;
      await supabase.from("rooms").insert({ ...rest, project_id: newProject.id });
    }
    const { data: items } = await supabase.from("placed_items").select("*").eq("project_id", p.id);
    if (items?.length) {
      await supabase.from("placed_items").insert(items.map((it) => {
        const { id: _i, project_id: _p, created_at: _c, updated_at: _u, ...rest } = it;
        return { ...rest, project_id: newProject.id };
      }));
    }
    toast.success("Project duplicated");
    load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this project? This cannot be undone.")) return;
    const { error } = await supabase.from("projects").delete().eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("Deleted"); load(); }
  };

  const saveRename = async (id: string) => {
    const name = renameValue.trim() || "Untitled Project";
    await supabase.from("projects").update({ name }).eq("id", id);
    setRenaming(null);
    load();
  };

  return (
    <main className="min-h-screen bg-background">
      {/* Top bar */}
      <header className="h-14 border-b border-border surface-1 flex items-center justify-between px-5">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-gradient-primary grid place-items-center">
            <Sparkles className="w-4 h-4 text-primary-foreground" />
          </div>
          <span className="font-semibold tracking-tight">RoomCraft Studio</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-foreground-dim hidden sm:inline">{user?.email}</span>
          <Button variant="ghost" size="sm" onClick={() => signOut()}>
            <LogOut className="w-4 h-4 mr-1.5" /> Sign out
          </Button>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-6 py-10">
        <div className="flex items-end justify-between mb-8">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">My Projects</h1>
            <p className="text-foreground-dim mt-1.5 text-sm">Continue designing or start something new.</p>
          </div>
          <Button onClick={createProject} className="bg-gradient-primary hover:opacity-95 shadow-glow">
            <Plus className="w-4 h-4 mr-1.5" /> New Project
          </Button>
        </div>

        {loading ? (
          <div className="text-foreground-muted text-sm">Loading…</div>
        ) : projects.length === 0 ? (
          <div className="panel rounded-xl p-12 grid place-items-center text-center">
            <div className="w-14 h-14 rounded-full surface-2 grid place-items-center mb-4 border border-border">
              <FolderOpen className="w-6 h-6 text-foreground-dim" />
            </div>
            <h3 className="font-semibold mb-1">No projects yet</h3>
            <p className="text-foreground-dim text-sm mb-5">Create your first design project to get started.</p>
            <Button onClick={createProject} className="bg-gradient-primary shadow-glow">
              <Plus className="w-4 h-4 mr-1.5" /> Create Project
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((p) => (
              <div key={p.id} className="tile rounded-xl overflow-hidden group cursor-pointer" onClick={() => navigate(`/editor/${p.id}`)}>
                <div className="aspect-[4/3] surface-3 bg-gradient-canvas-glow grid place-items-center relative">
                  <div className="grid-bg absolute inset-0 opacity-[0.06]" />
                  <Sparkles className="w-7 h-7 text-foreground-muted relative" />
                </div>
                <div className="p-4 flex items-start justify-between gap-2 border-t border-border">
                  <div className="min-w-0">
                    {renaming === p.id ? (
                      <Input
                        autoFocus value={renameValue}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onBlur={() => saveRename(p.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveRename(p.id);
                          if (e.key === "Escape") setRenaming(null);
                        }}
                        className="h-7 text-sm"
                      />
                    ) : (
                      <div className="font-medium truncate">{p.name}</div>
                    )}
                    <div className="text-xs text-foreground-muted mt-0.5">Edited {formatDistanceToNow(p.updated_at)}</div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="p-1.5 rounded-md hover:surface-3 text-foreground-muted opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={(e) => e.stopPropagation()}>
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenuItem onClick={() => { setRenaming(p.id); setRenameValue(p.name); }}>
                        <Edit2 className="w-3.5 h-3.5 mr-2" /> Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => duplicate(p)}>
                        <Copy className="w-3.5 h-3.5 mr-2" /> Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => remove(p.id)} className="text-destructive">
                        <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
