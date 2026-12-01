import type { LucideIcon } from "lucide-react";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  ArrowUpRight,
  CalendarCheck,
  BookOpen,
  BriefcaseBusiness,
  Cable,
  Calculator,
  CreditCard,
  Dices,
  FileBarChart,
  FileJson,
  Sparkles,
  FileText,
  FolderKanban,
  History,
  FilePlus2,
  ArrowLeftRight,
  Files,
  CalendarClock,
  Layers,
  Trophy,
  HandCoins,
  UserRoundCheck,
  ScanSearch,
  Gauge,
  ReceiptText,
  BarChart3,
  UserPlus,
  WalletCards,
  Landmark,
  LayoutDashboard,
  Lock,
  MessageSquareText,
  PiggyBank,
  Radar,
  Receipt,
  ScrollText,
  Scale,
  ShieldCheck,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";

export type SidebarItem = {
  label: string;
  icon: LucideIcon;
  href: string;
  badge?: string;
};

export type SidebarGroup = {
  title?: string;
  items: SidebarItem[];
};

export type KpiCardData = {
  title: string;
  value: string;
  change: string;
  delta: number;
  icon: LucideIcon;
};

export type WealthPoint = {
  month: string;
  value: number;
};

export type AllocationItem = {
  name: string;
  value: number;
};

export type AttentionItem = {
  description: string;
  priority: "Alta" | "Média" | "Baixa";
  quantity: number;
  icon: LucideIcon;
};

export type RelationshipSummaryData = {
  label: string;
  value: string;
};

export type PipelineStage = {
  name: string;
  value: string;
};

export type GoalItem = {
  label: string;
  value: string;
  target: string;
  progress: number;
};

export type RecentActivityItem = {
  title: string;
  time: string;
};

