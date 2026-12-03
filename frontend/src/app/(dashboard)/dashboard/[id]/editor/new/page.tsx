"use client";

import { useParams } from "next/navigation";
import { PanelEditor } from "@/components/panels/PanelEditor";

export default function NewPanelPage() {
  const params = useParams();
  const dashboardId = params?.id as string;

  return <PanelEditor dashboardId={dashboardId} />;
}
