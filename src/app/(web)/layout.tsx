import { AppShell } from "@/frontend/components";

export default function WebLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
