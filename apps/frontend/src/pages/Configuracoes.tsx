import React, { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '../components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import type { ConfiguracaoUsuario, PermissionSummary, UpdateUsuarioPayload } from '@/types/configuracoes';
import {
  useConfiguracoesUsuarios,
  useCreateConfiguracaoUsuario,
  useUpdateConfiguracaoUsuario,
  useResetConfiguracaoUsuarioSenha,
  useConfiguracoesUsuarioPermissoes,
  useSetConfiguracoesUsuarioPermissoes,
  useUsuariosPaginationInfo,
} from '@/hooks/useConfiguracoesUsuarios';
import {
  useConfiguracoesPermissoes,
  useConfiguracoesRoles,
  useConfiguracoesRolePermissoes,
  useCreateConfiguracaoPermissao,
  useSetConfiguracoesRolePermissoes,
  usePermissionsPaginationInfo,
} from '@/hooks/useConfiguracoesPermissoes';
import {
  ArrowRight,
  BellRing,
  LifeBuoy,
  MoonStar,
  Palette,
  ShieldCheck,
  Users2,
  Mail,
  Smartphone,
  Bell,
  AlertTriangle,
  Cloud,
  Server,
  Database,
  FileDown,
  Clock,
} from 'lucide-react';

type NotificationChannel = 'email' | 'push' | 'sms';

const Configuracoes = () => {
  const [autoTheme, setAutoTheme] = useState(true);
  const [weeklySummary, setWeeklySummary] = useState(false);
  const [pushAlerts, setPushAlerts] = useState(true);
  const [digestDaily, setDigestDaily] = useState(true);
  const [digestMonthly, setDigestMonthly] = useState(false);
  const [channelPrefs, setChannelPrefs] = useState<Record<NotificationChannel, boolean>>({
    email: true,
    push: true,
    sms: false,
  });
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [automaticBackup, setAutomaticBackup] = useState(true);
  const [alertOnFailure, setAlertOnFailure] = useState(true);
  const [logRetention, setLogRetention] = useState('180');

  const organizationInfo = {
    name: 'Instituto Move Marias',
    timezone: 'America/Fortaleza (GMT-3)',
    contactEmail: 'gestao@movemarias.org',
    lastUpdate: 'Atualizado há 2 dias',
    members: 'Equipe com 18 usuários ativos',
  };

  const quickActions = [
    { label: 'Personalizar identidade visual', description: 'Cores, logotipo e favicon do portal', icon: Palette },
    { label: 'Revisar políticas de acesso', description: 'Papéis e permissões sensíveis', icon: ShieldCheck },
    { label: 'Gerenciar convites de usuários', description: 'Convide novos membros ou remova acessos', icon: Users2 },
  ];

  const channelOptions = [
    {
      key: 'email' as const,
      label: 'E-mail',
      description: 'Alertas detalhados enviados a administradores e gestores.',
      icon: Mail,
    },
    {
      key: 'push' as const,
      label: 'Notificações in-app',
      description: 'Avisos instantâneos na barra superior do sistema.',
      icon: Bell,
    },
    {
      key: 'sms' as const,
      label: 'SMS emergencial',
      description: 'Mensagens curtas para eventos críticos ou quedas de serviço.',
      icon: Smartphone,
    },
  ];

  const notificationPolicies = [
    { name: 'Formulários e feedbacks', detail: 'Entregas que aguardam validação', severity: 'moderate' as const },
    { name: 'Integrações externas', detail: 'Erros de sincronização ou webhooks falhos', severity: 'high' as const },
    { name: 'Segurança e acesso', detail: 'Tentativas de login suspeitas ou bloqueios', severity: 'critical' as const },
  ];

  const recentNotifications = [
    { title: 'Backup concluído', description: 'Arquivo disponível para download', time: 'há 2 horas' },
    { title: 'Nova beneficiária aprovada', description: 'Equipe Social adicionou um novo cadastro', time: 'há 6 horas' },
    { title: 'Integração do PicPay instável', description: 'Monitoramento detectou oscilação', time: 'ontem' },
  ];

  const environmentSummary = {
    version: 'v2.4.8',
    uptime: '36h ininterruptas',
    database: 'PostgreSQL 15 • São Paulo (AWS)',
    storageUsed: '43% de 120GB',
  };

  const integrationChecks = [
    { name: 'API Beneficiárias', status: 'operante', lastSync: 'há 3h', tone: 'success' as const },
    { name: 'Envio de SMS', status: 'instável', lastSync: 'há 8h', tone: 'warning' as const },
    { name: 'Financeiro PicPay', status: 'pausado', lastSync: 'há 1d', tone: 'critical' as const },
  ];

  const upcomingTasks = [
    { title: 'Verificar plano de recuperação', description: 'Atualizar runbook e contatos', due: 'Dentro de 5 dias' },
    { title: 'Auditoria trimestral', description: 'Exportar logs e revisar permissões', due: '1º de novembro' },
  ];

  const toneStyles: Record<'success' | 'warning' | 'critical', string> = {
    success: 'bg-success/15 text-success',
    warning: 'bg-warning/15 text-warning-foreground',
    critical: 'bg-destructive/15 text-destructive',
  };

  const severityBadge: Record<'moderate' | 'high' | 'critical', string> = {
    moderate: 'bg-muted/40 text-muted-foreground',
    high: 'bg-warning/20 text-warning-foreground',
    critical: 'bg-destructive/15 text-destructive',
  };

  const toggleChannel = (key: NotificationChannel) => (checked: boolean) => {
    setChannelPrefs((prev) => ({ ...prev, [key]: checked }));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold">Configurações</h1>
        <p className="text-muted-foreground">
          Defina padrões do sistema, mantenha os dados organizacionais atualizados e controle acessos da equipe.
        </p>
      </div>

      <Card className="border-border/60 bg-card/75 shadow-soft backdrop-blur-sm">
        <CardHeader>
          <CardTitle>Configurações do Sistema</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="geral">
            <TabsList className="flex flex-wrap gap-2 rounded-lg bg-muted/15 p-1">
              <TabsTrigger
                value="geral"
                className="rounded-md px-4 py-2 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:ring-1 data-[state=active]:ring-border/60"
              >
                Geral
              </TabsTrigger>
              <TabsTrigger
                value="usuarios"
                className="rounded-md px-4 py-2 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:ring-1 data-[state=active]:ring-border/60"
              >
                Usuários
              </TabsTrigger>
              <TabsTrigger
                value="papeis"
                className="rounded-md px-4 py-2 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:ring-1 data-[state=active]:ring-border/60"
              >
                Papéis
              </TabsTrigger>
              <TabsTrigger
                value="permissoes"
                className="rounded-md px-4 py-2 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:ring-1 data-[state=active]:ring-border/60"
              >
                Permissões
              </TabsTrigger>
              <TabsTrigger
                value="notificacoes"
                className="rounded-md px-4 py-2 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:ring-1 data-[state=active]:ring-border/60"
              >
                Notificações
              </TabsTrigger>
              <TabsTrigger
                value="sistema"
                className="rounded-md px-4 py-2 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:ring-1 data-[state=active]:ring-border/60"
              >
                Sistema
              </TabsTrigger>
            </TabsList>

            <TabsContent value="geral" className="space-y-6 pt-6">
              <div className="grid gap-4 lg:grid-cols-[1.8fr,1fr]">
                <Card className="shadow-soft">
                  <CardHeader className="flex flex-row items-start justify-between">
                    <div>
                      <CardTitle className="text-lg">Informações da organização</CardTitle>
                      <p className="text-sm text-muted-foreground">
                        Dados exibidos para toda a equipe e usados em relatórios oficiais.
                      </p>
                    </div>
                    <Badge variant="outline">{organizationInfo.lastUpdate}</Badge>
                  </CardHeader>
                  <CardContent className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <span className="text-xs uppercase text-muted-foreground">Nome</span>
                      <p className="font-medium">{organizationInfo.name}</p>
                    </div>
                    <div>
                      <span className="text-xs uppercase text-muted-foreground">Fuso horário</span>
                      <p className="font-medium">{organizationInfo.timezone}</p>
                    </div>
                    <div>
                      <span className="text-xs uppercase text-muted-foreground">Email principal</span>
                      <p className="font-medium">{organizationInfo.contactEmail}</p>
                    </div>
                    <div>
                      <span className="text-xs uppercase text-muted-foreground">Equipe</span>
                      <p className="font-medium">{organizationInfo.members}</p>
                    </div>
                  </CardContent>
                  <CardFooter className="flex justify-end border-t border-border/50 bg-muted/5">
                    <Button variant="outline" size="sm">
                      Atualizar dados
                    </Button>
                  </CardFooter>
                </Card>

                <Card className="shadow-soft">
                  <CardHeader>
                    <CardTitle className="text-lg">Preferências globais</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Ajustes que impactam todas as unidades e usuários.
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 p-3">
                      <div className="flex items-start gap-3">
                        <MoonStar className="mt-1 h-4 w-4 text-primary" />
                        <div>
                          <p className="text-sm font-medium">Modo escuro automático</p>
                          <p className="text-xs text-muted-foreground">
                            Alinha o tema com a preferência do dispositivo dos usuários.
                          </p>
                        </div>
                      </div>
                      <Switch checked={autoTheme} onCheckedChange={setAutoTheme} aria-label="Alternar modo escuro automático" />
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 p-3">
                      <div className="flex items-start gap-3">
                        <BellRing className="mt-1 h-4 w-4 text-primary" />
                        <div>
                          <p className="text-sm font-medium">Resumo semanal por email</p>
                          <p className="text-xs text-muted-foreground">
                            Receba indicadores e pendências toda segunda-feira.
                          </p>
                        </div>
                      </div>
                      <Switch checked={weeklySummary} onCheckedChange={setWeeklySummary} aria-label="Alternar envio de resumo semanal" />
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 p-3">
                      <div className="flex items-start gap-3">
                        <ShieldCheck className="mt-1 h-4 w-4 text-primary" />
                        <div>
                          <p className="text-sm font-medium">Alertas críticos em push</p>
                          <p className="text-xs text-muted-foreground">
                            Notifique imediatamente sobre acessos suspeitos ou erros de integração.
                          </p>
                        </div>
                      </div>
                      <Switch checked={pushAlerts} onCheckedChange={setPushAlerts} aria-label="Alternar alertas críticos" />
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-4 lg:grid-cols-[1.3fr,1fr]">
                <Card className="shadow-soft">
                  <CardHeader>
                    <CardTitle className="text-lg">Ações rápidas</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Simplifique a configuração inicial ou manutenções periódicas.
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {quickActions.map((action) => (
                      <Button key={action.label} variant="ghost" className="group flex w-full items-center justify-between rounded-md border border-transparent bg-muted/5 px-4 py-3 text-left transition hover:border-border/60 hover:bg-muted/10">
                        <span className="flex items-start gap-3">
                          <action.icon className="mt-0.5 h-4 w-4 text-primary" />
                          <span>
                            <span className="block text-sm font-medium">{action.label}</span>
                            <span className="mt-0.5 block text-xs text-muted-foreground">{action.description}</span>
                          </span>
                        </span>
                        <ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-1" />
                      </Button>
                    ))}
                  </CardContent>
                </Card>

                <Card className="shadow-soft">
                  <CardHeader>
                    <CardTitle className="text-lg">Suporte & governança</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Recursos para manter o ambiente seguro e atualizado.
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="rounded-md border border-border/60 bg-muted/5 p-3">
                      <p className="flex items-center gap-2 text-sm font-medium">
                        <LifeBuoy className="h-4 w-4 text-primary" />
                        Canal de suporte
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        suporte@movemarias.org • SLA de 8h úteis
                      </p>
                    </div>
                    <Separator />
                    <div>
                      <p className="text-sm font-medium">Boas práticas</p>
                      <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                        <li>• Revise permissões trimestralmente.</li>
                        <li>• Atualize dados institucionais após assembleias.</li>
                        <li>• Garanta backups semanais da base de dados.</li>
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="usuarios" className="pt-6">
              <UsuariosTab />
            </TabsContent>

            <TabsContent value="papeis" className="pt-6">
              <PapeisTab />
            </TabsContent>

            <TabsContent value="permissoes" className="pt-6">
              <PermissoesTab />
            </TabsContent>

            <TabsContent value="notificacoes" className="pt-6">
              <div className="grid gap-4 lg:grid-cols-[1.4fr,1fr]">
                <Card className="shadow-soft">
                  <CardHeader>
                    <CardTitle className="text-lg">Canais de alerta</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Defina por onde cada comunicação deve chegar para a equipe administrativa.
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {channelOptions.map((channel) => (
                      <div
                        key={channel.key}
                        className="flex items-center justify-between gap-2 rounded-md border border-border/60 p-3"
                      >
                        <div className="flex items-start gap-3">
                          <channel.icon className="mt-1 h-4 w-4 text-primary" />
                          <div>
                            <p className="text-sm font-medium">{channel.label}</p>
                            <p className="text-xs text-muted-foreground">{channel.description}</p>
                          </div>
                        </div>
                        <Switch
                          checked={channelPrefs[channel.key]}
                          onCheckedChange={toggleChannel(channel.key)}
                          aria-label={`Alternar canal ${channel.label}`}
                        />
                      </div>
                    ))}
                  </CardContent>
                  <CardFooter className="flex justify-end border-t border-border/50 bg-muted/5">
                    <Button variant="outline" size="sm">
                      Editar templates de envio
                    </Button>
                  </CardFooter>
                </Card>

                <Card className="shadow-soft">
                  <CardHeader>
                    <CardTitle className="text-lg">Resumo e janelas</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Controle quando os usuários recebem consolidados ou alertas fora do horário.
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 p-3">
                      <div className="flex items-start gap-3">
                        <Clock className="mt-1 h-4 w-4 text-primary" />
                        <div>
                          <p className="text-sm font-medium">Resumo diário</p>
                          <p className="text-xs text-muted-foreground">Enviado às 18h com um balanço das atividades.</p>
                        </div>
                      </div>
                      <Switch
                        checked={digestDaily}
                        onCheckedChange={setDigestDaily}
                        aria-label="Alternar resumo diário"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 p-3">
                      <div className="flex items-start gap-3">
                        <Bell className="mt-1 h-4 w-4 text-primary" />
                        <div>
                          <p className="text-sm font-medium">Resumo semanal (segunda-feira)</p>
                          <p className="text-xs text-muted-foreground">
                            Consolidado com engajamento, formulários e alertas críticos.
                          </p>
                        </div>
                      </div>
                      <Switch
                        checked={weeklySummary}
                        onCheckedChange={setWeeklySummary}
                        aria-label="Alternar resumo semanal"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 p-3">
                      <div className="flex items-start gap-3">
                        <AlertTriangle className="mt-1 h-4 w-4 text-primary" />
                        <div>
                          <p className="text-sm font-medium">Silenciar notificações fora do expediente</p>
                          <p className="text-xs text-muted-foreground">
                            Urgências continuam chegando via SMS emergencial.
                          </p>
                        </div>
                      </div>
                      <Switch
                        checked={!pushAlerts}
                        onCheckedChange={(value) => setPushAlerts(!value)}
                        aria-label="Alternar modo silencioso"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 p-3">
                      <div className="flex items-start gap-3">
                        <Cloud className="mt-1 h-4 w-4 text-primary" />
                        <div>
                          <p className="text-sm font-medium">Resumo mensal</p>
                          <p className="text-xs text-muted-foreground">
                            Relatório exportável com KPIs e comparativos.
                          </p>
                        </div>
                      </div>
                      <Switch
                        checked={digestMonthly}
                        onCheckedChange={setDigestMonthly}
                        aria-label="Alternar resumo mensal"
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-4 lg:grid-cols-[1.3fr,1fr]">
                <Card className="shadow-soft">
                  <CardHeader>
                    <CardTitle className="text-lg">Categorias monitoradas</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Ajuste prioridades conforme a criticidade de cada operação.
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {notificationPolicies.map((policy) => (
                      <div
                        key={policy.name}
                        className="flex items-start justify-between rounded-md border border-border/60 bg-muted/5 p-3"
                      >
                        <div>
                          <p className="text-sm font-medium">{policy.name}</p>
                          <p className="text-xs text-muted-foreground">{policy.detail}</p>
                        </div>
                        <Badge className={`text-xs ${severityBadge[policy.severity]}`}>
                          {policy.severity === 'moderate' && 'Média'}
                          {policy.severity === 'high' && 'Alta'}
                          {policy.severity === 'critical' && 'Crítica'}
                        </Badge>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card className="shadow-soft">
                  <CardHeader>
                    <CardTitle className="text-lg">Últimos envios</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Monitoramento rápido do que já foi comunicado para a equipe.
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {recentNotifications.map((item) => (
                      <div key={item.title} className="rounded-md border border-border/60 bg-muted/5 p-3">
                        <p className="text-sm font-medium">{item.title}</p>
                        <p className="text-xs text-muted-foreground">{item.description}</p>
                        <p className="mt-1 text-xs text-muted-foreground/80">{item.time}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="sistema" className="pt-6">
              <div className="grid gap-4 lg:grid-cols-[1.4fr,1fr]">
                <Card className="shadow-soft">
                  <CardHeader>
                    <CardTitle className="text-lg">Ambiente e infraestrutura</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Panorama geral do que está rodando em produção agora.
                    </p>
                  </CardHeader>
                  <CardContent className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-md border border-border/60 bg-muted/5 p-3">
                      <p className="flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                        <Server className="h-4 w-4 text-primary" />
                        Versão da aplicação
                      </p>
                      <p className="mt-2 text-sm font-medium">{environmentSummary.version}</p>
                    </div>
                    <div className="rounded-md border border-border/60 bg-muted/5 p-3">
                      <p className="flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                        <Clock className="h-4 w-4 text-primary" />
                        Uptime
                      </p>
                      <p className="mt-2 text-sm font-medium">{environmentSummary.uptime}</p>
                    </div>
                    <div className="rounded-md border border-border/60 bg-muted/5 p-3">
                      <p className="flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                        <Database className="h-4 w-4 text-primary" />
                        Banco de dados
                      </p>
                      <p className="mt-2 text-sm font-medium">{environmentSummary.database}</p>
                    </div>
                    <div className="rounded-md border border-border/60 bg-muted/5 p-3">
                      <p className="flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                        <Cloud className="h-4 w-4 text-primary" />
                        Armazenamento
                      </p>
                      <p className="mt-2 text-sm font-medium">{environmentSummary.storageUsed}</p>
                    </div>
                  </CardContent>
                  <CardFooter className="flex justify-end border-t border-border/50 bg-muted/5">
                    <Button variant="outline" size="sm">
                      Ver status em tempo real
                    </Button>
                  </CardFooter>
                </Card>

                <Card className="shadow-soft">
                  <CardHeader>
                    <CardTitle className="text-lg">Operações automáticas</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Ajuste as rotinas de manutenção e segurança do sistema.
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 p-3">
                      <div className="flex items-start gap-3">
                        <AlertTriangle className="mt-1 h-4 w-4 text-primary" />
                        <div>
                          <p className="text-sm font-medium">Modo manutenção</p>
                          <p className="text-xs text-muted-foreground">
                            Bloqueia novos acessos e exibe aviso para a equipe.
                          </p>
                        </div>
                      </div>
                      <Switch
                        checked={maintenanceMode}
                        onCheckedChange={setMaintenanceMode}
                        aria-label="Alternar modo manutenção"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 p-3">
                      <div className="flex items-start gap-3">
                        <FileDown className="mt-1 h-4 w-4 text-primary" />
                        <div>
                          <p className="text-sm font-medium">Backups automáticos</p>
                          <p className="text-xs text-muted-foreground">
                            Gera snapshot criptografado toda madrugada às 03h.
                          </p>
                        </div>
                      </div>
                      <Switch
                        checked={automaticBackup}
                        onCheckedChange={setAutomaticBackup}
                        aria-label="Alternar backups automáticos"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 p-3">
                      <div className="flex items-start gap-3">
                        <Bell className="mt-1 h-4 w-4 text-primary" />
                        <div>
                          <p className="text-sm font-medium">Enviar alerta em falhas</p>
                          <p className="text-xs text-muted-foreground">
                            Notifique administradores caso o backup não finalize.
                          </p>
                        </div>
                      </div>
                      <Switch
                        checked={alertOnFailure}
                        onCheckedChange={setAlertOnFailure}
                        aria-label="Alternar alerta de falha"
                      />
                    </div>

                    <div className="rounded-md border border-border/60 bg-muted/5 p-3">
                      <label className="text-xs font-semibold uppercase text-muted-foreground" htmlFor="log-retention">
                        Retenção de logs (dias)
                      </label>
                      <Input
                        id="log-retention"
                        type="number"
                        min={30}
                        max={365}
                        value={logRetention}
                        onChange={(event) => setLogRetention(event.target.value)}
                        className="mt-2"
                      />
                    </div>
                  </CardContent>
                  <CardFooter className="flex justify-end border-t border-border/50 bg-muted/5">
                    <Button variant="outline" size="sm">
                      Salvar preferências
                    </Button>
                  </CardFooter>
                </Card>
              </div>

              <div className="grid gap-4 lg:grid-cols-[1.3fr,1fr]">
                <Card className="shadow-soft">
                  <CardHeader>
                    <CardTitle className="text-lg">Integrações monitoradas</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Último batimento de cada serviço conectado ao Assist Move.
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {integrationChecks.map((item) => (
                      <div
                        key={item.name}
                        className="flex items-center justify-between rounded-md border border-border/60 bg-muted/5 p-3"
                      >
                        <div>
                          <p className="text-sm font-medium">{item.name}</p>
                          <p className="text-xs text-muted-foreground">Última sincronização {item.lastSync}</p>
                        </div>
                        <Badge className={`text-xs ${toneStyles[item.tone]}`}>
                          {item.status}
                        </Badge>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card className="shadow-soft">
                  <CardHeader>
                    <CardTitle className="text-lg">Próximas tarefas</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Planejamento sugerido para manter o ambiente saudável.
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {upcomingTasks.map((task) => (
                      <div key={task.title} className="rounded-md border border-border/60 bg-muted/5 p-3">
                        <p className="text-sm font-medium">{task.title}</p>
                        <p className="text-xs text-muted-foreground">{task.description}</p>
                        <p className="mt-1 text-xs text-muted-foreground/80">{task.due}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};

export default Configuracoes;

// ---- Subcomponentes ----
export function UsuariosTab() {
  const [form, setForm] = useState({ email: '', password: '', nome: '', papel: 'user' });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [openPermUser, setOpenPermUser] = useState<number | null>(null);

  const usuariosQuery = useConfiguracoesUsuarios({ search, page, limit });
  const usuariosPagination = useUsuariosPaginationInfo(usuariosQuery);
  const createUsuario = useCreateConfiguracaoUsuario();
  const updateUsuario = useUpdateConfiguracaoUsuario();
  const resetSenha = useResetConfiguracaoUsuarioSenha();
  const setPermissoesUsuario = useSetConfiguracoesUsuarioPermissoes();
  const permissoesCatalogoQuery = useConfiguracoesPermissoes({ limit: 500 });
  const usuarioPermissoesQuery = useConfiguracoesUsuarioPermissoes(openPermUser);

  const usuarios = usuariosQuery.data?.data ?? [];
  const totalPages = usuariosPagination.totalPages;
  const total = usuariosPagination.total;
  const permissoesCatalogo = permissoesCatalogoQuery.data?.data ?? [];

  const isCriarDisabled = !form.email || !form.password || !form.nome || createUsuario.isPending;

  const handleCreate = async () => {
    if (isCriarDisabled) return;
    const payload = {
      email: form.email,
      password: form.password,
      nome: form.nome,
      papel: form.papel?.trim() || 'user',
    };

    try {
      await createUsuario.mutateAsync(payload);
      setForm({ email: '', password: '', nome: '', papel: 'user' });
      setPage(1);
    } catch (error) {
      // Feedback tratado pelo hook via toast
    }
  };

  const handleUpdate = (usuario: ConfiguracaoUsuario, data: UpdateUsuarioPayload) => {
    updateUsuario.mutate({ id: usuario.id, data });
  };

  const handleResetPassword = (usuario: ConfiguracaoUsuario) => {
    resetSenha.mutate({ id: usuario.id, newPassword: '123456' });
  };

  const usuarioAberto = useMemo(
    () => usuarios.find((usuario) => usuario.id === openPermUser) ?? null,
    [usuarios, openPermUser],
  );

  const handleTogglePermission = (permissionName: string) => {
    if (!usuarioAberto) return;
    const atual = usuarioPermissoesQuery.data ?? [];
    const next = atual.includes(permissionName)
      ? atual.filter((perm) => perm !== permissionName)
      : [...atual, permissionName];
    setPermissoesUsuario.mutate({ userId: usuarioAberto.id, permissions: next });
  };

  const permissoesPorGrupo = useMemo(() => {
    return permissoesCatalogo.reduce<Record<string, PermissionSummary[]>>((acc, permission) => {
      const [grupo] = permission.name.split('.');
      const key = grupo || 'geral';
      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key].push(permission);
      return acc;
    }, {});
  }, [permissoesCatalogo]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
        <Input placeholder="Nome" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
        <Input placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Input placeholder="Senha" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <Input placeholder="Papel" value={form.papel ?? ''} onChange={(e) => setForm({ ...form, papel: e.target.value })} />
        <Button onClick={() => void handleCreate()} disabled={isCriarDisabled}>
          {createUsuario.isPending ? 'Criando...' : 'Criar usuário'}
        </Button>
      </div>

      <div className="flex items-center gap-2">
        <Input
          placeholder="Buscar por nome/email"
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
        />
        <div className="flex-1" />
        <select
          className="border rounded px-2 py-1"
          value={limit}
          onChange={(e) => {
            setPage(1);
            setLimit(parseInt(e.target.value, 10));
          }}
        >
          <option value={10}>10</option>
          <option value={20}>20</option>
          <option value={50}>50</option>
        </select>
      </div>

      {usuariosQuery.isError && (
        <div role="alert" className="text-sm text-destructive">
          Erro ao carregar usuários: {usuariosQuery.error.message}
        </div>
      )}

      {usuariosQuery.isLoading ? (
        <div className="text-sm text-muted-foreground">Carregando usuários...</div>
      ) : (
        <div className="space-y-2">
          {usuarios.length === 0 && (
            <div className="text-sm text-muted-foreground">Nenhum usuário encontrado.</div>
          )}
          {usuarios.map((usuario) => (
            <div key={usuario.id} className="flex flex-col gap-2 border rounded p-2 md:flex-row md:items-center">
              <div className="flex-1">
                <div className="font-medium">
                  {usuario.nome}{' '}
                  <span className="text-xs text-muted-foreground">({usuario.email})</span>
                </div>
                <div className="text-xs text-muted-foreground">
                  papel: {usuario.papel} • ativo: {String(usuario.ativo)}
                </div>
              </div>
              <Input
                className="w-full md:w-28"
                placeholder="papel"
                defaultValue={usuario.papel}
                onBlur={(e) => {
                  const value = e.target.value.trim();
                  if (value && value !== usuario.papel) {
                    handleUpdate(usuario, { papel: value });
                  }
                }}
              />
              <Button
                variant="outline"
                onClick={() => handleUpdate(usuario, { ativo: !usuario.ativo })}
                disabled={updateUsuario.isPending}
              >
                {usuario.ativo ? 'Desativar' : 'Ativar'}
              </Button>
              <Button variant="outline" onClick={() => handleResetPassword(usuario)} disabled={resetSenha.isPending}>
                {resetSenha.isPending ? 'Resetando...' : 'Reset senha'}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setOpenPermUser((prev) => (prev === usuario.id ? null : usuario.id));
                }}
              >
                Permissões
              </Button>
            </div>
          ))}
        </div>
      )}

      {openPermUser && (
        <div className="border rounded p-3 space-y-2">
          <div className="text-sm font-semibold">Permissões do usuário {openPermUser}</div>
          {!usuarioAberto && (
            <div className="text-sm text-muted-foreground">Usuário não encontrado nesta página.</div>
          )}
          {permissoesCatalogoQuery.isError && (
            <div role="alert" className="text-sm text-destructive">
              Erro ao carregar catálogo de permissões: {permissoesCatalogoQuery.error.message}
            </div>
          )}
          {permissoesCatalogoQuery.isLoading || usuarioPermissoesQuery.isLoading ? (
            <div className="text-sm text-muted-foreground">Carregando permissões...</div>
          ) : usuarioPermissoesQuery.isError ? (
            <div role="alert" className="text-sm text-destructive">
              Erro ao carregar permissões do usuário: {usuarioPermissoesQuery.error.message}
            </div>
          ) : (
            <div className="space-y-3">
              {Object.keys(permissoesPorGrupo)
                .sort()
                .map((grupo) => (
                  <div key={grupo} className="space-y-2">
                    <div className="text-xs font-semibold uppercase text-muted-foreground">{grupo}</div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      {permissoesPorGrupo[grupo].map((permission) => {
                        const assigned = (usuarioPermissoesQuery.data ?? []).includes(permission.name);
                        return (
                          <label key={permission.name} className="flex items-center gap-2 border rounded p-2 text-sm">
                            <input
                              type="checkbox"
                              checked={assigned}
                              onChange={() => handleTogglePermission(permission.name)}
                              disabled={setPermissoesUsuario.isPending || !usuarioAberto}
                            />
                            <span className="font-medium">{permission.name}</span>
                            <span className="text-xs text-muted-foreground">{permission.description}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              {Object.keys(permissoesPorGrupo).length === 0 && (
                <div className="text-sm text-muted-foreground">Nenhuma permissão disponível.</div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        <Button variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
          Anterior
        </Button>
        <span className="text-sm text-muted-foreground">
          Página {page} de {totalPages} • {total} registros
        </span>
        <Button
          variant="outline"
          disabled={page >= totalPages}
          onClick={() => setPage((p) => p + 1)}
        >
          Próxima
        </Button>
      </div>
    </div>
  );
}

export function PapeisTab() {
  const [selected, setSelected] = useState('');
  const [perms, setPerms] = useState<string[]>([]);
  const [permSearch, setPermSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);

  const rolesQuery = useConfiguracoesRoles();
  const permissoesQuery = useConfiguracoesPermissoes({ search: permSearch, page, limit });
  const permissoesPagination = usePermissionsPaginationInfo(permissoesQuery);
  const rolePermissoesQuery = useConfiguracoesRolePermissoes(selected);
  const rolePermissions = rolePermissoesQuery?.data ?? [];
  const setRolePermissoes = useSetConfiguracoesRolePermissoes();

  useEffect(() => {
    if (!selected) {
      setPerms([]);
      return;
    }
    setPerms(Array.isArray(rolePermissions) ? rolePermissions : []);
  }, [selected, rolePermissions]);

  const permissoes = permissoesQuery.data?.data ?? [];
  const grupos = useMemo(() => {
    return permissoes.reduce<Record<string, PermissionSummary[]>>((acc, permission) => {
      const [grupo] = permission.name.split('.');
      const key = grupo || 'geral';
      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key].push(permission);
      return acc;
    }, {});
  }, [permissoes]);

  const toggle = (name: string) => {
    setPerms((prev) => (prev.includes(name) ? prev.filter((perm) => perm !== name) : [...prev, name]));
  };

  const handleSave = async () => {
    if (!selected) return;
    try {
      await setRolePermissoes.mutateAsync({ role: selected, permissions: perms });
    } catch (error) {
      // Erro tratado via toast
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Input className="w-56" placeholder="papel" value={selected} onChange={(e) => setSelected(e.target.value)} />
        <Button variant="outline" onClick={() => void handleSave()} disabled={!selected || setRolePermissoes.isPending}>
          {setRolePermissoes.isPending ? 'Salvando...' : 'Salvar permissões'}
        </Button>
      </div>

      {rolesQuery.isError && (
        <div role="alert" className="text-sm text-destructive">
          Erro ao carregar papéis: {rolesQuery.error.message}
        </div>
      )}

      <div className="flex items-center gap-2">
        <Input
          placeholder="buscar permissão"
          value={permSearch}
          onChange={(e) => {
            setPage(1);
            setPermSearch(e.target.value);
          }}
        />
        <div className="flex-1" />
        <select
          className="border rounded px-2 py-1"
          value={limit}
          onChange={(e) => {
            setPage(1);
            setLimit(parseInt(e.target.value, 10));
          }}
        >
          <option value={25}>25</option>
          <option value={50}>50</option>
          <option value={100}>100</option>
        </select>
      </div>

      {permissoesQuery.isError && (
        <div role="alert" className="text-sm text-destructive">
          Erro ao carregar permissões: {permissoesQuery.error.message}
        </div>
      )}

      {permissoesQuery.isLoading ? (
        <div className="text-sm text-muted-foreground">Carregando permissões...</div>
      ) : (
        <>
          {Object.keys(grupos).length === 0 && (
            <div className="text-sm text-muted-foreground">Nenhuma permissão encontrada.</div>
          )}
          {Object.keys(grupos)
            .sort()
            .map((grupo) => (
              <div key={grupo} className="space-y-2">
                <div className="text-sm font-semibold mt-2">{grupo}</div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {grupos[grupo].map((permission) => (
                    <label key={permission.name} className="flex items-center gap-2 border rounded p-2">
                      <input
                        type="checkbox"
                        checked={perms.includes(permission.name)}
                        onChange={() => toggle(permission.name)}
                        disabled={setRolePermissoes.isPending}
                      />
                      <span className="font-medium">{permission.name}</span>
                      <span className="text-xs text-muted-foreground">{permission.description}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
        </>
      )}

      <div className="flex items-center justify-end gap-2">
        <Button variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
          Anterior
        </Button>
        <span className="text-sm text-muted-foreground">
          Página {page} de {permissoesPagination.totalPages}
        </span>
        <Button
          variant="outline"
          disabled={page >= permissoesPagination.totalPages}
          onClick={() => setPage((p) => p + 1)}
        >
          Próxima
        </Button>
      </div>

      <div className="text-sm text-muted-foreground">
        Papéis existentes: {rolesQuery.data?.join(', ') || '—'}
      </div>
    </div>
  );
}

export function PermissoesTab() {
  const [form, setForm] = useState({ name: '', description: '' });
  const permissoesQuery = useConfiguracoesPermissoes({ limit: 200 });
  const createPermissao = useCreateConfiguracaoPermissao();
  const permissoes = permissoesQuery.data?.data ?? [];

  const handleCreate = async () => {
    if (!form.name.trim()) return;
    try {
      await createPermissao.mutateAsync({ name: form.name.trim(), description: form.description.trim() || undefined });
      setForm({ name: '', description: '' });
    } catch (error) {
      // Feedback exibido via toast
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <Input placeholder="nome" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Input
          placeholder="descrição"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
        <Button onClick={() => void handleCreate()} disabled={createPermissao.isPending || !form.name.trim()}>
          {createPermissao.isPending ? 'Criando...' : 'Criar permissão'}
        </Button>
      </div>

      {permissoesQuery.isError && (
        <div role="alert" className="text-sm text-destructive">
          Erro ao carregar permissões: {permissoesQuery.error.message}
        </div>
      )}

      {permissoesQuery.isLoading ? (
        <div className="text-sm text-muted-foreground">Carregando permissões...</div>
      ) : (
        <div className="space-y-2">
          {permissoes.length === 0 && (
            <div className="text-sm text-muted-foreground">Nenhuma permissão cadastrada.</div>
          )}
          {permissoes.map((permissao) => (
            <div key={permissao.name} className="flex items-center justify-between border rounded p-2">
              <div>
                <div className="font-medium">{permissao.name}</div>
                <div className="text-xs text-muted-foreground">{permissao.description}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
