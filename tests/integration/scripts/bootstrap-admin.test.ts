import { spawnSync } from "node:child_process";
import path from "node:path";

import bcrypt from "bcryptjs";

import { prisma } from "@/config/db";

const CAMINHO_SCRIPT = path.resolve(__dirname, "../../../scripts/bootstrap-admin.cjs");
const EMAIL_ADMIN_TESTE = "admin.bootstrap.teste@anatoquizup.com";

function rodarScript(envExtra: Record<string, string | undefined>) {
  const env: Record<string, string | undefined> = { ...process.env };
  delete env.ADMIN_EMAIL;
  delete env.ADMIN_PASSWORD;
  delete env.ADMIN_NOME;
  Object.assign(env, envExtra);

  return spawnSync(process.execPath, [CAMINHO_SCRIPT], { env, encoding: "utf8" });
}

describe("Integração: scripts/bootstrap-admin.cjs", () => {
  afterAll(async () => {
    await prisma.usuario.deleteMany({ where: { email: EMAIL_ADMIN_TESTE } });
  });

  it("sai com codigo != 0 e nao cria usuario quando falta env obrigatoria", async () => {
    const resultado = rodarScript({ ADMIN_EMAIL: EMAIL_ADMIN_TESTE });

    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toContain("ADMIN_PASSWORD");
    expect(resultado.stderr).toContain("ADMIN_NOME");

    const usuario = await prisma.usuario.findUnique({ where: { email: EMAIL_ADMIN_TESTE } });
    expect(usuario).toBeNull();
  });

  it("cria o administrador com hash bcrypt e nao loga a senha", async () => {
    const resultado = rodarScript({
      ADMIN_EMAIL: EMAIL_ADMIN_TESTE,
      ADMIN_PASSWORD: "SenhaForte123!",
      ADMIN_NOME: "Administrador Bootstrap",
    });

    expect(resultado.status).toBe(0);
    expect(resultado.stdout).not.toContain("SenhaForte123!");
    expect(resultado.stderr).not.toContain("SenhaForte123!");

    const usuario = await prisma.usuario.findUnique({ where: { email: EMAIL_ADMIN_TESTE } });
    expect(usuario).not.toBeNull();
    expect(usuario?.perfil).toBe("ADMIN");
    expect(usuario?.status).toBe("ATIVO");
    expect(usuario?.senha).not.toBe("SenhaForte123!");
    await expect(bcrypt.compare("SenhaForte123!", usuario!.senha)).resolves.toBe(true);
  });

  it("e idempotente: rodar de novo atualiza o mesmo usuario em vez de duplicar", async () => {
    rodarScript({
      ADMIN_EMAIL: EMAIL_ADMIN_TESTE,
      ADMIN_PASSWORD: "SenhaForte123!",
      ADMIN_NOME: "Administrador Bootstrap",
    });

    const segundaExecucao = rodarScript({
      ADMIN_EMAIL: EMAIL_ADMIN_TESTE,
      ADMIN_PASSWORD: "OutraSenha456!",
      ADMIN_NOME: "Administrador Bootstrap Renomeado",
    });

    expect(segundaExecucao.status).toBe(0);

    const usuarios = await prisma.usuario.findMany({ where: { email: EMAIL_ADMIN_TESTE } });
    expect(usuarios).toHaveLength(1);
    expect(usuarios[0].nome).toBe("Administrador Bootstrap Renomeado");
    await expect(bcrypt.compare("OutraSenha456!", usuarios[0].senha)).resolves.toBe(true);
  });
});
