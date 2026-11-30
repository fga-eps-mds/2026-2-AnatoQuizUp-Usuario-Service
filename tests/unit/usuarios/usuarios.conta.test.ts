import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";

import { MENSAGENS } from "@/shared/constants/mensagens";
import { CodigoDeErro } from "@/shared/errors/codigos-de-erro";
import { ErroAplicacao } from "@/shared/errors/erro-aplicacao";

import { UsuariosController } from "../../../src/modules/usuarios/usuarios.controller";
import type { UsuariosRepository } from "../../../src/modules/usuarios/usuarios.repository";
import {
  schemaAlterarMinhaSenha,
  schemaAtualizarMeusDados,
  schemaAtualizarMeusDadosAcademicos,
} from "../../../src/modules/usuarios/usuarios.schemas";
import { UsuariosService } from "../../../src/modules/usuarios/usuarios.service";

// Edicao da propria conta: PATCH /usuarios/eu, /usuarios/eu/senha e
// /usuarios/eu/dados-academicos.

const SENHA_ATUAL = "senha-atual-123";

function erroDuplicado(campo: string) {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "test",
    meta: { target: [campo] },
  });
}

describe("schemaAtualizarMeusDados", () => {
  test("normaliza nome e nickname com as regras do cadastro", () => {
    expect(schemaAtualizarMeusDados.parse({ nome: "  João Silva ", nickname: " Joao_S " }))
      .toEqual({ nome: "João Silva", nickname: "joao_s" });
  });

  test.each([
    ["nome com numeros", { nome: "Joao 2", nickname: "joao" }],
    ["nome vazio", { nome: "  ", nickname: "joao" }],
    ["nickname curto", { nome: "Joao", nickname: "jo" }],
    ["nickname comecando com numero", { nome: "Joao", nickname: "1joao" }],
    ["campo extra", { nome: "Joao", nickname: "joao", email: "outro@x.com" }],
  ])("rejeita %s", (_caso, corpo) => {
    expect(schemaAtualizarMeusDados.safeParse(corpo).success).toBe(false);
  });
});

const UNB = "Universidade de Brasilia";
const NAO_SE_APLICA = "Não se aplica";

describe("schemaAtualizarMeusDadosAcademicos", () => {
  test.each([
    ["opcoes do cadastro", { instituicao: UNB, curso: "Medicina", periodo: "5o Periodo" }],
    [
      "nao se aplica nos tres",
      { instituicao: NAO_SE_APLICA, curso: NAO_SE_APLICA, periodo: NAO_SE_APLICA },
    ],
  ])("aceita %s", (_caso, corpo) => {
    expect(schemaAtualizarMeusDadosAcademicos.parse(corpo)).toEqual(corpo);
  });

  test.each([
    ["instituicao fora das opcoes", { instituicao: "Outra", curso: "Medicina", periodo: "5o Periodo" }],
    ["periodo fora das opcoes", { instituicao: UNB, curso: "Medicina", periodo: "5" }],
    [
      "nao se aplica so em um campo",
      { instituicao: NAO_SE_APLICA, curso: "Medicina", periodo: "5o Periodo" },
    ],
    ["campo faltando", { instituicao: UNB, curso: "Medicina" }],
    ["campo extra", { instituicao: UNB, curso: "Medicina", periodo: "5o Periodo", nome: "x" }],
  ])("rejeita %s", (_caso, corpo) => {
    expect(schemaAtualizarMeusDadosAcademicos.safeParse(corpo).success).toBe(false);
  });
});

describe("schemaAlterarMinhaSenha", () => {
  const valido = {
    senhaAtual: SENHA_ATUAL,
    novaSenha: "nova-senha-123",
    confirmacaoNovaSenha: "nova-senha-123",
  };

  test("aceita senha atual, nova senha e confirmacao iguais", () => {
    expect(schemaAlterarMinhaSenha.parse(valido)).toEqual(valido);
  });

  test.each([
    ["nova senha curta", { ...valido, novaSenha: "curta", confirmacaoNovaSenha: "curta" }, "novaSenha"],
    ["confirmacao diferente", { ...valido, confirmacaoNovaSenha: "outra-senha-123" }, "confirmacaoNovaSenha"],
    [
      "nova senha igual a atual",
      { ...valido, novaSenha: SENHA_ATUAL, confirmacaoNovaSenha: SENHA_ATUAL },
      "novaSenha",
    ],
    ["senha atual vazia", { ...valido, senhaAtual: "" }, "senhaAtual"],
  ])("rejeita %s", (_caso, corpo, campo) => {
    const resultado = schemaAlterarMinhaSenha.safeParse(corpo);
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues.map((issue) => issue.path[0])).toContain(campo);
  });
});

