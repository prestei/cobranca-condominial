"use client";

import { useMemo } from "react";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { hrefWhatsApp } from "@/lib/contato-responsavel";
import { digitosTelefone } from "@/lib/telefone";

type Props = {
  telefone: string;
  mensagem: string;
  rotuloDestino: string;
  disabled?: boolean;
  onSemTelefone?: () => void;
};

export function BotaoWhatsappManualDisparo({
  telefone,
  mensagem,
  rotuloDestino,
  disabled,
  onSemTelefone,
}: Props) {
  const link = useMemo(() => {
    if (digitosTelefone(telefone).length < 10) return null;
    return hrefWhatsApp(telefone, mensagem);
  }, [telefone, mensagem]);

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="!size-9 shrink-0 !p-0 hover:bg-surface-subtle"
      disabled={disabled || !link}
      title="Abrir WhatsApp com a mensagem do template"
      onClick={() => {
        if (!link) {
          onSemTelefone?.();
          return;
        }
        window.open(link, "_blank", "noopener,noreferrer");
      }}
      aria-label={`Enviar WhatsApp manual — ${rotuloDestino}`}
    >
      <Icon icon={MessageCircle} size="sm" className="text-[#25D366]" aria-hidden />
    </Button>
  );
}