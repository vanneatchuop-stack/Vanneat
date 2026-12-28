// "TOWER-009" is followed by "TOWER-010". Without a last number, it starts with 001.
export const nextNumber = (last) =>
  last ? last.replace(/\d+(?=\D*$)/, (n) => String(Number(n) + 1).padStart(n.length, "0")) : "001";
