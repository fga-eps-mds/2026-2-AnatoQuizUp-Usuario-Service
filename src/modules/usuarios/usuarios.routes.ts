import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import { PAPEIS } from "@/shared/constants/papeis";
import { middlewarePapeis } from "@/shared/middlewares/papeis.middleware";
import { validarRequisicao } from "@/shared/middlewares/validacao.middleware";

import { UsuariosController } from "./usuarios.controller";
import { UsuariosRepository } from "./usuarios.repository";
import {
  schemaAlterarMinhaSenha,
  schemaAtualizarMeusDados,
  schemaAtualizarMeusDadosAcademicos,
  schemaBuscarAlunos,
  schemaBuscarUsuarioPorId,
  schemaBuscarUsuariosPorIds,
  schemaSalvarAvatar,
} from "./usuarios.schemas";
import { UsuariosService } from "./usuarios.service";

// Rotas de usuarios. Compoe as dependencias e registra as buscas; algumas restritas
// a gestao (professor/admin) e outras abertas a qualquer usuario autenticado.
const usuariosRepository = new UsuariosRepository();
const usuariosService = new UsuariosService(usuariosRepository);
const usuariosController = new UsuariosController(usuariosService);

const usuariosRouter = Router();

// Guarda de papel para as rotas que so a gestao pode acessar.
const apenasGestao = middlewarePapeis(PAPEIS.PROFESSOR, PAPEIS.ADMINISTRADOR);
const apenasAluno = middlewarePapeis(PAPEIS.ALUNO);
// A autenticacao global e apenasAluno rodam antes do limite. O ID evita que
// alunos diferentes compartilhem a cota pelo IP da conexao do BFF.
const limiteSalvarAvatar = rateLimit({
  windowMs: 60_000,
  limit: 30,
  keyGenerator: (request) => request.usuario!.id,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

// Busca de alunos: restrita a gestao.
usuariosRouter.get(
  "/alunos",
  apenasGestao,
  validarRequisicao(schemaBuscarAlunos, "query"),
  usuariosController.buscarAlunos,
);

usuariosRouter.get(
  "/",
  apenasGestao,
  validarRequisicao(schemaBuscarUsuariosPorIds, "query"),
  usuariosController.buscarPorIds,
);

// Lista de alunos com perfil visivel — base do ranking geral.
// Acessivel a qualquer usuario autenticado (inclusive alunos).
usuariosRouter.get("/visiveis", usuariosController.buscarVisiveis);

// Edicao da propria conta: o usuario vem do token, entao ninguem altera outra conta.
// Ficam antes do `/:id` pelo mesmo motivo das rotas de avatar abaixo.
usuariosRouter.patch(
  "/eu",
  validarRequisicao(schemaAtualizarMeusDados, "body"),
  usuariosController.atualizarMeusDados,
);

usuariosRouter.patch(
  "/eu/dados-academicos",
  apenasAluno,
  validarRequisicao(schemaAtualizarMeusDadosAcademicos, "body"),
  usuariosController.atualizarMeusDadosAcademicos,
);

usuariosRouter.patch(
  "/eu/senha",
  validarRequisicao(schemaAlterarMinhaSenha, "body"),
  usuariosController.alterarMinhaSenha,
);

// Rota do Avatar
// IMPORTANTE: Fica antes do `/:id` para que "meu-avatar" não seja confundido com um ID de usuário.

usuariosRouter.get(
  "/meu-avatar",
  usuariosController.obterMeuAvatar
);

usuariosRouter.put(
  "/meu-avatar",
  apenasAluno,
  limiteSalvarAvatar,
  validarRequisicao(schemaSalvarAvatar, "body"),
  usuariosController.salvarMeuAvatar,
);

usuariosRouter.get(
  "/:id/avatar",
  validarRequisicao(schemaBuscarUsuarioPorId, "params"),
  usuariosController.obterAvatarPorId,
);

// Busca publica por id: acessivel a qualquer papel autenticado.
// Retorna apenas { id, nome, papel } — sem dados sensiveis.
usuariosRouter.get(
  "/:id",
  validarRequisicao(schemaBuscarUsuarioPorId, "params"),
  usuariosController.buscarPorIdPublico,
);

export { usuariosRouter };
