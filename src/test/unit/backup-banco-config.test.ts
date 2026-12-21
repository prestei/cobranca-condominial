import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  deveExecutarBackupDiario,
  diaOperacionalIso,
  type ConfigBackupBanco,
} from "@/lib/backup/config";

describe("backup banco — agendamento diário", () => {
  const configBase: ConfigBackupBanco = {
    ativo: true,
    hora: 19,
    destinatarios: ["contato@prestei.com"],
    ultimoBackupDiaIso: "",
  };

  test("não executa antes das 19h no mesmo dia", () => {
    const agora = new Date("2026-06-15T21:30:00.000Z"); // 18:30 em Bahia (UTC-3)
    assert.equal(deveExecutarBackupDiario(configBase, agora), false);
  });

  test("executa às 19h se ainda não rodou hoje", () => {
    const agora = new Date("2026-06-15T22:05:00.000Z"); // 19:05 Bahia
    assert.equal(deveExecutarBackupDiario(configBase, agora), true);
    assert.equal(diaOperacionalIso(agora), "2026-06-15");
  });

  test("não executa de novo no mesmo dia operacional", () => {
    const agora = new Date("2026-06-15T23:00:00.000Z");
    const config = { ...configBase, ultimoBackupDiaIso: "2026-06-15" };
    assert.equal(deveExecutarBackupDiario(config, agora), false);
  });
});