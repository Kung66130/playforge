import { StudioClient } from "@/components/StudioClient";

export const dynamic = "force-dynamic";
import { APP_CONFIG } from "@/lib/config";

export default function StudioPage() {
  return <StudioClient freeOnly={APP_CONFIG.freeOnlyMode} />;
}
