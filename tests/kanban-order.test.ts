import { describe, expect, it } from "vitest";
import { computeColumnOrder, dateFromName, orderIndexMap, sortByBoardOrder, sortColumnByDate } from "@/app/_shared/utils/kanban-order";

// Arrastar com busca/filtro ativos (T-Y6ZGE): a ordem nova vale para a coluna
// INTEIRA, não só para os cards visíveis.

const card = (id: string, boardOrder: number | null, isProcess = false) => ({ id, isProcess, boardOrder });
const ids = (o: { id: string }[]) => o.map((c) => c.id);

describe("sortByBoardOrder", () => {
  it("ordena por boardOrder e manda os sem ordem para o fim, estável", () => {
    const out = sortByBoardOrder([card("x", null), card("b", 1), card("y", null), card("a", 0)]);
    expect(ids(out)).toEqual(["a", "b", "x", "y"]);
  });
});

describe("computeColumnOrder", () => {
  // Coluna real: a b c d e; com filtro só b e d aparecem.
  const column = [card("a", 0), card("b", 1), card("c", 2), card("d", 3), card("e", 4)];

  it("reordenar na mesma coluna com filtro mantém os escondidos no lugar", () => {
    // Usuário arrasta d para cima de b (único outro card visível).
    const out = computeColumnOrder(column, { id: "d", isProcess: false }, "b");
    expect(ids(out)).toEqual(["a", "d", "b", "c", "e"]);
  });

  it("card vindo de outra coluna entra acima do card de referência", () => {
    const out = computeColumnOrder(column, { id: "n", isProcess: true }, "d");
    expect(ids(out)).toEqual(["a", "b", "c", "n", "d", "e"]);
    expect(out[3]).toEqual({ id: "n", isProcess: true });
  });

  it("sem referência (soltou no corpo da coluna) vai para o fim da coluna inteira", () => {
    expect(ids(computeColumnOrder(column, { id: "n", isProcess: false }, null))).toEqual(["a", "b", "c", "d", "e", "n"]);
  });

  it("referência que sumiu da coluna cai no fim", () => {
    expect(ids(computeColumnOrder(column, { id: "a", isProcess: false }, "zz"))).toEqual(["b", "c", "d", "e", "a"]);
  });

  it("parte da ordem salva, não da ordem do array", () => {
    const shuffled = [card("c", 2), card("a", 0), card("e", null), card("b", 1)];
    expect(ids(computeColumnOrder(shuffled, { id: "e", isProcess: false }, "a"))).toEqual(["e", "a", "b", "c"]);
  });

  it("User e Process com o mesmo id não se confundem", () => {
    const col = [card("same", 0, false), card("same", 1, true), card("z", 2)];
    const out = computeColumnOrder(col, { id: "same", isProcess: true }, null);
    expect(out).toEqual([
      { id: "same", isProcess: false },
      { id: "z", isProcess: false },
      { id: "same", isProcess: true },
    ]);
    const map = orderIndexMap(out);
    expect(map.get("u:same")).toBe(0);
    expect(map.get("p:same")).toBe(2);
  });
});

describe("ordenar coluna por data (T-XTJGB)", () => {
  it("lê a data escrita no nome", () => {
    expect(dateFromName("João (30/04/2027)")).toBe(20270430);
    expect(dateFromName("Ana (07/01/27)")).toBe(20270107);
    expect(dateFromName("Bia (05/2027)")).toBe(20270500);
    expect(dateFromName("Zé 31/12")).toBeNull();
    expect(dateFromName("Zé 10/13/2027")).toBeNull();
    expect(dateFromName("Sem data")).toBeNull();
  });

  const dated = (id: string, name: string, statusStartedAt: string | null) => ({ ...card(id, null), name, statusStartedAt });
  const col = [
    dated("a", "A (28/02/2027)", "2026-10-03T12:00:00.000Z"),
    dated("b", "B", "2026-10-01T12:00:00.000Z"),
    dated("c", "C (30/12/2026)", null),
    dated("d", "D", "2026-10-02T12:00:00.000Z"),
  ];

  it("por entrada: mais antigo em cima, sem data no fim", () => {
    expect(ids(sortColumnByDate(col, "entrada"))).toEqual(["b", "d", "a", "c"]);
  });

  it("pela data no nome: sem data no fim, por entrada", () => {
    expect(ids(sortColumnByDate(col, "nome"))).toEqual(["c", "a", "b", "d"]);
  });
});
