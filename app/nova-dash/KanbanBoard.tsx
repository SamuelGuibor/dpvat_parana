/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable no-unused-vars */
export const dynamic = "force-dynamic";

import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { useDrag, useDrop, DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import {
  MessageSquare, MessageCircle, Paperclip, Edit, Briefcase,
  ChevronRight, ChevronLeft, Search, Loader2, Trash2, MoreVertical, Plus, Tag,
  User, GripVertical, Zap, CheckSquare, Minimize2, Maximize2,
  Archive, DollarSign, XCircle,
  RotateCcw, Filter, Hospital, AlarmClock, CalendarClock, X, ArrowDownUp,
} from 'lucide-react';
import { AutomationsPanel } from './AutomationsPanel';
import { getStatusOrderByService } from './card-dialog/constants';
import { Card, CardContent } from '@/app/_shared/ui/card';
import { Badge } from '@/app/_shared/ui/badge';
import { Button } from '@/app/_shared/ui/button';
import { Input } from '@/app/_shared/ui/input';
import { Label as UILabel } from '@/app/_shared/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/app/_shared/ui/select';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogDescription, DialogFooter,
} from '@/app/_shared/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/app/_shared/ui/dropdown-menu';
import { CardDialog } from './CardDialog';
import { cn } from '@/app/_shared/lib/utils';
import { CreateNewCard } from '@/app/nova-dash/_components/create-newcard';
import { updateKanbanStatus } from '@/app/_actions/cards/update-kanban';
import { reorderCards } from '@/app/_actions/cards/reorder-cards';
import { deleteCard } from '../_actions/cards/delete-card';
import { createUser } from '../_actions/users/create-user';
import { findDuplicateClient, type DuplicateHit } from '../_actions/users/find-duplicate';
import { searchArchivedCards, type ArchivedSearchHit } from '../_actions/cards/search-archived';
import { maskCpf, isValidCpf } from '@/app/_shared/utils/format';
import { setArchiveStatus, getArchivedCardById, type ArchiveStatus } from '../_actions/cards/archive-card';
import { ARCHIVE_LABELS, DESTRUCTIVE_ARCHIVE } from '../_shared/lib/archive-catalog';
import { toast } from "sonner";
import {
  ArchiveX,
  ArrowRightLeft,
  FileX,
  FolderX,
  PhoneOff,
  Send,
  UserX,
} from "lucide-react";
import { usePermissions } from '@/app/nova-dash/_components/PermissionsProvider';
import useSWR from 'swr';
import { jsonFetcher } from '@/app/_shared/utils/fetch-json';
import { CARD_UNREAD_POLL_MS, CARD_UNREAD_URL, readCardUnread } from '@/app/_shared/utils/card-unread';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/_shared/ui/popover';
import { Checkbox } from '@/app/_shared/ui/checkbox';
import {
  EMPTY_KANBAN_FILTERS, KANBAN_FILTERS_STORAGE_KEY, daysInColumn, hasActiveKanbanFilters,
  hospitalOptions, matchesKanbanFilters, parseKanbanFilters, type KanbanFilters,
  kanbanSearchMatch, kanbanSearchHint,
} from '@/app/_shared/utils/kanban-filters';
import { computeColumnOrder, orderIndexMap, orderKey, sortByBoardOrder, sortColumnByDate, type ColumnSort } from '@/app/_shared/utils/kanban-order';

// Intervalo de sincronização do board (tempo real "near real-time" via polling).
const KANBAN_POLL_MS = 7000;

// Persistência local de quais colunas estão minimizadas (por usuário/navegador),
// para que a seleção continue ao reabrir o site.
const COLLAPSED_STORAGE_KEY = 'dpvat-kanban-collapsed';

// Converte cor hex (#rgb ou #rrggbb) em rgba com alpha — usado para tingir o
// fundo das colunas com a cor da etiqueta (estilo Trello).
function hexToRgba(hex: string, alpha: number): string {
  let h = (hex || '').replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length !== 6 || /[^0-9a-fA-F]/.test(h)) return `rgba(59, 130, 246, ${alpha})`;
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export interface KanbanCard {
  id: string;
  title: string;
  description: string;
  assignee: string;
  status?: string
  timer: number;
  comments: Comment[];
  attachments: Attachment[];
  observations: string;
  checklistItems: ChecklistItem[];
  createdAt: Date;
  updatedAt: Date;
  statusStartedAt?: string | null;
  afastadoAte?: string | null;
  service?: string;
  type?: string;
  isProcess: boolean;
  cpf?: string;
  data_nasc?: string;
  email?: string;
  rua?: string;
  bairro?: string;
  numero?: string;
  cep?: string;
  rg?: string;
  nome_mae?: string;
  telefone?: string;
  cidade?: string;
  estado?: string;
  estado_civil?: string;
  profissao?: string;
  nacionalidade?: string;
  data_acidente?: string;
  atendimento_via?: string;
  hospital?: string;
  outro_hospital?: string;
  lesoes?: string;
  role?: string;
  obs?: string;
  nome_res?: string;
  rg_res?: string;
  cpf_res?: string;
  estado_civil_res?: string;
  profissao_res?: string;
  fixed?: boolean;
  labelId?: string | null
  label?: Label | null
  ownerId?: string
  cardId?: string
  commentCount?: number;
  attachmentCount?: number;
  cardNumber?: number | null;
  tags?: CardTagInfo[];
  /** Contato com mensagem do cliente sem leitura (selo verde no canto, T-AJ2PT). */
  unreadContactId?: string | null;
  // Posição manual dentro da coluna (menor = mais acima); null = sem ordem.
  boardOrder?: number | null;
}

export interface CardTagInfo {
  id: string;
  name: string;
  color: string;
}

export interface Comment {
  id: string;
  author: string;
  text: string;
  mentions: string[];
  createdAt: Date;
}

export interface Attachment {
  id?: string;
  key: string;
  name: string;
  size?: number;
  uploadedAt: Date;
  url?: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
  order: number;
}

interface Column {
  id: string;
  title: string;
  color?: string;
  timeLimitDays?: number | null;
  cards: KanbanCard[];
  // Total REAL de cards da coluna (sem busca/filtro). `cards` pode ser só a
  // parte visível; contagem "N de M" e aviso de excluir coluna usam este.
  totalCount: number;
}

interface Label {
  id: string
  name: string
  color: string
  timeLimitDays: number | null
  order?: number
}

interface LabelInput {
  name: string;
  color: string;
  timeLimitDays?: number | null;
}

const services = [
  { id: '1', name: 'Filtro de Cartões', color: '#1e3a8a', border: '#1e3a8a' },
  { id: '2', name: 'Gerar Procuração Automática', color: '#4338ca', border: '#4338ca' },
  { id: '3', name: 'Coletar Assinatura em Cartório', color: '#6d28d9', border: '#6d28d9' },
  { id: '4', name: 'Coletar Assinatura Digital', color: '#7c3aed', border: '#7c3aed' },
  { id: '5', name: 'Agendar Coleta com Motoboy', color: '#2563eb', border: '#2563eb' },
  { id: '6', name: 'Acompanhar Rota do Motoboy', color: '#3b82f6', border: '#3b82f6' },
  { id: '7', name: 'Fazer Protocolo no Hospital', color: '#059669', border: '#059669' },
  { id: '8', name: 'Protocolar Pasta – Hospital Presencial', color: '#10b981', border: '#10b981' },
  { id: '9', name: 'Solicitar Prontuário por E-mail', color: '#d97706', border: '#d97706' },
  { id: '10', name: 'Solicitar Prontuário Cajuru por E-mail', color: '#ea580c', border: '#ea580c' },
  { id: '11', name: 'Acompanhar Cajuru – Solicitado', color: '#f97316', border: '#f97316' },
  { id: '12', name: 'Solicitar Prontuário – Outros Hospitais', color: '#f59e0b', border: '#f59e0b' },
  { id: '13', name: 'Acompanhar Prontuário – Outros Solicitados', color: '#fbbf24', border: '#fbbf24' },
  { id: '14', name: 'Solicitar Prontuário – Ponta Grossa', color: '#d97706', border: '#d97706' },
  { id: '15', name: 'Aguardar Prontuário – Recebimento Online', color: '#9a3412', border: '#9a3412' },
  { id: '16', name: 'Aguardar Prontuário PG – Recebimento Online', color: '#c2410c', border: '#c2410c' },
  { id: '17', name: 'Aguardar Prontuário PG – Presencial', color: '#ea580c', border: '#ea580c' },
  { id: '18', name: 'Aguardar Retirada de Prontuário – Presencial', color: '#9a3412', border: '#9a3412' },
  { id: '19', name: 'Retirar Prontuário – Pronto para Retirar', color: '#431407', border: '#431407' },
  { id: '20', name: 'Solicitado ao Cliente fazer B.O. – Acidente', color: '#b91c1c', border: '#b91c1c' },
  { id: '21', name: 'Solicitar Siate', color: '#dc2626', border: '#dc2626' },
  { id: '22', name: 'Aguardar Retorno do Siate', color: '#ef4444', border: '#ef4444' },
  { id: '23', name: 'Enviar Mensagem – Previdenciário', color: '#1e40af', border: '#1e40af' },
  { id: '24', name: 'Registrar Óbito – Nova Lei', color: '#111827', border: '#111827' },
  { id: '25', name: 'Protocolar SPVAT', color: '#0369a1', border: '#0369a1' },
  { id: '26', name: 'Protocolar SPVAT - Standby', color: '#0ea5e9', border: '#0ea5e9' },
  { id: '27', name: 'Enviar para Reanálise', color: '#4f46e5', border: '#4f46e5' },
  { id: '28', name: 'Protocolar DPVAT – Caixa', color: '#4338ca', border: '#4338ca' },
  { id: '29', name: 'Aguardar Análise da Caixa', color: '#3730a3', border: '#3730a3' },
  { id: '30', name: 'Acompanhar Pendências – Protocolado', color: '#701a75', border: '#701a75' },
  { id: '31', name: 'Protocolar Pendência de B.O.', color: '#a21caf', border: '#a21caf' },
  { id: '32', name: 'Avisar Sobre Perícia Administrativa', color: '#15803d', border: '#15803d' },
  { id: '33', name: 'Aguardar Resultado da Perícia', color: '#166534', border: '#166534' },
  { id: '34', name: 'Cobrar Honorários – Resultado Perícia', color: '#065f46', border: '#065f46' },
  { id: '35', name: 'Aguardar Pagamento – Honorários Cobrados', color: '#064e3b', border: '#064e3b' },
  { id: '36', name: 'Encerrar Processo – DPVAT', color: '#312e81', border: '#312e81' },
  { id: '37', name: 'Descartaveis', color: '#4b5563', border: '#4b5563' },
];

const serviceStyles: { [key: string]: { bgColor: string; textColor: string } } = {
  INSS: { bgColor: '#fef9c3', textColor: '#854d0e' },
  'Seguro de Vida': { bgColor: '#f5f3ff', textColor: '#5b21b6' },
  DPVAT: { bgColor: '#ffedd5', textColor: '#9a3412' },
  RCF: { bgColor: '#f0fdf4', textColor: '#166534' },
  SPVAT: { bgColor: '#eff6ff', textColor: '#1e40af' },
  TRABALHISTA: { bgColor: '#fef2f2', textColor: '#991b1b' },
};

const defaultServiceStyle = { bgColor: '#f3f4f6', textColor: '#374151' };

interface Item {
  id: string
  name: string
  cpf?: string | null
  telefone?: string | null
  type?: string
  labelId?: string | null
  label?: Label | null
  statusStartedAt?: string | null
  afastadoAte?: string | null
  service?: string
  obs?: string
  observacao?: string
  fixed?: boolean
  isProcess?: boolean
  userId?: string
  status?: string
  ownerId?: string
  cardNumber?: number | null
  archiveStatus?: string | null
  boardOrder?: number | null
  hospital?: string | null
  outro_hospital?: string | null
  cidade?: string | null
  estado?: string | null
}

const renderTimerBadge = (card: KanbanCard) => {
  if (!card.statusStartedAt) return <Badge variant="outline">Sem data</Badge>
  // Dias de calendário de Brasília — a mesma conta do filtro "Prazo estourado".
  const days = daysInColumn(card.statusStartedAt)
  if (days === null) return <Badge variant="outline">Data inválida</Badge>
  const limit = card.label?.timeLimitDays ?? null
  const overdue = limit !== null && days > limit
  return (
    <Badge variant="outline" className={`px-2 py-0 text-[10.5px] ${overdue ? 'text-red-600 font-semibold' : 'text-blue-700 font-semibold'}`}>
      {days} dias
      {overdue && <span className="ml-0.5 text-[9px] font-bold">(Excedeu {days - limit!} dias)</span>}
    </Badge>
  )
}

// Dias de calendário entre hoje e a data (ISO). Compara só a porção de data
// para evitar deslocamento de fuso (afastadoAte é gravado como meia-noite UTC).
const calendarDaysUntil = (iso: string): number | null => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
};

const renderAfastamentoBadge = (card: KanbanCard) => {
  if (!card.afastadoAte) return null;
  const days = calendarDaysUntil(card.afastadoAte);
  if (days === null) return null;

  let cls: string;
  let text: string;
  if (days > 0) {
    text = `Venc.: ${days}d`;
    cls = days <= 3 ? 'text-amber-600 border-amber-300 font-semibold' : 'text-emerald-700 border-emerald-300 font-semibold';
  } else if (days === 0) {
    text = 'Venc. vence hoje';
    cls = 'text-orange-600 border-orange-400 font-bold';
  } else {
    text = `Vencido (${-days}d)`;
    cls = 'text-red-600 border-red-400 font-bold';
  }
  return (
    <Badge variant="outline" className={`px-2 text-xs ${cls}`} title={`Vencimento até ${card.afastadoAte.slice(0, 10).split('-').reverse().join('/')}`}>
      {text}
    </Badge>
  );
};

