import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import request from "supertest";

import { aplicacao } from "@/config/app";
import { prisma } from "@/config/db";
import { env } from "@/config/env";

// PATCH /usuarios/eu, /usuarios/eu/senha e /usuarios/eu/dados-academicos: edicao da
// propria conta.
describe("Edicao da propria conta", () => {
  const fixture = `conta-${process.pid}-${Date.now()}`;
  const SENHA_ATUAL = "senha-atual-123";
  const ids: string[] = [];
  let tokenAluno = "";
  let tokenProfessor = "";
  let nicknameOutro = "";

  beforeAll(async () => {
    if (env.NODE_ENV !== "test") throw new Error("Este teste exige NODE_ENV=test.");
    const senha = await bcrypt.hash(SENHA_ATUAL, 4);
    const sufixo = String(Date.now()).slice(-8);
    const contas = [
      { nome: "Aluno Conta", nickname: `aluno_${sufixo}`, perfil: "ALUNO" as const },
      { nome: "Outro Aluno", nickname: `outro_${sufixo}`, perfil: "ALUNO" as const },
      { nome: "Professor Conta", nickname: `prof_${sufixo}`, perfil: "PROFESSOR" as const },
    ];
    for (const [index, conta] of contas.entries()) {
      const usuario = await prisma.usuario.create({
        data: {
          ...conta,
          email: `${fixture}-${index}@integration.example`,
          senha,
          status: "ATIVO",
          visivel: false,
        },
      });
      ids.push(usuario.id);
    }
    nicknameOutro = contas[1].nickname;
    tokenAluno = jwt.sign({ id: ids[0], perfil: "ALUNO" }, env.JWT_SECRET_KEY, { expiresIn: "5m" });
    tokenProfessor = jwt.sign({ id: ids[2], perfil: "PROFESSOR" }, env.JWT_SECRET_KEY, {
      expiresIn: "5m",
    });
  });

  afterAll(async () => {
    if (ids.length) await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
  });

  const patch = (rota: string, corpo: object, token = tokenAluno) =>
    request(aplicacao)
      .patch(`/api/v1/usuarios${rota}`)
      .set("X-Internal-Token", env.INTERNAL_TOKEN)
      .set("Authorization", `Bearer ${token}`)
      .send(corpo);

  it("atualiza nome e nickname so da conta do token", async () => {
    const nickname = `novo_${String(Date.now()).slice(-8)}`;

    const resposta = await patch("/eu", { nome: "Aluno Renomeado", nickname: nickname.toUpperCase() })
      .expect(200);

    expect(resposta.body.dados).toEqual({ nome: "Aluno Renomeado", nickname });
    const [conta, outra] = await Promise.all(
      ids.map((id) => prisma.usuario.findUniqueOrThrow({ where: { id } })),
    );
    expect(conta).toMatchObject({ nome: "Aluno Renomeado", nickname });
    expect(outra).toMatchObject({ nome: "Outro Aluno", nickname: nicknameOutro });
  });

  it("recusa nickname de outra conta com 409", async () => {
    const resposta = await patch("/eu", { nome: "Aluno Conta", nickname: nicknameOutro }).expect(409);

    expect(resposta.body.erro.codigo).toBe("CONFLITO");
    expect((await prisma.usuario.findUniqueOrThrow({ where: { id: ids[0] } })).nickname)
      .not.toBe(nicknameOutro);
  });

  it("valida o formato do nome e do nickname", async () => {
    await patch("/eu", { nome: "Nome 123", nickname: "x" }).expect(400);
  });

  it("recusa senha atual incorreta e mantem a senha", async () => {
    const resposta = await patch("/eu/senha", {
      senhaAtual: "senha-errada-1",
      novaSenha: "nova-senha-123",
      confirmacaoNovaSenha: "nova-senha-123",
    }).expect(400);

    expect(resposta.body.erro.codigo).toBe("REQUISICAO_INVALIDA");
    const { senha } = await prisma.usuario.findUniqueOrThrow({ where: { id: ids[0] } });
    await expect(bcrypt.compare(SENHA_ATUAL, senha)).resolves.toBe(true);
  });

  it("troca a senha quando a atual confere", async () => {
    await patch("/eu/senha", {
      senhaAtual: SENHA_ATUAL,
      novaSenha: "nova-senha-123",
      confirmacaoNovaSenha: "nova-senha-123",
    }).expect(200);

    const { senha } = await prisma.usuario.findUniqueOrThrow({ where: { id: ids[0] } });
    await expect(bcrypt.compare("nova-senha-123", senha)).resolves.toBe(true);
    const outra = await prisma.usuario.findUniqueOrThrow({ where: { id: ids[1] } });
    await expect(bcrypt.compare(SENHA_ATUAL, outra.senha)).resolves.toBe(true);
  });

  it("atualiza os dados academicos so do aluno do token", async () => {
    const dados = {
      instituicao: "Universidade de Brasilia",
      curso: "Enfermagem",
      periodo: "6o Periodo",
    };

    const resposta = await patch("/eu/dados-academicos", dados).expect(200);

    expect(resposta.body.dados).toEqual(dados);
    const conta = await prisma.usuario.findUniqueOrThrow({ where: { id: ids[0] } });
    expect(conta).toMatchObject({
      instituicao: dados.instituicao,
      curso: dados.curso,
      semestre: dados.periodo,
    });
    const outra = await prisma.usuario.findUniqueOrThrow({ where: { id: ids[1] } });
    expect(outra.curso).toBeNull();
  });

  it("recusa dados academicos fora das opcoes do cadastro", async () => {
    await patch("/eu/dados-academicos", {
      instituicao: "Universidade Inventada",
      curso: "Medicina",
      periodo: "5o Periodo",
    }).expect(400);
  });

  it("restringe os dados academicos a alunos", async () => {
    await patch(
      "/eu/dados-academicos",
      { instituicao: "Universidade de Brasilia", curso: "Medicina", periodo: "5o Periodo" },
      tokenProfessor,
    ).expect(403);
  });

  it("exige autenticacao", async () => {
    await request(aplicacao)
      .patch("/api/v1/usuarios/eu")
      .set("X-Internal-Token", env.INTERNAL_TOKEN)
      .send({ nome: "Sem Token", nickname: "sem_token" })
      .expect(401);
  });
});
