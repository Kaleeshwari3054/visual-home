// Shared editor types
export interface CatalogItem {
  id: string;
  name: string;
  category: string;
  icon: string;
  default_width: number;
  default_height: number;
  default_color: string;
  color_variants: string[];
  sort_order: number;
}

export interface FetchedProduct {
  id: string;
  project_id: string;
  url: string;
  product_name: string | null;
  image_url: string | null;
  price: string | null;
  brand: string | null;
  dimensions: string | null;
  source_site: string | null;
}

export interface PlacedItem {
  id: string;
  project_id: string;
  catalog_item_id: string | null;
  fetched_product_id: string | null;
  label: string | null;
  icon: string | null;
  image_url?: string | null; // derived for fetched products
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  color: string;
  z_index: number;
}

export interface RoomData {
  id: string;
  project_id: string;
  room_photo_url: string | null;
  width_ft: number;
  length_ft: number;
  orientation: string;
  wall_color: string;
  flooring: string;
  lighting: number;
  scale: number;
}

export interface ProjectData {
  id: string;
  name: string;
  user_id: string;
  updated_at: string;
}

export const COLOR_SWATCHES = [
  "#7c6cf3", "#e85a3c", "#10b981", "#9ca3af", "#d97706", "#1f2937",
];

export const FLOORING_OPTIONS = [
  { value: "hardwood", label: "Hardwood" },
  { value: "carpet", label: "Carpet" },
  { value: "tile", label: "Tile" },
  { value: "concrete", label: "Concrete" },
  { value: "marble", label: "Marble" },
];

export const WALL_COLORS = [
  "#f5f1e8", "#e8eef5", "#eef5e8", "#f5e8e8", "#e8e8f5", "#ffffff",
];
