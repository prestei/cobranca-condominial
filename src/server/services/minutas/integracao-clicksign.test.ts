import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizarAccessTokenClicksign } from "@/shared/constants/clicksign";
import { mascararTokenClicksign } from "@/lib/minutas/integracao-clicksign";

describe("integracao-clicksign", () => {
  it("mascara token mantendo últimos quatro caracteres", () => {
    assert.equal(mascararTokenClicksign("abcd-efgh-ijkl-mnop"), "••••••••mnop");
    assert.equal(mascararTokenClicksign("curto"), "••••••••");
  });

  it("remove prefixo Bearer do token colado", () => {
    assert.equal(normalizarAccessTokenClicksign("Bearer uuid-do-token"), "uuid-do-token");
    assert.equal(normalizarAccessTokenClicksign("  uuid  "), "uuid");
  });
});