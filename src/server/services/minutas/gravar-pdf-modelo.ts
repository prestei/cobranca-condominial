import "server-only";

import { prisma } from "@/lib/db/prisma";

export async function gravarPdfNoModelo(minutaId: string, pdf: Buffer): Promise<void> {
  try {
    await prisma.agreementMinutaTemplate.update({
      where: { id: minutaId },
      data: { templatePdf: pdf, contentHtml: "<!-- pdf -->" },
    });
  } catch (error) {
    console.error("[minutas] update Prisma falhou; gravando PDF via SQL.", error);
    await prisma.$executeRaw`
      UPDATE agreement_minuta_template
      SET template_pdf = ${pdf}, conteudo_html = '<!-- pdf -->', atualizado_em = NOW()
      WHERE id = ${minutaId}
    `;
  }
}