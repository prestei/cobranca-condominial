import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { linkAssinaturaPublicoClicksign, normalizarAccessTokenClicksign } from "@/lib/integracao-clicksign";
import {
  comunicacaoEventosSignatarioApenasLink,
  comunicacaoEventosSignatarioClicksign,
  cpfDocumentacaoClicksign,
  mascararTokenClicksign,
  montarResultadoAssinaturaProposta,
  montarSignatarioDevedor,
  montarStatusAssinaturaDigitalClicksign,
  parseEnvelopeStatusClicksignJson,
  parseRequisitosAssinaturaClicksignJson,
  parseSignatariosClicksignJson,
  signatarioAssinouNoEnvelopeClicksign,
} from "@/lib/integracao-clicksign/servico";
import type { PropostaNegociacao } from "@/data/catalogo";

describe("integracao-clicksign", () => {
  test("mascara token para exibição", () => {
    assert.equal(mascararTokenClicksign("abcd-efgh-ijkl-mnop"), "••••••••mnop");
    assert.equal(mascararTokenClicksign("curto"), "••••••••");
  });

  test("normaliza Bearer no access token", () => {
    assert.equal(normalizarAccessTokenClicksign("Bearer uuid-do-token"), "uuid-do-token");
    assert.equal(normalizarAccessTokenClicksign("  uuid  "), "uuid");
  });

  test("extrai UUID de texto copiado do painel", () => {
    const uuid = "e35cf7fa-7114-4d05-9974-11492b98e720";
    assert.equal(normalizarAccessTokenClicksign(`Token: ${uuid}`), uuid);
    assert.equal(normalizarAccessTokenClicksign(`Access Token: ${uuid}`), uuid);
  });

  test("communicate_events apenas link: sem convite; document_signed explícito", () => {
    assert.deepEqual(comunicacaoEventosSignatarioApenasLink(), {
      signature_request: "none",
      signature_reminder: "none",
      document_signed: "email",
    });
  });

  test("communicate_events: sem convite; document_signed sempre explícito", () => {
    assert.deepEqual(comunicacaoEventosSignatarioClicksign({ email: "", phoneNumber: "" }), {
      signature_request: "none",
      signature_reminder: "none",
      document_signed: "email",
    });
    assert.equal(
      comunicacaoEventosSignatarioClicksign({ email: "adv@escritorio.com", phoneNumber: "" }).document_signed,
      "email",
    );
    assert.equal(
      comunicacaoEventosSignatarioClicksign({ email: "", phoneNumber: "11987654321" }).document_signed,
      "whatsapp",
    );
  });

  test("CPF para Clicksign: máscara e só se dígito verificador válido", () => {
    assert.equal(cpfDocumentacaoClicksign("005.625.515-22"), "005.625.515-22");
    assert.equal(cpfDocumentacaoClicksign("123.456.789-01"), "");
  });

  test("condômino na Clicksign: e-mail técnico do representante (banco), sem convite automático", () => {
    const dev = montarSignatarioDevedor("Maria Silva Santos", "005.625.515-22", "adv@escritorio.com");
    assert.equal(dev.auth, "handwritten");
    assert.equal(dev.email, "adv@escritorio.com");
    assert.equal(dev.phoneNumber, "");
    assert.equal(dev.documentation, "005.625.515-22");
  });

  test("recupera links na proposta só com IDs dos signatários", () => {
    const proposta = {
      minutaClicksignEnvelopeId: "env-1",
      minutaClicksignDocumentoId: "doc-1",
      minutaClicksignSignerDevedorId: "sig-devedor",
      minutaClicksignSignerEscritorioId: "sig-esc",
      minutaClicksignLinkDevedor: "",
      minutaClicksignLinkEscritorio: "",
      minutaClicksignEnviadoEm: "",
    } as PropostaNegociacao;
    const out = montarResultadoAssinaturaProposta(proposta, "producao");
    assert.equal(
      out?.linkDevedor,
      "https://app.clicksign.com/notarial/widget/signatures/sig-devedor/redirect",
    );
    assert.equal(
      out?.linkEscritorio,
      "https://app.clicksign.com/notarial/widget/signatures/sig-esc/redirect",
    );
  });

  test("monta link público de assinatura pelo id do signatário (v3)", () => {
    const id = "8322d8ac-6feb-4107-aab7-49ee8bf31d7d";
    assert.equal(
      linkAssinaturaPublicoClicksign("producao", id),
      `https://app.clicksign.com/notarial/widget/signatures/${id}/redirect`,
    );
    assert.equal(
      linkAssinaturaPublicoClicksign("sandbox", id),
      `https://sandbox.clicksign.com/notarial/widget/signatures/${id}/redirect`,
    );
  });

  test("parseia links dos signatários na resposta JSON:API", () => {
    const lista = parseSignatariosClicksignJson({
      data: [
        {
          id: "sig-1",
          attributes: { email: "devedor@example.com", url: "https://app.clicksign.com/sign/a" },
        },
        {
          id: "sig-2",
          attributes: { email: "escritorio@example.com", url: "https://app.clicksign.com/sign/b" },
        },
      ],
    });
    assert.equal(lista.length, 2);
    assert.equal(lista[0]?.url, "https://app.clicksign.com/sign/a");
    assert.equal(lista[1]?.email, "escritorio@example.com");
  });

  test("parseia status do envelope e requisitos de assinatura", () => {
    assert.equal(
      parseEnvelopeStatusClicksignJson({ data: { attributes: { status: "running" } } }),
      "running",
    );
    assert.equal(
      parseEnvelopeStatusClicksignJson({ data: { attributes: { status: "closed" } } }),
      "closed",
    );

    const requisitos = parseRequisitosAssinaturaClicksignJson({
      data: [
        {
          id: "req-1",
          attributes: { action: "agree", role: "sign", status: "fulfilled" },
          relationships: { signer: { data: { id: "sig-devedor" } } },
        },
        {
          id: "req-2",
          attributes: { action: "provide_evidence", auth: "handwritten", status: "fulfilled" },
          relationships: { signer: { data: { id: "sig-devedor" } } },
        },
        {
          id: "req-3",
          attributes: { action: "agree", role: "sign", status: "pending" },
          relationships: { signer: { data: { id: "sig-escritorio" } } },
        },
      ],
    });
    assert.equal(signatarioAssinouNoEnvelopeClicksign(requisitos, "sig-devedor"), true);
    assert.equal(signatarioAssinouNoEnvelopeClicksign(requisitos, "sig-escritorio"), false);

    const status = montarStatusAssinaturaDigitalClicksign({
      envelopeStatus: "running",
      requisitos,
      signerDevedorId: "sig-devedor",
      signerEscritorioId: "sig-escritorio",
      consultadoEm: "2026-01-01T00:00:00.000Z",
    });
    assert.equal(status.devedorAssinado, true);
    assert.equal(status.escritorioAssinado, false);
  });

  test("envelope fechado implica ambos assinados", () => {
    const status = montarStatusAssinaturaDigitalClicksign({
      envelopeStatus: "closed",
      requisitos: [],
      signerDevedorId: "sig-devedor",
      signerEscritorioId: "sig-escritorio",
      consultadoEm: "2026-01-01T00:00:00.000Z",
    });
    assert.equal(status.devedorAssinado, true);
    assert.equal(status.escritorioAssinado, true);
  });

  test("lista signatários sem url na API: ids distintos com mesmo e-mail", () => {
    const lista = parseSignatariosClicksignJson({
      data: [
        { id: "sig-devedor", type: "signers", attributes: { email: "adv@escritorio.com", name: "Maria Silva" } },
        { id: "sig-escritorio", type: "signers", attributes: { email: "adv@escritorio.com", name: "Advogado" } },
      ],
    });
    assert.equal(lista.length, 2);
    assert.equal(lista[0]?.url, "");
    assert.equal(lista[1]?.id, "sig-escritorio");
  });
});