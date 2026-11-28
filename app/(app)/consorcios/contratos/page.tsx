import { redirect } from "next/navigation";

/**
 * Carteira única (decisão do usuário, 28/11/2026): a lista de contratos
 * de consórcio é a Carteira de Cartas. Esta rota antiga leva para lá, para
 * não quebrar favoritos e links. A página de cada contrato
 * (/consorcios/contratos/[id]) continua: é onde ficam parcelas, lances,
 * documentos e tarefas do contrato, e a ficha da carta aponta para ela.
 * Contrato novo nasce em Cartas de Crédito → Nova Operação.
 */
export default function ContratosPage() {
  redirect("/cartas-de-credito/carteira");
}