// =============================================
// Modal genérico de Etiqueta (criar OU editar)
// =============================================
interface LabelDialogProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: { name: string; color: string; timeLimitDays: number | null };
  title: string;
  submitLabel: string;
  onSubmit: (data: LabelInput) => Promise<void>;
}

const LabelDialog: React.FC<LabelDialogProps> = ({ open, onOpenChange, initial, title, submitLabel, onSubmit }) => {
  const [name, setName] = useState(initial?.name ?? '');
  const [color, setColor] = useState(initial?.color ?? '#3b82f6');
  const [timeLimit, setTimeLimit] = useState<string>(initial?.timeLimitDays?.toString() ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initial?.name ?? '');
      setColor(initial?.color ?? '#3b82f6');
      setTimeLimit(initial?.timeLimitDays?.toString() ?? '');
    }
  }, [open, initial]);

  async function handle() {
    if (!name.trim()) {
      toast.error('Informe um nome para a etiqueta.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        name: name.trim(),
        color,
        timeLimitDays: timeLimit ? parseInt(timeLimit, 10) : null,
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  const swatches = ['#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#f59e0b', '#10b981', '#14b8a6', '#0ea5e9', '#64748b', '#111827'];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-3xl p-0 gap-0 overflow-hidden border-none">
        <DialogHeader className="space-y-0 p-6 text-left" style={{ background: `linear-gradient(135deg, ${color}, ${hexToRgba(color, 0.75)})` }}>
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Tag className="w-5 h-5 text-white" />
            </div>
            <div>
              <DialogTitle className="text-white text-lg font-black leading-tight">{title}</DialogTitle>
              <DialogDescription className="text-white/80 text-xs">Configure o nome, a cor e o prazo da coluna.</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-6 space-y-5">
          {/* Preview ao vivo */}
          <div className="flex items-center gap-2 p-3 rounded-2xl border border-gray-100 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-950/50">
            <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color, boxShadow: `0 0 8px ${hexToRgba(color, 0.5)}` }} />
            <span className="font-black text-xs uppercase tracking-tight text-gray-700 dark:text-zinc-300 truncate">
              {name.trim() || 'Prévia da coluna'}
            </span>
          </div>

          <div className="space-y-2">
            <UILabel className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-zinc-400">Nome</UILabel>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Aguardando perícia" className="h-11 rounded-xl bg-gray-50 dark:bg-zinc-950/50" />
          </div>

          <div className="space-y-2">
            <UILabel className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-zinc-400">Cor</UILabel>
            <div className="flex flex-wrap gap-1.5">
              {swatches.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setColor(s)}
                  className={cn(
                    'w-7 h-7 rounded-lg transition-transform hover:scale-110',
                    color.toLowerCase() === s.toLowerCase() ? 'ring-2 ring-offset-2 ring-gray-400 dark:ring-offset-zinc-900' : ''
                  )}
                  style={{ backgroundColor: s }}
                  aria-label={`Cor ${s}`}
                />
              ))}
            </div>
            <div className="flex items-center gap-3 pt-1">
              <Input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-14 p-1 rounded-xl cursor-pointer" />
              <Input value={color} onChange={(e) => setColor(e.target.value)} className="flex-1 h-11 rounded-xl bg-gray-50 dark:bg-zinc-950/50 font-mono uppercase" />
            </div>
          </div>

          <div className="space-y-2">
            <UILabel className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-zinc-400">Dias limite (opcional)</UILabel>
            <Input
              type="number"
              min={0}
              value={timeLimit}
              onChange={(e) => setTimeLimit(e.target.value)}
              placeholder="Ex: 7"
              className="h-11 rounded-xl bg-gray-50 dark:bg-zinc-950/50"
            />
            <p className="text-[11px] text-gray-500 dark:text-zinc-400">Cards nessa coluna ficam destacados em vermelho após esse prazo.</p>
          </div>
        </div>

        <DialogFooter className="flex flex-row gap-3 p-6 pt-0">
          <Button variant="secondary" className="flex-1 h-11 rounded-xl" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button className="flex-1 h-11 rounded-xl" onClick={handle} disabled={saving || !name.trim()}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

// =============================================
// Botão "Criar Etiqueta" pro header
// =============================================
const CreateLabelButton: React.FC<{ onCreate: (data: LabelInput) => Promise<void> }> = ({ onCreate }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        title="Criar Coluna"
        className="h-[34px] w-[34px] gap-1.5 rounded-[10px] px-0 text-[12.5px] whitespace-nowrap 2xl:w-auto 2xl:px-2.5 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/20 hover:bg-indigo-100 dark:hover:bg-indigo-950/40"
      >
        <Tag className="w-4 h-4" />
        <span className="hidden 2xl:inline">Criar Coluna</span>
      </Button>
      <LabelDialog
        open={open}
        onOpenChange={setOpen}
        title="Criar Coluna"
        submitLabel="Criar"
        onSubmit={onCreate}
      />
    </>
  );
};