export const navigationGroups: SidebarGroup[] = [
  {
    items: [
      { label: "Dashboard", icon: LayoutDashboard, href: "/dashboard" },
      // Acesso rápido ao treinamento da roleta (fase de apresentação aos sócios).
      { label: "Treinamento · Roleta", icon: Dices, href: "/consorcios/motor/treinamento", badge: "Teste" },
    ],
  },
  {
    title: "Relacionamento",
    items: [
      { label: "Painel de Relacionamento", icon: Radar, href: "/crm" },
      { label: "Clientes", icon: Users, href: "/clientes" },
      { label: "Leads", icon: MessageSquareText, href: "/leads" },
      { label: "Oportunidades", icon: TrendingUp, href: "/oportunidades" },
      { label: "Desempenho comercial", icon: Trophy, href: "/desempenho" },
      { label: "Tarefas", icon: FolderKanban, href: "/tarefas" },
    ],
  },
  {
    title: "Patrimônio",
    items: [
      { label: "Visão geral", icon: Gauge, href: "/patrimonio" },
      { label: "Investimentos", icon: BriefcaseBusiness, href: "/patrimonio/investimentos" },
      { label: "Contas", icon: Landmark, href: "/patrimonio/contas" },
      { label: "Passivos", icon: CreditCard, href: "/patrimonio/passivos" },
      { label: "Metas", icon: PiggyBank, href: "/patrimonio/metas" },
    ],
  },
  {
    title: "Consórcios",
    items: [
      { label: "Parcelas", icon: Wallet, href: "/consorcios/parcelas" },
      { label: "Lances", icon: ArrowUpRight, href: "/consorcios/lances" },
      { label: "Conferência de apuração", icon: Calculator, href: "/consorcios/motor" },
    ],
  },
  {
    title: "Cartas de Crédito",
    items: [
      { label: "Visão geral", icon: Gauge, href: "/cartas-de-credito" },
      { label: "Carteira de Cartas", icon: WalletCards, href: "/cartas-de-credito/carteira" },
      { label: "Cadastro de Cliente", icon: UserPlus, href: "/cartas-de-credito/novo-cliente" },
      { label: "Nova Operação", icon: FilePlus2, href: "/cartas-de-credito/nova-operacao" },
      { label: "Extratos e Valores", icon: ReceiptText, href: "/cartas-de-credito/extratos" },
      { label: "Administradoras", icon: Landmark, href: "/cartas-de-credito/administradoras" },
      { label: "Grupos e Cotas", icon: Layers, href: "/cartas-de-credito/grupos" },
      { label: "Assembleias", icon: CalendarClock, href: "/cartas-de-credito/assembleias" },
      { label: "Contemplações", icon: Trophy, href: "/cartas-de-credito/contemplacoes" },
      { label: "Pós-Contemplação", icon: HandCoins, href: "/cartas-de-credito/pos-contemplacao" },
      { label: "Transferências de Cotas", icon: ArrowLeftRight, href: "/cartas-de-credito/transferencias" },
      { label: "Documentos", icon: Files, href: "/cartas-de-credito/documentos" },
      { label: "Área do Cliente", icon: UserRoundCheck, href: "/cartas-de-credito/area-do-cliente" },
      { label: "Histórico e Auditoria", icon: ScanSearch, href: "/cartas-de-credito/historico" },
    ],
  },
  { items: [{ label: "Pagamentos", icon: Receipt, href: "/pagamentos" }] },
  {
    // Gestão Financeira: o dinheiro DA INSTITUIÇÃO (separado de Pagamentos, que é o lado do cliente).
    title: "Gestão Financeira",
    items: [
      { label: "Visão geral", icon: Gauge, href: "/financeiro" },
      { label: "Receitas", icon: ArrowUpCircle, href: "/financeiro/receitas" },
      { label: "Despesas", icon: ArrowDownCircle, href: "/financeiro/despesas" },
      { label: "Custos fixos e variáveis", icon: Scale, href: "/financeiro/custos" },
      { label: "Contas a pagar", icon: CalendarClock, href: "/financeiro/contas-a-pagar" },
      { label: "Contas a receber", icon: CalendarCheck, href: "/financeiro/contas-a-receber" },
      { label: "Fluxo de caixa", icon: TrendingUp, href: "/financeiro/fluxo-de-caixa" },
      { label: "Orçamento", icon: Target, href: "/financeiro/orcamento" },
      { label: "Resultado e relatórios", icon: BarChart3, href: "/financeiro/resultado" },
      { label: "Retrato financeiro", icon: FileJson, href: "/financeiro/retrato" },
      { label: "IA contadora", icon: Sparkles, href: "/financeiro/contadora" },
      { label: "Fechamento do mês", icon: Lock, href: "/financeiro/fechamento" },
      { label: "Todos os lançamentos", icon: ReceiptText, href: "/financeiro/lancamentos" },
      { label: "Comissões", icon: HandCoins, href: "/financeiro/comissoes" },
      { label: "Contas", icon: Landmark, href: "/financeiro/contas" },
      { label: "Categorias e centros de custo", icon: Layers, href: "/financeiro/categorias" },
    ],
  },
  {
    title: "Documentos",
    items: [
      { label: "Cofre digital", icon: ShieldCheck, href: "/documentos/cofre" },
      { label: "Documentos", icon: FileText, href: "/documentos/documentos" },
    ],
  },
  {
    title: "Relatórios",
    items: [
      { label: "Central de Relatórios", icon: FileBarChart, href: "/relatorios" },
      { label: "Relatórios gerados", icon: History, href: "/relatorios/historico" },
    ],
  },
  {
    title: "Integrações",
    items: [
      { label: "Integrações", icon: Cable, href: "/integracoes" },
      { label: "Histórico de sincronização", icon: History, href: "/integracoes/historico" },
    ],
  },
  { items: [{ label: "Inteligência", icon: TrendingUp, href: "/inteligencia" }] },
  { items: [{ label: "Administração", icon: FolderKanban, href: "/administracao" }] },
  {
    title: "Ajuda e documentos",
    items: [
      { label: "Manual de uso", icon: BookOpen, href: "/ajuda" },
      { label: "Política de Privacidade", icon: Lock, href: "/privacidade" },
      { label: "Termos de Uso", icon: ScrollText, href: "/termos" },
    ],
  },
];
