// Ordem manual dos cards dentro de uma coluna do Kanban (`boardOrder`).
//
// Por que existe: o `reorderCards` grava índice → boardOrder para a lista que
// recebe. Com busca ou filtro ativos o board só mostra parte da coluna, e a
// versão antiga montava a lista só com os cards VISÍVEIS: os escondidos
// ficavam com o boardOrder velho e colidiam com os índices novos (a coluna
// embaralhava ao limpar o filtro). Aqui a ordem é calculada sobre TODOS os
// cards da coluna e o movido entra logo acima do card de referência.

export interface OrderRef { id: string; isProcess: boolean }
export interface OrderedCard extends OrderRef { boardOrder?: number | null }

const sameCard = (a: OrderRef, b: OrderRef) => a.id === b.id && !!a.isProcess === !!b.isProcess;

/**
 * Ordem de exibição: boardOrder crescente, sem ordem no fim. Sort estável, então
 * os sem ordem mantêm a ordem de chegada (a mesma regra das colunas do board).
 */
export function sortByBoardOrder<T extends { boardOrder?: number | null }>(cards: readonly T[]): T[] {
  return [...cards].sort(
    (a, b) => (a.boardOrder ?? Number.MAX_SAFE_INTEGER) - (b.boardOrder ?? Number.MAX_SAFE_INTEGER),
  );
}

/**
 * Nova ordem completa da coluna de destino.
 * - `columnCards`: TODOS os cards da coluna de destino (visíveis ou não), em
 *   qualquer ordem; o movido pode estar entre eles (reordenar na mesma coluna).
 * - `beforeCardId`: card visível acima do qual o movido foi solto; null (ou
 *   card que não está mais na coluna) = fim da coluna.
 */
export function computeColumnOrder(
  columnCards: readonly OrderedCard[],
  moved: OrderRef,
  beforeCardId: string | null,
): OrderRef[] {
  const rest = sortByBoardOrder(columnCards)
    .filter((c) => !sameCard(c, moved))
    .map((c) => ({ id: c.id, isProcess: !!c.isProcess }));
  let at = beforeCardId ? rest.findIndex((c) => c.id === beforeCardId) : -1;
  if (at === -1) at = rest.length;
  rest.splice(at, 0, { id: moved.id, isProcess: !!moved.isProcess });
  return rest;
}

/** Por qual data o menu da coluna ordena (mais antigo em cima). */
export type ColumnSort = 'entrada' | 'nome';

/**
 * Data que a equipe escreve no nome do card ("João (30/04/2027)"), como
 * número AAAAMMDD comparável; null = sem data válida. Aceita ano com 2 dígitos
 * e só mês/ano ("05/2027" = começo do mês). Com mais de uma, vale a última.
 */
export function dateFromName(name: string | null | undefined): number | null {
  let last: number | null = null;
  for (const m of (name ?? '').matchAll(/(?<![\d/])(?:(\d{1,2})\/)?(\d{1,2})\/(\d{4}|\d{2})(?![\d/])/g)) {
    // "31/12" sozinho casaria como mês/ano: sem dia, o ano precisa de 4 dígitos.
    if (m[1] === undefined && m[3].length !== 4) continue;
    const day = m[1] === undefined ? 0 : Number(m[1]);
    const month = Number(m[2]);
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    if (month < 1 || month > 12 || day > 31 || (m[1] !== undefined && day < 1)) continue;
    last = year * 10000 + month * 100 + day;
  }
  return last;
}

export interface DatedCard extends OrderedCard { name?: string | null; statusStartedAt?: string | null }

/**
 * Ordem da coluna inteira por data, mais antigo em cima. Sem a data escolhida
 * = fim da coluna; empate mantém a ordem atual (no modo "nome", desempata pela
 * entrada na coluna).
 */
export function sortColumnByDate(columnCards: readonly DatedCard[], by: ColumnSort): OrderRef[] {
  const entry = (c: DatedCard) => {
    const t = c.statusStartedAt ? Date.parse(c.statusStartedAt) : NaN;
    return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
  };
  const named = (c: DatedCard) => dateFromName(c.name) ?? Number.MAX_SAFE_INTEGER;
  return sortByBoardOrder(columnCards)
    .sort((a, b) => (by === 'nome' ? named(a) - named(b) : 0) || entry(a) - entry(b))
    .map((c) => ({ id: c.id, isProcess: !!c.isProcess }));
}

/** Mapa "isProcess:id" → índice novo, para espelhar o boardOrder no estado local. */
export function orderIndexMap(order: readonly OrderRef[]): Map<string, number> {
  return new Map(order.map((c, i) => [orderKey(c), i]));
}

export function orderKey(c: OrderRef): string {
  return `${c.isProcess ? 'p' : 'u'}:${c.id}`;
}
