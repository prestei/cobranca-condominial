"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { IdCard, Loader2, Lock, Mail, Phone, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { FormField, Input, PasswordInput } from "@/components/ui/input";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetFooterForm,
  SheetForm,
  SheetHeader,
  SheetHeaderIcon,
  SheetHeaderLead,
  SheetHeaderText,
  SheetHelpText,
  SheetTitle,
} from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/auth-context";
import { iniciaisNome } from "@/data/catalogo";
import { useCadastrosStatus } from "@/context/cadastros-context";
import { digitosTelefone, formatarTelefone } from "@/lib/telefone";
import type { PerfilMinhaConta } from "@/lib/usuarios/service";

type FormConta = {
  nome: string;
  email: string;
  telefone: string;
  senhaAtual: string;
  senhaNova: string;
  confirmarSenha: string;
};

type FieldKey = keyof FormConta;

type ContaProfileSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ContaProfileSheet({ open, onOpenChange }: ContaProfileSheetProps) {
  const formId = useId();
  const { refresh: refreshSessao } = useAuth();
  const { refetch: refetchCadastros } = useCadastrosStatus();
  const { toast } = useToast();

  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroCarregar, setErroCarregar] = useState<string | null>(null);
  const [perfil, setPerfil] = useState<PerfilMinhaConta | null>(null);
  const [form, setForm] = useState<FormConta>({
    nome: "",
    email: "",
    telefone: "",
    senhaAtual: "",
    senhaNova: "",
    confirmarSenha: "",
  });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});

  const aplicarPerfil = useCallback((next: PerfilMinhaConta) => {
    setPerfil(next);
    setForm({
      nome: next.nome,
      email: next.email,
      telefone: formatarTelefone(next.telefone),
      senhaAtual: "",
      senhaNova: "",
      confirmarSenha: "",
    });
    setFieldErrors({});
    setErroCarregar(null);
  }, []);

  const carregarPerfil = useCallback(async () => {
    setCarregando(true);
    setErroCarregar(null);
    const response = await fetch("/api/conta", { credentials: "same-origin" });
    if (!response.ok) {
      let mensagem = "Não foi possível carregar os dados da conta.";
      try {
        const body = (await response.json()) as { error?: string };
        if (body.error) mensagem = body.error;
      } catch {
        /* ignore */
      }
      setPerfil(null);
      setErroCarregar(mensagem);
      setCarregando(false);
      return;
    }
    const payload = (await response.json()) as { perfil?: PerfilMinhaConta };
    if (payload.perfil) aplicarPerfil(payload.perfil);
    else setErroCarregar("Colaborador não encontrado.");
    setCarregando(false);
  }, [aplicarPerfil]);

  useEffect(() => {
    if (!open) return;
    void carregarPerfil();
  }, [open, carregarPerfil]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nome = form.nome.trim();
    const email = form.email.trim();
    const senhaAtual = form.senhaAtual.trim();
    const senhaNova = form.senhaNova.trim();
    const confirmarSenha = form.confirmarSenha.trim();
    const querTrocarSenha = Boolean(senhaAtual || senhaNova || confirmarSenha);

    const nextErrors: Partial<Record<FieldKey, string>> = {};
    if (!nome) nextErrors.nome = "Informe o nome.";
    if (!email) nextErrors.email = "Informe o e-mail.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = "Informe um e-mail válido.";
    }
    if (querTrocarSenha) {
      if (!senhaAtual) nextErrors.senhaAtual = "Informe a senha atual.";
      if (!senhaNova) nextErrors.senhaNova = "Informe a nova senha.";
      if (!confirmarSenha) nextErrors.confirmarSenha = "Confirme a nova senha.";
      else if (senhaNova && senhaNova !== confirmarSenha) {
        nextErrors.confirmarSenha = "As senhas não coincidem.";
      }
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSalvando(true);
    try {
      const response = await fetch("/api/conta", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome,
          email,
          telefone: digitosTelefone(form.telefone),
          ...(querTrocarSenha ? { senhaAtual, senhaNova, confirmarSenha } : {}),
        }),
      });
      const body = (await response.json()) as { perfil?: PerfilMinhaConta; error?: string };
      if (!response.ok || !body.perfil) {
        toast({
          variant: "error",
          title: "Não foi possível salvar",
          description: body.error ?? "Tente novamente em instantes.",
        });
        const msg = body.error ?? "";
        const msgLower = msg.toLocaleLowerCase("pt-BR");
        if (msgLower.includes("e-mail")) setFieldErrors({ email: msg });
        else if (msgLower.includes("nome")) setFieldErrors({ nome: msg });
        else if (msgLower.includes("senha atual")) setFieldErrors({ senhaAtual: msg });
        else if (msgLower.includes("coincid")) setFieldErrors({ confirmarSenha: msg });
        else if (msgLower.includes("nova senha") || msgLower.includes("senha")) {
          setFieldErrors({ senhaNova: msg });
        }
        return;
      }
      aplicarPerfil(body.perfil);
      await Promise.all([refreshSessao(), refetchCadastros()]);
      toast({
        variant: "success",
        title: querTrocarSenha ? "Conta e senha atualizadas" : "Conta atualizada",
      });
      onOpenChange(false);
    } catch {
      toast({
        variant: "error",
        title: "Erro de rede",
        description: "Não foi possível salvar suas alterações.",
      });
    } finally {
      setSalvando(false);
    }
  }

  const initials = perfil ? iniciaisNome(perfil.nome || form.nome) : "—";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent aria-labelledby={`${formId}-title`} aria-describedby={`${formId}-desc`}>
        {carregando ? (
          <>
            <SheetHeader>
              <SheetHeaderLead>
                <SheetHeaderIcon>
                  <Icon icon={UserRound} size="md" />
                </SheetHeaderIcon>
                <SheetHeaderText>
                  <SheetTitle id={`${formId}-title`}>Minha conta</SheetTitle>
                  <SheetDescription id={`${formId}-desc`}>Carregando seus dados…</SheetDescription>
                </SheetHeaderText>
              </SheetHeaderLead>
              <SheetClose />
            </SheetHeader>
            <SheetBody className="items-center justify-center py-xl">
              <Loader2 className="size-8 animate-spin text-primary-container" aria-hidden />
            </SheetBody>
          </>
        ) : erroCarregar ? (
          <>
            <SheetHeader>
              <SheetHeaderLead>
                <SheetHeaderIcon>
                  <Icon icon={UserRound} size="md" />
                </SheetHeaderIcon>
                <SheetHeaderText>
                  <SheetTitle id={`${formId}-title`}>Minha conta</SheetTitle>
                  <SheetDescription id={`${formId}-desc`}>Não foi possível carregar</SheetDescription>
                </SheetHeaderText>
              </SheetHeaderLead>
              <SheetClose />
            </SheetHeader>
            <SheetBody>
              <p className="text-body-md text-on-surface-variant">{erroCarregar}</p>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Fechar
              </Button>
              <Button type="button" onClick={() => void carregarPerfil()}>
                Tentar de novo
              </Button>
            </SheetFooter>
          </>
        ) : perfil ? (
          <SheetForm onSubmit={(event) => void handleSubmit(event)}>
            <SheetHeader>
              <SheetHeaderLead>
                <SheetHeaderIcon>
                  <Icon icon={UserRound} size="md" />
                </SheetHeaderIcon>
                <SheetHeaderText>
                  <SheetTitle id={`${formId}-title`}>Minha conta</SheetTitle>
                  <SheetDescription id={`${formId}-desc`}>
                    {`${perfil.cargoNome}${perfil.codigoRe ? ` · ${perfil.codigoRe}` : ""}`}
                  </SheetDescription>
                </SheetHeaderText>
              </SheetHeaderLead>
              <SheetClose />
            </SheetHeader>
            <SheetBody>
              <div className="flex items-center gap-md">
                <span className="inline-flex size-16 shrink-0 items-center justify-center rounded-full bg-primary-container text-label-lg font-bold text-on-primary">
                  {initials}
                </span>
                {perfil.codigoRe ? (
                  <div className="flex min-w-0 items-center gap-xs text-body-sm text-on-surface-variant">
                    <Icon icon={IdCard} size="sm" className="shrink-0" />
                    <span>
                      Login <span className="font-semibold text-on-surface">{perfil.codigoRe}</span>
                    </span>
                  </div>
                ) : null}
              </div>

              <FormField label="Nome" htmlFor={`${formId}-nome`} required error={fieldErrors.nome}>
                <Input
                  id={`${formId}-nome`}
                  icon={UserRound}
                  value={form.nome}
                  autoComplete="name"
                  invalid={Boolean(fieldErrors.nome)}
                  disabled={salvando}
                  onChange={(event) => setForm((prev) => ({ ...prev, nome: event.target.value }))}
                />
              </FormField>
              <div className="grid grid-cols-1 gap-md min-[480px]:grid-cols-2">
                <FormField label="Contato" htmlFor={`${formId}-telefone`}>
                  <Input
                    id={`${formId}-telefone`}
                    icon={Phone}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="(00) 00000-0000"
                    value={form.telefone}
                    disabled={salvando}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, telefone: formatarTelefone(event.target.value) }))
                    }
                  />
                </FormField>
                <FormField label="E-mail" htmlFor={`${formId}-email`} required error={fieldErrors.email}>
                  <Input
                    id={`${formId}-email`}
                    icon={Mail}
                    type="email"
                    value={form.email}
                    autoComplete="email"
                    invalid={Boolean(fieldErrors.email)}
                    disabled={salvando}
                    onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-md min-[480px]:grid-cols-2">
                <FormField
                  label="Senha atual"
                  htmlFor={`${formId}-senha-atual`}
                  error={fieldErrors.senhaAtual}
                >
                  <PasswordInput
                    id={`${formId}-senha-atual`}
                    icon={Lock}
                    autoComplete="current-password"
                    placeholder="Deixe em branco para manter."
                    value={form.senhaAtual}
                    invalid={Boolean(fieldErrors.senhaAtual)}
                    disabled={salvando}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, senhaAtual: event.target.value }))
                    }
                  />
                </FormField>
                <FormField
                  label="Nova senha"
                  htmlFor={`${formId}-senha-nova`}
                  error={fieldErrors.senhaNova}
                >
                  <PasswordInput
                    id={`${formId}-senha-nova`}
                    icon={Lock}
                    autoComplete="new-password"
                    placeholder="Deixe em branco para manter."
                    value={form.senhaNova}
                    invalid={Boolean(fieldErrors.senhaNova)}
                    disabled={salvando}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, senhaNova: event.target.value }))
                    }
                  />
                </FormField>
              </div>
              <FormField
                label="Confirmar nova senha"
                htmlFor={`${formId}-confirmar-senha`}
                error={fieldErrors.confirmarSenha}
              >
                <PasswordInput
                  id={`${formId}-confirmar-senha`}
                  icon={Lock}
                  autoComplete="new-password"
                  placeholder="Repita a nova senha."
                  value={form.confirmarSenha}
                  invalid={Boolean(fieldErrors.confirmarSenha)}
                  disabled={salvando}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, confirmarSenha: event.target.value }))
                  }
                />
              </FormField>
              <SheetHelpText>
                Preencha a senha atual e a nova senha somente se quiser alterá-la.
              </SheetHelpText>
            </SheetBody>
            <SheetFooterForm
              onClose={() => onOpenChange(false)}
              saveDisabled={salvando}
              saveLabel={salvando ? "Salvando…" : "Salvar"}
            />
          </SheetForm>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
