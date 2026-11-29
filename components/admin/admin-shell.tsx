"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { AccessHistory } from "@/components/admin/access-history";
import { AccessMatrix } from "@/components/admin/access-matrix";
import { ActiveSessions } from "@/components/admin/active-sessions";
import { AddUserDialog } from "@/components/admin/add-user-dialog";
import { AdminAlerts } from "@/components/admin/admin-alerts";
import { AdminCharts } from "@/components/admin/admin-charts";
import { AdminKpis } from "@/components/admin/admin-kpis";
import { AuditCenter } from "@/components/admin/audit-center";
import { CompanySettingsForm, type OrganizationInfo } from "@/components/admin/company-settings-form";
import { MfaSettings } from "@/components/admin/mfa-settings";
import { NotificationsOverview } from "@/components/admin/notifications-overview";
import { PermissionGrid } from "@/components/admin/permission-grid";
import { RecentActivity } from "@/components/admin/recent-activity";
import { RolesOverview } from "@/components/admin/roles-overview";
import { SecurityOverview } from "@/components/admin/security-overview";
import { UsersTable } from "@/components/admin/users-table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AdminDashboardData, PermissionCatalogItem, RolePermissionGrant } from "@/lib/admin/types";

export function AdminShell({
  dashboardData,
  activityTrend,
  byModule,
  addedByNames,
  grants,
  catalog,
  canEditMatrix,
  organization,
  notificationsCount,
  canManage,
}: {
  dashboardData: AdminDashboardData;
  activityTrend: { day: string; total: number }[];
  byModule: { module: string; total: number }[];
  addedByNames: Map<string, string>;
  grants: RolePermissionGrant[];
  catalog: PermissionCatalogItem[];
  /** Só o Administrador muda a matriz (regra fixa, fora da própria matriz). */
  canEditMatrix: boolean;
  organization: OrganizationInfo;
  notificationsCount: number;
  canManage: boolean;
}) {
  // ?aba=usuarios (etc.) abre direto na aba — permite link direto para a lista de usuários.
  const searchParams = useSearchParams();
  const [tab, setTab] = useState(() => {
    const aba = searchParams.get("aba");
    return aba && ["dashboard", "usuarios", "perfis", "auditoria", "acessos", "configuracoes"].includes(aba) ? aba : "dashboard";
  });
  const [auditUserId, setAuditUserId] = useState<string | null>(null);

  function goToUserActivity(userId: string) {
    setAuditUserId(userId);
    setTab("auditoria");
  }

  return (
    <Tabs value={tab} onValueChange={(v) => v && setTab(String(v))}>
      {/* Convite sempre à vista, em qualquer aba — antes só existia dentro de "Usuários". */}
      {canManage ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-warning/50 bg-warning/10 px-4 py-3 animate-in fade-in slide-in-from-top-2 duration-500">
          <p className="text-body-sm text-foreground">
            <strong>Convide alguém</strong> por e-mail, com acesso permanente ou provisório (24 horas a 30 dias).
          </p>
          <AddUserDialog />
        </div>
      ) : null}
      <TabsList variant="line" className="w-full justify-start overflow-x-auto">
        <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
        <TabsTrigger value="usuarios">Usuários</TabsTrigger>
        <TabsTrigger value="perfis">Perfis e permissões</TabsTrigger>
        <TabsTrigger value="auditoria">Auditoria</TabsTrigger>
        <TabsTrigger value="acessos">Acessos</TabsTrigger>
        <TabsTrigger value="configuracoes">Configurações</TabsTrigger>
      </TabsList>

      <TabsContent value="dashboard" className="mt-5 space-y-6">
        <AdminKpis
          data={dashboardData}
          onGoToUsers={() => setTab("usuarios")}
          onGoToAlerts={() => document.getElementById("admin-alerts")?.scrollIntoView({ behavior: "smooth" })}
          onGoToActivity={() => setTab("auditoria")}
        />
        <div id="admin-alerts">
          <AdminAlerts alerts={dashboardData.alerts} />
        </div>
        <AdminCharts countsByRole={dashboardData.countsByRole} activityTrend={activityTrend} byModule={byModule} onGoToTab={setTab} />
        <RecentActivity entries={dashboardData.recentActivity} members={dashboardData.members} />
      </TabsContent>

      <TabsContent value="usuarios" className="mt-5">
        <UsersTable
          members={dashboardData.members}
          addedByNames={addedByNames}
          canManage={canManage}
          onViewActivities={goToUserActivity}
        />
      </TabsContent>

      <TabsContent value="perfis" className="mt-5 space-y-6">
        <RolesOverview members={dashboardData.members} />
        <AccessMatrix />
        <PermissionGrid grants={grants} catalog={catalog} canEdit={canEditMatrix} />
      </TabsContent>

      <TabsContent value="auditoria" className="mt-5">
        <AuditCenter key={auditUserId ?? "none"} members={dashboardData.members} initialUserId={auditUserId} />
      </TabsContent>

      <TabsContent value="acessos" className="mt-5 space-y-6">
        <ActiveSessions canManage={canManage} />
        <AccessHistory members={dashboardData.members} />
      </TabsContent>

      <TabsContent value="configuracoes" className="mt-5 space-y-6">
        <CompanySettingsForm organization={organization} canManage={canManage} />
        <MfaSettings members={dashboardData.members} canManage={canManage} />
        <NotificationsOverview totalNotifications={notificationsCount} />
        <SecurityOverview />
      </TabsContent>
    </Tabs>
  );
}