const CreatePerson: React.FC<{ labels: Label[]; onCreated: () => void }> = ({ labels, onCreated }) => {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [cpf, setCpf] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [labelId, setLabelId] = useState('');
  const [saving, setSaving] = useState(false);
  // Duplicado encontrado (mesmo CPF): mostra aviso e exige confirmação.
  const [duplicate, setDuplicate] = useState<DuplicateHit | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setCpf('');
      setPassword('');
      setEmail('');
      setLabelId('');
      setDuplicate(null);
    }
  }, [open]);

  async function doCreate() {
    setSaving(true);
    try {
      await createUser({
        name: name.trim(),
        cpf: cpf.trim(),
        password: password.trim(),
        email: email.trim() || undefined,
        labelId: labelId || undefined,
        role: labels.find(l => l.id === labelId)?.name || undefined,
      });
      toast.success('Cliente criado com sucesso!');
      setOpen(false);
      onCreated();
    } catch (err) {
      console.error('Erro ao criar cliente:', err);
      toast.error('Erro ao criar cliente. Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  async function handle() {
    if (!name.trim() || !cpf.trim() || !password.trim()) {
      toast.error('Nome, CPF e senha são obrigatórios.');
      return;
    }
    if (!isValidCpf(cpf)) {
      toast.error('CPF inválido — confira os dígitos.');
      return;
    }
    setSaving(true);
    try {
      // Antes de criar, avisa se já existe cliente com esse CPF (evita o mesmo
      // acidentado com dois cards seguindo fluxos diferentes).
      const dup = await findDuplicateClient({ cpf });
      if (dup) {
        setDuplicate(dup);
        setSaving(false);
        return;
      }
    } catch {
      // Se a checagem falhar, segue o fluxo normal (não bloqueia a criação).
    }
    await doCreate();
  }

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-[34px] gap-1.5 rounded-[10px] px-2.5 text-[12.5px] whitespace-nowrap text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 hover:bg-emerald-100 dark:hover:bg-emerald-950/40"
      >
        <User className="w-4 h-4" />
        Criar Card Cliente
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md rounded-3xl p-0 gap-0 overflow-hidden border-none">
          <DialogHeader className="space-y-0 p-6 text-left bg-gradient-to-r from-emerald-600 to-teal-600">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                <User className="w-5 h-5 text-white" />
              </div>
              <div>
                <DialogTitle className="text-white text-lg font-black leading-tight">Criar Card Cliente</DialogTitle>
                <DialogDescription className="text-emerald-100 text-xs">Preencha os dados do novo cliente.</DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <UILabel className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-zinc-400">Nome *</UILabel>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome completo" className="h-11 rounded-xl bg-gray-50 dark:bg-zinc-950/50" />
              </div>
              <div className="space-y-1.5">
                <UILabel className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-zinc-400">CPF *</UILabel>
                <Input
                  value={cpf}
                  inputMode="numeric"
                  onChange={(e) => { setCpf(maskCpf(e.target.value)); setDuplicate(null); }}
                  placeholder="000.000.000-00"
                  className="h-11 rounded-xl bg-gray-50 dark:bg-zinc-950/50"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <UILabel className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-zinc-400">Senha *</UILabel>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Senha de acesso" className="h-11 rounded-xl bg-gray-50 dark:bg-zinc-950/50" />
            </div>
            <div className="space-y-1.5">
              <UILabel className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-zinc-400">Email (opcional)</UILabel>
              <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="inserir-email@gmail.com" className="h-11 rounded-xl bg-gray-50 dark:bg-zinc-950/50" />
            </div>
            <div className="space-y-1.5">
              <UILabel className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-zinc-400">Coluna</UILabel>
              <Select value={labelId} onValueChange={setLabelId}>
                <SelectTrigger className="h-11 rounded-xl bg-gray-50 dark:bg-zinc-950/50">
                  <SelectValue placeholder="Primeira Coluna (padrão)" />
                </SelectTrigger>
                <SelectContent>
                  {labels.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: l.color }} />
                        {l.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {duplicate && (
            <div className="mx-6 mb-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
              <p className="font-semibold">Já existe um cliente com este CPF:</p>
              <p className="mt-1">
                {duplicate.name}
                {duplicate.cardNumber != null && <> — card #{duplicate.cardNumber}</>}
                {duplicate.archiveStatus && <> (arquivado)</>}
              </p>
              <p className="mt-1 text-xs">
                Confira na busca do quadro antes de criar de novo — ou confirme abaixo para criar mesmo assim.
              </p>
            </div>
          )}

          <DialogFooter className="flex flex-row gap-3 p-6 pt-0">
            <Button variant="secondary" className="flex-1 h-11 rounded-xl" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
            {duplicate ? (
              <Button onClick={doCreate} disabled={saving} className="flex-1 h-11 rounded-xl bg-amber-600 hover:bg-amber-700">
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <User className="w-4 h-4 mr-2" />}
                Criar mesmo assim
              </Button>
            ) : (
              <Button onClick={handle} disabled={saving} className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700">
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <User className="w-4 h-4 mr-2" />}
                Criar
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

// =============================================
// DraggableCard
// =============================================
interface DraggableCardProps {
  card: KanbanCard;
  columnId: string;
  onCardClick: (card: KanbanCard) => void;
  onQuickAction: (cardId: string, action: string) => void;
  onDelete: (cardId: string) => void;
  onArchive: (cardId: string, status: ArchiveStatus) => void;
  // Soltar um card em cima deste: insere o arrastado ANTES deste card
  // (reordenação dentro da coluna ou posição exata vindo de outra coluna).
  onCardDrop: (cardId: string, sourceColumnId: string, targetColumnId: string, beforeCardId: string) => void;
  // Alternativa ao drag-and-drop (essencial no touch, onde o HTML5Backend
  // não funciona): menu "Mover para" com as colunas do board.
  moveTargets: { id: string; title: string }[];
  onMoveTo: (cardId: string, sourceColumnId: string, targetColumnId: string) => void;
}

const DraggableCardBase: React.FC<DraggableCardProps> = ({ card, columnId, onCardClick, onQuickAction, onDelete, onArchive, onCardDrop, moveTargets, onMoveTo }) => {
  // Permissões vêm do cargo + overrides do ADMIN++ (PermissionsProvider).
  const { perms } = usePermissions();
  // "Somente visualização": card não arrasta (o servidor também recusa).
  const readOnly = perms.read_only;
  const [{ isDragging }, drag] = useDrag(() => ({
    type: 'CARD',
    item: { cardId: card.id, sourceColumnId: columnId },
    canDrag: () => !readOnly,
    collect: (monitor) => ({ isDragging: !!monitor.isDragging() }),
  }), [readOnly, card.id, columnId]);
  // Cada card também é alvo de drop: soltar outro card aqui o insere ACIMA
  // deste. Soltar no corpo vazio da coluna continua mandando pro fim.
  const [{ isOverCard }, dropOnCard] = useDrop(() => ({
    accept: 'CARD',
    drop: (item: { cardId: string; sourceColumnId: string }) => {
      if (item.cardId === card.id) return;
      onCardDrop(item.cardId, item.sourceColumnId, columnId, card.id);
    },
    collect: (monitor) => ({
      isOverCard:
        !!monitor.isOver({ shallow: true }) &&
        (monitor.getItem() as { cardId?: string } | null)?.cardId !== card.id,
    }),
  }));
  const ref = useRef<HTMLDivElement>(null);
  drag(ref);
  dropOnCard(ref);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canArchive = perms.archive_cards;
  const canDelete = perms.delete_cards;

  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteCard({ id: card.id, isProcess: card.isProcess });
      toast.success("Card excluído!");
      onDelete(card.id);
    } catch (e: any) {
      toast.error("Erro ao excluir: " + e.message);
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  const style = card.service && serviceStyles[card.service] ? serviceStyles[card.service] : defaultServiceStyle;

  return (
    <>
      <div ref={ref} style={{ opacity: isDragging ? 0.5 : 1 }} className="cursor-move group relative">
        {/* Linha de inserção em overlay absoluto: inserir um elemento no fluxo
            aqui causava reflow da coluna inteira a cada hover do arrasto. */}
        {isOverCard && (
          <div className="pointer-events-none absolute -top-2 left-1 right-1 z-10 h-1.5 rounded-full bg-blue-500/80 shadow-[0_0_6px_rgba(59,130,246,0.6)]" />
        )}
        <Card className={cn(
          "mb-1.5 rounded-[10px] border-none shadow-sm hover:shadow-lg transition-all duration-200 relative overflow-hidden bg-white dark:bg-zinc-900",
          card.isProcess ? "ring-1 ring-blue-100" : "ring-1 ring-gray-100"
        )}>
          <div className={cn("absolute top-0 left-0 w-1 h-full", card.isProcess ? "bg-blue-600" : "bg-gray-400 dark:bg-zinc-600")} />
          {/* O `[&:last-child]:pb-1.5` anula o `pb-6` do CardContent base, que
              deixava 24px vazios no pé do card. */}
          <CardContent className="pt-[7px] pr-2 pb-1.5 pl-[11px] [&:last-child]:pb-1.5">
            <div className="flex items-start justify-between mb-1">
              <h4 className="font-bold text-[12.5px] text-gray-900 dark:text-zinc-100 leading-[1.25] flex-1 cursor-pointer hover:text-blue-600 transition-colors" onClick={() => onCardClick(card)}>
                {card.cardNumber != null && (
                  <span className="mr-1 inline-block px-1 py-0 rounded-md bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-zinc-300 text-[10.5px] font-mono font-bold align-middle">
                    #{card.cardNumber}
                  </span>
                )}
                {card.title}
              </h4>
              {/* T-AJ2PT: cliente mandou mensagem e ninguém leu ainda. Clique
                  abre a conversa no inbox (que marca como lida; o selo some no
                  próximo poll). sessionStorage antes do evento: o inbox pode
                  ainda não estar montado. */}
              {card.unreadContactId && (
                <button
                  type="button"
                  title="Mensagem nova do cliente no WhatsApp — abrir conversa"
                  aria-label="Mensagem nova do cliente no WhatsApp"
                  onClick={(e) => {
                    e.stopPropagation();
                    const contactId = card.unreadContactId!;
                    try { sessionStorage.setItem('wa-open-contact', contactId); } catch { /* noop */ }
                    window.dispatchEvent(new CustomEvent('open-whatsapp-conversation', { detail: { contactId } }));
                  }}
                  className="shrink-0 ml-1 mt-[2px] flex h-[14px] w-[14px] items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm ring-2 ring-white hover:bg-emerald-600"
                >
                  <MessageCircle className="h-[8px] w-[8px]" strokeWidth={3} />
                </button>
              )}
              {/* Só card de Process leva ícone: o bonequinho do card de cliente
                  não carregava informação (nem atribuía responsável) e roubava
                  largura do nome. */}
              {card.isProcess && (
                <div className="shrink-0 ml-1.5">
                  <div className="bg-blue-50 p-[3px] rounded-lg border border-blue-100">
                    <Briefcase className="w-3 h-3 text-blue-600" />
                  </div>
                </div>
              )}
            </div>
            {/* Sem a observação no card: na coluna de 6cm ela só ocupava
                altura; continua visível no CardDialog. */}
            <div className="flex flex-wrap items-center gap-[3px] mb-1">
              <Badge variant="outline" className="px-1.5 py-0 rounded-full text-[9px] font-black uppercase tracking-wider border-none shadow-sm hover:bg-gray-200 dark:hover:bg-zinc-700 dark:bg-zinc-800" style={{ backgroundColor: style.bgColor, color: style.textColor }}>
                {card.service}
              </Badge>
              {/* Tags do card: mostra as 2 primeiras; o resto vira "+N" com
                  dropdown (gerenciar é só dentro do card). */}
              {(card.tags ?? []).slice(0, 2).map((tag) => (
                <span
                  key={tag.id}
                  title={tag.name}
                  className="max-w-[80px] truncate rounded-full px-1.5 py-0.5 text-[9px] font-bold text-white shadow-sm"
                  style={{ backgroundColor: tag.color }}
                >
                  {tag.name}
                </span>
              ))}
              {(card.tags?.length ?? 0) > 2 && (
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <button
                      onClick={(e) => e.stopPropagation()}
                      title="Ver todas as tags"
                      className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[9px] font-bold text-gray-600 shadow-sm hover:bg-gray-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                    >
                      +{(card.tags?.length ?? 0) - 2}
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-52" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenuLabel className="text-xs text-gray-400">Tags deste card</DropdownMenuLabel>
                    <div className="flex flex-wrap gap-1.5 px-2 pb-2">
                      {(card.tags ?? []).map((tag) => (
                        <span
                          key={tag.id}
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white shadow-sm"
                          style={{ backgroundColor: tag.color }}
                        >
                          {tag.name}
                        </span>
                      ))}
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => onCardClick(card)} className="text-xs">
                      Gerenciar tags (abrir card)
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <div className="relative flex items-center ml-auto">
                {renderTimerBadge(card)}
              </div>
              {renderAfastamentoBadge(card)}
            </div>
            <div className="relative flex items-center justify-between border-t border-gray-50 pt-1">
              <div className="flex items-center gap-2.5 text-gray-400 dark:text-zinc-500">
                <div className="flex items-center gap-1 hover:text-blue-500 transition-colors">
                  <MessageSquare className="w-3 h-3" />
                  <span className="text-[11px] font-extrabold">{card.commentCount ?? card.comments.length}</span>
                </div>
                <div className="flex items-center gap-1 hover:text-blue-500 transition-colors">
                  <Paperclip className="w-3 h-3" />
                  <span className="text-[11px] font-extrabold">{card.attachmentCount ?? card.attachments.length}</span>
                </div>
                {(() => {
                  const order = getStatusOrderByService(card.service);
                  const idx = card.status ? order.indexOf(card.status) : -1;
                  const done = Math.max(0, idx + 1);
                  const total = order.length;
                  const allDone = done === total && done > 0;
                  return (
                    <div className={`flex items-center gap-1 transition-colors ${allDone ? 'text-green-500' : 'hover:text-blue-500'}`}>
                      <CheckSquare className="w-3 h-3" />
                      <span className="text-[11px] font-extrabold">{done}/{total}</span>
                    </div>
                  );
                })()}
              </div>
              {/* No touch não existe hover — os botões ficam sempre visíveis
                  (no fluxo) no mobile. No desktop aparecem só no hover, por cima
                  do canto do rodapé (absolute): sem reservar altura no card. */}
              <div className="flex gap-0.5 rounded-lg bg-white opacity-100 md:absolute md:right-[-4px] md:bottom-[-3px] md:opacity-0 md:group-hover:opacity-100 transition-all duration-200">
                <Button
                  size="icon"
                  variant="secondary"
                  className="h-6 w-6 rounded-lg bg-gray-50 dark:bg-zinc-950 hover:bg-blue-50 hover:text-blue-600"
                  onClick={() => onCardClick(card)}
                >
                  <Edit className="w-3.5 h-3.5" />
                </Button>

                {/* Mover sem arrastar (única forma no celular) */}
                {!readOnly && (
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="icon"
                      variant="secondary"
                      title="Mover para outra coluna"
                      className="h-6 w-6 rounded-lg bg-gray-50 dark:bg-zinc-950 hover:bg-indigo-50 hover:text-indigo-600"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="max-h-72 w-60 overflow-y-auto">
                    <DropdownMenuLabel className="text-xs text-gray-400">Mover para a coluna</DropdownMenuLabel>
                    {moveTargets.filter((t) => t.id !== columnId).map((t) => (
                      <DropdownMenuItem
                        key={t.id}
                        onSelect={(e) => { e.preventDefault(); onMoveTo(card.id, columnId, t.id); }}
                        className="cursor-pointer text-sm"
                      >
                        {t.title}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                )}

                {canArchive && (
                  <DropdownMenu modal={true}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        size="icon"
                        variant="secondary"
                        className="h-6 w-6 rounded-lg bg-gray-50 dark:bg-zinc-950 hover:bg-gray-100 dark:hover:bg-zinc-800"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </Button>
                    </DropdownMenuTrigger>

                    <DropdownMenuContent align="end" className="w-72">

                      <DropdownMenuLabel>Pagamentos</DropdownMenuLabel>

                      <DropdownMenuItem
                        onSelect={(e) => { e.preventDefault(); onArchive(card.id, "pagos_ccs"); }}
                        className="cursor-pointer text-emerald-600 focus:text-emerald-600 focus:bg-emerald-50 dark:focus:bg-emerald-950/40"
                      >
                        <DollarSign className="w-4 h-4 mr-2" />
                        APTOS CCS
                      </DropdownMenuItem>

                      <DropdownMenuItem
                        onSelect={(e) => { e.preventDefault(); onArchive(card.id, "pagos_uni"); }}
                        className="cursor-pointer text-emerald-600 focus:text-emerald-600 focus:bg-emerald-50 dark:focus:bg-emerald-950/40"
                      >
                        <DollarSign className="w-4 h-4 mr-2" />
                        APTOS UNI
                      </DropdownMenuItem>

                      <DropdownMenuSeparator />

                      <DropdownMenuLabel>Envios</DropdownMenuLabel>

                      <DropdownMenuItem
                        onSelect={(e) => { e.preventDefault(); onArchive(card.id, "enviados_taynara"); }}
                        className="cursor-pointer text-blue-600 focus:text-blue-600 focus:bg-blue-50 dark:focus:bg-blue-950/40"
                      >
                        <Send className="w-4 h-4 mr-2" />
                        ENVIADOS TAYNARA
                      </DropdownMenuItem>

                      <DropdownMenuItem
                        onSelect={(e) => { e.preventDefault(); onArchive(card.id, "enviados_evelyn"); }}
                        className="cursor-pointer text-blue-600 focus:text-blue-600 focus:bg-blue-50 dark:focus:bg-blue-950/40"
                      >
                        <Send className="w-4 h-4 mr-2" />
                        ENVIADOS EVELYN
                      </DropdownMenuItem>

                      <DropdownMenuItem
                        onSelect={(e) => { e.preventDefault(); onArchive(card.id, "enviados_joinville"); }}
                        className="cursor-pointer text-blue-600 focus:text-blue-600 focus:bg-blue-50 dark:focus:bg-blue-950/40"
                      >
                        <Send className="w-4 h-4 mr-2" />
                        ENVIADOS JOINVILLE
                      </DropdownMenuItem>

                      <DropdownMenuSeparator />

                      <DropdownMenuLabel>Pastas Negadas</DropdownMenuLabel>

                      <DropdownMenuItem
                        onSelect={(e) => { e.preventDefault(); onArchive(card.id, "pastas_negadas_ccs"); }}
                        className="cursor-pointer text-amber-600 focus:text-amber-600 focus:bg-amber-50 dark:focus:bg-amber-950/40"
                      >
                        <FolderX className="w-4 h-4 mr-2" />
                        PASTAS NEGADAS CCS
                      </DropdownMenuItem>

                      <DropdownMenuItem
                        onSelect={(e) => { e.preventDefault(); onArchive(card.id, "pastas_negadas_uni"); }}
                        className="cursor-pointer text-amber-600 focus:text-amber-600 focus:bg-amber-50 dark:focus:bg-amber-950/40"
                      >
                        <FolderX className="w-4 h-4 mr-2" />
                        PASTAS NEGADAS UNI
                      </DropdownMenuItem>

                      <DropdownMenuSeparator />

                      <DropdownMenuLabel>Outros</DropdownMenuLabel>

                      <DropdownMenuItem
                        onSelect={(e) => { e.preventDefault(); onArchive(card.id, "perdeu_contato_definitivo"); }}
                        className="cursor-pointer text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-950/40"
                      >
                        <PhoneOff className="w-4 h-4 mr-2" />
                        PERDEU CONTATO - DEFINITIVO
                      </DropdownMenuItem>

                      <DropdownMenuItem
                        onSelect={(e) => { e.preventDefault(); onArchive(card.id, "nao_assinaram_procuracao"); }}
                        className="cursor-pointer text-orange-600 focus:text-orange-600 focus:bg-orange-50 dark:focus:bg-orange-950/40"
                      >
                        <FileX className="w-4 h-4 mr-2" />
                        NÃO ASSINARAM PROCURAÇÃO
                      </DropdownMenuItem>

                      <DropdownMenuItem
                        onSelect={(e) => { e.preventDefault(); onArchive(card.id, "descartados_analise_interna"); }}
                        className="cursor-pointer text-zinc-600 focus:text-zinc-700 focus:bg-zinc-100 dark:focus:bg-zinc-800"
                      >
                        <ArchiveX className="w-4 h-4 mr-2" />
                        DESCARTADOS ANÁLISE INTERNA
                      </DropdownMenuItem>

                      <DropdownMenuItem
                        onSelect={(e) => { e.preventDefault(); onArchive(card.id, "desistiram_expressamente"); }}
                        className="cursor-pointer text-rose-600 focus:text-rose-600 focus:bg-rose-50 dark:focus:bg-rose-950/40"
                      >
                        <UserX className="w-4 h-4 mr-2" />
                        DESISTIRAM EXPRESSAMENTE
                      </DropdownMenuItem>

                      <DropdownMenuItem
                        onSelect={(e) => { e.preventDefault(); onArchive(card.id, "voltar_um_dia"); }}
                        className="cursor-pointer text-indigo-600 focus:text-indigo-600 focus:bg-indigo-50 dark:focus:bg-indigo-950/40"
                      >
                        <RotateCcw className="w-4 h-4 mr-2" />
                        VOLTAR UM DIA
                      </DropdownMenuItem>
                    </DropdownMenuContent>

                  </DropdownMenu>
                )}

                {canDelete && (
                  <Button
                    size="icon"
                    variant="secondary"
                    className="h-6 w-6 rounded-lg bg-gray-50 dark:bg-zinc-950 hover:bg-red-50 hover:text-red-600"
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmDelete(true);
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Excluir card</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir <strong>{card.title}</strong>? Essa ação é irreversível.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-row gap-3">
            <Button variant="secondary" className="flex-1" onClick={() => setConfirmDelete(false)} disabled={deleting}>Cancelar</Button>
            <Button variant="destructive" className="flex-1" onClick={handleDelete} disabled={deleting}>
              {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Excluir"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

const DraggableCard = React.memo(DraggableCardBase, (prev, next) => {
  const a = prev.card;
  const b = next.card;
  return (
    prev.columnId === next.columnId &&
    prev.onCardClick === next.onCardClick &&
    prev.onQuickAction === next.onQuickAction &&
    prev.onDelete === next.onDelete &&
    prev.onArchive === next.onArchive &&
    prev.onCardDrop === next.onCardDrop &&
    prev.onMoveTo === next.onMoveTo &&
    prev.moveTargets === next.moveTargets &&
    a.id === b.id &&
    a.title === b.title &&
    a.description === b.description &&
    a.labelId === b.labelId &&
    a.statusStartedAt === b.statusStartedAt &&
    a.afastadoAte === b.afastadoAte &&
    a.service === b.service &&
    a.cardNumber === b.cardNumber &&
    a.commentCount === b.commentCount &&
    a.attachmentCount === b.attachmentCount &&
    a.status === b.status &&
    a.isProcess === b.isProcess &&
    a.unreadContactId === b.unreadContactId &&
    (a.tags ?? []).map((t) => `${t.id}:${t.name}:${t.color}`).join(',') ===
      (b.tags ?? []).map((t) => `${t.id}:${t.name}:${t.color}`).join(',')
  );
});

// =============================================
// DroppableColumn
// =============================================
interface DroppableColumnProps {
  column: Column;
  index: number;
  onDrop: (cardId: string, sourceColumnId: string, targetColumnId: string) => void;
  onCardDrop: (cardId: string, sourceColumnId: string, targetColumnId: string, beforeCardId: string) => void;
  onColumnReorder: (dragIndex: number, hoverIndex: number) => void;
  onCardClick: (card: KanbanCard) => void;
  onQuickAction: (cardId: string, action: string) => void;
  onDelete: (cardId: string) => void;
  onArchive: (cardId: string, status: ArchiveStatus) => void;
  onLabelEdit: (id: string, data: LabelInput) => Promise<void>;
  onLabelDelete: (id: string) => Promise<void>;
  isCollapsed: boolean;
  toggleCollapse: () => void;
  moveTargets: { id: string; title: string }[];
  onMoveTo: (cardId: string, sourceColumnId: string, targetColumnId: string) => void;
  onSortByDate: (columnId: string, by: ColumnSort) => void;
  // Busca ou filtro ativos: o cabeçalho mostra "N de M" (visíveis de total).
  filtering: boolean;
}

const DroppableColumn: React.FC<DroppableColumnProps> = ({
  column, index, onDrop, onCardDrop, onColumnReorder, onCardClick, onQuickAction, onDelete, onArchive,
  onLabelEdit, onLabelDelete, isCollapsed, toggleCollapse, moveTargets, onMoveTo, filtering, onSortByDate,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [confirmDeleteLabel, setConfirmDeleteLabel] = useState(false);
  // Editar/excluir coluna são permissões individuais (concedidas pelo ADMIN++).
  const { perms: colPerms } = usePermissions();
  const [deletingLabel, setDeletingLabel] = useState(false);

  // Auto-scroll da lista de cards ao arrastar perto da borda superior/inferior
  // — evita ter que soltar o card, rolar a página na mão e pegar de novo.
  const cardListRef = useRef<HTMLDivElement>(null);
  // O rect do container não muda durante o auto-scroll (só o scrollTop muda),
  // então medimos uma vez ao entrar no drag e reusamos — evita forçar reflow
  // a cada evento onDragOver (dezenas por segundo).
  const dragRectRef = useRef<DOMRect | null>(null);
  const cacheDragRect = useCallback(() => {
    dragRectRef.current = cardListRef.current?.getBoundingClientRect() ?? null;
  }, []);
  const handleDragOverAutoScroll = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    const el = cardListRef.current;
    if (!el) return;
    const rect = dragRectRef.current ?? el.getBoundingClientRect();
    const edge = 56;
    const distTop = e.clientY - rect.top;
    const distBottom = rect.bottom - e.clientY;
    if (distTop < edge) {
      el.scrollTop -= Math.ceil((edge - distTop) / 4);
    } else if (distBottom < edge) {
      el.scrollTop += Math.ceil((edge - distBottom) / 4);
    }
  }, []);

  const [{ isOver }, drop] = useDrop(() => ({
    accept: 'CARD',
    drop: (item: { cardId: string; sourceColumnId: string }, monitor) => {
      // Se o drop caiu em cima de um card, ele já tratou a inserção na
      // posição exata — a coluna não deve mover o card pro fim de novo.
      if (monitor.didDrop()) return;
      onDrop(item.cardId, item.sourceColumnId, column.id);
    },
    collect: (monitor) => ({ isOver: !!monitor.isOver() }),
  }));

  const [{ isOverColumn }, columnDrop] = useDrop(() => ({
    accept: 'COLUMN',
    hover: (item: { index: number }) => {
      if (item.index !== index) {
        onColumnReorder(item.index, index);
        item.index = index;
      }
    },
    collect: (monitor) => ({ isOverColumn: !!monitor.isOver() }),
  }), [index, onColumnReorder]);

  const [{ isDraggingColumn }, columnDrag, columnPreview] = useDrag(() => ({
    type: 'COLUMN',
    item: { index },
    // Com busca/filtro as colunas vazias somem e o índice da tela deixa de
    // bater com o de `labels`: arrastar coluna aí gravaria a ordem errada.
    canDrag: () => !colPerms.read_only && !filtering,
    collect: (monitor) => ({ isDraggingColumn: !!monitor.isDragging() }),
  }), [index, colPerms.read_only, filtering]);

  drop(ref);
  columnDrop(ref);
  columnPreview(ref);

  // prefere a cor da label salva no banco; cai no services hardcoded só como fallback
  const fallbackColor = services.find(s => s.name === column.title)?.color;
  const columnColor = column.color || fallbackColor || '#3b82f6';

  async function handleConfirmDelete() {
    setDeletingLabel(true);
    try {
      await onLabelDelete(column.id);
      setConfirmDeleteLabel(false);
    } finally {
      setDeletingLabel(false);
    }
  }

  if (isCollapsed) {
    return (
      <div ref={ref} className={cn(
        "flex-shrink-0 w-[42px] rounded-2xl px-[3px] py-1.5 transition-all duration-300 border h-full shadow-sm",
        isDraggingColumn && "opacity-40",
        isOver && "ring-2 ring-blue-200"
      )}
        style={isOver
          ? { backgroundColor: 'rgb(239 246 255)', borderColor: 'rgb(147 197 253)' }
          : { backgroundColor: hexToRgba(columnColor, 0.12), borderColor: hexToRgba(columnColor, 0.30) }}
      >
        <div className="flex flex-col items-center h-full">
          <div ref={(node) => { columnDrag(node); }} className="cursor-grab active:cursor-grabbing p-1 rounded hover:bg-gray-100 dark:hover:bg-zinc-800 dark:bg-zinc-800 transition-colors mb-1">
            <GripVertical className="w-4 h-4 text-gray-400 dark:text-zinc-500" />
          </div>
          {/* Botão e selo cabem nos 36px úteis da coluna de 42px. */}
          <Button variant="ghost" size="icon" className="mb-2 h-8 w-8 rounded-xl hover:bg-gray-100 dark:hover:bg-zinc-800 dark:bg-zinc-800" onClick={toggleCollapse}>
            <ChevronRight className="w-5 h-5 text-gray-400 dark:text-zinc-500" />
          </Button>
          <div className="flex-1 flex flex-col items-center gap-3 overflow-hidden">
            <Badge
              title={filtering ? `${column.cards.length} de ${column.totalCount} cards (com filtro)` : undefined}
              className="bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-zinc-400 border-none font-black h-7 w-7 flex items-center justify-center rounded-xl px-0 hover:bg-gray-200 dark:hover:bg-zinc-700 dark:bg-zinc-800"
            >
              {column.cards.length}
            </Badge>
            <h3 className="font-black text-[10px] uppercase tracking-widest text-gray-400 dark:text-zinc-500 [writing-mode:vertical-rl] whitespace-nowrap text-center">
              {column.title}
            </h3>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  size="icon"
                  variant="secondary"
                  className="h-7 w-7 rounded-lg bg-gray-50 dark:bg-zinc-950 hover:bg-gray-100 dark:hover:bg-zinc-800 dark:bg-zinc-800"
                  onClick={(e) => e.stopPropagation()}
                >
                  <MoreVertical className="w-3.5 h-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="end" className="w-60">
                {!colPerms.read_only && (
                  <>
                    <DropdownMenuLabel className="text-xs text-gray-400">Mais antigo em cima</DropdownMenuLabel>
                    <DropdownMenuItem onSelect={() => onSortByDate(column.id, 'entrada')} className="cursor-pointer">
                      <ArrowDownUp className="w-4 h-4 mr-2" />
                      Por entrada na coluna
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => onSortByDate(column.id, 'nome')} className="cursor-pointer">
                      <CalendarClock className="w-4 h-4 mr-2" />
                      Pela data no nome do card
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                {colPerms.edit_columns && (
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    setTimeout(() => setIsEditOpen(true), 0);
                  }}
                  className="cursor-pointer"
                >
                  <Edit className="w-4 h-4 mr-2" />
                  Editar Coluna
                </DropdownMenuItem>
                )}
                {colPerms.delete_columns && (
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    setTimeout(() => setConfirmDeleteLabel(true), 0);
                  }}
                  className="text-red-600 focus:text-red-600 focus:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Excluir Coluna
                </DropdownMenuItem>
                )}
                {!colPerms.edit_columns && !colPerms.delete_columns && (
                  <DropdownMenuItem disabled className="text-xs text-gray-400">
                    Sem permissão para alterar colunas
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div ref={ref} className={cn(
        // Coluna de 6cm (~227px): cabem ~2x mais colunas na tela; no celular
        // nunca passa de 88% da largura.
        "flex-shrink-0 w-[min(88vw,6cm)] rounded-2xl flex flex-col h-full transition-all duration-300 border shadow-sm",
        isDraggingColumn && "opacity-40",
        isOver && "border-blue-400 ring-2 ring-blue-100"
      )}
        style={isOver
          ? { backgroundColor: 'rgb(239 246 255)' }
          : { backgroundColor: hexToRgba(columnColor, 0.10), borderColor: hexToRgba(columnColor, 0.28) }}
      >
        <div className="px-2 py-1.5 rounded-t-2xl flex items-start justify-between border-b bg-white dark:bg-zinc-900 shadow-sm" style={{ borderTop: `4px solid ${columnColor}` }}>
          <div className="flex items-center gap-1.5 overflow-hidden min-w-0">
            <div ref={(node) => { columnDrag(node); }} className="cursor-grab active:cursor-grabbing p-1 -ml-1 rounded hover:bg-gray-100 dark:hover:bg-zinc-800 dark:bg-zinc-800 transition-colors shrink-0">
              <GripVertical className="w-4 h-4 text-gray-400 dark:text-zinc-500" />
            </div>
            <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: columnColor, boxShadow: `0 0 8px ${columnColor}66` }} />
            {/* Sem `truncate`: o nome inteiro cabe em até 2 linhas (title mantém o texto completo). */}
            <h3 title={column.title} className="font-black text-[10.5px] uppercase tracking-tight text-gray-700 dark:text-zinc-300 line-clamp-2 whitespace-normal leading-tight break-words min-w-0">{column.title}</h3>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <Badge
              title={filtering ? `${column.cards.length} de ${column.totalCount} cards (com filtro)` : undefined}
              className={cn(
                "border-none font-bold px-2 py-0.5 rounded-lg text-[10px] whitespace-nowrap",
                filtering ? "bg-blue-50 text-blue-700" : "bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-zinc-400",
              )}
            >
              {filtering ? `${column.cards.length} de ${column.totalCount}` : column.cards.length}
            </Badge>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  size="icon"
                  variant="secondary"
                  className="h-[22px] w-[22px] p-0 rounded-lg bg-gray-50 dark:bg-zinc-950 hover:bg-gray-100 dark:hover:bg-zinc-800 dark:bg-zinc-800"
                  onClick={(e) => e.stopPropagation()}
                >
                  <MoreVertical className="w-3.5 h-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="end" className="w-60">
                {!colPerms.read_only && (
                  <>
                    <DropdownMenuLabel className="text-xs text-gray-400">Mais antigo em cima</DropdownMenuLabel>
                    <DropdownMenuItem onSelect={() => onSortByDate(column.id, 'entrada')} className="cursor-pointer">
                      <ArrowDownUp className="w-4 h-4 mr-2" />
                      Por entrada na coluna
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => onSortByDate(column.id, 'nome')} className="cursor-pointer">
                      <CalendarClock className="w-4 h-4 mr-2" />
                      Pela data no nome do card
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                {colPerms.edit_columns && (
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    setTimeout(() => setIsEditOpen(true), 0);
                  }}
                  className="cursor-pointer"
                >
                  <Edit className="w-4 h-4 mr-2" />
                  Editar Coluna
                </DropdownMenuItem>
                )}
                {colPerms.delete_columns && (
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    setTimeout(() => setConfirmDeleteLabel(true), 0);
                  }}
                  className="text-red-600 focus:text-red-600 focus:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Excluir Coluna
                </DropdownMenuItem>
                )}
                {!colPerms.edit_columns && !colPerms.delete_columns && (
                  <DropdownMenuItem disabled className="text-xs text-gray-400">
                    Sem permissão para alterar colunas
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="ghost" size="icon" className="h-[22px] w-[22px] p-0 rounded-lg text-gray-400 dark:text-zinc-500 hover:text-gray-900 dark:hover:text-zinc-100 dark:text-zinc-100" onClick={toggleCollapse}>
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div ref={cardListRef} onDragEnter={cacheDragRect} onDragOver={handleDragOverAutoScroll} className="flex-1 overflow-y-auto px-[5px] py-1.5">
          {column.cards.map((card) => (
            <DraggableCard
              key={card.id}
              card={card}
              columnId={column.id}
              onCardClick={onCardClick}
              onQuickAction={onQuickAction}
              onDelete={onDelete}
              onArchive={onArchive}
              onCardDrop={onCardDrop}
              moveTargets={moveTargets}
              onMoveTo={onMoveTo}
            />
          ))}
          {column.cards.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 opacity-30">
              <div className="w-12 h-12 rounded-2xl bg-gray-100 dark:bg-zinc-800 flex items-center justify-center mb-2">
                <Briefcase className="w-6 h-6 text-gray-400 dark:text-zinc-500" />
              </div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-zinc-400">Sem processos</p>
            </div>
          )}
        </div>
      </div>

      <LabelDialog
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        initial={{
          name: column.title,
          color: column.color || '#3b82f6',
          timeLimitDays: column.timeLimitDays ?? null,
        }}
        title="Editar Coluna"
        submitLabel="Salvar"
        onSubmit={(data) => onLabelEdit(column.id, data)}
      />

      <Dialog open={confirmDeleteLabel} onOpenChange={setConfirmDeleteLabel}>
        <DialogContent className="max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Excluir Coluna</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir <strong>{column.title}</strong>?
              {/* Total real: com filtro ativo `cards` é só a parte visível. */}
              {column.totalCount > 0 && (
                <span className="block mt-2 text-red-600 font-medium">
                  Atenção: {column.totalCount} card{column.totalCount > 1 ? 's' : ''} ficar{column.totalCount > 1 ? 'ão' : 'á'} sem etiqueta.
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-row gap-3">
            <Button variant="secondary" className="flex-1" onClick={() => setConfirmDeleteLabel(false)} disabled={deletingLabel}>Cancelar</Button>
            <Button variant="destructive" className="flex-1" onClick={handleConfirmDelete} disabled={deletingLabel}>
              {deletingLabel ? <Loader2 className="w-4 h-4 animate-spin" /> : "Excluir"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

// =============================================
// Filtros da barra do board
// =============================================
const filterChipCls =
  'flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-gray-200 bg-gray-50 px-2.5 text-[12px] font-medium text-gray-600 transition-colors hover:bg-gray-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300';
const filterChipOnCls = 'border-blue-300 bg-blue-50 text-blue-700';

interface FilterOption { key: string; name: string; count: number; color?: string }

// Lista de marcar (tags/hospitais). Escolhido que não existe mais nos cards
// continua listado para poder ser desmarcado — senão o filtro ficava preso
// escondendo tudo.
const FilterChecklist: React.FC<{
  options: FilterOption[];
  selected: string[];
  onToggle: (key: string) => void;
  emptyText: string;
  searchable?: boolean;
}> = ({ options, selected, onToggle, emptyText, searchable }) => {
  const [q, setQ] = useState('');
  const known = new Set(options.map((o) => o.key));
  const all: FilterOption[] = [
    ...selected.filter((k) => !known.has(k)).map((k) => ({ key: k, name: k, count: 0 })),
    ...options,
  ];
  const needle = q.trim().toLowerCase();
  const shown = needle ? all.filter((o) => o.name.toLowerCase().includes(needle)) : all;
  return (
    <div className="flex flex-col gap-1">
      {searchable && (
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Procurar…"
          className="h-8 text-[12px]"
        />
      )}
      {all.length === 0 ? (
        <p className="px-1 py-2 text-[12px] text-gray-500">{emptyText}</p>
      ) : (
        <ul className="max-h-64 overflow-y-auto">
          {shown.map((o) => {
            const id = `kf-${o.key}`;
            return (
              <li key={o.key}>
                <label htmlFor={id} className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-[12.5px] hover:bg-gray-50 dark:hover:bg-zinc-800">
                  <Checkbox id={id} checked={selected.includes(o.key)} onCheckedChange={() => onToggle(o.key)} />
                  {o.color && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: o.color }} />}
                  <span className="min-w-0 flex-1 truncate" title={o.name}>{o.name}</span>
                  <span className="shrink-0 text-[11px] text-gray-400">{o.count}</span>
                </label>
              </li>
            );
          })}
          {shown.length === 0 && <li className="px-1.5 py-2 text-[12px] text-gray-500">Nada encontrado.</li>}
        </ul>
      )}
    </div>
  );
};

// =============================================
// ColumnDropZone – persiste ordem ao soltar
// =============================================
const ColumnDropZone: React.FC<{ onDropEnd: () => void; children: React.ReactNode }> = ({ onDropEnd, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [, drop] = useDrop(() => ({
    accept: 'COLUMN',
    drop: () => { onDropEnd(); },
  }), [onDropEnd]);
  drop(ref);
  return <div ref={ref} className="h-full">{children}</div>;
};

// =============================================
// KanbanBoard
// =============================================
export const KanbanBoard: React.FC = () => {
  const [columns, setColumns] = useState<Column[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [serviceFilter, setServiceFilter] = useState('Todos');

  const [isLoading, setIsLoading] = useState(true);
  const [automationsPanelOpen, setAutomationsPanelOpen] = useState(false);
  const { perms: boardPerms } = usePermissions();
  // Selo de mensagem não lida nos cards (T-AJ2PT): só para quem vê o WhatsApp.
  // Poll próprio de 30 s fora do board-state (ver app/api/kanban/unread).
  const { data: unreadRaw } = useSWR(boardPerms.view_whatsapp ? CARD_UNREAD_URL : null, jsonFetcher, {
    refreshInterval: CARD_UNREAD_POLL_MS,
    revalidateOnFocus: true,
    dedupingInterval: 10_000,
  });
  const cardUnread = useMemo(() => readCardUnread(unreadRaw), [unreadRaw]);
  const [collapsedColumns, setCollapsedColumns] = useState<{ [key: string]: boolean }>(() => {
    if (typeof window === 'undefined') return {};
    try { return JSON.parse(localStorage.getItem(COLLAPSED_STORAGE_KEY) || '{}'); } catch { return {}; }
  });
  const [selectedCard, setSelectedCard] = useState<KanbanCard | null>(null);
  const [labels, setLabels] = useState<Label[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [counts, setCounts] = useState<{
    users: Record<string, { comments: number; attachments: number }>;
    processes: Record<string, { comments: number; attachments: number }>;
  }>({ users: {}, processes: {} });
  // Tags dos cards (CardTag): buscadas em lote junto com as contagens e
  // atualizadas na hora pelo evento 'card-tags-changed' (vindo do CardDialog).
  const [cardTags, setCardTags] = useState<{
    users: Record<string, CardTagInfo[]>;
    processes: Record<string, CardTagInfo[]>;
  }>({ users: {}, processes: {} });
  // Filtros da barra (T-Y6ZGE): tag, prazo estourado, afastamento vigente e
  // hospital. Rodam no cliente sobre os items do polling (o hash do
  // board-state não muda). Ficam no sessionStorage para sobreviver à troca de
  // aba da nova-dash, que desmonta o board (mesmo padrão do `wa-inbox-view`).
  // Restaura no mount pelo inicializador (como `collapsedColumns`), então o
  // efeito de gravação nunca vê o estado vazio por cima do salvo.
  const [filters, setFilters] = useState<KanbanFilters>(() => {
    if (typeof window === 'undefined') return EMPTY_KANBAN_FILTERS;
    try { return parseKanbanFilters(sessionStorage.getItem(KANBAN_FILTERS_STORAGE_KEY)); } catch { return EMPTY_KANBAN_FILTERS; }
  });
  useEffect(() => {
    try {
      if (hasActiveKanbanFilters(filters)) sessionStorage.setItem(KANBAN_FILTERS_STORAGE_KEY, JSON.stringify(filters));
      else sessionStorage.removeItem(KANBAN_FILTERS_STORAGE_KEY);
    } catch { /* storage bloqueado: só não persiste */ }
  }, [filters]);
  const filtersActive = hasActiveKanbanFilters(filters);
  // Busca, etapa ou filtro: o board mostra só parte dos cards/colunas.
  const boardFiltering = filtersActive || !!debouncedQuery.trim() || serviceFilter !== 'Todos';
  const clearFilters = useCallback(() => {
    setFilters(EMPTY_KANBAN_FILTERS);
    setServiceFilter('Todos');
  }, []);
  const toggleTagFilter = useCallback((id: string) => {
    setFilters((prev) => ({
      ...prev,
      tagIds: prev.tagIds.includes(id) ? prev.tagIds.filter((t) => t !== id) : [...prev.tagIds, id],
    }));
  }, []);
  const toggleHospitalFilter = useCallback((key: string) => {
    setFilters((prev) => ({
      ...prev,
      hospitals: prev.hospitals.includes(key) ? prev.hospitals.filter((h) => h !== key) : [...prev.hospitals, key],
    }));
  }, []);

  // Opções dos filtros saem dos cards ativos do board (tag que nenhum card
  // usa não aparece). Tag/hospital escolhido que sumiu continua no estado e
  // aparece na lista para poder ser desmarcado.
  const tagOptions = React.useMemo(() => {
    const map = new Map<string, CardTagInfo & { count: number }>();
    for (const bucket of [cardTags.users, cardTags.processes]) {
      for (const list of Object.values(bucket ?? {})) {
        for (const t of list) {
          const cur = map.get(t.id);
          if (cur) cur.count++;
          else map.set(t.id, { ...t, count: 1 });
        }
      }
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [cardTags]);
  const hospitalOpts = React.useMemo(() => hospitalOptions(items), [items]);

  // filteredItems é DERIVADO de items + busca + filtro de etapa + filtros da barra. Calculado com
  // useMemo em vez de guardado em estado e sincronizado por effect — isso evitava
  // o ciclo render → effect → setState → render que dobrava os re-renders a cada
  // digitação/clique de filtro.
  const filteredItems = React.useMemo(() => {
    let filtered = items;
    if (debouncedQuery.trim()) {
      // Nome, nº, CPF/telefone (dígitos) e, desde o T-OM736, hospital, cidade
      // e estado do cadastro (regra em kanban-filters.ts).
      filtered = filtered.filter((item) => kanbanSearchMatch(item, debouncedQuery) !== null);
    }
    if (serviceFilter !== 'Todos') {
      filtered = filtered.filter((item) => item.label?.name === serviceFilter);
    }
    if (filtersActive) {
      // Um "agora" por recálculo: todos os cards comparados contra o mesmo dia.
      const now = new Date();
      filtered = filtered.filter((item) => {
        const tags = (item.isProcess ? cardTags.processes : cardTags.users)?.[item.id] ?? [];
        return matchesKanbanFilters(item, tags.map((t) => t.id), filters, now);
      });
    }
    return filtered;
  }, [items, debouncedQuery, serviceFilter, filters, filtersActive, cardTags]);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  // Mede o espaço já ocupado acima das colunas (cabeçalho fixo da página +
  // barra de busca/filtros do board) para que as colunas preencham exatamente
  // o restante da tela — sem isso a página precisa rolar inteira pra ver o
  // fim de uma coluna, e o título dela some atrás do cabeçalho fixo.
  const boardTopRef = useRef<HTMLDivElement>(null);
  const [columnsHeight, setColumnsHeight] = useState<number | null>(null);

  useLayoutEffect(() => {
    function measure() {
      if (!boardTopRef.current) return;
      const bottom = boardTopRef.current.getBoundingClientRect().bottom;
      setColumnsHeight(Math.max(320, window.innerHeight - bottom - 24));
    }
    measure();
    // O ResizeObserver no boardTop só pega mudança de TAMANHO dele, não de
    // POSIÇÃO: no primeiro paint algo acima (header, banners, fontes) ainda
    // não assentou e o board nasce mais baixo — a altura ficava errada até um
    // resize (zoom). Observar o body e re-medir após o load/fontes resolve.
    const raf = requestAnimationFrame(measure);
    const late = window.setTimeout(measure, 500);
    window.addEventListener('resize', measure);
    window.addEventListener('load', measure);
    document.fonts?.ready.then(measure).catch(() => {});
    const ro = new ResizeObserver(measure);
    if (boardTopRef.current) ro.observe(boardTopRef.current);
    ro.observe(document.body);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(late);
      window.removeEventListener('resize', measure);
      window.removeEventListener('load', measure);
      ro.disconnect();
    };
  }, []);

  // Navegação horizontal do board: setas nas bordas levam pra próxima/anterior
  // coluna e a barra de rolagem nativa continua disponível. A rolagem do mouse
  // fica livre pra rolar os cards de cada coluna (overflow-y-auto) — antes ela
  // era sequestrada pra mover o board na horizontal e brigava com isso.
  const boardScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const el = boardScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => { updateScrollButtons(); }, [columns, updateScrollButtons]);

  useEffect(() => {
    function onResize() { updateScrollButtons(); }
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [updateScrollButtons]);

  const scrollBoardBy = (dir: 1 | -1) => {
    boardScrollRef.current?.scrollBy({ left: dir * 480, behavior: 'smooth' });
  };

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    function handleTagsChanged(e: Event) {
      const { cardId, isProcess, tags } = (e as CustomEvent<{ cardId: string; isProcess: boolean; tags: CardTagInfo[] }>).detail;
      setCardTags((prev) => isProcess
        ? { ...prev, processes: { ...prev.processes, [cardId]: tags } }
        : { ...prev, users: { ...prev.users, [cardId]: tags } });
    }
    window.addEventListener('card-tags-changed', handleTagsChanged);
    return () => window.removeEventListener('card-tags-changed', handleTagsChanged);
  }, []);

  useEffect(() => {
    function handleOpenCard(e: Event) {
      const { id, isProcess } = (e as CustomEvent<{ id: string; isProcess: boolean }>).detail;
      const item = items.find((i) => i.id === id && !!i.isProcess === isProcess);
      if (item) openCardFromItem(item);
      else void openArchivedCard(id, isProcess);
    }
    window.addEventListener('open-kanban-card', handleOpenCard);
    return () => window.removeEventListener('open-kanban-card', handleOpenCard);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  // Pedido de abertura vindo da busca global ou da caixa de Menções quando o
  // board ainda não estava montado (troca de aba): o sinal fica no
  // sessionStorage até os items chegarem.
  useEffect(() => {
    if (!items.length) return;
    try {
      const raw = sessionStorage.getItem('kanban-open-card');
      if (!raw) return;
      const { id, isProcess } = JSON.parse(raw) as { id: string; isProcess: boolean };
      const item = items.find((i) => i.id === id && !!i.isProcess === isProcess);
      sessionStorage.removeItem('kanban-open-card');
      if (item) openCardFromItem(item);
      // Card fora do quadro = ARQUIVADO. Antes o pedido morria aqui: o clique
      // na menção trocava pra aba Kanban e nada abria (nem aviso).
      else void openArchivedCard(id, isProcess);
    } catch {
      sessionStorage.removeItem('kanban-open-card');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const searchMatches = React.useMemo(() => {
    const q = debouncedQuery.trim();
    if (!q) return [];
    return filteredItems.slice(0, 8);
  }, [filteredItems, debouncedQuery]);

  // A busca também consulta os ARQUIVADOS (nome/nº/CPF/telefone) — o cliente
  // pode já ter passado pelo escritório; mostrar a divisão evita card duplicado.
  const [archivedMatches, setArchivedMatches] = useState<ArchivedSearchHit[]>([]);
  useEffect(() => {
    const q = debouncedQuery.trim();
    if (q.length < 2) {
      setArchivedMatches([]);
      return;
    }
    let alive = true;
    searchArchivedCards(q)
      .then((hits) => { if (alive) setArchivedMatches(hits); })
      .catch(() => { if (alive) setArchivedMatches([]); });
    return () => { alive = false; };
  }, [debouncedQuery]);

  function openCardFromItem(item: Item) {
    const bucket = item.isProcess ? counts.processes : counts.users;
    const c = bucket?.[item.id];
    const card: KanbanCard = {
      id: item.id,
      title: item.name ?? '',
      description: item.obs ?? '',
      assignee: item.type ?? '',
      labelId: item.labelId,
      label: item.label ?? null,
      status: item.label?.name ?? 'Filtro de Cartões',
      timer: 0,
      comments: [],
      attachments: [],
      observations: item.obs ?? '',
      checklistItems: [],
      createdAt: new Date(item.statusStartedAt ?? Date.now()),
      updatedAt: new Date(),
      statusStartedAt: item.statusStartedAt,
      afastadoAte: item.afastadoAte ?? null,
      service: item.service,
      type: item.type,
      isProcess: !!item.isProcess,
      ownerId: item.ownerId,
      commentCount: c?.comments ?? 0,
      attachmentCount: c?.attachments ?? 0,
      cardNumber: item.cardNumber ?? null,
    };
    setSelectedCard(card);
    setSearchOpen(false);
  }

  /**
   * Abre um card que NÃO está no quadro — ou seja, arquivado. O diálogo do card
   * carrega o resto pelo cardId; aqui só montamos o mínimo (nome, coluna de
   * origem, arquivo em que ele está) para ele não abrir em branco.
   */
  async function openArchivedCard(id: string, isProcess: boolean) {
    try {
      const a = await getArchivedCardById(id, isProcess);
      if (!a) {
        toast.error('Esse card não está no quadro e também não foi encontrado nos arquivados.');
        return;
      }
      setSelectedCard({
        id: a.id,
        title: a.name,
        description: a.obs ?? '',
        assignee: '',
        labelId: a.labelId,
        label: a.label ? { ...a.label, timeLimitDays: null } : null,
        status: a.label?.name ?? '',
        timer: 0,
        comments: [],
        attachments: [],
        observations: a.obs ?? '',
        checklistItems: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        statusStartedAt: null,
        afastadoAte: null,
        service: a.service,
        isProcess: a.isProcess,
        ownerId: a.ownerId,
        commentCount: 0,
        attachmentCount: 0,
        cardNumber: a.cardNumber,
        archiveStatus: a.archiveStatus,
      } as unknown as KanbanCard);
      setSearchOpen(false);
      toast.info(`Este card está arquivado em "${ARCHIVE_LABELS[a.archiveStatus] ?? a.archiveStatus}". Dá para desarquivar no rodapé do card.`);
    } catch (err) {
      console.error('[KANBAN] Falha ao abrir card arquivado:', err);
      toast.error('Não foi possível abrir esse card arquivado.');
    }
  }

  // Pausa o polling enquanto há mutações locais em voo (drag/drop/arquivar)
  // ou o diálogo de um card está aberto — evita reverter o estado otimista.
  // É um CONTADOR (não boolean): drops rápidos em sequência se sobrepõem e o
  // primeiro a terminar não pode liberar o polling enquanto outro persiste.
  const pendingMutationsRef = useRef(0);
  const isDialogOpenRef = useRef(false);
  useEffect(() => { isDialogOpenRef.current = !!selectedCard; }, [selectedCard]);

  // Assinaturas (JSON) do último payload aplicado por fonte. O polling roda a
  // cada 7s, mas na maioria dos ticks NADA mudou — sem isso, cada tick trocava
  // a identidade de labels/items/counts/tags e re-renderizava o board inteiro.
  const lastSigRef = useRef({ labels: '', items: '', counts: '', tags: '' });

  // Versão do board devolvida pelo servidor. Enviada de volta a cada tick
  // (?v=): se nada mudou no banco, a resposta é { unchanged: true } de ~50
  // bytes em vez do payload completo (~1 MB de egress do Neon por tick).
  const boardVersionRef = useRef<string | null>(null);

  // Estados de erro visíveis: falha no load inicial (tela com retry) e perda
  // de conexão durante o polling (banner discreto com dados desatualizados).
  const [loadError, setLoadError] = useState(false);
  const [connLost, setConnLost] = useState(false);
  const pollFailsRef = useRef(0);

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      setLoadError(false);
      // UMA requisição agregada por tick (antes eram 5: labels + users +
      // processes + counts + tags, cada uma com sessão/queries próprias).
      // No polling silencioso, manda a versão conhecida: resposta vazia
      // quando nada mudou. Load inicial e refresh manual forçam carga cheia.
      const v = silent ? boardVersionRef.current : null;
      const url = v ? `/api/board-state?v=${encodeURIComponent(v)}` : '/api/board-state';
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`board-state HTTP ${res.status}`);
      const data = await res.json();

      if (data.unchanged) {
        pollFailsRef.current = 0;
        setConnLost(false);
        return;
      }
      boardVersionRef.current = typeof data.v === 'string' ? data.v : null;

      const labelsData = data.labels ?? [];
      const labelsSig = JSON.stringify(labelsData);
      if (labelsSig !== lastSigRef.current.labels) {
        lastSigRef.current.labels = labelsSig;
        setLabels(labelsData);
      }

      // O servidor já devolve só cards de cliente ativos (filtro no banco);
      // os filtros aqui são só cinto de segurança.
      const users = (Array.isArray(data.users) ? data.users : [])
        .filter((u: Item & { role?: string }) => !u.role?.startsWith('ADMIN') && u.role !== 'GHOST' && !u.archiveStatus)
        .map((u: Item) => ({ ...u, isProcess: false, ownerId: u.id }));
      const processes = (Array.isArray(data.processes) ? data.processes : [])
        .filter((p: Item) => !p.archiveStatus)
        .map((p: Item & { observacao?: string }) => ({ ...p, obs: p.observacao, isProcess: true, ownerId: p.userId }));
      const combined = [...users, ...processes];
      const itemsSig = JSON.stringify(combined);
      if (itemsSig !== lastSigRef.current.items) {
        lastSigRef.current.items = itemsSig;
        setItems(combined);
      }

      // Counts e tags mudam sem os items mudarem — só aplica no estado se o
      // payload mudou (senão todo card re-renderizava a cada tick).
      const countsData = data.counts ?? { users: {}, processes: {} };
      const countsSig = JSON.stringify(countsData);
      if (countsSig !== lastSigRef.current.counts) {
        lastSigRef.current.counts = countsSig;
        setCounts(countsData);
      }
      const tagsData = data.tags ?? { users: {}, processes: {} };
      const tagsSig = JSON.stringify(tagsData);
      if (tagsSig !== lastSigRef.current.tags) {
        lastSigRef.current.tags = tagsSig;
        setCardTags({ users: tagsData.users ?? {}, processes: tagsData.processes ?? {} });
      }
      pollFailsRef.current = 0;
      setConnLost(false);
    } catch (err) {
      // Antes o erro era engolido (só console) e o board ficava com dados
      // velhos sem avisar. Agora: falha no load inicial vira tela de erro com
      // "Tentar novamente"; falhas repetidas do polling viram aviso de conexão.
      console.error('[KANBAN] Falha ao sincronizar o board:', err);
      if (!silent) {
        setLoadError(true);
      } else {
        pollFailsRef.current++;
        if (pollFailsRef.current >= 3) setConnLost(true);
      }
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [refreshKey, fetchData]);

  // A verificação de afastamentos vencidos agora roda no cron da Vercel
  // (vercel.json → /api/afastamentos/check). Antes cada aba aberta disparava
  // esse job de sistema a cada 60s no navegador.

  // Polling: mantém o board sincronizado entre múltiplas sessões sem F5.
  useEffect(() => {
    const interval = setInterval(() => {
      if (pendingMutationsRef.current > 0 || isDialogOpenRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return; // aba em background
      fetchData(true);
    }, KANBAN_POLL_MS);
    return () => clearInterval(interval);
  }, [fetchData]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery), 180);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    const kanbanCards: KanbanCard[] = filteredItems.map(item => {
      const bucket = item.isProcess ? counts.processes : counts.users;
      const c = bucket?.[item.id];
      return {
        id: item.id,
        title: item.name ?? '',
        description: item.obs ?? '',
        assignee: item.type ?? '',
        labelId: item.labelId,
        label: item.label ?? null,
        status: item.label?.name ?? 'Filtro de Cartões',
        timer: 0,
        comments: [],
        attachments: [],
        observations: item.obs ?? '',
        checklistItems: [],
        createdAt: new Date(item.statusStartedAt ?? Date.now()),
        updatedAt: new Date(),
        statusStartedAt: item.statusStartedAt,
        afastadoAte: item.afastadoAte ?? null,
        service: item.service,
        type: item.type,
        isProcess: !!item.isProcess,
        ownerId: item.ownerId,
        commentCount: c?.comments ?? 0,
        attachmentCount: c?.attachments ?? 0,
        cardNumber: item.cardNumber ?? null,
        tags: (item.isProcess ? cardTags.processes : cardTags.users)?.[item.id] ?? [],
        boardOrder: item.boardOrder ?? null,
        unreadContactId: (item.isProcess ? cardUnread.processes : cardUnread.users)[item.id]?.contactId ?? null,
      };
    });

    const displayedLabels = serviceFilter === 'Todos'
      ? labels
      : labels.filter(l => l.name === serviceFilter);

    // Total real por coluna (sem busca/filtro) para o "N de M" e o aviso de
    // excluir coluna.
    const totals = new Map<string, number>();
    for (const it of items) {
      if (it.labelId) totals.set(it.labelId, (totals.get(it.labelId) ?? 0) + 1);
    }

    let newColumns = displayedLabels.map(label => ({
      id: label.id,
      title: label.name,
      color: label.color,
      timeLimitDays: label.timeLimitDays,
      // Ordem manual (boardOrder) primeiro; cards sem ordem caem no fim, na
      // ordem natural (sort estável preserva a ordem de criação entre eles).
      cards: sortByBoardOrder(kanbanCards.filter(c => c.labelId === label.id)),
      totalCount: totals.get(label.id) ?? 0,
    }));

    // Durante busca ou filtro, esconde colunas vazias
    if (debouncedQuery.trim() || filtersActive) {
      newColumns = newColumns.filter(col => col.cards.length > 0);
    }

    setColumns(newColumns);
  }, [filteredItems, items, labels, serviceFilter, counts, cardTags, cardUnread, debouncedQuery, filtersActive]);

  // ============= LABEL CRUD =============
  async function createLabel(data: LabelInput) {
    try {
      const res = await fetch('/api/labels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error('Erro ao criar Coluna');
      const newLabel: Label = await res.json();
      setLabels((prev) => [...prev, newLabel]);
      toast.success('Coluna criada!');
    } catch (err: any) {
      console.error(err);
      toast.error(err.message);
      throw err;
    }
  }

  async function updateLabel(id: string, data: LabelInput) {
    try {
      const res = await fetch(`/api/labels/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error('Erro ao atualizar Coluna');
      const updated: Label = await res.json();
      setLabels((prev) => prev.map((l) => (l.id === id ? updated : l)));
      toast.success('Coluna atualizada!');
    } catch (err: any) {
      console.error(err);
      toast.error(err.message);
      throw err;
    }
  }

  async function deleteLabel(id: string) {
    try {
      const res = await fetch(`/api/labels/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Erro ao excluir Coluna');
      setLabels((prev) => prev.filter((l) => l.id !== id));
      // tira a etiqueta dos cards que estavam nela (no client; backend deve fazer o mesmo)
      setItems((prev) => prev.map((it) =>
        it.labelId === id ? { ...it, labelId: null, label: null } : it
      ));
      toast.success('Coluna excluída!');
    } catch (err: any) {
      console.error(err);
      toast.error(err.message);
      throw err;
    }
  }

  const columnsRef = useRef(columns);
  useEffect(() => { columnsRef.current = columns; }, [columns]);
  // Items completos (sem busca/filtro): a ordem nova da coluna é calculada
  // sobre eles, não sobre os cards visíveis.
  const itemsRef = useRef(items);
  useEffect(() => { itemsRef.current = items; }, [items]);

  // Move um card de coluna e/ou de posição. `beforeCardId` diz ANTES de qual
  // card inserir na coluna de destino (null = fim da coluna). A ordem final da
  // coluna de destino é persistida por inteiro (índice → boardOrder) — a
  // coluna INTEIRA, inclusive os cards escondidos por busca/filtro: reindexar
  // só os visíveis dava a eles índices que colidiam com o boardOrder dos
  // escondidos e a coluna embaralhava ao limpar o filtro (`computeColumnOrder`).
  const moveCard = useCallback(async (
    cardId: string,
    sourceColumnId: string,
    targetColumnId: string,
    beforeCardId: string | null,
  ) => {
    if (cardId === beforeCardId) return;
    const columnChanged = sourceColumnId !== targetColumnId;

    const prevCols = columnsRef.current;
    const prevItems = itemsRef.current;
    const source = prevCols.find(c => c.id === sourceColumnId);
    const target = prevCols.find(c => c.id === targetColumnId);
    if (!source || !target) return;
    const movedCard = source.cards.find(c => c.id === cardId);
    if (!movedCard) return;

    // Segura o polling até a persistência terminar, senão um tick poderia
    // recarregar o card na posição antiga antes do servidor confirmar.
    pendingMutationsRef.current++;
    try {
      const targetLabel = labels.find(l => l.id === targetColumnId) ?? null;
      const nowIso = new Date().toISOString();
      const movedRef = { id: cardId, isProcess: movedCard.isProcess };
      const movedKey = orderKey(movedRef);

      // Ordem completa da coluna de destino a partir dos items (todos os cards
      // dela, visíveis ou não); o movido entra acima do card de referência.
      const columnItems = itemsRef.current
        .filter(it => it.labelId === targetColumnId)
        .map(it => ({ id: it.id, isProcess: !!it.isProcess, boardOrder: it.boardOrder ?? null }));
      const targetOrder = computeColumnOrder(columnItems, movedRef, beforeCardId);
      const orderByKey = orderIndexMap(targetOrder);

      // Otimista na tela: a lista VISÍVEL do destino com o movido inserido na
      // mesma posição relativa, sem clonar o board inteiro (structuredClone
      // de centenas de cards por drop pesava o arrasto).
      const newTargetCards = target.cards.filter(c => c.id !== cardId);
      let insertAt = beforeCardId ? newTargetCards.findIndex(c => c.id === beforeCardId) : -1;
      if (insertAt === -1) insertAt = newTargetCards.length;
      const movedClone: KanbanCard = columnChanged
        ? { ...movedCard, labelId: targetColumnId, label: targetLabel, status: target.title, statusStartedAt: nowIso }
        : movedCard;
      newTargetCards.splice(insertAt, 0, movedClone);
      // Só clona os cards cuja ordem mudou — os demais mantêm identidade e o
      // React.memo evita o re-render deles.
      const reindexed = newTargetCards.map((c) => {
        const i = orderByKey.get(orderKey(c));
        return i === undefined || c.boardOrder === i ? c : { ...c, boardOrder: i };
      });

      // Só as colunas de origem/destino trocam de identidade.
      setColumns((prev) =>
        prev.map((col) => {
          if (col.id === targetColumnId) {
            return { ...col, cards: reindexed, totalCount: columnChanged ? col.totalCount + 1 : col.totalCount };
          }
          if (col.id === sourceColumnId) {
            return { ...col, cards: col.cards.filter(c => c.id !== cardId), totalCount: Math.max(0, col.totalCount - 1) };
          }
          return col;
        })
      );

      // Espelha nos items (fonte da verdade local): sem isso, o próximo
      // recompute das colunas voltaria o card pra posição/coluna antiga.
      setItems((prev) =>
        prev.map((it) => {
          const key = orderKey({ id: it.id, isProcess: !!it.isProcess });
          const newOrder = orderByKey.get(key);
          const isMoved = key === movedKey;
          if (newOrder === undefined && !isMoved) return it;
          const changed =
            (newOrder !== undefined && it.boardOrder !== newOrder) ||
            (isMoved && columnChanged);
          if (!changed) return it;
          return {
            ...it,
            ...(isMoved && columnChanged
              ? { labelId: targetColumnId, label: targetLabel, statusStartedAt: nowIso }
              : {}),
            ...(newOrder !== undefined ? { boardOrder: newOrder } : {}),
          };
        })
      );

      try {
        if (columnChanged) {
          const res = await updateKanbanStatus({
            id: cardId,
            labelId: targetColumnId,
            isProcess: movedCard.isProcess,
          });
          // Trava aceite × ZapSign (T-B40K0): o card volta para onde estava e o
          // motivo aparece (com tempo de leitura: é uma regra nova para a equipe).
          if (!res.success) {
            setColumns(prevCols);
            setItems(prevItems);
            toast.error(res.error, { duration: 9000 });
            return;
          }
        }
        await reorderCards({ cards: targetOrder });
      } catch (err) {
        console.error("Erro ao salvar:", err);
        toast.error("Erro ao mover card");
      }
    } finally {
      pendingMutationsRef.current--;
    }
  }, [labels]);

  // Drop no corpo da coluna (fora de um card): manda o card pro fim dela.
  const handleDrop = useCallback((cardId: string, sourceColumnId: string, targetColumnId: string) => {
    if (sourceColumnId === targetColumnId) return; // soltou na própria coluna sem mirar um card
    moveCard(cardId, sourceColumnId, targetColumnId, null);
  }, [moveCard]);

  // "Mover para" pelo menu do card — caminho sem drag (touch/acessibilidade).
  const handleMoveTo = useCallback((cardId: string, sourceColumnId: string, targetColumnId: string) => {
    if (sourceColumnId === targetColumnId) return;
    moveCard(cardId, sourceColumnId, targetColumnId, null);
  }, [moveCard]);

  // Lista estável de destinos para o menu (id + nome das colunas).
  const moveTargets = useMemo(
    () => labels.map((l: Label) => ({ id: l.id, title: l.name })),
    [labels],
  );

  // Drop em cima de um card: insere o arrastado logo acima dele.
  const handleCardDrop = useCallback((cardId: string, sourceColumnId: string, targetColumnId: string, beforeCardId: string) => {
    moveCard(cardId, sourceColumnId, targetColumnId, beforeCardId);
  }, [moveCard]);

  // Ordena a coluna INTEIRA por data (inclusive cards escondidos por filtro) e
  // grava como ordem manual: o card não sai da coluna, então nem automação
  // nem o timer são tocados, e dá para arrastar por cima depois.
  const handleSortByDate = useCallback(async (columnId: string, by: ColumnSort) => {
    const prevItems = itemsRef.current;
    const order = sortColumnByDate(
      prevItems
        .filter(it => it.labelId === columnId)
        .map(it => ({
          id: it.id, isProcess: !!it.isProcess, boardOrder: it.boardOrder ?? null,
          name: it.name, statusStartedAt: it.statusStartedAt,
        })),
      by,
    );
    if (order.length === 0) return;
    const byKey = orderIndexMap(order);
    const applyOrder = (it: (typeof prevItems)[number], i: number | null | undefined) =>
      (it.boardOrder ?? null) === (i ?? null) ? it : { ...it, boardOrder: i ?? null };
    const keyOf = (it: (typeof prevItems)[number]) => orderKey({ id: it.id, isProcess: !!it.isProcess });

    pendingMutationsRef.current++;
    try {
      setItems(prev => prev.map(it => {
        const i = byKey.get(keyOf(it));
        return i === undefined ? it : applyOrder(it, i);
      }));
      await reorderCards({ cards: order });
      toast.success('Coluna ordenada: mais antigo em cima.');
    } catch (err) {
      console.error('Erro ao ordenar coluna:', err);
      // Volta só a ordem desta coluna; o resto do board pode ter mudado.
      const old = new Map(prevItems.map(it => [keyOf(it), it.boardOrder]));
      setItems(prev => prev.map(it => (byKey.has(keyOf(it)) ? applyOrder(it, old.get(keyOf(it))) : it)));
      toast.error('Não foi possível ordenar a coluna. Tente de novo.');
    } finally {
      pendingMutationsRef.current--;
    }
  }, []);

  const handleQuickAction = useCallback((cardId: string, action: string) => {
    const card = columnsRef.current.flatMap(col => col.cards).find(c => c.id === cardId);
    if (!card) return;
    if (action === 'email') toast.info(`📧 Enviando email para ${card.assignee} sobre: ${card.title}`);
    else if (action === 'whatsapp') toast.info(`💬 Enviando WhatsApp para ${card.assignee} sobre: ${card.title}`);
  }, []);

  const handleCardUpdate = (updatedCard: KanbanCard) => {
    const safeStatus = updatedCard.status ?? 'Filtro de Cartões';
    const safeCard: KanbanCard = { ...updatedCard, status: safeStatus };

    setItems((prev) =>
      prev.map((it) =>
        it.id === safeCard.id
          ? { ...it, labelId: safeCard.labelId, label: safeCard.label }
          : it
      )
    );
  };

  const selectedIdRef = useRef<string | null>(null);
  useEffect(() => { selectedIdRef.current = selectedCard?.id ?? null; }, [selectedCard]);

  const handleDeleteCard = useCallback((cardId: string) => {
    setColumns((prev) =>
      prev.map((col) => ({ ...col, cards: col.cards.filter((c) => c.id !== cardId) }))
    );
    setItems((prev) => prev.filter((i) => i.id !== cardId));
    if (selectedIdRef.current === cardId) setSelectedCard(null);
  }, []);

  // Arquiva um card (pago / não qualificado / arquivado): remove do board de forma
  // otimista e persiste. Se falhar, recarrega para o card reaparecer. O toast de
  // sucesso traz "Desfazer" — arquivar deixou de ser um clique sem volta.
  const performArchive = useCallback((cardId: string, status: ArchiveStatus) => {
    const item = items.find((i) => i.id === cardId);
    if (!item) return;
    const isProcess = !!item.isProcess;

    pendingMutationsRef.current++;
    setColumns((prev) =>
      prev.map((col) => ({ ...col, cards: col.cards.filter((c) => c.id !== cardId) }))
    );
    setItems((prev) => prev.filter((i) => i.id !== cardId));
    if (selectedIdRef.current === cardId) setSelectedCard(null);

    setArchiveStatus({ id: cardId, isProcess, status })
      .then(() =>
        toast.success(`Card arquivado: ${ARCHIVE_LABELS[status]}`, {
          duration: 8000,
          action: {
            label: "Desfazer",
            onClick: () => {
              setArchiveStatus({ id: cardId, isProcess, status: null })
                .then(() => {
                  toast.success("Arquivamento desfeito — o card voltou ao board.");
                  setRefreshKey((k) => k + 1);
                })
                .catch((err) => {
                  console.error("Erro ao desfazer arquivamento:", err);
                  toast.error("Não foi possível desfazer. Restaure pela aba Arquivados.");
                });
            },
          },
        })
      )
      .catch((err) => {
        console.error('Erro ao arquivar:', err);
        toast.error(err?.message || 'Erro ao arquivar card');
        setRefreshKey((k) => k + 1);
      })
      .finally(() => { pendingMutationsRef.current--; });
  }, [items]);

  // Status "definitivos" (encerram a relação com o cliente) pedem confirmação;
  // os demais arquivam direto (e sempre há o Desfazer no toast).
  const [confirmArchive, setConfirmArchive] = useState<{ cardId: string; status: ArchiveStatus } | null>(null);
  const handleArchiveCard = useCallback((cardId: string, status: ArchiveStatus) => {
    if (DESTRUCTIVE_ARCHIVE.includes(status)) {
      setConfirmArchive({ cardId, status });
      return;
    }
    performArchive(cardId, status);
  }, [performArchive]);

  const toggleCollapse = (colId: string) => {
    setCollapsedColumns((prev) => ({ ...prev, [colId]: !prev[colId] }));
  };

  // Persiste a seleção de colunas minimizadas para continuar ao reabrir o site.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try { localStorage.setItem(COLLAPSED_STORAGE_KEY, JSON.stringify(collapsedColumns)); } catch { /* ignore */ }
  }, [collapsedColumns]);

  const allColumnsCollapsed = columns.length > 0 && columns.every((c) => collapsedColumns[c.id]);

  // Botão "minimizar/expandir todas": recolhe todas as colunas de uma vez
  // (economiza espaço) ou expande todas novamente.
  const toggleAllColumns = () => {
    if (allColumnsCollapsed) {
      setCollapsedColumns({});
    } else {
      const next: { [key: string]: boolean } = {};
      columns.forEach((c) => { next[c.id] = true; });
      setCollapsedColumns(next);
    }
  };

  const handleColumnReorder = useCallback((dragIndex: number, hoverIndex: number) => {
    setLabels((prev) => {
      const updated = [...prev];
      const [dragged] = updated.splice(dragIndex, 1);
      updated.splice(hoverIndex, 0, dragged);
      return updated;
    });
  }, []);

  const persistColumnOrder = useCallback(async () => {
    const orderedIds = labels.map(l => l.id);
    try {
      await fetch('/api/labels/reorder', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds }),
      });
    } catch (err) {
      console.error('Erro ao salvar ordem:', err);
      toast.error('Erro ao salvar ordem das colunas');
    }
  }, [labels]);

  return (
    <DndProvider backend={HTML5Backend}>
      <div className="px-2 md:px-6 bg-[#f8fafc] min-h-screen">
        <div ref={boardTopRef} className="flex flex-row flex-wrap items-center gap-2 px-2.5 py-2 mb-2 bg-white dark:bg-zinc-900 rounded-3xl shadow-sm border border-gray-100 dark:border-zinc-800">
          <div className="flex flex-row gap-2 flex-[1_1_360px] min-w-0">
            <div ref={searchBoxRef} className="relative flex items-center flex-1 min-w-0">
              <Search className="absolute left-3 text-gray-400 dark:text-zinc-500 w-4 h-4 z-10" />
              <Input
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true); }}
                onFocus={() => { if (searchQuery.trim()) setSearchOpen(true); }}
                type="text"
                placeholder="Pesquisar por nome, nº do card, hospital, cidade ou estado..."
                className="pl-10 h-[34px] text-[13px] w-full rounded-xl border-gray-200 dark:border-zinc-800 focus:ring-blue-500 bg-gray-50 dark:bg-zinc-950/50"
              />
              {searchOpen && searchQuery.trim() && (
                <div className="absolute top-full left-0 right-0 mt-2 z-50 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl shadow-xl overflow-hidden">
                  {searchMatches.length === 0 && archivedMatches.length === 0 ? (
                    <div className="px-4 py-6 text-center text-sm text-gray-500 dark:text-zinc-400">
                      Nenhum card encontrado
                    </div>
                  ) : (
                    <ul className="max-h-[400px] overflow-y-auto divide-y divide-gray-100 dark:divide-zinc-800">
                      {searchMatches.map((item) => {
                        const labelColor = item.label?.color ?? '#9ca3af';
                        const labelName = item.label?.name ?? 'Sem Coluna';
                        const style = item.service && serviceStyles[item.service]
                          ? serviceStyles[item.service]
                          : defaultServiceStyle;
                        return (
                          <li
                            key={item.id}
                            onClick={() => openCardFromItem(item)}
                            className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-blue-50 dark:hover:bg-zinc-800 transition-colors"
                          >
                            <div className="shrink-0 px-2 py-1 rounded-lg bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-zinc-200 text-base font-mono font-bold">
                              {item.cardNumber != null ? `#${item.cardNumber}` : '—'}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-sm text-gray-900 dark:text-zinc-100 truncate">
                                  {item.name || 'Sem nome'}
                                </span>
                                {item.isProcess && (
                                  <Briefcase className="w-3 h-3 text-blue-600 shrink-0" />
                                )}
                              </div>
                              <div className="flex items-center gap-2 mt-1">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="w-2 h-2 rounded-full"
                                    style={{ backgroundColor: labelColor }}
                                  />
                                  <span className="text-[11px] text-gray-600 dark:text-zinc-400 font-medium truncate">
                                    {labelName}
                                  </span>
                                </div>
                                {item.service && (
                                  <span
                                    className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider"
                                    style={{ backgroundColor: style.bgColor, color: style.textColor }}
                                  >
                                    {item.service}
                                  </span>
                                )}
                              </div>
                              {/* Achou pelo hospital/cidade/estado: mostra o porquê. */}
                              {(() => {
                                const hint = kanbanSearchHint(item, kanbanSearchMatch(item, debouncedQuery));
                                return hint ? (
                                  <div className="mt-0.5 text-[11px] text-gray-500 dark:text-zinc-400 truncate">{hint}</div>
                                ) : null;
                              })()}
                            </div>
                            <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
                          </li>
                        );
                      })}

                      {/* Cards já ARQUIVADOS que batem com a busca — evita
                          criar card duplicado de quem já passou pelo escritório. */}
                      {archivedMatches.length > 0 && (
                        <li className="bg-amber-50/60 px-4 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:bg-amber-950/30 dark:text-amber-400">
                          Já arquivados
                        </li>
                      )}
                      {archivedMatches.map((hit) => (
                        <li
                          key={`arch-${hit.isProcess ? 'p' : 'u'}-${hit.id}`}
                          title="Card arquivado — clique para abrir"
                          onClick={() => openArchivedCard(hit.id, hit.isProcess)}
                          className="flex items-center gap-3 bg-amber-50/40 px-4 py-2.5 dark:bg-amber-950/20 cursor-pointer hover:bg-amber-100/60 dark:hover:bg-amber-900/30 transition-colors"
                        >
                          <div className="shrink-0 rounded-lg bg-amber-100 px-2 py-1 font-mono text-base font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                            {hit.cardNumber != null ? `#${hit.cardNumber}` : '—'}
                          </div>
                          <div className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-gray-800 dark:text-zinc-100">
                              {hit.name}
                            </span>
                            <span className="mt-0.5 inline-block rounded px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-800 bg-amber-100 dark:bg-amber-900/40 dark:text-amber-300">
                              {hit.division}
                            </span>
                          </div>
                          <Archive className="h-4 w-4 shrink-0 text-amber-500" />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
            <Select value={serviceFilter} onValueChange={setServiceFilter}>
              <SelectTrigger className="w-[180px] shrink-0 h-[34px] text-[13px] rounded-xl border-gray-200 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-950/50">
                <SelectValue placeholder="Filtrar Etapa" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl">
                <SelectItem value="Todos">Todas as Etapas</SelectItem>
                {labels.map((label) => (
                  <SelectItem key={label.id} value={label.name}>{label.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Filtros do board (T-Y6ZGE): só no cliente, sobre os cards já carregados. */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={cn(filterChipCls, filters.tagIds.length > 0 && filterChipOnCls)}
                  title="Filtrar por tag (mostra cards com qualquer uma das escolhidas)"
                >
                  <Tag className="w-3.5 h-3.5" />
                  Tags{filters.tagIds.length > 0 ? ` (${filters.tagIds.length})` : ''}
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-64 p-2">
                <FilterChecklist
                  emptyText="Nenhum card tem tag."
                  options={tagOptions.map((t) => ({ key: t.id, name: t.name, count: t.count, color: t.color }))}
                  selected={filters.tagIds}
                  onToggle={toggleTagFilter}
                />
              </PopoverContent>
            </Popover>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={cn(filterChipCls, filters.hospitals.length > 0 && filterChipOnCls)}
                  title="Filtrar por hospital do cadastro"
                >
                  <Hospital className="w-3.5 h-3.5" />
                  Hospital{filters.hospitals.length > 0 ? ` (${filters.hospitals.length})` : ''}
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-72 p-2">
                <FilterChecklist
                  searchable
                  emptyText="Nenhum card tem hospital no cadastro."
                  options={hospitalOpts.map((h) => ({ key: h.key, name: h.name, count: h.count }))}
                  selected={filters.hospitals}
                  onToggle={toggleHospitalFilter}
                />
              </PopoverContent>
            </Popover>
            <button
              type="button"
              aria-pressed={filters.overdue}
              onClick={() => setFilters((prev) => ({ ...prev, overdue: !prev.overdue }))}
              className={cn(filterChipCls, filters.overdue && 'border-red-300 bg-red-50 text-red-700')}
              title="Só cards além do prazo da coluna"
            >
              <AlarmClock className="w-3.5 h-3.5" />
              Prazo estourado
            </button>
            <button
              type="button"
              aria-pressed={filters.afastado}
              onClick={() => setFilters((prev) => ({ ...prev, afastado: !prev.afastado }))}
              className={cn(filterChipCls, filters.afastado && 'border-emerald-300 bg-emerald-50 text-emerald-700')}
              title="Só cards com afastamento vigente (vencimento hoje ou depois)"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              Afastado
            </button>
            {(filtersActive || serviceFilter !== 'Todos') && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="h-[30px] gap-1 rounded-[10px] px-2 text-[12px] text-gray-600"
              >
                <X className="w-3.5 h-3.5" />
                Limpar filtros
              </Button>
            )}
          </div>

          {/* Ações sem quebra entre si (a barra inteira quebra de linha se faltar
              espaço). Abaixo de 2xl viram só ícone, com tooltip no `title`;
              "Criar Card Cliente" mantém o texto. */}
          <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
            <button
              onClick={toggleAllColumns}
              className="flex h-[34px] w-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-0 text-[12.5px] font-medium text-gray-600 dark:text-zinc-300 bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 hover:bg-gray-100 dark:hover:bg-zinc-700 transition-colors 2xl:w-auto 2xl:px-2.5"
              title={allColumnsCollapsed ? 'Expandir todas as colunas' : 'Minimizar todas as colunas'}
            >
              {allColumnsCollapsed ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
              <span className="hidden 2xl:inline">{allColumnsCollapsed ? 'Expandir todas' : 'Minimizar todas'}</span>
            </button>
            {boardPerms.manage_automations && (
              <button
                onClick={() => setAutomationsPanelOpen(true)}
                className="flex h-[34px] w-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-0 text-[12.5px] font-medium text-yellow-600 dark:text-yellow-400 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 hover:bg-yellow-100 dark:hover:bg-yellow-900/40 transition-colors 2xl:w-auto 2xl:px-2.5"
                title="Automações"
              >
                <Zap className="w-4 h-4" />
                <span className="hidden 2xl:inline">Automações</span>
              </button>
            )}
            {boardPerms.create_columns && <CreateLabelButton onCreate={createLabel} />}
            <CreatePerson labels={labels} onCreated={() => setRefreshKey((k) => k + 1)} />
            <CreateNewCard />
          </div>
        </div>

        {connLost && !isLoading && !loadError && (
          <div className="mb-2 flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
            <span>Sem conexão com o servidor — os dados podem estar desatualizados.</span>
            <button onClick={() => fetchData(true)} className="font-semibold underline hover:no-underline">
              Reconectar
            </button>
          </div>
        )}

        {isLoading ? (
          // Skeleton de colunas: mantém a silhueta do board durante o load
          // inicial (em vez de um spinner genérico no vazio).
          <div className="flex gap-4 overflow-hidden px-1 pt-2">
            {Array.from({ length: 4 }).map((_, col) => (
              <div key={col} className="w-[min(88vw,450px)] shrink-0 space-y-3">
                <div className="h-10 rounded-xl bg-gray-200/70 dark:bg-zinc-800 animate-pulse" />
                {Array.from({ length: 3 }).map((__, row) => (
                  <div key={row} className="h-28 rounded-xl bg-gray-100 dark:bg-zinc-900 animate-pulse" />
                ))}
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center h-[50vh] gap-4 text-center">
            <p className="text-sm font-semibold text-gray-700 dark:text-zinc-200">
              Não foi possível carregar o quadro.
            </p>
            <p className="text-xs text-gray-500 dark:text-zinc-400">
              Verifique sua conexão e tente novamente.
            </p>
            <Button onClick={() => fetchData()} className="gap-2">
              <RotateCcw className="w-4 h-4" /> Tentar novamente
            </Button>
          </div>
        ) : (
          <div className="relative">
            {canScrollLeft && (
              <button
                type="button"
                onClick={() => scrollBoardBy(-1)}
                aria-label="Rolar colunas para a esquerda"
                className="absolute left-2 top-1/2 -translate-y-1/2 z-20 h-10 w-10 rounded-full bg-white/90 dark:bg-zinc-800/90 border border-gray-200 dark:border-zinc-700 shadow-md flex items-center justify-center text-gray-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-700 transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            {canScrollRight && (
              <button
                type="button"
                onClick={() => scrollBoardBy(1)}
                aria-label="Rolar colunas para a direita"
                className="absolute right-2 top-1/2 -translate-y-1/2 z-20 h-10 w-10 rounded-full bg-white/90 dark:bg-zinc-800/90 border border-gray-200 dark:border-zinc-700 shadow-md flex items-center justify-center text-gray-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-700 transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
            <div
              ref={boardScrollRef}
              onScroll={updateScrollButtons}
              className="overflow-x-auto overflow-y-hidden w-full"
              style={{ height: columnsHeight ? `${columnsHeight}px` : undefined }}
            >
              <ColumnDropZone onDropEnd={persistColumnOrder}>
                <div className="flex gap-2 pb-2 min-w-max h-full">
                  {columns.map((column, idx) => (
                    <DroppableColumn
                      key={column.id}
                      column={column}
                      index={idx}
                      onDrop={handleDrop}
                      onCardDrop={handleCardDrop}
                      onColumnReorder={handleColumnReorder}
                      onCardClick={setSelectedCard}
                      onQuickAction={handleQuickAction}
                      onDelete={handleDeleteCard}
                      onArchive={handleArchiveCard}
                      onLabelEdit={updateLabel}
                      onLabelDelete={deleteLabel}
                      isCollapsed={collapsedColumns[column.id] || false}
                      toggleCollapse={() => toggleCollapse(column.id)}
                      moveTargets={moveTargets}
                      onMoveTo={handleMoveTo}
                      onSortByDate={handleSortByDate}
                      filtering={boardFiltering}
                    />
                  ))}
                </div>
              </ColumnDropZone>
            </div>
          </div>
        )}

        {selectedCard && (
          <CardDialog
            card={selectedCard}
            open={!!selectedCard}
            onClose={() => setSelectedCard(null)}
            onUpdate={handleCardUpdate}
            onDelete={handleDeleteCard}
            onArchive={(id, status) => {
              // Arquivou pelo próprio card: tira do quadro na hora (ou recarrega
              // quando foi um desarquivamento, pra ele reaparecer na coluna).
              if (status) handleDeleteCard(id);
              else setRefreshKey((k) => k + 1);
            }}
            cardId={selectedCard.id}
            ownerId={selectedCard.ownerId}
            isProcess={selectedCard.isProcess}
          />
        )}

        <AutomationsPanel
          open={automationsPanelOpen}
          onClose={() => setAutomationsPanelOpen(false)}
          labels={labels}
        />

        <Dialog open={!!confirmArchive} onOpenChange={(o) => { if (!o) setConfirmArchive(null); }}>
          <DialogContent className="max-w-md rounded-xl">
            <DialogHeader>
              <DialogTitle>Confirmar arquivamento</DialogTitle>
              <DialogDescription>
                Arquivar{' '}
                <strong>{items.find((i) => i.id === confirmArchive?.cardId)?.name ?? 'este card'}</strong>{' '}
                como{' '}
                <strong>{confirmArchive ? ARCHIVE_LABELS[confirmArchive.status] : ''}</strong>?
                O card sai do board (dá para restaurar pela aba Arquivados).
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex flex-row gap-3">
              <Button variant="secondary" className="flex-1" onClick={() => setConfirmArchive(null)}>
                Cancelar
              </Button>
              <Button
                variant="destructive"
                className="flex-1"
                onClick={() => {
                  if (confirmArchive) performArchive(confirmArchive.cardId, confirmArchive.status);
                  setConfirmArchive(null);
                }}
              >
                Arquivar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DndProvider>
  );
};