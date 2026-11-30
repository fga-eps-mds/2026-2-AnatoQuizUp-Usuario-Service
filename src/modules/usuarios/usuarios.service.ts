import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";

import { MENSAGENS } from "@/shared/constants/mensagens";
import { CodigoDeErro } from "@/shared/errors/codigos-de-erro";
import { ErroAplicacao } from "@/shared/errors/erro-aplicacao";
import type { RespostaPaginada } from "@/shared/types/api.types";
import {
  montarMetadadosPaginacao,
  resolverParametrosPaginacao,
} from "@/shared/utils/paginacao.util";

import type {
  AlterarMinhaSenhaDto,
  AlunoVisivelDto,
  AtualizarMeusDadosAcademicosDto,
  AtualizarMeusDadosDto,
  BuscarAlunosQueryDto,
  ResumoUsuarioDto,
  UsuarioPublicoDto,
  AvatarUsuarioDto,
} from "./dto/usuario.types";
import {
  converterParaResumoUsuario,
  converterParaUsuarioPublico,
} from "./dto/usuario.types";
import type { UsuariosRepository } from "./usuarios.repository";

const BCRYPT_SALT_ROUNDS = 10;

// Violacao da unicidade do nickname (corrida entre a checagem e a gravacao).
function ehNicknameDuplicado(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
    return false;
  }

  return String(error.meta?.target ?? "").includes("nickname");
}

// Erro 409 de nickname em uso, com o campo para a tela destacar o apelido.
function erroNicknameEmUso() {
  return new ErroAplicacao({
    codigoStatus: 409,
    codigo: CodigoDeErro.CONFLITO,
    mensagem: MENSAGENS.nicknameJaCadastrado,
    detalhes: [{ campo: "nickname", mensagem: MENSAGENS.nicknameJaCadastrado }],
  });
}

function erroUsuarioNaoEncontrado() {
  return new ErroAplicacao({
    codigoStatus: 404,
    codigo: CodigoDeErro.NAO_ENCONTRADO,
    mensagem: MENSAGENS.usuarioNaoEncontrado,
  });
}

// Service de consultas de usuarios: orquestra paginacao e conversao para DTO,
// delegando o acesso a dados ao UsuariosRepository.
export class UsuariosService {
  constructor(private readonly usuariosRepository: UsuariosRepository) {}

  /**
   * Busca alunos de forma paginada, convertendo cada um para o DTO de resumo.
   *
   * @param query Filtro de busca e parametros de paginacao.
   * @returns Pagina de alunos resumidos com metadados de paginacao.
   */
  async buscarAlunos(
    query: BuscarAlunosQueryDto,
  ): Promise<RespostaPaginada<ResumoUsuarioDto>> {
    const paginacao = resolverParametrosPaginacao(query);
    const { data, total } = await this.usuariosRepository.buscarAlunos(query.busca, paginacao);

    return {
      dados: data.map(converterParaResumoUsuario),
      metadados: montarMetadadosPaginacao(paginacao, total),
    };
  }

  // Lista alunos visiveis (base do ranking); gestao pode incluir os privados.
  async buscarAlunosVisiveis(incluirPrivados = false): Promise<AlunoVisivelDto[]> {
    return this.usuariosRepository.buscarAlunosVisiveis(incluirPrivados);
  }

  // Resolve varios usuarios por id e converte para o DTO de resumo.
  async buscarUsuariosPorIds(ids: string[]): Promise<ResumoUsuarioDto[]> {
    const usuarios = await this.usuariosRepository.buscarAlunosPorIds(ids);
    return usuarios.map(converterParaResumoUsuario);
  }

  /**
   * Busca a projecao publica de um usuario por id.
   *
   * @param id Id do usuario.
   * @returns DTO publico do usuario.
   * @throws ErroAplicacao 404 quando o usuario nao existe.
   */
  async buscarPorIdPublico(id: string): Promise<UsuarioPublicoDto> {
    const usuario = await this.usuariosRepository.buscarPorIdPublico(id);

    if (!usuario) {
      throw new ErroAplicacao({
        codigoStatus: 404,
        codigo: CodigoDeErro.NAO_ENCONTRADO,
        mensagem: MENSAGENS.usuarioNaoEncontrado,
      });
    }

    return converterParaUsuarioPublico(usuario);
  }

