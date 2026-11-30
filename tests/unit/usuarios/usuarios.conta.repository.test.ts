import { prisma } from "@/config/db";

import { UsuariosRepository } from "../../../src/modules/usuarios/usuarios.repository";

jest.mock("@/config/db", () => ({
  prisma: {
    usuario: {
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

const findFirstMock = prisma.usuario.findFirst as jest.Mock;
const updateManyMock = prisma.usuario.updateMany as jest.Mock;

// Consultas e gravacoes da edicao da propria conta.
describe("UsuariosRepository: edicao da propria conta", () => {
  const repository = new UsuariosRepository();

  beforeEach(() => jest.clearAllMocks());

  test("buscarSenha le so o hash de uma conta nao excluida", async () => {
    findFirstMock.mockResolvedValue({ senha: "hash" });

    await expect(repository.buscarSenha("u1")).resolves.toEqual({ senha: "hash" });
    expect(findFirstMock).toHaveBeenCalledWith({
      where: { id: "u1", excluidoEm: null },
      select: { senha: true },
    });
  });

  test("buscarIdPorNickname procura o dono do nickname", async () => {
    findFirstMock.mockResolvedValue({ id: "u2" });

    await expect(repository.buscarIdPorNickname("joao")).resolves.toEqual({ id: "u2" });
    expect(findFirstMock).toHaveBeenCalledWith({
      where: { nickname: "joao" },
      select: { id: true },
    });
  });

  test("atualizarDadosPessoais grava so nome e nickname da conta", async () => {
    updateManyMock.mockResolvedValue({ count: 1 });

    await repository.atualizarDadosPessoais("u1", { nome: "Joao", nickname: "joao" });

    expect(updateManyMock).toHaveBeenCalledWith({
      where: { id: "u1", excluidoEm: null },
      data: { nome: "Joao", nickname: "joao" },
    });
  });

  test("atualizarDadosAcademicos grava so os dados academicos de um aluno", async () => {
    updateManyMock.mockResolvedValue({ count: 1 });

    await repository.atualizarDadosAcademicos("u1", {
      instituicao: "Universidade de Brasilia",
      curso: "Medicina",
      periodo: "6o Periodo",
    });

    expect(updateManyMock).toHaveBeenCalledWith({
      where: { id: "u1", perfil: "ALUNO", excluidoEm: null },
      data: { instituicao: "Universidade de Brasilia", curso: "Medicina", semestre: "6o Periodo" },
    });
  });

  test("atualizarSenha grava so o hash da senha da conta", async () => {
    updateManyMock.mockResolvedValue({ count: 1 });

    await repository.atualizarSenha("u1", "novo-hash");

    expect(updateManyMock).toHaveBeenCalledWith({
      where: { id: "u1", excluidoEm: null },
      data: { senha: "novo-hash" },
    });
  });
});
