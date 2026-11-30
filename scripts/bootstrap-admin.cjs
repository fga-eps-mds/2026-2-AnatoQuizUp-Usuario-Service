#!/usr/bin/env node
"use strict";

// Cria (ou atualiza) o administrador inicial a partir de envs, de forma idempotente
// (upsert por email). Hash com o mesmo custo usado no cadastro normal. Nunca loga a senha.

const bcrypt = require("bcryptjs");
const { PrismaClient, PerfilUsuario, StatusUsuario } = require("@prisma/client");

const BCRYPT_SALT_ROUNDS = 10;
const VARIAVEIS_OBRIGATORIAS = ["ADMIN_EMAIL", "ADMIN_PASSWORD", "ADMIN_NOME"];

async function main() {
  const faltantes = VARIAVEIS_OBRIGATORIAS.filter((nome) => !process.env[nome]);

  if (faltantes.length > 0) {
    console.error(`Variaveis obrigatorias ausentes: ${faltantes.join(", ")}`);
    process.exit(1);
  }

  const email = process.env.ADMIN_EMAIL;
  const nome = process.env.ADMIN_NOME;
  const senhaHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, BCRYPT_SALT_ROUNDS);

  const prisma = new PrismaClient();

  try {
    await prisma.usuario.upsert({
      where: { email },
      update: { nome, senha: senhaHash, perfil: PerfilUsuario.ADMIN, status: StatusUsuario.ATIVO },
      create: { nome, email, senha: senhaHash, perfil: PerfilUsuario.ADMIN, status: StatusUsuario.ATIVO },
    });
    console.log(`Administrador inicial pronto (${email}).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Falha ao criar o administrador inicial.", error);
  process.exit(1);
});
