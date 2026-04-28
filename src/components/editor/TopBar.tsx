import { useState } from "react";
import { ArrowLeft, Sparkles, Share2, Save, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProjectData } from "@/lib/editor-types";
import { toast } from "sonner";

type Tab = "design" | "3d" | "materials" | "export";
const TABS: { id: Tab; label: string }[] = [
  { id: "design", label: "Design" },
  { id: "3d", label: "3D View" },
  { id: "materials", label: "Materials" },
  { id: "export", label: "Export" },
];

interface Props {
  project: ProjectData;
  tab: Tab;
  onTabChange: (t: Tab) => void;
  onRename: (name: string) => void;
  onBack: () => void;
  saveStatus: "idle" | "saving" | "saved";
  itemCount: number;
}

export function TopBar({ project, tab, onTabChange, onRename, onBack, saveStatus }: Props) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(project.name);

  const commit = () => {
    const next = val.trim() || "Untitled Project";
    onRename(next);
    setVal(next);
    setEditing(false);
  };

  return (
    <header className="h-14 border-b border-border surface-1 flex items-center px-4 gap-4 shrink-0">
      <button onClick={onBack} className="p-1.5 rounded-md hover:surface-3 text-foreground-dim transition-colors" aria-label="Back to projects">
        <ArrowLeft className="w-4 h-4" />
      </button>

      <div className="flex items-center gap-2 min-w-0">
        <div className="w-7 h-7 rounded-md bg-gradient-primary grid place-items-center shrink-0">
          <Sparkles className="w-4 h-4 text-primary-foreground" />
        </div>
        <span className="font-semibold tracking-tight whitespace-nowrap">RoomCraft Studio</span>
        <span className="text-foreground-muted mx-1">/</span>
        {editing ? (
          <Input
            autoFocus value={val}
            onChange={(e) => setVal(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") { setVal(project.name); setEditing(false); } }}
            className="h-7 w-48 text-sm"
          />
        ) : (
          <button onClick={() => setEditing(true)} className="text-sm text-foreground-dim hover:text-foreground transition-colors truncate max-w-[200px]">
            {project.name}
          </button>
        )}
      </div>

      {/* Tabs */}
      <nav className="ml-2 flex items-center gap-1 surface-2 border border-border rounded-lg p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => onTabChange(t.id)}
            className={
              "px-3 py-1.5 text-xs font-medium rounded-md transition-all " +
              (tab === t.id
                ? "bg-gradient-primary text-primary-foreground shadow-glow"
                : "text-foreground-dim hover:text-foreground hover:surface-3")
            }
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* Save status */}
      <div className="flex items-center gap-1.5 text-xs text-foreground-muted ml-2">
        {saveStatus === "saving" && (<><Loader2 className="w-3 h-3 animate-spin" /><span>Saving…</span></>)}
        {saveStatus === "saved" && (<><Check className="w-3 h-3 text-success" /><span>Saved</span></>)}
      </div>

      <div className="flex-1" />

      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(window.location.href); toast.success("Link copied"); }}>
          <Share2 className="w-3.5 h-3.5 mr-1.5" /> Share
        </Button>
        <Button size="sm" className="bg-gradient-primary shadow-glow">
          <Save className="w-3.5 h-3.5 mr-1.5" /> Save Project
        </Button>
      </div>
    </header>
  );
}