describe("UsuariosService: edicao da propria conta", () => {
  let repository: jest.Mocked<UsuariosRepository>;
  let service: UsuariosService;

  beforeEach(() => {
    repository = {
      buscarIdPorNickname: jest.fn(),
      atualizarDadosPessoais: jest.fn(),
      buscarSenha: jest.fn(),
      atualizarSenha: jest.fn(),
      atualizarDadosAcademicos: jest.fn(),
    } as unknown as jest.Mocked<UsuariosRepository>;
    service = new UsuariosService(repository);
  });

  describe("atualizarMeusDados", () => {
    const dados = { nome: "Joao Silva", nickname: "joao_novo" };

    test("grava nome e nickname do proprio usuario", async () => {
      repository.buscarIdPorNickname.mockResolvedValue(null);
      repository.atualizarDadosPessoais.mockResolvedValue({ count: 1 });

      await expect(service.atualizarMeusDados("u1", dados)).resolves.toEqual(dados);
      expect(repository.atualizarDadosPessoais).toHaveBeenCalledWith("u1", dados);
    });

    test("aceita manter o proprio nickname", async () => {
      repository.buscarIdPorNickname.mockResolvedValue({ id: "u1" });
      repository.atualizarDadosPessoais.mockResolvedValue({ count: 1 });

      await expect(service.atualizarMeusDados("u1", dados)).resolves.toEqual(dados);
    });

    test("recusa nickname de outra conta com 409 sem gravar", async () => {
      repository.buscarIdPorNickname.mockResolvedValue({ id: "outro" });

      await expect(service.atualizarMeusDados("u1", dados)).rejects.toMatchObject({
        codigoStatus: 409,
        codigo: CodigoDeErro.CONFLITO,
        detalhes: [{ campo: "nickname", mensagem: MENSAGENS.nicknameJaCadastrado }],
      });
      expect(repository.atualizarDadosPessoais).not.toHaveBeenCalled();
    });

    test("traduz a corrida de nickname duplicado na gravacao em 409", async () => {
      repository.buscarIdPorNickname.mockResolvedValue(null);
      repository.atualizarDadosPessoais.mockRejectedValue(erroDuplicado("nickname"));

      await expect(service.atualizarMeusDados("u1", dados)).rejects.toMatchObject({
        codigoStatus: 409,
      });
    });

    test("repassa outros erros do banco", async () => {
      const erro = new Error("falha");
      repository.buscarIdPorNickname.mockResolvedValue(null);
      repository.atualizarDadosPessoais.mockRejectedValue(erro);

      await expect(service.atualizarMeusDados("u1", dados)).rejects.toBe(erro);
    });

    test("responde 404 quando a conta nao existe mais", async () => {
      repository.buscarIdPorNickname.mockResolvedValue(null);
      repository.atualizarDadosPessoais.mockResolvedValue({ count: 0 });

      await expect(service.atualizarMeusDados("u1", dados)).rejects.toMatchObject({
        codigoStatus: 404,
      });
    });
  });

  describe("atualizarMeusDadosAcademicos", () => {
    const dados = { instituicao: UNB, curso: "Medicina", periodo: "6o Periodo" };

    test("grava os dados academicos do proprio aluno", async () => {
      repository.atualizarDadosAcademicos.mockResolvedValue({ count: 1 });

      await expect(service.atualizarMeusDadosAcademicos("u1", dados)).resolves.toEqual(dados);
      expect(repository.atualizarDadosAcademicos).toHaveBeenCalledWith("u1", dados);
    });

    test("responde 404 quando a conta nao existe ou nao e de aluno", async () => {
      repository.atualizarDadosAcademicos.mockResolvedValue({ count: 0 });

      await expect(service.atualizarMeusDadosAcademicos("u1", dados)).rejects.toMatchObject({
        codigoStatus: 404,
      });
    });
  });

  describe("alterarMinhaSenha", () => {
    const dados = {
      senhaAtual: SENHA_ATUAL,
      novaSenha: "nova-senha-123",
      confirmacaoNovaSenha: "nova-senha-123",
    };

    beforeEach(async () => {
      repository.buscarSenha.mockResolvedValue({ senha: await bcrypt.hash(SENHA_ATUAL, 4) });
    });

    test("grava o hash da nova senha quando a atual confere", async () => {
      repository.atualizarSenha.mockResolvedValue({ count: 1 });

      await service.alterarMinhaSenha("u1", dados);

      const [usuarioId, hash] = repository.atualizarSenha.mock.calls[0];
      expect(usuarioId).toBe("u1");
      expect(hash).not.toBe(dados.novaSenha);
      await expect(bcrypt.compare(dados.novaSenha, hash)).resolves.toBe(true);
    });

    test("recusa senha atual incorreta com 400 sem gravar", async () => {
      await expect(
        service.alterarMinhaSenha("u1", { ...dados, senhaAtual: "errada-123" }),
      ).rejects.toMatchObject({
        codigoStatus: 400,
        codigo: CodigoDeErro.REQUISICAO_INVALIDA,
        message: MENSAGENS.senhaAtualIncorreta,
        detalhes: [{ campo: "senhaAtual", mensagem: MENSAGENS.senhaAtualIncorreta }],
      });
      expect(repository.atualizarSenha).not.toHaveBeenCalled();
    });

    test("responde 404 quando a conta nao existe", async () => {
      repository.buscarSenha.mockResolvedValue(null);

      await expect(service.alterarMinhaSenha("u1", dados)).rejects.toMatchObject({
        codigoStatus: 404,
      });
    });

    test("responde 404 quando a conta some antes da gravacao", async () => {
      repository.atualizarSenha.mockResolvedValue({ count: 0 });

      await expect(service.alterarMinhaSenha("u1", dados)).rejects.toMatchObject({
        codigoStatus: 404,
      });
    });
  });
});

