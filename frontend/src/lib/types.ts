export type Status = "active" | "inactive" | "draft";
export type Point = [number, number];
export const anchorNames = [
  "neck",
  "shoulderLeft",
  "shoulderRight",
  "bust",
  "waist",
  "hip",
  "hem",
] as const;
export type Anchor = (typeof anchorNames)[number];
export type RegionalAnchor =
  | "bustLeft"
  | "bustRight"
  | "waistLeft"
  | "waistRight"
  | "hipLeft"
  | "hipRight";
export type Anchors = Record<Anchor, Point> &
  Partial<Record<RegionalAnchor, Point>>;
export const anchorLabels: Record<Anchor, string> = {
  neck: "Leher",
  shoulderLeft: "Bahu kiri",
  shoulderRight: "Bahu kanan",
  bust: "Dada",
  waist: "Pinggang",
  hip: "Pinggul",
  hem: "Ujung gaun",
};
export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  status: Exclude<Status, "draft">;
}
export interface DressImage {
  id: number;
  imageType: "catalog" | "fitting";
  imageUrl: string;
  width: number;
  height: number;
  isPrimary: boolean;
  sortOrder: number;
  storageCleanupPending?: boolean;
}
export interface Range {
  minCm: number;
  maxCm: number;
  easeCm: number;
  toleranceCm: number;
}
export interface Measurement {
  id: number;
  sizeLabel: string;
  bustCm: number;
  waistCm: number | null;
  hipCm: number | null;
  lengthCm: number;
  shoulderCm: number | null;
  sleeveCm: number | null;
  bodyFit: { bust: Range; waist?: Range | null; hip?: Range | null };
}
export interface Dress {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  silhouette?: string;
  categoryId: number;
  category?: Category;
  status: Status;
  images?: DressImage[];
  measurements?: Measurement[];
  fittingReady?: boolean;
}
export interface Fitting {
  silhouette?: string;
  dressId: number;
  fittingReady: boolean;
  image: DressImage;
  measurements: Measurement[];
  anchorPoints: Anchors;
  coordinateSystem: "normalized";
  schemaVersion: 1;
}
export interface AnchorRecord {
  dressImageId: number;
  anchorPoints: Anchors;
  schemaVersion: 1;
  coordinateSystem: "normalized";
}
export interface Body {
  heightCm: number;
  weightKg: number;
  bustCm?: number;
  waistCm?: number;
  hipCm?: number;
}
type AvatarAnchor =
  | Exclude<Anchor, "hem">
  | "kneeLeft"
  | "kneeRight"
  | "ankleLeft"
  | "ankleRight";
export interface Avatar {
  input: Body;
  geometry: {
    centerX: number;
    headTop: number;
    headWidth: number;
    bustWidth: number;
    waistWidth: number;
    hipWidth: number;
    shoulderWidth: number;
    neckWidth: number;
    upperArmWidth: number;
    thighWidth: number;
  };
  coordinateSystem: { viewBox: [number, number, number, number] };
  anchorPoints: Record<AvatarAnchor, Point>;
  effectiveMeasurements: { bustCm: number; waistCm: number; hipCm: number };
  measurementSources: Record<string, "actual" | "estimated">;
  estimatedMeasurements: { bustCm?: number; waistCm?: number; hipCm?: number };
  algorithmVersion: string;
}
export interface Recommendation {
  id: number;
  name: string;
  slug: string;
  catalogImage: DressImage | null;
  measurement: Pick<Measurement, "id" | "sizeLabel">;
  status: "compatible" | "potentially_compatible";
  rank: number;
  compatibilityScore: number;
  popularityScore: number;
  finalScore: number;
  reason: string;
  dimensionsUsed: string[];
  limitations: string[];
}
export interface PopularDress {
  dressId: number;
  uniqueFittingSessions: number;
  dress?: Pick<Dress, "id" | "name" | "slug" | "images" | "status">;
}
export interface Admin {
  id: number;
  name: string;
  username: string;
  status: string;
}
export interface overview {
  categories: number;
  dresses: number;
  activeDresses: number;
  fittingReadyDresses: number;
  uniqueSessions: number;
  uniqueCompletedSessions: number;
  fittingActivities: number;
}
export interface Trend {
  date: string;
  started: number;
  completed: number;
  uniqueCompletedSessions: number;
}
export interface RecommendationStats {
  totalBatches: number;
  totalResults: number;
  distribution: {
    dressId: number;
    count: number;
    dress?: Pick<Dress, "id" | "name">;
  }[];
}
export type PageMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};
