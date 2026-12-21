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
  onRegistrarEnvio?: () => void | Promise<void>;
};

export function BotaoWhatsappManualDisparo({
  telefone,
  mensagem,
  rotuloDestino,
  disabled,
  onSemTelefone,
  onRegistrarEnvio,
}: Props) {
  const link = useMemo(() => {
    if (digitosTelefone(telefone).length < 10) return null;
    return hrefWhatsApp(telefone, mensagem);
  }, [telefone, mensagem]);

  const semMensagem = !mensagem.trim();
  const titulo = semMensagem
    ? "Configure o texto em Configuração → Mensagens"
    : "Abrir WhatsApp com o template atual (manual)";
  const aria = `Enviar WhatsApp manual — ${rotuloDestino}`;

  if (!disabled && link && !semMensagem) {
    return (
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex !size-9 shrink-0 cursor-pointer items-center justify-center rounded-md border-transparent bg-transparent p-0 text-primary-container hover:bg-surface-subtle hover:text-brass focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
        title={titulo}
        aria-label={aria}
        onClick={() => {
          void onRegistrarEnvio?.();
        }}
      >
        <Icon icon={MessageCircle} size="sm" className="text-[#25D366]" aria-hidden />
      </a>
    );
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="!size-9 shrink-0 !p-0 hover:bg-surface-subtle"
      disabled
      title={titulo}
      onClick={() => onSemTelefone?.()}
      aria-label={aria}
    >
      <Icon icon={MessageCircle} size="sm" className="text-[#25D366]" aria-hidden />
    </Button>
  );
}