describe("UsuariosController: edicao da propria conta", () => {
  let service: jest.Mocked<UsuariosService>;
  let controller: UsuariosController;
  const next = jest.fn() as NextFunction;

  function criarResponseMock() {
    const json = jest.fn();
    const status = jest.fn(() => ({ json }));
    return { response: { status } as unknown as Response, status, json };
  }

  function criarRequest(body: object, usuario?: { id: string }) {
    return { usuario, body } as unknown as Request<unknown, unknown, never>;
  }

  beforeEach(() => {
    service = {
      atualizarMeusDados: jest.fn(),
      atualizarMeusDadosAcademicos: jest.fn(),
      alterarMinhaSenha: jest.fn(),
    } as unknown as jest.Mocked<UsuariosService>;
    controller = new UsuariosController(service);
    jest.clearAllMocks();
  });

  test("atualizarMeusDados usa o id do token e responde 200", async () => {
    const dados = { nome: "Joao", nickname: "joao" };
    service.atualizarMeusDados.mockResolvedValue(dados);
    const { response, status, json } = criarResponseMock();

    await controller.atualizarMeusDados(criarRequest(dados, { id: "u1" }), response, next);

    expect(service.atualizarMeusDados).toHaveBeenCalledWith("u1", dados);
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith({ mensagem: MENSAGENS.dadosPessoaisAtualizados, dados });
  });

  test("alterarMinhaSenha usa o id do token e responde 200", async () => {
    const dados = { senhaAtual: "a", novaSenha: "b", confirmacaoNovaSenha: "b" };
    service.alterarMinhaSenha.mockResolvedValue();
    const { response, status, json } = criarResponseMock();

    await controller.alterarMinhaSenha(criarRequest(dados, { id: "u1" }), response, next);

    expect(service.alterarMinhaSenha).toHaveBeenCalledWith("u1", dados);
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith({ mensagem: MENSAGENS.senhaAlterada, dados: null });
  });

  test("atualizarMeusDadosAcademicos usa o id do token e responde 200", async () => {
    const dados = { instituicao: UNB, curso: "Medicina", periodo: "6o Periodo" };
    service.atualizarMeusDadosAcademicos.mockResolvedValue(dados);
    const { response, status, json } = criarResponseMock();

    await controller.atualizarMeusDadosAcademicos(criarRequest(dados, { id: "u1" }), response, next);

    expect(service.atualizarMeusDadosAcademicos).toHaveBeenCalledWith("u1", dados);
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith({ mensagem: MENSAGENS.dadosAcademicosAtualizados, dados });
  });

  test.each(["atualizarMeusDados", "atualizarMeusDadosAcademicos", "alterarMinhaSenha"] as const)(
    "%s sem usuario autenticado encaminha 401",
    async (metodo) => {
      const { response } = criarResponseMock();

      await controller[metodo](criarRequest({}), response, next);

      expect(next).toHaveBeenCalledWith(expect.objectContaining({ codigoStatus: 401 }));
      expect(service[metodo]).not.toHaveBeenCalled();
    },
  );

  test("encaminha erros do service ao middleware", async () => {
    const erro = new ErroAplicacao({
      codigoStatus: 409,
      codigo: CodigoDeErro.CONFLITO,
      mensagem: "x",
    });
    service.atualizarMeusDados.mockRejectedValue(erro);
    const { response } = criarResponseMock();

    await controller.atualizarMeusDados(criarRequest({}, { id: "u1" }), response, next);

    expect(next).toHaveBeenCalledWith(erro);
  });
});
