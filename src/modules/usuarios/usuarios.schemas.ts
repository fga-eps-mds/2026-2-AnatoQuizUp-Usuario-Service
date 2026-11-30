import { z } from "zod";

import { schemaNicknameAluno, schemaNomeCompleto } from "@/modules/auth/aluno/aluno.schemas";
import {
  CURSOS_ALUNO_OPCOES,
  INSTITUICOES_ALUNO_OPCOES,
  PERIODOS_ALUNO_OPCOES,
  VALOR_NAO_SE_APLICA,
} from "@/shared/constants/opcoes-academicas";

// Schemas Zod das rotas de usuarios (buscas paginadas e por ids).

// Busca paginada de alunos com termo opcional.
export const schemaBuscarAlunos = z.object({
  busca: z.string().trim().min(1).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

// Recebe "ids" como CSV e transforma em lista limpa, sem vazios nem duplicados.
export const schemaBuscarUsuariosPorIds = z.object({
  ids: z
    .string()
    .trim()
    .min(1)
    .transform((ids) => ids.split(",").map((id) => id.trim()).filter(Boolean))
    .refine((ids) => ids.length > 0, {
      message: "Informe ao menos um id de usuario",
    })
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "A lista de ids nao pode conter valores duplicados",
    }),
});

// Valida o id na rota de busca publica por usuario.
export const schemaBuscarUsuarioPorId = z.object({
  id: z.string().trim().min(1, "Id do usuario e obrigatorio"),
});

// Edicao dos proprios dados pessoais: mesmas regras de nome e nickname do cadastro.
export const schemaAtualizarMeusDados = z.strictObject({
  nome: schemaNomeCompleto,
  nickname: schemaNicknameAluno,
});

// Edicao dos proprios dados academicos: so as opcoes oferecidas no cadastro. Como no
// cadastro, "Nao se aplica" vale para os tres campos juntos ou para nenhum.
export const schemaAtualizarMeusDadosAcademicos = z
  .strictObject({
    instituicao: z.enum(INSTITUICOES_ALUNO_OPCOES),
    curso: z.enum(CURSOS_ALUNO_OPCOES),
    periodo: z.enum(PERIODOS_ALUNO_OPCOES),
  })
  .refine(
    ({ instituicao, curso, periodo }) => {
      const naoSeAplica = [instituicao, curso, periodo].filter((valor) => valor === VALOR_NAO_SE_APLICA);
      return naoSeAplica.length === 0 || naoSeAplica.length === 3;
    },
    { message: "Nao se aplica deve ser escolhido para instituicao, curso e periodo juntos." },
  );

// Troca da propria senha: nova senha com o minimo do cadastro, confirmada e
// diferente da atual. A senha atual e conferida no service.
export const schemaAlterarMinhaSenha = z
  .strictObject({
    senhaAtual: z.string().min(1, "Informe a senha atual."),
    novaSenha: z.string().min(8, "A nova senha deve ter no minimo 8 caracteres."),
    confirmacaoNovaSenha: z.string(),
  })
  .refine((dados) => dados.novaSenha === dados.confirmacaoNovaSenha, {
    message: "Confirmacao de senha deve ser igual a nova senha.",
    path: ["confirmacaoNovaSenha"],
  })
  .refine((dados) => dados.novaSenha !== dados.senhaAtual, {
    message: "A nova senha deve ser diferente da senha atual.",
    path: ["novaSenha"],
  });

export const schemaSalvarAvatar = z.strictObject({
  corCerebro: z.enum(["rosa", "roxo", "azul", "verde", "laranja", "amarelo"]),
  cabelo: z
    .enum([
    "loiro",
    "cacheado",
    "moicano",
    "loiro-castanho",
    "loiro-ruivo",
    "cacheado-loiro",
    "cacheado-castanho",
    "moicano-loiro",
    "moicano-ruivo",
    "curto-cacheado",
    "trancas",
    "curto-grisalho",
    "curto-cacheado-loiro",
    ])
    .nullable(),
  acessorio: z
    .enum([
    "coroa",
    "oculos",
    "chapeu-formatura",
    "bone",
    "tiara",
    "oculos-sol",
    "chapeu-festa",
    "capacete",
    "chapeu-mago",
    "chapeu-chef",
    "chapeu-palha",
    "mascara-carnaval",
    "chapeu-cowboy",
    ])
    .nullable(),
  luva: z
    .enum([
    "luva-boxe",
    "luva-cirurgica",
    "luva-la",
    "luva-boxe-azul",
    "luva-boxe-verde",
    "luva-boxe-dourado",
    "luva-boxe-roxo",
    "luva-boxe-preta",
    "luva-la-rosa",
    "luva-la-verde",
    "luva-la-azul",
    "luva-jardinagem",
    "luva-goleiro",
    ])
    .nullable(),
  calcado: z
    .enum([
    "sapato-plantao",
    "tenis-cano-alto",
    "tenis-esportivo",
    "tenis-esportivo-vermelho",
    "tenis-esportivo-verde",
    "tenis-esportivo-amarelo",
    "tenis-esportivo-preto",
    "tenis-cano-alto-azul",
    "tenis-cano-alto-verde",
    "tenis-cano-alto-amarelo",
    "tenis-cano-alto-preto",
    "tenis-skate",
    "bota-coturno",
    ])
    .nullable(),
});
