"use client";

import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { WorkspaceShell } from "@/components/layout/workspace-shell";

export default function NotFound() {
  return (
    <WorkspaceShell>
      <PageHeader icon={SearchX} title="Recurso não encontrado" />
      <PageContent>
        <EmptyState
          icon={<Icon icon={SearchX} size="lg" />}
          title="Não encontramos este recurso"
          description="Use o menu ou volte ao início para continuar."
          action={
            <Link href="/" className="inline-flex">
              <Button size="sm" type="button">
                Voltar ao início
              </Button>
            </Link>
          }
        />
      </PageContent>
    </WorkspaceShell>
  );
}