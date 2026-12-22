import type { LucideIcon } from "lucide-react";
import { Lock, Settings, Shield, UserRound } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { listGroupAccordionLeadIconClassName } from "@/components/ui/list-group-accordion";

export function iconeCargoListagem(nome: string): LucideIcon {
  const chave = nome.trim().toLocaleLowerCase("pt-BR");
  if (chave === "administrador") return Settings;
  if (chave === "advogado") return UserRound;
  if (chave === "negociador" || chave === "atendente") return Lock;
  return Shield;
}

type CargoIconeListagemProps = {
  nome: string;
};

export function CargoIconeListagem({ nome }: CargoIconeListagemProps) {
  return (
    <span className={listGroupAccordionLeadIconClassName} aria-hidden>
      <Icon icon={iconeCargoListagem(nome)} size="sm" />
    </span>
  );
}
