import { PerfilUsuario, PrismaClient, StatusUsuario } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

type AparenciaE2E = {
  corCerebro: string;
  cabeloAvatar: string | null;
  acessorioAvatar: string | null;
  luvaAvatar: string | null;
  calcadoAvatar: string | null;
};

const APARENCIA_PADRAO: AparenciaE2E = {
  corCerebro: "rosa",
  cabeloAvatar: null,
  acessorioAvatar: null,
  luvaAvatar: null,
  calcadoAvatar: null,
};

/**
 * Alunos de teste dos E2E de loja e avatar (E2E.04). Os mesmos ids sao usados no
 * seed E2E do Quiz-Service (carteiras e inventarios) e nas fixtures de login da
 * Web; mudar aqui exige mudar la tambem. Senha de todos: 123456.
 */
export const ALUNOS_LOJA_AVATAR_E2E: {
  id: string;
  nome: string;
  nickname: string;
  email: string;
  aparencia: AparenciaE2E;
}[] = [
  {
    id: "aluno-loja-saldo",
    nome: "Lia Compradora",
    nickname: "lia-loja",
    email: "loja.saldo@seed.com",
    aparencia: APARENCIA_PADRAO,
  },
  {
    id: "aluno-loja-sem-saldo",
    nome: "Davi Sem Saldo",
    nickname: "davi-loja",
    email: "loja.semsaldo@seed.com",
    aparencia: APARENCIA_PADRAO,
  },
  {
    id: "aluno-avatar-itens",
    nome: "Iara Avatar",
    nickname: "iara-avatar",
    email: "avatar.itens@seed.com",
    // Ja usa o cabelo comprado; os demais itens comprados ficam para equipar nos testes.
    aparencia: { ...APARENCIA_PADRAO, corCerebro: "verde", cabeloAvatar: "trancas" },
  },
  {
    id: "aluno-loja-legado",
    nome: "Caio Legado",
    nickname: "caio-legado",
    email: "loja.legado@seed.com",
    aparencia: APARENCIA_PADRAO,
  },
];

/**
 * Cria (ou restaura) os alunos de teste da loja e do avatar e a aparencia salva de
 * cada um, sem mexer nos demais usuarios. Idempotente: serve para o seed inicial e
 * para restaurar o estado entre cenarios E2E.
 */
export async function semearLojaAvatarE2E() {
  const senha = await bcrypt.hash("123456", 10);

  for (const aluno of ALUNOS_LOJA_AVATAR_E2E) {
    const dados = {
      nome: aluno.nome,
      nickname: aluno.nickname,
      senha,
      perfil: PerfilUsuario.ALUNO,
      status: StatusUsuario.ATIVO,
      curso: "Medicina",
      semestre: "3",
      ...aluno.aparencia,
    };

    await prisma.usuario.upsert({
      where: { email: aluno.email },
      update: dados,
      create: { id: aluno.id, email: aluno.email, ...dados },
    });
  }

  console.log(`Alunos de teste da loja e do avatar prontos (${ALUNOS_LOJA_AVATAR_E2E.length}).`);
}

export const desconectarSeedLojaAvatarE2E = () => prisma.$disconnect();

// `npm run prisma:seed:e2e:loja-avatar`: restaura so os alunos de teste da loja e
// do avatar (usado pelos E2E entre cenarios).
if (require.main === module) {
  semearLojaAvatarE2E()
    .then(desconectarSeedLojaAvatarE2E)
    .catch(async (erro: unknown) => {
      console.error(erro);
      await desconectarSeedLojaAvatarE2E();
      process.exit(1);
    });
}
