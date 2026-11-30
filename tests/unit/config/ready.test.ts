import request from "supertest";

import { aplicacao as app } from "@/config/app";

describe("GET /ready", () => {
  it("responde 200 sem token interno nem autenticacao", async () => {
    const resposta = await request(app).get("/ready");

    expect(resposta.status).toBe(200);
    expect(resposta.body.dados.status).toBe("ready");
  });
});