  async obterMeuAvatar(usuarioId: string): Promise<AvatarUsuarioDto> {
    const avatar = await this.usuariosRepository.buscarAvatar(usuarioId);
    if (!avatar) {
      throw new ErroAplicacao({ codigoStatus: 404, codigo: CodigoDeErro.NAO_ENCONTRADO, mensagem: MENSAGENS.usuarioNaoEncontrado });
    }
    return { corCerebro: avatar.corCerebro, cabelo: avatar.cabeloAvatar, acessorio: avatar.acessorioAvatar, luva: avatar.luvaAvatar, calcado: avatar.calcadoAvatar };
  }

  /**
   * Atualiza nome e nickname do proprio usuario.
   *
   * @param usuarioId Usuario autenticado (vem do token, nunca do corpo).
   * @param dados Nome e nickname ja validados e normalizados.
   * @returns Os dados gravados.
   * @throws ErroAplicacao 409 quando o nickname pertence a outra conta.
   * @throws ErroAplicacao 404 quando a conta nao existe ou foi excluida.
   */
  async atualizarMeusDados(
    usuarioId: string,
    dados: AtualizarMeusDadosDto,
  ): Promise<AtualizarMeusDadosDto> {
    const donoDoNickname = await this.usuariosRepository.buscarIdPorNickname(dados.nickname);
    if (donoDoNickname && donoDoNickname.id !== usuarioId) {
      throw erroNicknameEmUso();
    }

    let resultado: { count: number };
    try {
      resultado = await this.usuariosRepository.atualizarDadosPessoais(usuarioId, dados);
    } catch (error) {
      if (ehNicknameDuplicado(error)) throw erroNicknameEmUso();
      throw error;
    }

    if (resultado.count === 0) throw erroUsuarioNaoEncontrado();

    return { nome: dados.nome, nickname: dados.nickname };
  }

  /**
   * Atualiza instituicao, curso e periodo do proprio aluno.
   *
   * @param usuarioId Aluno autenticado (vem do token, nunca do corpo).
   * @param dados Dados academicos ja validados contra as opcoes do cadastro.
   * @returns Os dados gravados.
   * @throws ErroAplicacao 404 quando a conta nao existe, foi excluida ou nao e de aluno.
   */
  async atualizarMeusDadosAcademicos(
    usuarioId: string,
    dados: AtualizarMeusDadosAcademicosDto,
  ): Promise<AtualizarMeusDadosAcademicosDto> {
    const resultado = await this.usuariosRepository.atualizarDadosAcademicos(usuarioId, dados);
    if (resultado.count === 0) throw erroUsuarioNaoEncontrado();

    return { instituicao: dados.instituicao, curso: dados.curso, periodo: dados.periodo };
  }

  /**
   * Troca a senha do proprio usuario depois de conferir a senha atual.
   *
   * @param usuarioId Usuario autenticado (vem do token, nunca do corpo).
   * @param dados Senha atual e nova senha ja validadas.
   * @throws ErroAplicacao 400 (REQUISICAO_INVALIDA) quando a senha atual nao confere.
   * @throws ErroAplicacao 404 quando a conta nao existe ou foi excluida.
   */
  async alterarMinhaSenha(usuarioId: string, dados: AlterarMinhaSenhaDto): Promise<void> {
    const usuario = await this.usuariosRepository.buscarSenha(usuarioId);
    if (!usuario) throw erroUsuarioNaoEncontrado();

    const senhaConfere = await bcrypt.compare(dados.senhaAtual, usuario.senha);
    if (!senhaConfere) {
      throw new ErroAplicacao({
        codigoStatus: 400,
        codigo: CodigoDeErro.REQUISICAO_INVALIDA,
        mensagem: MENSAGENS.senhaAtualIncorreta,
        detalhes: [{ campo: "senhaAtual", mensagem: MENSAGENS.senhaAtualIncorreta }],
      });
    }

    const senhaHash = await bcrypt.hash(dados.novaSenha, BCRYPT_SALT_ROUNDS);
    const resultado = await this.usuariosRepository.atualizarSenha(usuarioId, senhaHash);
    if (resultado.count === 0) throw erroUsuarioNaoEncontrado();
  }

  async salvarMeuAvatar(usuarioId: string, avatar: AvatarUsuarioDto): Promise<AvatarUsuarioDto> {
    const resultado = await this.usuariosRepository.salvarAvatar(usuarioId, avatar);
    if (resultado.count === 0) {
      throw new ErroAplicacao({ codigoStatus: 404, codigo: CodigoDeErro.NAO_ENCONTRADO, mensagem: MENSAGENS.usuarioNaoEncontrado });
    }
    return avatar;
  }
}
