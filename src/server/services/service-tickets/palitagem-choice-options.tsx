import {
  CircleCheck,
  CircleX,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ScrollText,
} from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import type { IconChoiceOption } from "@/components/ui/icon-choice-group";
import { canaisAtendimento } from "@/data/catalogo";

const iconePorCanal: Record<(typeof canaisAtendimento)[number], IconChoiceOption["icon"]> = {
  WhatsApp: WhatsAppIcon,
  Telefone: Phone,
  "E-mail": Mail,
  SMS: MessageSquare,
  Presencial: MapPin,
  "Carta/notificação": ScrollText,
};

export const canalPalitagemOptions: IconChoiceOption[] = canaisAtendimento.map((canal) => {
  const shortLabel = canal === "Carta/notificação" ? "Carta" : undefined;
  return { value: canal, label: canal, shortLabel, icon: iconePorCanal[canal] };
});

export const canalPalitagemRapidoOptions = canalPalitagemOptions.filter((item) =>
  (["WhatsApp", "Telefone", "E-mail"] as const).includes(item.value as "WhatsApp" | "Telefone" | "E-mail"),
);

export const canalPalitagemExtraOptions = canalPalitagemOptions.filter(
  (item) => !canalPalitagemRapidoOptions.some((rapido) => rapido.value === item.value),
);

export const respondeuPalitagemOptions: IconChoiceOption[] = [
  { value: "Sim", label: "Sim", icon: CircleCheck },
  { value: "Não", label: "Não", icon: CircleX },
];

