jest.mock("@prisma/client", () => {
  const mockPrisma = {
    amizade: { deleteMany: jest.fn(), createMany: jest.fn() },
    exemplo: { deleteMany: jest.fn(), createMany: jest.fn() },
    usuario: { upsert: jest.fn() },
    $disconnect: jest.fn(),
  };

  return {
    __mockPrisma: mockPrisma,
    PrismaClient: jest.fn(() => mockPrisma),
    PerfilUsuario: { ADMIN: "ADMIN", PROFESSOR: "PROFESSOR", ALUNO: "ALUNO" },
    StatusUsuario: { ATIVO: "ATIVO" },
    StatusAmizade: { ATIVO: "ATIVO", PENDENTE: "PENDENTE", RECUSADO: "RECUSADO" },
  };
});

import { main } from "../../../prisma/seed";

type PrismaClienteFalso = {
  amizade: { deleteMany: jest.Mock; createMany: jest.Mock };
  exemplo: { deleteMany: jest.Mock; createMany: jest.Mock };
  usuario: { upsert: jest.Mock };
};

const { __mockPrisma: mockPrisma } = jest.requireMock("@prisma/client") as {
  __mockPrisma: PrismaClienteFalso;
};

describe("prisma/seed.ts: bloqueio em produção", () => {
  const valorOriginal = process.env.ANATOQUIZUP_PRODUCTION;

  afterEach(() => {
    if (valorOriginal === undefined) delete process.env.ANATOQUIZUP_PRODUCTION;
    else process.env.ANATOQUIZUP_PRODUCTION = valorOriginal;
  });

  it("recusa rodar e nao toca no banco quando ANATOQUIZUP_PRODUCTION=true", async () => {
    process.env.ANATOQUIZUP_PRODUCTION = "true";
    const avisoSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

    await main();

    expect(avisoSpy).toHaveBeenCalledWith(expect.stringContaining("ANATOQUIZUP_PRODUCTION"));
    expect(mockPrisma.usuario.upsert).not.toHaveBeenCalled();
    expect(mockPrisma.amizade.deleteMany).not.toHaveBeenCalled();
    expect(mockPrisma.exemplo.deleteMany).not.toHaveBeenCalled();

    avisoSpy.mockRestore();
  });
});
