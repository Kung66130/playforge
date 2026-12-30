import { APP_CONFIG } from "@/lib/config";
import { LibraryClient } from "@/components/LibraryClient";

export const dynamic = "force-dynamic";

export default function LibraryPage() {
  return <LibraryClient freeOnly={APP_CONFIG.freeOnlyMode} />;
}
