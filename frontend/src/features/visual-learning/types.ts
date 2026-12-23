/** Visual learning assets: product 3D models, scenes, labeled photos. */

export type VisualAssetKind = 'product' | 'scene';

export type VisualAssetStatus =
  | 'draft'
  | 'analyzing'
  | 'analyzed'
  | 'queued'
  | 'generating'
  | 'ready'
  | 'failed';

/** glb = mesh, splat = Gaussian splat, images = labeled photos fallback. */
export type VisualModelFormat = 'glb' | 'splat' | 'images';

export type Vec3 = [number, number, number];

export interface VisualHotspot {
  id: string;
  label: string;
  body: string;
  source?: string;
  grounded?: boolean;
  approved?: boolean;
  position?: Vec3 | null;
  imageIndex?: number | null;
}

export interface VisualMedia {
  name: string;
  kind: 'image' | 'video' | 'model';
  content_type: string;
  bytes: number;
  label: string;
}

export type Viability =
  | 'uploaded_model'
  | 'multi_view_mesh'
  | 'splat'
  | 'single_image_preview'
  | 'insufficient'
  | 'not_applicable';

export interface VisualAnalysis {
  analyzed_at?: string;
  stale?: boolean;
  error?: string;
  vision_error?: string;
  is_product_related?: boolean;
  subject?: string;
  subject_category?: string;
  reasoning?: string;
  image_count?: number;
  usable_count?: number;
  video_count?: number;
  covered_angles?: string[];
  missing_angles?: string[];
  optional_angles?: string[];
  viability?: Viability;
  recommended_pipeline?: string | null;
  use_3d?: boolean;
  recommendation?: string;
  provider?: string | null;
  providers?: string[];
  generation_possible?: boolean;
  labeled_images_possible?: boolean;
}

export interface VisualAsset {
  id: string;
  kind: VisualAssetKind;
  title: string;
  status: VisualAssetStatus;
  course_id: string | null;
  media: VisualMedia[];
  analysis: VisualAnalysis | null;
  hotspots: VisualHotspot[];
  generation: {
    provider?: string;
    pipeline?: string;
    /** 0–100 */
    progress?: number;
    attempts?: number;
    error?: string | null;
  };
  model_name: string | null;
  model_format: VisualModelFormat | null;
  attach_state: 'none' | 'pending' | 'done';
  has_source_text: boolean;
  providers: string[];
  created_at?: string;
  updated_at?: string;
}

/** One verified product photo shown in the lesson explorer. */
export interface LessonProductCard {
  id: string;
  name: string;
  trim?: string;
  caption?: string;
  facts: string[];
  sourceUrl?: string;
  sourceName?: string;
  image: string;
  imageIndex?: number;
}

/** Stored on lesson_sequence core_knowledge.visual (and read by the player). */
export interface LessonVisual {
  type: 'interactive_3d';
  assetId: string;
  title: string;
  format: VisualModelFormat;
  /** Stored model file name for glb/splat. */
  model?: string | null;
  images: string[];
  hotspots: VisualHotspot[];
  /** Web-searched product photos with the facts that belong to each image. */
  cards?: LessonProductCard[];
}

export interface AttachResult {
  lessons_updated: number;
  lessons_skipped: number;
}
