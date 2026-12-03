"use client";

import { useParams } from "next/navigation";
import { PanelEditor } from "@/components/panels/PanelEditor";

export default function EditPanelPage() {
  const params = useParams();
  const dashboardId = params?.id as string;
  const panelId = params?.panelId as string;

  return <PanelEditor dashboardId={dashboardId} panelId={panelId} />;
}
